-- ============================================================
-- Social layer + stable dish identity (Phase 6 work pulled forward)
-- A. venue_dishes = stable "dish at a venue" (menu snapshots + community
--    proposals + diner logs all point at it)
-- B. profiles: handle, bio, city, follow approval, default visibility
-- C. follows / blocks / log_likes / profile_favourites / content_reports
-- D. log visibility + liked, views/functions, social RPCs
-- ============================================================

-- ------------------------------------------------------------
-- A. Stable dish identity
-- ------------------------------------------------------------
create table public.venue_dishes (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  name text not null check (length(trim(name)) > 0 and length(name) <= 120),
  name_norm text generated always as (lower(btrim(name))) stored,
  description text not null default '',
  dietary text not null default 'veg' check (dietary in ('veg', 'nonveg')),
  category_slug text references public.dish_categories (slug),
  source text not null default 'menu' check (source in ('menu', 'community')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (venue_id, name_norm)
);
create index venue_dishes_venue on public.venue_dishes (venue_id);

alter table public.venue_dishes enable row level security;
create policy venue_dishes_read on public.venue_dishes
  for select to anon, authenticated using (true);
grant select on public.venue_dishes to anon, authenticated;

create or replace function public.ensure_venue_dish(
  p_venue_id uuid,
  p_name text,
  p_description text default '',
  p_dietary text default 'veg',
  p_category text default null,
  p_source text default 'menu'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_norm text := lower(btrim(coalesce(p_name, '')));
  v_cat text := nullif(trim(coalesce(p_category, '')), '');
begin
  select id into v_id
  from public.venue_dishes
  where venue_id = p_venue_id and name_norm = v_norm;
  if v_id is not null then
    return v_id;
  end if;

  insert into public.venue_dishes
    (venue_id, name, description, dietary, category_slug, source, created_by)
  values
    (p_venue_id, btrim(p_name), coalesce(p_description, ''),
     case when p_dietary = 'nonveg' then 'nonveg' else 'veg' end,
     (select slug from public.dish_categories where slug = v_cat),
     case when p_source = 'community' then 'community' else 'menu' end,
     auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.ensure_venue_dish(uuid, text, text, text, text, text) from public;

alter table public.dishes
  add column venue_dish_id uuid references public.venue_dishes (id) on delete set null;
alter table public.dish_proposals
  add column venue_dish_id uuid references public.venue_dishes (id) on delete set null;
alter table public.user_dish_logs
  add column venue_dish_id uuid references public.venue_dishes (id) on delete cascade,
  add column visibility text not null default 'private'
    check (visibility in ('private', 'followers', 'public')),
  add column liked boolean not null default false;

-- backfill identities from every menu version's dishes
insert into public.venue_dishes (venue_id, name, description, dietary, category_slug, source)
select distinct on (v.id, lower(btrim(d.name)))
       v.id, btrim(d.name), d.description, d.dietary, d.category_slug, 'menu'
from public.dishes d
join public.menu_versions mv on mv.id = d.menu_version_id
join public.menus m on m.id = mv.menu_id
join public.venues v on v.id = m.venue_id
order by v.id, lower(btrim(d.name)), mv.version desc
on conflict (venue_id, name_norm) do nothing;

update public.dishes d
   set venue_dish_id = vd.id
  from public.menu_versions mv
  join public.menus m on m.id = mv.menu_id
  join public.venue_dishes vd on vd.venue_id = m.venue_id
 where mv.id = d.menu_version_id
   and vd.name_norm = lower(btrim(d.name))
   and d.venue_dish_id is null;

update public.dish_proposals p
   set venue_dish_id = vd.id
  from public.venue_dishes vd
 where vd.venue_id = p.venue_id
   and vd.name_norm = lower(btrim(p.name))
   and p.venue_dish_id is null;

update public.user_dish_logs l
   set venue_dish_id = d.venue_dish_id
  from public.dishes d
 where d.id = l.dish_id
   and l.venue_dish_id is null;

-- drop duplicate logs that collapse onto the same stable dish, then switch keys
delete from public.user_dish_logs a
 using public.user_dish_logs b
 where a.user_id = b.user_id
   and a.venue_dish_id = b.venue_dish_id
   and (a.tried_at, a.id) < (b.tried_at, b.id);

delete from public.user_dish_logs where venue_dish_id is null;

alter table public.user_dish_logs alter column venue_dish_id set not null;
alter table public.user_dish_logs
  drop constraint if exists user_dish_logs_user_id_dish_id_key;
alter table public.user_dish_logs
  add constraint user_dish_logs_user_id_venue_dish_id_key unique (user_id, venue_dish_id);
create index user_dish_logs_venue_dish on public.user_dish_logs (venue_dish_id);

-- menu dish inserts resolve their stable identity automatically
create or replace function public.dishes_set_venue_dish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_venue uuid;
  v_cat text;
begin
  if new.venue_dish_id is not null then
    return new;
  end if;
  select m.venue_id into v_venue
  from public.menu_versions mv
  join public.menus m on m.id = mv.menu_id
  where mv.id = new.menu_version_id;
  if v_venue is null then
    return new;
  end if;
  select category_slug into v_cat from public.categories where id = new.category_id;
  new.venue_dish_id := public.ensure_venue_dish(
    v_venue, new.name, new.description, new.dietary, v_cat,
    case when new.source = 'scan' then 'community' else 'menu' end
  );
  return new;
end;
$$;
revoke all on function public.dishes_set_venue_dish() from public;

drop trigger if exists dishes_set_venue_dish on public.dishes;
create trigger dishes_set_venue_dish before insert on public.dishes
  for each row execute function public.dishes_set_venue_dish();

-- draft clone keeps the stable identity (and category slug)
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
  v_next int;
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
  order by version desc limit 1;
  if v_draft_id is not null then
    return v_draft_id;
  end if;

  select * into v_published
  from public.menu_versions
  where menu_id = v_menu_id and status = 'published'
  order by version desc limit 1;

  select coalesce(max(version), 0) + 1 into v_next
  from public.menu_versions where menu_id = v_menu_id;

  insert into public.menu_versions (menu_id, version, status, created_by)
  values (v_menu_id, v_next, 'draft', auth.uid())
  returning id into v_new_id;

  if v_published.id is not null then
    create temp table _catmap on commit drop as
      select c.id as old_id, gen_random_uuid() as new_id, c.name, c.position, c.category_slug
      from public.categories c
      where c.menu_version_id = v_published.id;

    insert into public.categories (id, menu_version_id, name, position, category_slug)
    select new_id, v_new_id, name, position, category_slug from _catmap;

    insert into public.dishes
      (menu_version_id, category_id, name, description, price_minor, currency,
       dietary, allergens, badges, available, image_url, position, source, verified,
       category_slug, venue_dish_id)
    select v_new_id, cm.new_id, d.name, d.description, d.price_minor, d.currency,
           d.dietary, d.allergens, d.badges, d.available, d.image_url, d.position,
           d.source, d.verified, d.category_slug, d.venue_dish_id
    from public.dishes d
    left join _catmap cm on cm.old_id = d.category_id
    where d.menu_version_id = v_published.id;
  end if;

  return v_new_id;
end;
$$;
revoke all on function public.ensure_menu_draft(uuid) from public;
grant execute on function public.ensure_menu_draft(uuid) to authenticated;

-- community proposals resolve their stable identity on insert
create or replace function public.dish_proposals_set_venue_dish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.venue_dish_id is null then
    new.venue_dish_id := public.ensure_venue_dish(
      new.venue_id, new.name, new.description, new.dietary, new.category_slug, 'community'
    );
  end if;
  return new;
end;
$$;
revoke all on function public.dish_proposals_set_venue_dish() from public;

drop trigger if exists dish_proposals_set_venue_dish on public.dish_proposals;
create trigger dish_proposals_set_venue_dish
  before insert on public.dish_proposals
  for each row execute function public.dish_proposals_set_venue_dish();

-- table check-off writes logs against the stable dish identity
create or replace function public.table_check_off(
  p_join_code text,
  p_device_id text
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.table_sessions;
  m public.table_members;
  v_count int;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;

  s := public.table_session_by_code(p_join_code);

  select * into m
  from public.table_members
  where session_id = s.id and device_id = p_device_id;
  if not found then
    select * into m
    from public.table_members
    where session_id = s.id and user_id = auth.uid();
  end if;
  if not found then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;

  with ins as (
    insert into public.user_dish_logs (user_id, venue_id, dish_id, venue_dish_id, source)
    select auth.uid(), s.venue_id, i.dish_id, d.venue_dish_id, 'table'
    from public.table_items i
    join public.dishes d on d.id = i.dish_id
    where i.session_id = s.id
      and i.dish_id is not null
      and d.venue_dish_id is not null
      and (i.added_by_member_id = m.id or m.id = any(i.split_with_member_ids))
    on conflict (user_id, venue_dish_id) do nothing
    returning 1
  )
  select count(*)::int into v_count from ins;

  update public.table_members
     set last_seen_at = now(), user_id = auth.uid()
   where id = m.id;

  return v_count;
end;
$$;
revoke all on function public.table_check_off(text, text) from public;
grant execute on function public.table_check_off(text, text) to authenticated;

-- ------------------------------------------------------------
-- B. Profiles: handle / bio / city / follow approval / default visibility
-- ------------------------------------------------------------
alter table public.profiles
  add column if not exists handle text,
  add column if not exists bio text not null default '',
  add column if not exists city text not null default '',
  add column if not exists require_follow_approval boolean not null default false,
  add column if not exists default_log_visibility text not null default 'private'
    check (default_log_visibility in ('private', 'followers', 'public'));

update public.profiles
   set handle = 'u' || left(replace(id::text, '-', ''), 10)
 where handle is null;

alter table public.profiles alter column handle set not null;
alter table public.profiles
  add constraint profiles_handle_format check (handle ~ '^[a-z0-9_]{3,20}$');
alter table public.profiles add constraint profiles_handle_key unique (handle);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, handle)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(coalesce(new.email, ''), '@', 1),
      'Diner'
    ),
    'u' || left(replace(new.id::text, '-', ''), 10)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop policy if exists profiles_select_public on public.profiles;
create policy profiles_select_public on public.profiles
  for select to authenticated using (is_public = true);

-- ------------------------------------------------------------
-- C. Social graph tables
-- ------------------------------------------------------------
create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'accepted' check (status in ('accepted', 'pending')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee on public.follows (followee_id, status);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.log_likes (
  log_id uuid not null references public.user_dish_logs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (log_id, user_id)
);

create table public.profile_favourites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  venue_dish_id uuid not null references public.venue_dishes (id) on delete cascade,
  position smallint not null check (position between 1 and 4),
  created_at timestamptz not null default now(),
  primary key (user_id, venue_dish_id),
  unique (user_id, position)
);

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  log_id uuid references public.user_dish_logs (id) on delete cascade,
  reported_user_id uuid references public.profiles (id) on delete cascade,
  reason text not null default 'other' check (reason in ('spam', 'abuse', 'privacy', 'other')),
  note text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- ------------------------------------------------------------
-- D. Visibility helpers, RLS, views
-- ------------------------------------------------------------
create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = p_a and blocked_id = p_b)
       or (blocker_id = p_b and blocked_id = p_a)
  );
