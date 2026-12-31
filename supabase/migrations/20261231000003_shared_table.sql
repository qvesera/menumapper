-- ============================================================
-- Phase 3 — shared table
-- Guests join with a 6-char code + device id; signed-in users also carry
-- auth.uid(). Every mutation goes through a SECURITY DEFINER RPC so the cart,
-- splits and bill maths stay server-authoritative.
-- ============================================================

alter table public.table_sessions
  add column if not exists max_members int not null default 8
    check (max_members between 2 and 30);

-- 6 chars, unambiguous alphabet (no 0/O/1/I)
create or replace function public.gen_join_code()
returns text
language plpgsql
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text := '';
begin
  for i in 1..6 loop
    code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return code;
end;
$$;

-- Resolve a join code, lazily expiring sessions whose TTL passed.
create or replace function public.table_session_by_code(p_join_code text)
returns public.table_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.table_sessions;
begin
  select * into s
  from public.table_sessions
  where join_code = upper(trim(p_join_code))
  for update;

  if not found then
    raise exception 'table_not_found' using errcode = 'P0002';
  end if;

  if s.status = 'open' and s.expires_at < now() then
    update public.table_sessions
       set status = 'expired', closed_at = coalesce(closed_at, now())
     where id = s.id;
    s.status := 'expired';
  end if;

  return s;
end;
$$;

-- Full client state for one session (members, items, caller's member id).
create or replace function public.table_state(p_session_id uuid, p_device_id text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'session', jsonb_build_object(
      'id', s.id,
      'join_code', s.join_code,
      'venue_id', s.venue_id,
      'menu_version_id', s.menu_version_id,
      'status', s.status,
      'currency', s.currency,
      'tax_rate_percent', s.tax_rate_percent,
      'service_charge_rate_percent', s.service_charge_rate_percent,
      'host_member_id', s.host_member_id,
      'expires_at', s.expires_at,
      'closed_at', s.closed_at,
      'bill_snapshot', s.bill_snapshot
    ),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'display_name', m.display_name,
        'user_id', m.user_id,
        'joined_at', m.joined_at,
        'last_seen_at', m.last_seen_at
      ) order by m.joined_at)
      from public.table_members m where m.session_id = s.id
    ), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id,
        'dish_id', i.dish_id,
        'name', i.name_snapshot,
        'price_minor', i.price_minor_snapshot,
        'qty', i.qty,
        'added_by_member_id', i.added_by_member_id,
        'split_with_member_ids', i.split_with_member_ids,
        'version', i.version
      ) order by i.created_at)
      from public.table_items i where i.session_id = s.id
    ), '[]'::jsonb),
    'my_member_id', (
      select m.id from public.table_members m
      where m.session_id = s.id and m.device_id = p_device_id
      limit 1
    )
  )
  from public.table_sessions s
  where s.id = p_session_id;
$$;

