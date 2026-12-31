-- Service role grants.
-- Migrations run as the login role here, so Supabase's usual default privileges
-- for `service_role` were not present: seeding/admin tooling got 42501 on
-- public tables. service_role is server-only (never shipped to browsers) and
-- bypasses RLS, so it needs table privileges.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