$$;

create or replace function public.is_accepted_follower(p_follower uuid, p_followee uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.follows
    where follower_id = p_follower and followee_id = p_followee and status = 'accepted'
  );
$$;

create or replace function public.can_view_log(p_author uuid, p_visibility text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then false
    when auth.uid() = p_author then true
    when public.is_blocked_pair(auth.uid(), p_author) then false
    when p_visibility = 'public' then true
    when p_visibility = 'followers' then public.is_accepted_follower(auth.uid(), p_author)
    else false
  end;
$$;

revoke all on function public.is_blocked_pair(uuid, uuid) from public;
revoke all on function public.is_accepted_follower(uuid, uuid) from public;
revoke all on function public.can_view_log(uuid, text) from public;
grant execute on function public.is_blocked_pair(uuid, uuid) to authenticated;
grant execute on function public.is_accepted_follower(uuid, uuid) to authenticated;
grant execute on function public.can_view_log(uuid, text) to authenticated;

drop policy if exists user_dish_logs_select_own on public.user_dish_logs;
drop policy if exists user_dish_logs_select_visible on public.user_dish_logs;
create policy user_dish_logs_select_visible on public.user_dish_logs
  for select to authenticated
  using (public.can_view_log(user_id, visibility));

alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.log_likes enable row level security;
alter table public.profile_favourites enable row level security;
alter table public.content_reports enable row level security;

create policy follows_select_involved on public.follows
  for select to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());
