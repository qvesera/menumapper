-- Phase 3 follow-up: expose venue slug + name in table state so join pages
-- (/table/<code>) can show which venue the table belongs to.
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
      'venue_slug', v.slug,
      'venue_name', v.name,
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
  join public.venues v on v.id = s.venue_id
  where s.id = p_session_id;
$$;
