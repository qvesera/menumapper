-- TEMPORARY diagnostic helper (dropped in the next migration).
create or replace function public._debug_auth_flow_state()
returns jsonb
language sql
security definer
set search_path = public, auth
as $$
  select jsonb_build_object(
    'flow_states', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', fs.id,
        'user_id', fs.user_id,
        'has_auth_code', fs.auth_code is not null,
        'has_code_challenge', coalesce(length(fs.code_challenge) > 0, false),
        'method', fs.authentication_method,
        'created_at', fs.created_at
      ) order by fs.created_at desc)
      from (select * from auth.flow_state order by created_at desc limit 10) fs
    ), '[]'::jsonb),
    'recent_users', coalesce((
      select jsonb_agg(jsonb_build_object(
        'email', u.email,
        'created_at', u.created_at,
        'confirmed_at', u.email_confirmed_at,
        'last_sign_in_at', u.last_sign_in_at
      ) order by u.created_at desc)
      from (select * from auth.users order by created_at desc limit 10) u
    ), '[]'::jsonb)
  );
$$;

revoke all on function public._debug_auth_flow_state() from public;
grant execute on function public._debug_auth_flow_state() to service_role;