create policy blocks_select_own on public.blocks
  for select to authenticated using (blocker_id = auth.uid());
create policy log_likes_select_visible on public.log_likes
  for select to authenticated
  using (exists (
    select 1 from public.user_dish_logs l
    where l.id = log_likes.log_id and public.can_view_log(l.user_id, l.visibility)
  ));
create policy profile_favourites_select_visible on public.profile_favourites
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = profile_favourites.user_id
        and p.is_public
        and not public.is_blocked_pair(auth.uid(), p.id)
    )
  );
create policy content_reports_insert_own on public.content_reports
  for insert to authenticated with check (reporter_id = auth.uid());
create policy content_reports_select_own on public.content_reports
  for select to authenticated using (reporter_id = auth.uid());

grant select on public.follows, public.blocks, public.log_likes, public.profile_favourites,
  public.content_reports to authenticated;
grant insert on public.content_reports to authenticated;

-- Aggregates run with the caller's RLS: you only average/count what you can see.
create view public.venue_dish_ratings with (security_invoker = true) as
select l.venue_dish_id,
       round(avg(l.rating)::numeric, 2) as avg_rating,
       count(*)::int as ratings
from public.user_dish_logs l
where l.rating is not null
group by l.venue_dish_id;
grant select on public.venue_dish_ratings to authenticated;

