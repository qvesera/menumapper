-- ============================================================
-- DishLog v1 — schema (Phase 0/1)
-- Money = integer minor units (paise). RLS enabled on every table.
-- ============================================================

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ------------------------------------------------------------
-- Identity
-- ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Diner',
  avatar_url text,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- One profile row per auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(coalesce(new.email, ''), '@', 1),
      'Diner'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------
-- Venues and menus
-- ------------------------------------------------------------
create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  area text not null default '',
  cuisine text not null default '',
  currency char(3) not null default 'INR',
  tax_rate_percent numeric(5, 2) not null default 5 check (tax_rate_percent between 0 and 100),
  service_charge_rate_percent numeric(5, 2) not null default 0
    check (service_charge_rate_percent between 0 and 100),
  status text not null default 'active' check (status in ('active', 'closed')),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'verified')),
  image_url text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger venues_updated_at before update on public.venues
  for each row execute function public.set_updated_at();

create table public.venue_members (
  venue_id uuid not null references public.venues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'manager' check (role in ('owner', 'manager')),
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  created_at timestamptz not null default now(),
  primary key (venue_id, user_id)
);

create table public.menus (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null unique references public.venues (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.menu_versions (
  id uuid primary key default gen_random_uuid(),
  menu_id uuid not null references public.menus (id) on delete cascade,
  version integer not null check (version > 0),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  -- set when community verification reports the menu as changed
  stale_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (menu_id, version)
);

create trigger menu_versions_updated_at before update on public.menu_versions
  for each row execute function public.set_updated_at();

-- at most one published version per menu
create unique index menu_versions_one_published
  on public.menu_versions (menu_id) where status = 'published';

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  menu_version_id uuid not null references public.menu_versions (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index categories_menu_version on public.categories (menu_version_id);

create table public.dishes (
  id uuid primary key default gen_random_uuid(),
  menu_version_id uuid not null references public.menu_versions (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  description text not null default '',
  price_minor bigint not null default 0 check (price_minor >= 0),
  currency char(3) not null default 'INR',
  dietary text not null default 'veg' check (dietary in ('veg', 'nonveg')),
  allergens text[] not null default '{}',
  badges text[] not null default '{}',
  available boolean not null default true,
  image_url text,
  position integer not null default 0,
  source text not null default 'venue' check (source in ('venue', 'scan', 'seed')),
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger dishes_updated_at before update on public.dishes
  for each row execute function public.set_updated_at();

create index dishes_menu_version on public.dishes (menu_version_id);
create index dishes_category on public.dishes (category_id);

-- ------------------------------------------------------------
-- Diner activity
-- ------------------------------------------------------------
create table public.user_dish_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  dish_id uuid not null references public.dishes (id) on delete cascade,
  rating smallint check (rating between 1 and 5),
  tags text[] not null default '{}',
  note text not null default '',
  tried_at timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual', 'table', 'import')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, dish_id)
);

create trigger user_dish_logs_updated_at before update on public.user_dish_logs
  for each row execute function public.set_updated_at();

create index user_dish_logs_user_venue on public.user_dish_logs (user_id, venue_id);
create index user_dish_logs_dish on public.user_dish_logs (dish_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  dish_id uuid references public.dishes (id) on delete set null,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  type text not null default 'other' check (type in ('price', 'discontinued', 'other')),
  note text not null default '',
  image_path text,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index reports_venue_status on public.reports (venue_id, status);
create index reports_reporter on public.reports (reporter_id);

create table public.menu_version_verifications (
  id uuid primary key default gen_random_uuid(),
  menu_version_id uuid not null references public.menu_versions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  vote text not null check (vote in ('accurate', 'changed')),
  created_at timestamptz not null default now(),
  unique (menu_version_id, user_id)
);
create index menu_version_verifications_version
  on public.menu_version_verifications (menu_version_id);

-- Reserved for v2 public dish photos (not exposed in v1).
create table public.dish_images (
  id uuid primary key default gen_random_uuid(),
  dish_id uuid not null references public.dishes (id) on delete cascade,
  uploader_id uuid not null references public.profiles (id) on delete cascade,
  path text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Shared table (Phase 3) and scan pipeline (Phase 5) tables.
-- Created now so the schema is stable; RLS on, no policies yet,
-- so only service_role can touch them until those phases land.
-- ------------------------------------------------------------
create table public.table_sessions (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  menu_version_id uuid references public.menu_versions (id) on delete set null,
  join_code text not null unique,
  host_member_id uuid,
  status text not null default 'open' check (status in ('open', 'closed', 'expired')),
  currency char(3) not null default 'INR',
  tax_rate_percent numeric(5, 2) not null default 5,
  service_charge_rate_percent numeric(5, 2) not null default 0,
  bill_snapshot jsonb,
  expires_at timestamptz not null default now() + interval '4 hours',
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create table public.table_members (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.table_sessions (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  device_id text,
  display_name text not null default 'Guest',
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index table_members_session on public.table_members (session_id);

create table public.table_items (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.table_sessions (id) on delete cascade,
  dish_id uuid references public.dishes (id) on delete set null,
  name_snapshot text not null,
  price_minor_snapshot bigint not null check (price_minor_snapshot >= 0),
  qty integer not null default 1 check (qty > 0),
  added_by_member_id uuid references public.table_members (id) on delete set null,
  split_with_member_ids uuid[] not null default '{}',
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index table_items_session on public.table_items (session_id);

create trigger table_items_updated_at before update on public.table_items
  for each row execute function public.set_updated_at();

create table public.scan_jobs (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid references public.venues (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'owner_menu' check (kind in ('owner_menu', 'diner_request')),
  image_paths text[] not null default '{}',
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'needs_review', 'approved', 'rejected', 'failed')),
  extracted jsonb,
  confidence numeric(4, 3),
  reviewer_id uuid references public.profiles (id) on delete set null,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger scan_jobs_updated_at before update on public.scan_jobs
  for each row execute function public.set_updated_at();

-- ============================================================
-- Community menu verification aggregate (Phase 2)
-- Vote rule: any signed-in diner with >= 1 log at the venue.
-- Freshness: >= 3 "accurate" votes -> fresh; >= 1 "changed" -> stale.
-- ============================================================
create or replace function public.menu_version_venue_id(p_menu_version_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select m.venue_id
  from public.menu_versions mv
  join public.menus m on m.id = mv.menu_id
  where mv.id = p_menu_version_id;
$$;

create or replace function public.is_venue_member(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.venue_members vm
    where vm.venue_id = p_venue_id
      and vm.user_id = auth.uid()
      and vm.status = 'active'
  );
$$;

create or replace function public.has_venue_log(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_dish_logs l
    where l.venue_id = p_venue_id
      and l.user_id = auth.uid()
  );
$$;

create view public.menu_version_verification_counts as
select
  mv.id as menu_version_id,
  (count(*) filter (where v.vote = 'accurate'))::int as accurate_count,
  (count(*) filter (where v.vote = 'changed'))::int as changed_count,
  case
    when (count(*) filter (where v.vote = 'changed')) >= 1 then 'stale'
    when (count(*) filter (where v.vote = 'accurate')) >= 3 then 'fresh'
    else 'unverified'
  end as freshness
from public.menu_versions mv
left join public.menu_version_verifications v on v.menu_version_id = mv.id
group by mv.id;

-- Flags stale_at on the menu version as soon as a "changed" vote lands.
-- Phase 6 adds the cron sweep for time-based decay.
create or replace function public.refresh_menu_version_staleness()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_menu_version_id uuid := coalesce(new.menu_version_id, old.menu_version_id);
  v_changed int;
begin
  select count(*) into v_changed
  from public.menu_version_verifications
  where menu_version_id = v_menu_version_id
    and vote = 'changed';

  update public.menu_versions
     set stale_at = case
       when v_changed >= 1 then coalesce(stale_at, now())
       else null
     end
   where id = v_menu_version_id;

  return null;
end;
$$;

create trigger menu_version_verifications_freshness
  after insert or update or delete on public.menu_version_verifications
  for each row execute function public.refresh_menu_version_staleness();

-- ============================================================
-- Row level security
-- ============================================================
alter table public.profiles enable row level security;
alter table public.venues enable row level security;
alter table public.venue_members enable row level security;
alter table public.menus enable row level security;
alter table public.menu_versions enable row level security;
alter table public.categories enable row level security;
alter table public.dishes enable row level security;
alter table public.user_dish_logs enable row level security;
alter table public.reports enable row level security;
alter table public.menu_version_verifications enable row level security;
alter table public.dish_images enable row level security;
alter table public.table_sessions enable row level security;
alter table public.table_members enable row level security;
alter table public.table_items enable row level security;
alter table public.scan_jobs enable row level security;

-- profiles: own row only (no public profiles in v1)
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- venues / menus: public read for discovery
create policy venues_select_all on public.venues
  for select to anon, authenticated using (true);
create policy menus_select_all on public.menus
  for select to anon, authenticated using (true);

-- published menu versions are public; drafts visible to venue members
create policy menu_versions_select_published on public.menu_versions
  for select to anon, authenticated using (status = 'published');
create policy menu_versions_select_member on public.menu_versions
  for select to authenticated using (
    public.is_venue_member(
      (select m.venue_id from public.menus m where m.id = menu_versions.menu_id)
    )
  );

-- categories and dishes: readable when their menu version is readable
create policy categories_select_readable on public.categories
  for select to anon, authenticated using (
    exists (
      select 1 from public.menu_versions mv
      where mv.id = categories.menu_version_id and mv.status = 'published'
    )
  );
create policy dishes_select_readable on public.dishes
  for select to anon, authenticated using (
    exists (
      select 1 from public.menu_versions mv
      where mv.id = dishes.menu_version_id and mv.status = 'published'
    )
  );

-- membership: a user sees only their own memberships
create policy venue_members_select_own on public.venue_members
  for select to authenticated using (user_id = auth.uid());

-- diner logs: strictly owner-only
create policy user_dish_logs_select_own on public.user_dish_logs
  for select to authenticated using (user_id = auth.uid());
create policy user_dish_logs_insert_own on public.user_dish_logs
  for insert to authenticated with check (user_id = auth.uid());
create policy user_dish_logs_update_own on public.user_dish_logs
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy user_dish_logs_delete_own on public.user_dish_logs
  for delete to authenticated using (user_id = auth.uid());

-- reports: reporter inserts/reads own; venue members read + resolve
create policy reports_insert_own on public.reports
  for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_select_own on public.reports
  for select to authenticated using (reporter_id = auth.uid());
create policy reports_select_venue_member on public.reports
  for select to authenticated using (public.is_venue_member(venue_id));
create policy reports_update_venue_member on public.reports
  for update to authenticated
  using (public.is_venue_member(venue_id)) with check (public.is_venue_member(venue_id));

-- community verification: own vote only, and only with a prior log at the venue
create policy verifications_select_own on public.menu_version_verifications
  for select to authenticated using (user_id = auth.uid());
create policy verifications_insert_own on public.menu_version_verifications
  for insert to authenticated with check (
    user_id = auth.uid()
    and public.has_venue_log(public.menu_version_venue_id(menu_version_id))
  );
create policy verifications_update_own on public.menu_version_verifications
  for update to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid()
    and public.has_venue_log(public.menu_version_venue_id(menu_version_id))
  );
create policy verifications_delete_own on public.menu_version_verifications
  for delete to authenticated using (user_id = auth.uid());

-- dish images: reserved, uploader-only access (nothing public in v1)
create policy dish_images_select_own on public.dish_images
  for select to authenticated using (uploader_id = auth.uid());
create policy dish_images_insert_own on public.dish_images
  for insert to authenticated with check (uploader_id = auth.uid());

-- ============================================================
-- Grants
-- ============================================================
grant select on public.venues, public.menus, public.menu_versions,
  public.categories, public.dishes,
  public.menu_version_verification_counts to anon, authenticated;
grant select, insert, update, delete on public.profiles,
  public.user_dish_logs, public.reports,
  public.menu_version_verifications to authenticated;
grant select, insert on public.dish_images to authenticated;
grant select on public.venue_members to authenticated;

grant execute on function public.is_venue_member(uuid) to authenticated;
grant execute on function public.has_venue_log(uuid) to authenticated;
grant execute on function public.menu_version_venue_id(uuid) to authenticated, anon;

-- table/scan tables stay closed until their phases land
revoke all on public.table_sessions, public.table_members, public.table_items,
  public.scan_jobs from anon, authenticated;




