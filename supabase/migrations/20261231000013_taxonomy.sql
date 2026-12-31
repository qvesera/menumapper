-- ============================================================
-- Taxonomy — curated categories for places and food items
-- Lookup tables (public read, curated via SQL), FK columns, backfill.
-- ============================================================

create table if not exists public.venue_kinds (
  slug text primary key check (slug ~ '^[a-z0-9_]+$'),
  label text not null,
  position int not null default 100,
  active boolean not null default true
);

create table if not exists public.cuisines (
  slug text primary key check (slug ~ '^[a-z0-9_]+$'),
  label text not null,
  position int not null default 100,
  active boolean not null default true
);

create table if not exists public.dish_categories (
  slug text primary key check (slug ~ '^[a-z0-9_]+$'),
  label text not null,
  position int not null default 100,
  active boolean not null default true
);

insert into public.venue_kinds (slug, label, position) values
  ('restaurant', 'Restaurant', 1),
  ('cafe', 'Café', 2),
  ('bakery', 'Bakery', 3),
  ('dessert_shop', 'Dessert shop', 4),
  ('bar', 'Bar', 5),
  ('pub', 'Pub', 6),
  ('street_food', 'Street food', 7),
  ('food_truck', 'Food truck', 8),
  ('cloud_kitchen', 'Cloud kitchen', 9),
  ('canteen', 'Canteen', 10),
  ('food_court', 'Food court', 11),
  ('other', 'Other', 99)
on conflict (slug) do nothing;

insert into public.cuisines (slug, label, position) values
  ('north_indian', 'North Indian', 1),
  ('south_indian', 'South Indian', 2),
  ('indian', 'Indian', 3),
  ('chinese', 'Chinese', 4),
  ('italian', 'Italian', 5),
  ('continental', 'Continental', 6),
  ('pan_asian', 'Pan-Asian', 7),
  ('middle_eastern', 'Middle Eastern', 8),
  ('mexican', 'Mexican', 9),
  ('american', 'American', 10),
  ('desserts_bakes', 'Desserts & bakes', 11),
  ('beverages', 'Beverages', 12),
  ('other', 'Other', 99)
on conflict (slug) do nothing;

insert into public.dish_categories (slug, label, position) values
  ('starters', 'Starters', 1),
  ('soups', 'Soups', 2),
  ('salads', 'Salads', 3),
  ('mains', 'Main course', 4),
  ('breads', 'Breads', 5),
  ('rice', 'Rice & biryani', 6),
  ('noodles', 'Noodles', 7),
  ('sides', 'Sides', 8),
  ('breakfast', 'Breakfast', 9),
  ('desserts', 'Desserts', 10),
  ('beverages', 'Beverages', 11),
  ('combos', 'Combos & thalis', 12),
  ('other', 'Other', 99)
on conflict (slug) do nothing;

-- venue columns (legacy `cuisine` text stays as a display fallback)
alter table public.venues
  add column if not exists kind_slug text not null default 'restaurant'
    references public.venue_kinds (slug),
  add column if not exists city text not null default '',
  add column if not exists price_band text
    check (price_band is null or price_band in ('budget', 'mid', 'premium')),
  add column if not exists dietary_profile text not null default 'unknown'
    check (dietary_profile in ('veg_only', 'veg_and_nonveg', 'nonveg_only', 'unknown'));

create table if not exists public.venue_cuisines (
  venue_id uuid not null references public.venues (id) on delete cascade,
  cuisine_slug text not null references public.cuisines (slug),
  primary key (venue_id, cuisine_slug)
);
create index if not exists venue_cuisines_cuisine on public.venue_cuisines (cuisine_slug);

-- dish taxonomy links
alter table public.categories
  add column if not exists category_slug text references public.dish_categories (slug);
alter table public.dishes
  add column if not exists category_slug text references public.dish_categories (slug);
alter table public.dish_proposals
  add column if not exists category_slug text not null default 'other'
    references public.dish_categories (slug);

-- ------------------------------------------------------------
-- Backfill from legacy free-text values
-- ------------------------------------------------------------
insert into public.venue_cuisines (venue_id, cuisine_slug)
select v.id, c.slug
from public.venues v
join public.cuisines c on lower(trim(v.cuisine)) = lower(c.label)
on conflict do nothing;

update public.venues set city = 'Pune'
where slug = 'kora-bistro' and city = '';

update public.categories c
   set category_slug = m.slug
  from (values
    ('starters', 'starters'), ('soups', 'soups'), ('salads', 'salads'),
    ('mains', 'mains'), ('main course', 'mains'), ('breads', 'breads'),
    ('rice', 'rice'), ('rice & biryani', 'rice'), ('noodles', 'noodles'),
    ('sides', 'sides'), ('breakfast', 'breakfast'), ('desserts', 'desserts'),
    ('beverages', 'beverages'), ('combos', 'combos'), ('combos & thalis', 'combos')
  ) as m(name, slug)
 where lower(trim(c.name)) = m.name
   and c.category_slug is null;