create view public.log_like_counts with (security_invoker = true) as
select log_id, count(*)::int as likes from public.log_likes group by log_id;
grant select on public.log_like_counts to authenticated;

-- ------------------------------------------------------------
-- E. Social RPCs
-- ------------------------------------------------------------
create or replace function public.follow_user(p_handle text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.profiles;
  v_recent int;
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  select * into v_target from public.profiles where handle = lower(trim(coalesce(p_handle, '')));
  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;
  if v_target.id = auth.uid() then
    raise exception 'cannot_follow_self' using errcode = 'P0001';
  end if;
  if public.is_blocked_pair(auth.uid(), v_target.id) then
    raise exception 'blocked' using errcode = 'P0001';
  end if;

  select count(*) into v_recent
  from public.follows
  where follower_id = auth.uid() and created_at > now() - interval '1 hour';
  if v_recent >= 50 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  v_status := case
    when v_target.is_public and not v_target.require_follow_approval then 'accepted'
    else 'pending'
  end;

  insert into public.follows (follower_id, followee_id, status)
  values (auth.uid(), v_target.id, v_status)
  on conflict (follower_id, followee_id) do update set status = excluded.status;

  return v_status;
end;
$$;

create or replace function public.unfollow_user(p_handle text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target uuid;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  select id into v_target from public.profiles where handle = lower(trim(coalesce(p_handle, '')));
  if v_target is null then
    return false;
  end if;
  delete from public.follows where follower_id = auth.uid() and followee_id = v_target;
  return true;
end;
$$;

create or replace function public.respond_follow_request(p_follower uuid, p_accept boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.follows
    where follower_id = p_follower and followee_id = auth.uid() and status = 'pending'
  ) then
    raise exception 'request_not_found' using errcode = 'P0002';
  end if;
  if p_accept then
    update public.follows set status = 'accepted'
     where follower_id = p_follower and followee_id = auth.uid();
  else
    delete from public.follows
     where follower_id = p_follower and followee_id = auth.uid();
  end if;
  return true;
end;
$$;

create or replace function public.block_user(p_handle text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target uuid;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  select id into v_target from public.profiles where handle = lower(trim(coalesce(p_handle, '')));
  if v_target is null then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;
  if v_target = auth.uid() then
    raise exception 'cannot_block_self' using errcode = 'P0001';
  end if;
  insert into public.blocks (blocker_id, blocked_id)
  values (auth.uid(), v_target)
  on conflict do nothing;
  delete from public.follows
   where (follower_id = auth.uid() and followee_id = v_target)
      or (follower_id = v_target and followee_id = auth.uid());
  return true;
end;
$$;

create or replace function public.unblock_user(p_handle text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target uuid;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  select id into v_target from public.profiles where handle = lower(trim(coalesce(p_handle, '')));
  if v_target is null then
    return false;
  end if;
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = v_target;
  return true;
end;
$$;

create or replace function public.like_log(p_log_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_log public.user_dish_logs;
  v_recent int;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  select * into v_log from public.user_dish_logs where id = p_log_id;
  if not found then
    raise exception 'log_not_found' using errcode = 'P0002';
  end if;
  if not public.can_view_log(v_log.user_id, v_log.visibility) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select count(*) into v_recent
  from public.log_likes
  where user_id = auth.uid() and created_at > now() - interval '1 hour';
  if v_recent >= 200 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.log_likes (log_id, user_id)
  values (p_log_id, auth.uid())
  on conflict do nothing;
  return true;
end;
$$;

create or replace function public.unlike_log(p_log_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  delete from public.log_likes where log_id = p_log_id and user_id = auth.uid();
  return true;
end;
$$;

create or replace function public.set_favourites(p_venue_dish_ids uuid[])
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_pos int := 0;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  delete from public.profile_favourites where user_id = auth.uid();
  if p_venue_dish_ids is not null then
    for v_id in select distinct x from unnest(p_venue_dish_ids) x loop
      exit when v_pos >= 4;
      if exists (select 1 from public.venue_dishes where id = v_id) then
        v_pos := v_pos + 1;
        insert into public.profile_favourites (user_id, venue_dish_id, position)
        values (auth.uid(), v_id, v_pos)
        on conflict do nothing;
      end if;
    end loop;
  end if;
  return v_pos;
end;
$$;

create or replace function public.report_content(
  p_log_id uuid default null,
  p_user_id uuid default null,
  p_reason text default 'other',
  p_note text default ''
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  if p_log_id is null and p_user_id is null then
    raise exception 'target_required' using errcode = '22023';
  end if;
  if p_reason not in ('spam', 'abuse', 'privacy', 'other') then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;
  insert into public.content_reports (reporter_id, log_id, reported_user_id, reason, note)
  values (auth.uid(), p_log_id, p_user_id, p_reason, left(coalesce(p_note, ''), 300));
  return true;
end;
$$;

create or replace function public.get_profile(p_handle text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.profiles;
  v_allowed boolean;
  v_follow text;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  select * into v_p from public.profiles where handle = lower(trim(coalesce(p_handle, '')));
  if not found then
    return null;
  end if;

  v_allowed := v_p.id = auth.uid()
    or v_p.is_public
    or public.is_accepted_follower(auth.uid(), v_p.id);
  if v_p.id <> auth.uid() and public.is_blocked_pair(auth.uid(), v_p.id) then
    v_allowed := false;
  end if;

  if not v_allowed then
    return jsonb_build_object(
      'hidden', true,
      'handle', v_p.handle,
      'follow_pending', exists (
        select 1 from public.follows
        where follower_id = auth.uid() and followee_id = v_p.id and status = 'pending'
      )
    );
  end if;

  select status into v_follow
  from public.follows where follower_id = auth.uid() and followee_id = v_p.id;

  return jsonb_build_object(
    'hidden', false,
    'profile', jsonb_build_object(
      'id', v_p.id,
      'handle', v_p.handle,
      'display_name', v_p.display_name,
      'bio', v_p.bio,
      'city', v_p.city,
      'avatar_url', v_p.avatar_url,
      'is_public', v_p.is_public,
      'require_follow_approval', v_p.require_follow_approval,
      'created_at', v_p.created_at
    ),
    'stats', jsonb_build_object(
      'dishes', (select count(*) from public.user_dish_logs where user_id = v_p.id),
      'venues', (select count(distinct venue_id) from public.user_dish_logs where user_id = v_p.id),
      'reviews', (select count(*) from public.user_dish_logs where user_id = v_p.id and length(btrim(note)) > 0),
      'avg_rating', (select round(avg(rating)::numeric, 2) from public.user_dish_logs where user_id = v_p.id and rating is not null),
      'followers', (select count(*) from public.follows where followee_id = v_p.id and status = 'accepted'),
      'following', (select count(*) from public.follows where follower_id = v_p.id and status = 'accepted')
    ),
    'viewer', jsonb_build_object(
      'is_self', v_p.id = auth.uid(),
      'follow', v_follow,
      'blocked', exists (
        select 1 from public.blocks where blocker_id = auth.uid() and blocked_id = v_p.id
      ),
      'pending_requests', case when v_p.id = auth.uid() then (
        select count(*) from public.follows where followee_id = v_p.id and status = 'pending'
      ) else 0 end
    )
  );
end;
$$;

create or replace function public.list_connections(p_handle text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.profiles;
  v_allowed boolean;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  select * into v_p from public.profiles where handle = lower(trim(coalesce(p_handle, '')));
  if not found then
    return null;
  end if;
  v_allowed := v_p.id = auth.uid()
    or v_p.is_public
    or public.is_accepted_follower(auth.uid(), v_p.id);
  if v_p.id <> auth.uid() and public.is_blocked_pair(auth.uid(), v_p.id) then
    v_allowed := false;
  end if;
  if not v_allowed then
    return null;
  end if;

  return jsonb_build_object(
    'followers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'handle', p.handle, 'display_name', p.display_name, 'is_public', p.is_public
      ) order by f.created_at desc)
      from public.follows f
      join public.profiles p on p.id = f.follower_id
      where f.followee_id = v_p.id and f.status = 'accepted'
    ), '[]'::jsonb),
    'following', coalesce((
      select jsonb_agg(jsonb_build_object(
        'handle', p.handle, 'display_name', p.display_name, 'is_public', p.is_public
      ) order by f.created_at desc)
      from public.follows f
      join public.profiles p on p.id = f.followee_id
      where f.follower_id = v_p.id and f.status = 'accepted'
    ), '[]'::jsonb),
    'requests', case when v_p.id = auth.uid() then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'handle', p.handle, 'display_name', p.display_name
      ) order by f.created_at desc)
      from public.follows f
      join public.profiles p on p.id = f.follower_id
      where f.followee_id = v_p.id and f.status = 'pending'
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

create or replace function public.list_blocks()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'handle', p.handle, 'display_name', p.display_name
    ) order by b.created_at desc)
    from public.blocks b
    join public.profiles p on p.id = b.blocked_id
    where b.blocker_id = auth.uid()
  ), '[]'::jsonb);