-- ------------------------------------------------------------
-- Join / create / read
-- ------------------------------------------------------------
create or replace function public.create_table_session(
  p_venue_slug text,
  p_display_name text,
  p_device_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_venue public.venues;
  v_menu_version uuid;
  v_code text;
  v_session public.table_sessions;
  v_member public.table_members;
  v_attempt int := 0;
begin
  if p_device_id is null or length(trim(p_device_id)) < 8 then
    raise exception 'invalid_device' using errcode = '22023';
  end if;

  select * into v_venue
  from public.venues
  where slug = p_venue_slug and status = 'active';
  if not found then
    raise exception 'venue_not_found' using errcode = 'P0002';
  end if;

  select mv.id into v_menu_version
  from public.menu_versions mv
  join public.menus m on m.id = mv.menu_id
  where m.venue_id = v_venue.id and mv.status = 'published'
  limit 1;

  loop
    v_attempt := v_attempt + 1;
    v_code := public.gen_join_code();
    begin
      insert into public.table_sessions
        (venue_id, menu_version_id, join_code, currency,
         tax_rate_percent, service_charge_rate_percent)
      values
        (v_venue.id, v_menu_version, v_code, v_venue.currency,
         v_venue.tax_rate_percent, v_venue.service_charge_rate_percent)
      returning * into v_session;
      exit;
    exception when unique_violation then
      if v_attempt >= 8 then
        raise;
      end if;
    end;
  end loop;

  insert into public.table_members (session_id, user_id, device_id, display_name)
  values (v_session.id, auth.uid(), p_device_id,
          coalesce(nullif(trim(p_display_name), ''), 'Host'))
  returning * into v_member;

  update public.table_sessions
     set host_member_id = v_member.id
   where id = v_session.id;

  return public.table_state(v_session.id, p_device_id);
end;
$$;

create or replace function public.join_table_session(
  p_join_code text,
  p_display_name text,
  p_device_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.table_sessions;
  m public.table_members;
  v_count int;
begin
  if p_device_id is null or length(trim(p_device_id)) < 8 then
    raise exception 'invalid_device' using errcode = '22023';
  end if;

  s := public.table_session_by_code(p_join_code);
  if s.status <> 'open' then
    raise exception 'table_closed' using errcode = 'P0001';
  end if;

  select * into m
  from public.table_members
  where session_id = s.id and device_id = p_device_id;

  if found then
    update public.table_members
       set display_name = coalesce(nullif(trim(p_display_name), ''), display_name),
           user_id = coalesce(auth.uid(), user_id),
           last_seen_at = now()
     where id = m.id;
  else
    select count(*) into v_count
    from public.table_members where session_id = s.id;
    if v_count >= s.max_members then
      raise exception 'table_full' using errcode = 'P0001';
    end if;

    insert into public.table_members (session_id, user_id, device_id, display_name)
    values (s.id, auth.uid(), p_device_id,
            coalesce(nullif(trim(p_display_name), ''), 'Guest'))
    returning * into m;
  end if;

  return public.table_state(s.id, p_device_id);
end;
$$;

create or replace function public.get_table_session(
  p_join_code text,
  p_device_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.table_sessions;
begin
  s := public.table_session_by_code(p_join_code);

  if p_device_id is not null then
    update public.table_members
       set last_seen_at = now(),
           user_id = coalesce(auth.uid(), user_id)
     where session_id = s.id and device_id = p_device_id;
  end if;

  return public.table_state(s.id, p_device_id);
end;
$$;

-- ------------------------------------------------------------
-- Cart mutations (versioned; price + name snapshotted on add)
-- ------------------------------------------------------------
create or replace function public.add_table_item(
  p_join_code text,
  p_device_id text,
  p_dish_id uuid,
  p_qty int default 1
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.table_sessions;
  m public.table_members;
  d public.dishes;
  it public.table_items;
begin
  if p_qty is null or p_qty < 1 or p_qty > 99 then
    raise exception 'invalid_qty' using errcode = '22023';
  end if;

  s := public.table_session_by_code(p_join_code);
  if s.status <> 'open' then
    raise exception 'table_closed' using errcode = 'P0001';
  end if;

  select * into m
  from public.table_members
  where session_id = s.id and device_id = p_device_id;
  if not found then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;

  select * into d
  from public.dishes
  where id = p_dish_id and menu_version_id = s.menu_version_id;
  if not found then
    raise exception 'dish_not_on_menu' using errcode = 'P0001';
  end if;
  if not d.available then
    raise exception 'dish_unavailable' using errcode = 'P0001';
  end if;

  select * into it
  from public.table_items
  where session_id = s.id and dish_id = p_dish_id and added_by_member_id = m.id;

  if found then
    update public.table_items
       set qty = qty + p_qty, version = version + 1
     where id = it.id;
  else
    insert into public.table_items
      (session_id, dish_id, name_snapshot, price_minor_snapshot, qty, added_by_member_id)
    values
      (s.id, d.id, d.name, d.price_minor, p_qty, m.id);
  end if;

  update public.table_members set last_seen_at = now() where id = m.id;
  return public.table_state(s.id, p_device_id);
end;
$$;

create or replace function public.update_table_item(
  p_item_id uuid,
  p_device_id text,
  p_qty int default null,
  p_split_with uuid[] default null,
  p_expected_version int default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  it public.table_items;
  s public.table_sessions;
  m public.table_members;
begin
  select * into it
  from public.table_items
  where id = p_item_id
  for update;
  if not found then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;

  s := public.table_session_by_code(
    (select join_code from public.table_sessions where id = it.session_id)
  );
  if s.status <> 'open' then
    raise exception 'table_closed' using errcode = 'P0001';
  end if;

  select * into m
  from public.table_members
  where session_id = s.id and device_id = p_device_id;
  if not found then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;

  if p_expected_version is not null and it.version <> p_expected_version then
    raise exception 'conflict' using errcode = '40001';
  end if;

  if p_split_with is not null and exists (
    select 1 from unnest(p_split_with) x
    where not exists (
      select 1 from public.table_members mm
      where mm.id = x and mm.session_id = s.id
    )
  ) then
    raise exception 'invalid_split_members' using errcode = '22023';
  end if;

  if p_qty is not null and p_qty <= 0 then
    delete from public.table_items where id = it.id;
  else
    update public.table_items
       set qty = coalesce(p_qty, qty),
           split_with_member_ids = coalesce(p_split_with, split_with_member_ids),
           version = version + 1
     where id = it.id;
  end if;

  update public.table_members set last_seen_at = now() where id = m.id;
  return public.table_state(s.id, p_device_id);
end;
$$;

create or replace function public.remove_table_item(
  p_item_id uuid,
  p_device_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  it public.table_items;
  s public.table_sessions;
  m public.table_members;
begin
  select * into it from public.table_items where id = p_item_id;
  if not found then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;

  s := public.table_session_by_code(
    (select join_code from public.table_sessions where id = it.session_id)
  );
  if s.status <> 'open' then
    raise exception 'table_closed' using errcode = 'P0001';
  end if;

  select * into m
  from public.table_members
  where session_id = s.id and device_id = p_device_id;
  if not found then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;

  delete from public.table_items where id = it.id;

  update public.table_members set last_seen_at = now() where id = m.id;
  return public.table_state(s.id, p_device_id);
end;
$$;

-- ------------------------------------------------------------
-- Bill snapshot (server-authoritative) + close + check-off
-- Mirrors lib/split.ts: item totals split among sharers with largest-remainder,
-- fees allocated across members proportional to their item share.
-- ------------------------------------------------------------
create or replace function public.table_bill_snapshot(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.table_sessions;
  it record;
  v_subtotal bigint := 0;
  v_tax bigint;
  v_service bigint;
  v_fees bigint;
  v_sharers uuid[];
  v_n int;
  v_i int;
  v_base bigint;
  v_share bigint;
  v_rem int;
  v_fee_rem bigint;
  v_members jsonb := '[]'::jsonb;
  v_row record;
begin
  select * into s from public.table_sessions where id = p_session_id;
  if not found then
    raise exception 'table_not_found' using errcode = 'P0002';
  end if;

  create temp table _shares (member_id uuid primary key, amount bigint not null default 0) on commit drop;

  for it in
    select * from public.table_items where session_id = p_session_id order by created_at, id
  loop
    v_subtotal := v_subtotal + it.price_minor_snapshot * it.qty;
    v_sharers := coalesce(
      nullif(it.split_with_member_ids, '{}'::uuid[]),
      array[it.added_by_member_id]
    );
    v_n := coalesce(array_length(v_sharers, 1), 0);
    if v_n = 0 then
      continue;
    end if;

    v_base := (it.price_minor_snapshot * it.qty) / v_n;
    v_rem := ((it.price_minor_snapshot * it.qty) % v_n)::int;
    for v_i in 1..v_n loop
      v_share := v_base + case when v_i <= v_rem then 1 else 0 end;
      insert into _shares (member_id, amount)
      values (v_sharers[v_i], v_share)
      on conflict (member_id) do update set amount = _shares.amount + excluded.amount;
    end loop;
  end loop;

  v_tax := round(v_subtotal * s.tax_rate_percent / 100.0)::bigint;
  v_service := round(v_subtotal * s.service_charge_rate_percent / 100.0)::bigint;
  v_fees := v_tax + v_service;

  create temp table _fees (
    member_id uuid primary key,
    base bigint not null default 0,
    frac numeric not null default 0
  ) on commit drop;

  if v_fees > 0 and v_subtotal > 0 then
    insert into _fees (member_id, base, frac)
    select member_id,
           floor(v_fees * amount::numeric / v_subtotal)::bigint,
           (v_fees * amount::numeric / v_subtotal)
             - floor(v_fees * amount::numeric / v_subtotal)
    from _shares
    where amount > 0;

    v_fee_rem := v_fees - (select coalesce(sum(base), 0) from _fees);

    if v_fee_rem > 0 then
      update _fees
         set base = base + 1
       where member_id in (
         select member_id from _fees order by frac desc, member_id limit v_fee_rem
       );
    end if;
  end if;

  for v_row in
    select m.id,
           m.display_name,
           coalesce(sh.amount, 0) as items_minor,
           coalesce(f.base, 0) as fees_minor
    from public.table_members m
    left join _shares sh on sh.member_id = m.id
    left join _fees f on f.member_id = m.id
    where m.session_id = p_session_id
    order by m.joined_at, m.id
  loop
    v_members := v_members || jsonb_build_object(
      'member_id', v_row.id,
      'display_name', v_row.display_name,
      'items_minor', v_row.items_minor,
      'fees_minor', v_row.fees_minor,
      'total_minor', v_row.items_minor + v_row.fees_minor
    );
  end loop;

  return jsonb_build_object(
    'currency', s.currency,
    'subtotal_minor', v_subtotal,
    'tax_rate_percent', s.tax_rate_percent,
    'tax_minor', v_tax,
    'service_rate_percent', s.service_charge_rate_percent,
    'service_minor', v_service,
    'total_minor', v_subtotal + v_fees,
    'per_member', v_members
  );
end;
$$;

create or replace function public.close_table_session(
  p_join_code text,
  p_device_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.table_sessions;
  m public.table_members;
  v_snapshot jsonb;
begin
  s := public.table_session_by_code(p_join_code);

  select * into m
  from public.table_members
  where session_id = s.id and device_id = p_device_id;
  if not found then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;
  if m.id <> s.host_member_id then
    raise exception 'not_host' using errcode = 'P0001';
  end if;

  if s.status = 'open' then
    v_snapshot := public.table_bill_snapshot(s.id);
    update public.table_sessions
       set status = 'closed', closed_at = now(), bill_snapshot = v_snapshot
     where id = s.id;
  end if;

  return public.table_state(s.id, p_device_id);
end;
$$;

-- Writes the calling user's dish log for every item they pay for.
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
    insert into public.user_dish_logs (user_id, venue_id, dish_id, source)
    select auth.uid(), s.venue_id, i.dish_id, 'table'
    from public.table_items i
    where i.session_id = s.id
      and i.dish_id is not null
      and (i.added_by_member_id = m.id or m.id = any(i.split_with_member_ids))
    on conflict (user_id, dish_id) do nothing
    returning 1
  )
  select count(*)::int into v_count from ins;

  update public.table_members
     set last_seen_at = now(), user_id = auth.uid()
   where id = m.id;

  return v_count;
end;
$$;

-- ------------------------------------------------------------
-- Grants: RPC-only; internal helpers stay private
-- ------------------------------------------------------------
revoke all on function public.gen_join_code() from public;
revoke all on function public.table_session_by_code(text) from public;
revoke all on function public.table_state(uuid, text) from public;
revoke all on function public.table_bill_snapshot(uuid) from public;

revoke all on function public.create_table_session(text, text, text) from public;
revoke all on function public.join_table_session(text, text, text) from public;
revoke all on function public.get_table_session(text, text) from public;
revoke all on function public.add_table_item(text, text, uuid, int) from public;
revoke all on function public.update_table_item(uuid, text, int, uuid[], int) from public;
revoke all on function public.remove_table_item(uuid, text) from public;
revoke all on function public.close_table_session(text, text) from public;
revoke all on function public.table_check_off(text, text) from public;

grant execute on function public.create_table_session(text, text, text) to anon, authenticated;
grant execute on function public.join_table_session(text, text, text) to anon, authenticated;
grant execute on function public.get_table_session(text, text) to anon, authenticated;
grant execute on function public.add_table_item(text, text, uuid, int) to anon, authenticated;
grant execute on function public.update_table_item(uuid, text, int, uuid[], int) to anon, authenticated;
grant execute on function public.remove_table_item(uuid, text) to anon, authenticated;
grant execute on function public.close_table_session(text, text) to anon, authenticated;
grant execute on function public.table_check_off(text, text) to authenticated;




