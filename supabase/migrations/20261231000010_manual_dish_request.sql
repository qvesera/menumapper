-- ============================================================
-- Phase 5 follow-up — manual dish requests
-- Diner types the dish details instead of relying on OCR/photo.
-- Lands as a needs_review diner_request with one extracted item, so the
-- owner's existing approve-to-draft path works unchanged.
-- ============================================================

create or replace function public.create_dish_request(
  p_venue_id uuid,
  p_name text,
  p_price_minor bigint default null,
  p_dietary text default 'veg',
  p_note text default null,
  p_image_paths text[] default '{}'::text[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_paths text[] := coalesce(p_image_paths, '{}'::text[]);
  v_name text := trim(coalesce(p_name, ''));
  v_dietary text := coalesce(nullif(trim(p_dietary), ''), 'veg');
  v_recent int;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.venues where id = p_venue_id) then
    raise exception 'venue_not_found' using errcode = 'P0002';
  end if;

  if v_name = '' or length(v_name) > 120 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  if p_price_minor is not null and (p_price_minor < 0 or p_price_minor > 10000000) then
    raise exception 'invalid_price' using errcode = '22023';
  end if;

  if v_dietary not in ('veg', 'nonveg') then
    raise exception 'invalid_dietary' using errcode = '22023';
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

  select count(*) into v_recent
  from public.scan_jobs
  where requested_by = auth.uid() and created_at > now() - interval '1 hour';
  if v_recent >= 10 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.scan_jobs
    (venue_id, requested_by, kind, image_paths, status, extracted, review_note)
  values
    (p_venue_id, auth.uid(), 'diner_request', v_paths, 'needs_review',
     jsonb_build_object(
       'items',
       jsonb_build_array(jsonb_build_object(
         'name', v_name,
         'description', '',
         'price_minor', coalesce(p_price_minor, 0),
         'dietary', v_dietary
       )),
       'provider', 'manual'
     ),
     nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_dish_request(uuid, text, bigint, text, text, text[]) from public;
grant execute on function public.create_dish_request(uuid, text, bigint, text, text, text[]) to authenticated;