update public.dishes d
   set category_slug = c.category_slug
  from public.categories c
 where c.id = d.category_id
   and d.category_slug is null
   and c.category_slug is not null;

-- ------------------------------------------------------------
-- RLS + grants: lookup tables are public read, SQL-curated
-- ------------------------------------------------------------
alter table public.venue_kinds enable row level security;
alter table public.cuisines enable row level security;
alter table public.dish_categories enable row level security;
alter table public.venue_cuisines enable row level security;

create policy venue_kinds_read on public.venue_kinds
  for select to anon, authenticated using (true);
create policy cuisines_read on public.cuisines
  for select to anon, authenticated using (true);
create policy dish_categories_read on public.dish_categories
  for select to anon, authenticated using (true);
create policy venue_cuisines_read on public.venue_cuisines
  for select to anon, authenticated using (true);

grant select on public.venue_kinds, public.cuisines, public.dish_categories,
  public.venue_cuisines to anon, authenticated;
revoke insert, update, delete on public.venue_kinds, public.cuisines,
  public.dish_categories, public.venue_cuisines from anon, authenticated;

-- ------------------------------------------------------------
-- RPCs updated for taxonomy
-- ------------------------------------------------------------
drop function if exists public.create_venue(text, text, text, text, numeric);

create or replace function public.create_venue(
  p_name text,
  p_area text default '',
  p_cuisine text default '',
  p_currency text default 'INR',
  p_tax_rate_percent numeric default 5,
  p_kind text default 'restaurant',
  p_cuisines text[] default '{}'::text[],
  p_city text default '',
  p_price_band text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_kind text := coalesce(nullif(trim(p_kind), ''), 'restaurant');
  v_price text := nullif(trim(coalesce(p_price_band, '')), '');
  v_city text := trim(coalesce(p_city, ''));
  v_cuisines text[];
  v_base text;
  v_slug text;
  v_try int := 0;
  v_id uuid;
  v_recent int;
  v_currency text := upper(coalesce(nullif(trim(p_currency), ''), 'INR'));
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;

  if length(v_name) < 2 or length(v_name) > 80 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if length(coalesce(p_area, '')) > 80 then
    raise exception 'invalid_area' using errcode = '22023';
  end if;
  if length(coalesce(p_cuisine, '')) > 40 then
    raise exception 'invalid_cuisine' using errcode = '22023';
  end if;
  if length(v_city) > 80 then
    raise exception 'invalid_city' using errcode = '22023';
  end if;
  if length(v_currency) <> 3 then
    raise exception 'invalid_currency' using errcode = '22023';
  end if;
  if p_tax_rate_percent is null or p_tax_rate_percent < 0 or p_tax_rate_percent > 50 then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;

  if not exists (select 1 from public.venue_kinds where slug = v_kind and active) then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if v_price is not null and v_price not in ('budget', 'mid', 'premium') then
    raise exception 'invalid_price_band' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct x), '{}'::text[])
  into v_cuisines
  from unnest(coalesce(p_cuisines, '{}'::text[])) x
  where trim(x) <> '';
  if coalesce(array_length(v_cuisines, 1), 0) > 3 then
    raise exception 'too_many_cuisines' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_cuisines) x
    where not exists (select 1 from public.cuisines c where c.slug = x and c.active)
  ) then
    raise exception 'invalid_cuisine' using errcode = '22023';
  end if;

  select count(*) into v_recent
  from public.venues
  where created_by = auth.uid() and created_at > now() - interval '24 hours';
  if v_recent >= 5 then
    raise exception 'too_many_venues' using errcode = 'P0001';
  end if;

  v_base := trim(both '-' from lower(regexp_replace(v_name, '[^a-zA-Z0-9]+', '-', 'g')));
  if v_base = '' then
    v_base := 'venue';
  end if;
  v_base := left(v_base, 48);

  v_slug := v_base;
  while exists (select 1 from public.venues where slug = v_slug) loop
    v_try := v_try + 1;
    v_slug := v_base || '-' || v_try::text;
  end loop;

  insert into public.venues
    (name, slug, area, city, cuisine, currency, tax_rate_percent,
     service_charge_rate_percent, status, verification_status, is_sample,
     created_by, kind_slug, price_band)
  values
    (v_name, v_slug, trim(coalesce(p_area, '')), v_city,
     trim(coalesce(p_cuisine, '')), v_currency, p_tax_rate_percent,
     0, 'active', 'unverified', false,
     auth.uid(), v_kind, v_price)
  returning id into v_id;

  insert into public.menus (venue_id) values (v_id);

  if coalesce(array_length(v_cuisines, 1), 0) > 0 then
    insert into public.venue_cuisines (venue_id, cuisine_slug)
    select v_id, x from unnest(v_cuisines) x
    on conflict do nothing;
  end if;

  -- No venue_members row: ownership must be claimed and verified later.
  return jsonb_build_object('id', v_id, 'slug', v_slug, 'name', v_name);
