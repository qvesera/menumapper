-- ============================================================
-- Phase 4 — owner console
-- Members (owner/manager) edit a draft menu version, publish it, and
-- review diner reports. Everything is gated by venue membership.
-- ============================================================

-- published menu versions get archived instead of overwritten
alter table public.menu_versions drop constraint menu_versions_status_check;
alter table public.menu_versions
  add constraint menu_versions_status_check
  check (status in ('draft', 'published', 'archived'));

alter table public.reports add column if not exists resolution_note text;

-- ------------------------------------------------------------
-- Membership helpers
-- ------------------------------------------------------------
create or replace function public.is_menu_member(p_menu_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.menus m
    where m.id = p_menu_id
      and public.is_venue_member(m.venue_id)
  );
$$;

create or replace function public.is_menu_version_member(p_menu_version_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.menu_versions mv
    join public.menus m on m.id = mv.menu_id
    where mv.id = p_menu_version_id
      and public.is_venue_member(m.venue_id)
  );
$$;

-- ------------------------------------------------------------
-- Draft -> publish flow
-- ------------------------------------------------------------

-- Returns the venue's draft menu version, creating one by cloning the
-- published version (categories + dishes) when there is none.
create or replace function public.ensure_menu_draft(p_venue_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_menu_id uuid;
  v_draft_id uuid;
  v_published public.menu_versions;
  v_next_version int;
  v_new_id uuid;
begin
  if not public.is_venue_member(p_venue_id) then
    raise exception 'not_venue_member' using errcode = '42501';
  end if;

  select id into v_menu_id from public.menus where venue_id = p_venue_id;
  if v_menu_id is null then
    insert into public.menus (venue_id) values (p_venue_id) returning id into v_menu_id;
  end if;

  select id into v_draft_id
  from public.menu_versions
  where menu_id = v_menu_id and status = 'draft'
  order by version desc
  limit 1;
  if v_draft_id is not null then
    return v_draft_id;
  end if;

  select * into v_published
  from public.menu_versions
  where menu_id = v_menu_id and status = 'published'
  order by version desc
  limit 1;

  select coalesce(max(version), 0) + 1 into v_next_version
  from public.menu_versions where menu_id = v_menu_id;

  insert into public.menu_versions (menu_id, version, status, created_by)
  values (v_menu_id, v_next_version, 'draft', auth.uid())
  returning id into v_new_id;

  if v_published.id is not null then
    create temp table _catmap on commit drop as
      select c.id as old_id, gen_random_uuid() as new_id, c.name, c.position
      from public.categories c
      where c.menu_version_id = v_published.id;

    insert into public.categories (id, menu_version_id, name, position)
    select new_id, v_new_id, name, position from _catmap;

    insert into public.dishes
      (menu_version_id, category_id, name, description, price_minor, currency,
       dietary, allergens, badges, available, image_url, position, source, verified)
    select v_new_id, cm.new_id, d.name, d.description, d.price_minor, d.currency,
           d.dietary, d.allergens, d.badges, d.available, d.image_url, d.position,
           d.source, d.verified
    from public.dishes d
    left join _catmap cm on cm.old_id = d.category_id
    where d.menu_version_id = v_published.id;
  end if;

  return v_new_id;
end;
$$;

-- Archives the current published version and publishes the given draft.
-- Clearing stale_at here is how the owner "re-verifies" a flagged menu.
create or replace function public.publish_menu_version(p_menu_version_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_version public.menu_versions;
begin
  select * into v_version
  from public.menu_versions
  where id = p_menu_version_id
  for update;
  if not found then
    raise exception 'menu_version_not_found' using errcode = 'P0002';
  end if;

  if not public.is_menu_member(v_version.menu_id) then
    raise exception 'not_venue_member' using errcode = '42501';
  end if;

  if v_version.status <> 'draft' then
    raise exception 'not_a_draft' using errcode = 'P0001';
  end if;

  update public.menu_versions
     set status = 'archived'
   where menu_id = v_version.menu_id and status = 'published';

  update public.menu_versions
     set status = 'published', published_at = now(), stale_at = null
   where id = p_menu_version_id;

  return jsonb_build_object(
    'id', p_menu_version_id,
    'menu_id', v_version.menu_id,
    'version', v_version.version,
    'status', 'published'
  );
end;
$$;

-- ------------------------------------------------------------
-- Review queue, scan intake, dashboard stats
-- ------------------------------------------------------------
create or replace function public.resolve_report(
  p_report_id uuid,
  p_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports;
begin
  if p_status not in ('resolved', 'dismissed') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  select * into v_report
  from public.reports
  where id = p_report_id
  for update;
  if not found then
    raise exception 'report_not_found' using errcode = 'P0002';
  end if;

  if not public.is_venue_member(v_report.venue_id) then
    raise exception 'not_venue_member' using errcode = '42501';
  end if;

  update public.reports
     set status = p_status,
         resolution_note = nullif(trim(coalesce(p_note, '')), ''),
         resolved_at = now()
   where id = p_report_id;

  return jsonb_build_object('id', p_report_id, 'status', p_status);
end;
$$;

-- Placeholder intake: the scan pipeline itself lands in Phase 5.
create or replace function public.request_owner_scan(
  p_venue_id uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_venue_member(p_venue_id) then
    raise exception 'not_venue_member' using errcode = '42501';
  end if;

  insert into public.scan_jobs (venue_id, requested_by, kind, status, review_note)
  values (p_venue_id, auth.uid(), 'owner_menu', 'queued',
          nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.owner_venue_stats(p_venue_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_menu_id uuid;
  v_published uuid;
  v_draft uuid;
begin
  if not public.is_venue_member(p_venue_id) then
    raise exception 'not_venue_member' using errcode = '42501';
  end if;

  select id into v_menu_id from public.menus where venue_id = p_venue_id;
  select id into v_published from public.menu_versions
    where menu_id = v_menu_id and status = 'published' limit 1;
  select id into v_draft from public.menu_versions
    where menu_id = v_menu_id and status = 'draft' order by version desc limit 1;

  return jsonb_build_object(
    'venue_id', p_venue_id,
    'published_version_id', v_published,
    'draft_version_id', v_draft,
    'published_dishes', coalesce(
      (select count(*) from public.dishes where menu_version_id = v_published), 0),
    'draft_dishes', coalesce(
      (select count(*) from public.dishes where menu_version_id = v_draft), 0),
    'open_reports', coalesce(
      (select count(*) from public.reports
        where venue_id = p_venue_id and status = 'open'), 0),
    'open_tables', coalesce(
      (select count(*) from public.table_sessions
        where venue_id = p_venue_id and status = 'open'), 0),
    'pending_scans', coalesce(
      (select count(*) from public.scan_jobs
        where venue_id = p_venue_id and status in ('queued', 'processing', 'needs_review')), 0),
    'stale', coalesce(
      (select stale_at is not null from public.menu_versions where id = v_published), false),
    'verification', coalesce(
      (select jsonb_build_object(
          'accurate', accurate_count,
          'changed', changed_count,
          'freshness', freshness)
       from public.menu_version_verification_counts
       where menu_version_id = v_published),
      jsonb_build_object('accurate', 0, 'changed', 0, 'freshness', 'unverified'))
  );
end;
$$;

-- ------------------------------------------------------------
-- RLS for owner writes + member visibility of drafts
-- ------------------------------------------------------------
create policy venues_update_member on public.venues
  for update to authenticated
  using (public.is_venue_member(id))
  with check (public.is_venue_member(id));

create policy menus_insert_member on public.menus
  for insert to authenticated with check (public.is_venue_member(venue_id));
create policy menus_update_member on public.menus
  for update to authenticated
  using (public.is_venue_member(venue_id))
  with check (public.is_venue_member(venue_id));

create policy menu_versions_insert_member on public.menu_versions
  for insert to authenticated with check (public.is_menu_member(menu_id));
create policy menu_versions_update_member on public.menu_versions
  for update to authenticated
  using (public.is_menu_member(menu_id))
  with check (public.is_menu_member(menu_id));
create policy menu_versions_delete_member on public.menu_versions
  for delete to authenticated
  using (public.is_menu_member(menu_id) and status <> 'published');

-- members need to read drafts of their own venue
create policy categories_select_member on public.categories
  for select to authenticated using (public.is_menu_version_member(menu_version_id));
create policy dishes_select_member on public.dishes
  for select to authenticated using (public.is_menu_version_member(menu_version_id));

create policy categories_insert_member on public.categories
  for insert to authenticated with check (public.is_menu_version_member(menu_version_id));
create policy categories_update_member on public.categories
  for update to authenticated
  using (public.is_menu_version_member(menu_version_id))
  with check (public.is_menu_version_member(menu_version_id));
create policy categories_delete_member on public.categories
  for delete to authenticated using (public.is_menu_version_member(menu_version_id));

create policy dishes_insert_member on public.dishes
  for insert to authenticated with check (public.is_menu_version_member(menu_version_id));
create policy dishes_update_member on public.dishes
  for update to authenticated
  using (public.is_menu_version_member(menu_version_id))
  with check (public.is_menu_version_member(menu_version_id));
create policy dishes_delete_member on public.dishes
  for delete to authenticated using (public.is_menu_version_member(menu_version_id));

-- ------------------------------------------------------------
-- Grants
-- ------------------------------------------------------------
grant insert, update, delete on public.venues, public.menus, public.menu_versions,
  public.categories, public.dishes to authenticated;

revoke all on function public.is_menu_member(uuid) from public;
revoke all on function public.is_menu_version_member(uuid) from public;
revoke all on function public.ensure_menu_draft(uuid) from public;
revoke all on function public.publish_menu_version(uuid) from public;
revoke all on function public.resolve_report(uuid, text, text) from public;
revoke all on function public.request_owner_scan(uuid, text) from public;
revoke all on function public.owner_venue_stats(uuid) from public;

grant execute on function public.is_menu_member(uuid) to authenticated;
grant execute on function public.is_menu_version_member(uuid) to authenticated;
grant execute on function public.ensure_menu_draft(uuid) to authenticated;
grant execute on function public.publish_menu_version(uuid) to authenticated;
grant execute on function public.resolve_report(uuid, text, text) to authenticated;
grant execute on function public.request_owner_scan(uuid, text) to authenticated;
grant execute on function public.owner_venue_stats(uuid) to authenticated;



