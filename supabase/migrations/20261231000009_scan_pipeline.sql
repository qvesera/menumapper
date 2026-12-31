-- ============================================================
-- Phase 5 — scan pipeline
-- Private image storage, upload validation, scan jobs for owner menu
-- scans and diner missing-item requests. Results always land in a draft;
-- the live menu is never mutated without an owner publishing.
-- ============================================================

-- ------------------------------------------------------------
-- Private storage bucket + policies (uploads go to <uid>/<file>)
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scan-images', 'scan-images', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists scan_images_insert_own on storage.objects;
create policy scan_images_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'scan-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists scan_images_select_own on storage.objects;
create policy scan_images_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'scan-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- venue members can read images attached to scan jobs for their venue
drop policy if exists scan_images_select_reviewer on storage.objects;
create policy scan_images_select_reviewer on storage.objects
  for select to authenticated
  using (
    bucket_id = 'scan-images'
    and exists (
      select 1
      from public.scan_jobs j
      where j.image_paths @> array[storage.objects.name]
        and j.venue_id is not null
        and public.is_venue_member(j.venue_id)
    )
  );

-- ------------------------------------------------------------
-- scan_jobs: readable by the requester or venue members; writes via RPC
-- ------------------------------------------------------------
drop policy if exists scan_jobs_select_own_or_member on public.scan_jobs;
create policy scan_jobs_select_own_or_member on public.scan_jobs
  for select to authenticated
  using (
    requested_by = auth.uid()
    or (venue_id is not null and public.is_venue_member(venue_id))
  );

grant select on public.scan_jobs to authenticated;

-- ------------------------------------------------------------
-- RPCs
-- ------------------------------------------------------------

-- Queue a scan. Owner menu scans need venue membership; diner requests need
-- an image or a note. Images must live under the caller's own storage folder.
create or replace function public.create_scan_job(
  p_venue_id uuid,
  p_kind text,
  p_image_paths text[] default '{}'::text[],
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_paths text[] := coalesce(p_image_paths, '{}'::text[]);
  v_recent int;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;

  if p_kind not in ('owner_menu', 'diner_request') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;

  if not exists (select 1 from public.venues where id = p_venue_id) then
    raise exception 'venue_not_found' using errcode = 'P0002';
  end if;

  if p_kind = 'owner_menu' and not public.is_venue_member(p_venue_id) then
    raise exception 'not_venue_member' using errcode = '42501';
  end if;

  if exists (
    select 1 from unnest(v_paths) x
    where split_part(x, '/', 1) <> auth.uid()::text
  ) then
    raise exception 'invalid_image_path' using errcode = '42501';
  end if;

  if array_length(v_paths, 1) > 5 then
    raise exception 'too_many_images' using errcode = '22023';
  end if;

  if p_kind = 'diner_request'
     and coalesce(array_length(v_paths, 1), 0) = 0
     and coalesce(trim(p_note), '') = '' then
    raise exception 'note_or_image_required' using errcode = '22023';
  end if;

  select count(*) into v_recent
  from public.scan_jobs
  where requested_by = auth.uid() and created_at > now() - interval '1 hour';
  if v_recent >= 10 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.scan_jobs
    (venue_id, requested_by, kind, image_paths, status, review_note)
  values
    (p_venue_id, auth.uid(), p_kind, v_paths, 'queued',
     nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;

  return v_id;
end;
$$;

-- Called by the processing route with the requester's session.
create or replace function public.submit_scan_result(
  p_scan_job_id uuid,
  p_extracted jsonb,
  p_confidence numeric default null,
  p_status text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.scan_jobs;
  v_items int;
  v_status text;
begin
  select * into v_job from public.scan_jobs where id = p_scan_job_id;
  if not found then
    raise exception 'scan_job_not_found' using errcode = 'P0002';
  end if;

  if v_job.requested_by <> auth.uid()
     and not (v_job.venue_id is not null and public.is_venue_member(v_job.venue_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  v_items := coalesce(jsonb_array_length(coalesce(p_extracted -> 'items', '[]'::jsonb)), 0);

  v_status := coalesce(
    p_status,
    case when v_items > 0 then 'needs_review' else 'failed' end
  );
  if v_status not in ('needs_review', 'failed', 'approved', 'rejected') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  update public.scan_jobs
     set extracted = p_extracted,
         confidence = p_confidence,
         status = v_status
   where id = p_scan_job_id;

  return jsonb_build_object('id', p_scan_job_id, 'status', v_status, 'items', v_items);
end;
$$;

-- Owner decision on a scan job. Approving adds the extracted items to the
-- venue's DRAFT menu (never the published one) so the owner still publishes.
create or replace function public.resolve_scan_job(
  p_scan_job_id uuid,
  p_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.scan_jobs;
  v_draft uuid;
  v_item jsonb;
  v_added int := 0;
  v_name text;
  v_price bigint;
  v_dietary text;
  v_pos int;
begin
  if p_status not in ('approved', 'rejected') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  select * into v_job
  from public.scan_jobs
  where id = p_scan_job_id
  for update;
  if not found then
    raise exception 'scan_job_not_found' using errcode = 'P0002';
  end if;

  if v_job.venue_id is null or not public.is_venue_member(v_job.venue_id) then
    raise exception 'not_venue_member' using errcode = '42501';
  end if;

  if v_job.status in ('approved', 'rejected') then
    raise exception 'already_resolved' using errcode = 'P0001';
  end if;

  update public.scan_jobs
     set status = p_status,
         reviewer_id = auth.uid(),
         review_note = coalesce(nullif(trim(coalesce(p_note, '')), ''), review_note)
   where id = p_scan_job_id;

  if p_status = 'approved' then
    v_draft := public.ensure_menu_draft(v_job.venue_id);

    for v_item in
      select value from jsonb_array_elements(coalesce(v_job.extracted -> 'items', '[]'::jsonb))
    loop
      v_name := trim(coalesce(v_item ->> 'name', ''));
      continue when v_name = '';

      begin
        v_price := greatest(0, coalesce((v_item ->> 'price_minor')::bigint, 0));
      exception when others then
        v_price := 0;
      end;

      v_dietary := coalesce(v_item ->> 'dietary', 'veg');
      if v_dietary not in ('veg', 'nonveg') then
        v_dietary := 'veg';
      end if;

      select coalesce(max(position), 0) + 1 into v_pos
      from public.dishes where menu_version_id = v_draft;

      insert into public.dishes
        (menu_version_id, name, description, price_minor, currency, dietary, available,
         position, source, verified)
      values
        (v_draft, v_name, coalesce(v_item ->> 'description', ''), v_price,
         'INR', v_dietary, true, v_pos, 'scan', false);

      v_added := v_added + 1;
    end loop;
  end if;

  return jsonb_build_object(
    'id', p_scan_job_id,
    'status', p_status,
    'added_to_draft', v_added
  );
end;
$$;

-- ------------------------------------------------------------
-- Grants
-- ------------------------------------------------------------
revoke all on function public.create_scan_job(uuid, text, text[], text) from public;
revoke all on function public.submit_scan_result(uuid, jsonb, numeric, text) from public;
revoke all on function public.resolve_scan_job(uuid, text, text) from public;

grant execute on function public.create_scan_job(uuid, text, text[], text) to authenticated;
grant execute on function public.submit_scan_result(uuid, jsonb, numeric, text) to authenticated;
grant execute on function public.resolve_scan_job(uuid, text, text) to authenticated;


