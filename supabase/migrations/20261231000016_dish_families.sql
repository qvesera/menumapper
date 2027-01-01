-- ============================================================
-- Dish families: a display container for the variants of one dish
--
-- A family is the "dish" a menu card shows; it is never purchasable. Each
-- variant is a normal `dishes` row, so it keeps its own price, dietary flag,
-- availability, venue_dishes identity, logs, ratings, likes and cart line.
-- Add-ons are price modifiers on the family: they are not rateable, so they
-- never get an identity of their own.
--
--    dish_families "Paneer Tikka"
--      |- dishes "Paneer Tikka" + variant_label 'Half'  -> venue_dishes "Paneer Tikka (Half)"
--      |- dishes "Paneer Tikka" + variant_label 'Full'  -> venue_dishes "Paneer Tikka (Full)"
--      \- dish_family_addons 'Extra cheese' +4000 paise
--
-- A dish with no family is a family of one and behaves exactly as before.
-- ============================================================

create table if not exists public.dish_families (
  id uuid primary key default gen_random_uuid(),
  menu_version_id uuid not null references public.menu_versions (id) on delete cascade,
  name text not null check (length(trim(name)) > 0 and length(name) <= 120),
  description text not null default '' check (length(description) <= 300),
  category_id uuid references public.categories (id) on delete set null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists dish_families_menu_version on public.dish_families (menu_version_id);
create index if not exists dish_families_category on public.dish_families (category_id);

create table if not exists public.dish_family_addons (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.dish_families (id) on delete cascade,
  label text not null check (length(trim(label)) > 0 and length(label) <= 60),
  price_delta_minor bigint not null default 0 check (price_delta_minor >= 0),
  available boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (family_id, label)
);
create index if not exists dish_family_addons_family on public.dish_family_addons (family_id);

-- A dish optionally belongs to a family and carries its iteration label.
alter table public.dishes
  add column if not exists family_id uuid references public.dish_families (id) on delete set null,
  add column if not exists variant_label text;
alter table public.dishes drop constraint if exists dishes_variant_label_check;
alter table public.dishes add constraint dishes_variant_label_check
  check (variant_label is null or (length(trim(variant_label)) > 0 and length(variant_label) <= 40));
create index if not exists dishes_family on public.dishes (family_id);

-- ------------------------------------------------------------
-- Stable identity: a variant is its own venue_dishes row, named "Name (Label)"
-- ------------------------------------------------------------
create or replace function public.dish_identity_name(p_name text, p_variant_label text default null)
returns text
language sql
immutable
set search_path = public
as $$
  select left(
    btrim(coalesce(p_name, '')) ||
    coalesce(' (' || nullif(btrim(coalesce(p_variant_label, '')), '') || ')', ''),
    120
  )
$$;

drop function if exists public.ensure_venue_dish(uuid, text, text, text, text, text);

create or replace function public.ensure_venue_dish(
  p_venue_id uuid,
  p_name text,
  p_description text default '',
  p_dietary text default 'veg',
  p_category text default null,
  p_source text default 'menu',
  p_variant_label text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_name text := public.dish_identity_name(p_name, p_variant_label);
  v_norm text := lower(btrim(public.dish_identity_name(p_name, p_variant_label)));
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
    (p_venue_id, v_name, coalesce(p_description, ''),
     case when p_dietary = 'nonveg' then 'nonveg' else 'veg' end,
     (select slug from public.dish_categories where slug = v_cat),
     case when p_source = 'community' then 'community' else 'menu' end,
     auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.ensure_venue_dish(uuid, text, text, text, text, text, text) from public;

-- menu dish inserts resolve their stable identity automatically, variant included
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
    case when new.source = 'scan' then 'community' else 'menu' end,
    new.variant_label
  );
  return new;
end;
$$;
revoke all on function public.dishes_set_venue_dish() from public;


-- ------------------------------------------------------------
-- Draft clone: families, their variants and their add-ons, with id remaps
-- ------------------------------------------------------------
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
    drop table if exists pg_temp._catmap;
    drop table if exists pg_temp._fammap;
    drop table if exists pg_temp._dishmap;

    create temp table _catmap on commit drop as
      select c.id as old_id, gen_random_uuid() as new_id, c.name, c.position, c.category_slug
      from public.categories c
      where c.menu_version_id = v_published.id;

    insert into public.categories (id, menu_version_id, name, position, category_slug)
    select new_id, v_new_id, name, position, category_slug from _catmap;

    -- families before dishes: a variant points at its family
    create temp table _fammap on commit drop as
      select f.id as old_id, gen_random_uuid() as new_id, f.name, f.description,
             f.category_id, f.position
      from public.dish_families f
      where f.menu_version_id = v_published.id;

    insert into public.dish_families (id, menu_version_id, name, description, category_id, position)
    select fm.new_id, v_new_id, fm.name, fm.description, cm.new_id, fm.position
    from _fammap fm
    left join _catmap cm on cm.old_id = fm.category_id;

    -- explicit dish ids so a variant keeps its family link across the clone
    create temp table _dishmap on commit drop as
      select d.id as old_id, gen_random_uuid() as new_id
      from public.dishes d
      where d.menu_version_id = v_published.id;

    insert into public.dishes
      (id, menu_version_id, category_id, family_id, variant_label, name, description,
       price_minor, currency, dietary, allergens, badges, available, image_url, position,
       source, verified, category_slug, venue_dish_id)
    select dm.new_id, v_new_id, cm.new_id, fm.new_id, d.variant_label, d.name, d.description,
           d.price_minor, d.currency, d.dietary, d.allergens, d.badges, d.available, d.image_url,
           d.position, d.source, d.verified, d.category_slug, d.venue_dish_id
    from public.dishes d
    join _dishmap dm on dm.old_id = d.id
    left join _catmap cm on cm.old_id = d.category_id
    left join _fammap fm on fm.old_id = d.family_id
    where d.menu_version_id = v_published.id;

    insert into public.dish_family_addons (family_id, label, price_delta_minor, available, position)
    select fm.new_id, a.label, a.price_delta_minor, a.available, a.position
    from public.dish_family_addons a
    join _fammap fm on fm.old_id = a.family_id;
  end if;

  return v_new_id;
end;
$$;
revoke all on function public.ensure_menu_draft(uuid) from public;
grant execute on function public.ensure_menu_draft(uuid) to authenticated;


-- ------------------------------------------------------------
-- RLS: published menus are public, drafts belong to the venue's members
-- ------------------------------------------------------------
alter table public.dish_families enable row level security;
alter table public.dish_family_addons enable row level security;

drop policy if exists dish_families_select_readable on public.dish_families;
create policy dish_families_select_readable on public.dish_families
  for select to anon, authenticated using (
    exists (
      select 1 from public.menu_versions mv
      where mv.id = dish_families.menu_version_id and mv.status = 'published'
    )
  );
drop policy if exists dish_families_select_member on public.dish_families;
create policy dish_families_select_member on public.dish_families
  for select to authenticated using (public.is_menu_version_member(menu_version_id));
drop policy if exists dish_families_insert_member on public.dish_families;
create policy dish_families_insert_member on public.dish_families
  for insert to authenticated with check (public.is_menu_version_member(menu_version_id));
drop policy if exists dish_families_update_member on public.dish_families;
create policy dish_families_update_member on public.dish_families
  for update to authenticated
  using (public.is_menu_version_member(menu_version_id))
  with check (public.is_menu_version_member(menu_version_id));
drop policy if exists dish_families_delete_member on public.dish_families;
create policy dish_families_delete_member on public.dish_families
  for delete to authenticated using (public.is_menu_version_member(menu_version_id));

-- add-ons inherit their family's menu version
drop policy if exists dish_family_addons_select_readable on public.dish_family_addons;
create policy dish_family_addons_select_readable on public.dish_family_addons
  for select to anon, authenticated using (
    exists (
      select 1 from public.dish_families f
      join public.menu_versions mv on mv.id = f.menu_version_id
      where f.id = dish_family_addons.family_id and mv.status = 'published'
    )
  );
drop policy if exists dish_family_addons_member on public.dish_family_addons;
create policy dish_family_addons_member on public.dish_family_addons
  for all to authenticated
  using (
    exists (
      select 1 from public.dish_families f
      where f.id = dish_family_addons.family_id
        and public.is_menu_version_member(f.menu_version_id)
    )
  )
  with check (
    exists (
      select 1 from public.dish_families f
      where f.id = dish_family_addons.family_id
        and public.is_menu_version_member(f.menu_version_id)
    )
  );

-- ------------------------------------------------------------
-- Grants
-- ------------------------------------------------------------
grant select on public.dish_families, public.dish_family_addons to anon, authenticated;
grant insert, update, delete on public.dish_families, public.dish_family_addons to authenticated;