end;
$$;

revoke all on function public.create_venue(text, text, text, text, numeric, text, text[], text, text) from public;
grant execute on function public.create_venue(text, text, text, text, numeric, text, text[], text, text) to authenticated;

drop function if exists public.propose_dish(uuid, text, bigint, text, text, text[]);

create or replace function public.propose_dish(
  p_venue_id uuid,
  p_name text,
  p_price_minor bigint default null,
  p_dietary text default 'veg',
  p_description text default '',
  p_image_paths text[] default '{}'::text[],
  p_category text default 'other'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_dietary text := coalesce(nullif(trim(p_dietary), ''), 'veg');
  v_category text := coalesce(nullif(trim(p_category), ''), 'other');
  v_paths text[] := coalesce(p_image_paths, '{}'::text[]);
  v_recent int;
  v_existing public.dish_proposals;
  v_id uuid;
  v_merged boolean := false;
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
  if length(coalesce(p_description, '')) > 300 then
    raise exception 'invalid_description' using errcode = '22023';
  end if;
  if not exists (select 1 from public.dish_categories where slug = v_category and active) then
    raise exception 'invalid_category' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_paths) x where split_part(x, '/', 1) <> auth.uid()::text
  ) then
    raise exception 'invalid_image_path' using errcode = '42501';
  end if;
  if array_length(v_paths, 1) > 5 then
    raise exception 'too_many_images' using errcode = '22023';
  end if;

  select count(*) into v_recent
  from public.dish_proposals
  where proposed_by = auth.uid() and created_at > now() - interval '1 hour';
  if v_recent >= 10 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  select * into v_existing
  from public.dish_proposals
  where venue_id = p_venue_id
    and lower(btrim(name)) = lower(v_name)
    and status in ('open', 'verified')
  limit 1;

  if not found then
    begin
      insert into public.dish_proposals
        (venue_id, proposed_by, name, description, price_minor, dietary, image_paths, category_slug)
      values
        (p_venue_id, auth.uid(), v_name, trim(coalesce(p_description, '')),
         coalesce(p_price_minor, 0), v_dietary, v_paths, v_category)
      returning id into v_id;
    exception when unique_violation then
      select * into v_existing
      from public.dish_proposals
      where venue_id = p_venue_id
        and lower(btrim(name)) = lower(v_name)
        and status in ('open', 'verified')
      limit 1;
      v_id := null;
    end;
  end if;

  if v_existing.id is not null then
    v_id := v_existing.id;
    v_merged := true;
    if v_existing.proposed_by <> auth.uid() then
      insert into public.dish_proposal_votes (proposal_id, user_id, vote)
      values (v_id, auth.uid(), 'confirm')
      on conflict (proposal_id, user_id) do update set vote = 'confirm';
    end if;
  else
    insert into public.dish_proposal_votes (proposal_id, user_id, vote)
    values (v_id, auth.uid(), 'confirm');
  end if;

  return jsonb_build_object('id', v_id, 'merged', v_merged);
end;
$$;

revoke all on function public.propose_dish(uuid, text, bigint, text, text, text[], text) from public;
grant execute on function public.propose_dish(uuid, text, bigint, text, text, text[], text) to authenticated;

-- Draft clone must carry the canonical category slug across versions.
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
      select c.id as old_id, gen_random_uuid() as new_id, c.name, c.position, c.category_slug
      from public.categories c
      where c.menu_version_id = v_published.id;

    insert into public.categories (id, menu_version_id, name, position, category_slug)
    select new_id, v_new_id, name, position, category_slug from _catmap;

    insert into public.dishes
      (menu_version_id, category_id, name, description, price_minor, currency,
       dietary, allergens, badges, available, image_url, position, source, verified,
       category_slug)
    select v_new_id, cm.new_id, d.name, d.description, d.price_minor, d.currency,
           d.dietary, d.allergens, d.badges, d.available, d.image_url, d.position,
           d.source, d.verified, d.category_slug
    from public.dishes d
    left join _catmap cm on cm.old_id = d.category_id
    where d.menu_version_id = v_published.id;
  end if;

  return v_new_id;
end;
$$;

revoke all on function public.ensure_menu_draft(uuid) from public;
grant execute on function public.ensure_menu_draft(uuid) to authenticated;