end;
$$;

-- ------------------------------------------------------------
-- F. Grants for the social RPCs
-- ------------------------------------------------------------
revoke all on function public.follow_user(text) from public;
revoke all on function public.unfollow_user(text) from public;
revoke all on function public.respond_follow_request(uuid, boolean) from public;
revoke all on function public.block_user(text) from public;
revoke all on function public.unblock_user(text) from public;
revoke all on function public.like_log(uuid) from public;
revoke all on function public.unlike_log(uuid) from public;
revoke all on function public.set_favourites(uuid[]) from public;
revoke all on function public.report_content(uuid, uuid, text, text) from public;
revoke all on function public.get_profile(text) from public;
revoke all on function public.list_connections(text) from public;
revoke all on function public.list_blocks() from public;

grant execute on function public.follow_user(text) to authenticated;
grant execute on function public.unfollow_user(text) to authenticated;
grant execute on function public.respond_follow_request(uuid, boolean) to authenticated;
grant execute on function public.block_user(text) to authenticated;
grant execute on function public.unblock_user(text) to authenticated;
grant execute on function public.like_log(uuid) to authenticated;
grant execute on function public.unlike_log(uuid) to authenticated;
grant execute on function public.set_favourites(uuid[]) to authenticated;
grant execute on function public.report_content(uuid, uuid, text, text) to authenticated;
grant execute on function public.get_profile(text) to authenticated;
grant execute on function public.list_connections(text) to authenticated;
grant execute on function public.list_blocks() to authenticated;








