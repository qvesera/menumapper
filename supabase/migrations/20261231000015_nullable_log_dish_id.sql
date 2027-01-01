-- Logs key on the stable venue_dish identity. A verified community dish has no
-- menu-version `dishes` row, so the legacy dish_id column must be optional.
alter table public.user_dish_logs alter column dish_id drop not null;
