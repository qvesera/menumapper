-- ============================================================
-- User-facing "add a place"
-- Any signed-in user can add a venue; they become its owner, so the owner
-- console can build and publish the menu. Slug is derived from the name.
-- ============================================================

create or replace function public.create_venue(
  p_name text,
  p_area text default '',
  p_cuisine text default '',
  p_currency text default 'INR',
  p_tax_rate_percent numeric default 5
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_base text;
  v_slug text;
  v_try int := 0;
  v_id uuid;
  v_owned int;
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
  if length(v_currency) <> 3 then
    raise exception 'invalid_currency' using errcode = '22023';
  end if;
  if p_tax_rate_percent is null or p_tax_rate_percent < 0 or p_tax_rate_percent > 50 then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;

  select count(*) into v_owned
  from public.venue_members
  where user_id = auth.uid() and role = 'owner' and status = 'active';
  if v_owned >= 10 then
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
    (name, slug, area, cuisine, currency, tax_rate_percent,
     service_charge_rate_percent, status, verification_status, is_sample)
  values
    (v_name, v_slug, trim(coalesce(p_area, '')), trim(coalesce(p_cuisine, '')),
     v_currency, p_tax_rate_percent, 0, 'active', 'unverified', false)
  returning id into v_id;

  insert into public.venue_members (venue_id, user_id, role, status)
  values (v_id, auth.uid(), 'owner', 'active');

  insert into public.menus (venue_id) values (v_id);

  return jsonb_build_object('id', v_id, 'slug', v_slug, 'name', v_name);
end;
$$;

revoke all on function public.create_venue(text, text, text, text, numeric) from public;
grant execute on function public.create_venue(text, text, text, text, numeric) to authenticated;
