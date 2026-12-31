-- ============================================================
-- Phase 5 follow-up — community dishes + places without ownership
-- - create_venue no longer grants ownership (claim/verification ships later)
-- - diners propose dishes, other diners verify them (3 confirmations, any
--   dispute demotes); no owner required. Nothing here mutates menu versions.
-- ============================================================

alter table public.venues
  add column if not exists created_by uuid references public.profiles (id) on delete set null;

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
  if length(v_currency) <> 3 then
    raise exception 'invalid_currency' using errcode = '22023';
  end if;
  if p_tax_rate_percent is null or p_tax_rate_percent < 0 or p_tax_rate_percent > 50 then
    raise exception 'invalid_tax_rate' using errcode = '22023';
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
    (name, slug, area, cuisine, currency, tax_rate_percent,
     service_charge_rate_percent, status, verification_status, is_sample, created_by)
  values
    (v_name, v_slug, trim(coalesce(p_area, '')), trim(coalesce(p_cuisine, '')),
     v_currency, p_tax_rate_percent, 0, 'active', 'unverified', false, auth.uid())
  returning id into v_id;

  insert into public.menus (venue_id) values (v_id);

  -- No venue_members row: ownership must be claimed and verified later.
  return jsonb_build_object('id', v_id, 'slug', v_slug, 'name', v_name);
end;
$$;

-- ------------------------------------------------------------
-- Community dish proposals
-- ------------------------------------------------------------
create table if not exists public.dish_proposals (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  proposed_by uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(trim(name)) > 0 and length(name) <= 120),
  description text not null default '' check (length(description) <= 300),
  price_minor bigint not null default 0 check (price_minor >= 0 and price_minor <= 10000000),
  dietary text not null default 'veg' check (dietary in ('veg', 'nonveg')),
  image_paths text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'verified', 'disputed')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists dish_proposals_updated_at on public.dish_proposals;
create trigger dish_proposals_updated_at before update on public.dish_proposals
  for each row execute function public.set_updated_at();

create index if not exists dish_proposals_venue on public.dish_proposals (venue_id, status);

-- one live proposal per (venue, normalised name) so duplicates merge into votes
create unique index if not exists dish_proposals_venue_name_live
  on public.dish_proposals (venue_id, lower(btrim(name)))
  where status in ('open', 'verified');

create table if not exists public.dish_proposal_votes (
  proposal_id uuid not null references public.dish_proposals (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  vote text not null check (vote in ('confirm', 'dispute')),
  created_at timestamptz not null default now(),
  primary key (proposal_id, user_id)
);

create index if not exists dish_proposal_votes_proposal on public.dish_proposal_votes (proposal_id);

create or replace function public.refresh_dish_proposal_status(p_proposal_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_confirm int;
  v_dispute int;
  v_status text;
begin
  select
    count(*) filter (where vote = 'confirm'),
    count(*) filter (where vote = 'dispute')
  into v_confirm, v_dispute
  from public.dish_proposal_votes
  where proposal_id = p_proposal_id;

  v_status := case
    when v_dispute >= 1 then 'disputed'
    when v_confirm >= 3 then 'verified'
    else 'open'
  end;

  update public.dish_proposals
     set status = v_status,
         verified_at = case
           when v_status = 'verified' then coalesce(verified_at, now())
           else null
         end
   where id = p_proposal_id;
end;
$$;

create or replace function public.dish_proposal_votes_status_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.refresh_dish_proposal_status(coalesce(new.proposal_id, old.proposal_id));
  return null;
end;
$$;

drop trigger if exists dish_proposal_votes_status on public.dish_proposal_votes;
create trigger dish_proposal_votes_status
  after insert or update or delete on public.dish_proposal_votes
  for each row execute function public.dish_proposal_votes_status_trigger();

create or replace view public.dish_proposal_counts as
select
  p.id as proposal_id,
  (count(*) filter (where v.vote = 'confirm'))::int as confirm_count,
  (count(*) filter (where v.vote = 'dispute'))::int as dispute_count,
  p.status
from public.dish_proposals p
left join public.dish_proposal_votes v on v.proposal_id = p.id
group by p.id, p.status;

-- ------------------------------------------------------------
-- RPCs
-- ------------------------------------------------------------
create or replace function public.propose_dish(
  p_venue_id uuid,
  p_name text,
  p_price_minor bigint default null,
  p_dietary text default 'veg',
  p_description text default '',
  p_image_paths text[] default '{}'::text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_dietary text := coalesce(nullif(trim(p_dietary), ''), 'veg');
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
        (venue_id, proposed_by, name, description, price_minor, dietary, image_paths)
      values
        (p_venue_id, auth.uid(), v_name, trim(coalesce(p_description, '')),
         coalesce(p_price_minor, 0), v_dietary, v_paths)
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

create or replace function public.vote_dish_proposal(p_proposal_id uuid, p_vote text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prop public.dish_proposals;
  v_recent int;
  v_confirm int;
  v_dispute int;
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  if p_vote not in ('confirm', 'dispute') then
    raise exception 'invalid_vote' using errcode = '22023';
  end if;

  select * into v_prop from public.dish_proposals where id = p_proposal_id;
  if not found then
    raise exception 'proposal_not_found' using errcode = 'P0002';
  end if;
  if v_prop.proposed_by = auth.uid() then
    raise exception 'cannot_vote_own_proposal' using errcode = 'P0001';
  end if;

  select count(*) into v_recent
  from public.dish_proposal_votes
  where user_id = auth.uid() and created_at > now() - interval '1 hour';
  if v_recent >= 30 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.dish_proposal_votes (proposal_id, user_id, vote)
  values (p_proposal_id, auth.uid(), p_vote)
  on conflict (proposal_id, user_id) do update set vote = excluded.vote;

  select status into v_status from public.dish_proposals where id = p_proposal_id;
  select
    (count(*) filter (where vote = 'confirm'))::int,
    (count(*) filter (where vote = 'dispute'))::int
  into v_confirm, v_dispute
  from public.dish_proposal_votes
  where proposal_id = p_proposal_id;

  return jsonb_build_object(
    'proposal_id', p_proposal_id,
    'status', v_status,
    'confirm_count', v_confirm,
    'dispute_count', v_dispute
  );
end;
$$;

create or replace function public.withdraw_dish_proposal(p_proposal_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prop public.dish_proposals;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  select * into v_prop from public.dish_proposals where id = p_proposal_id for update;
  if not found then
    raise exception 'proposal_not_found' using errcode = 'P0002';
  end if;
  if v_prop.proposed_by <> auth.uid() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from public.dish_proposals where id = p_proposal_id;
  return true;
end;
$$;

-- ------------------------------------------------------------
-- RLS + grants
-- ------------------------------------------------------------
alter table public.dish_proposals enable row level security;
alter table public.dish_proposal_votes enable row level security;

drop policy if exists dish_proposals_select_all on public.dish_proposals;
create policy dish_proposals_select_all on public.dish_proposals
  for select to anon, authenticated using (true);

drop policy if exists dish_proposal_votes_select_own on public.dish_proposal_votes;
create policy dish_proposal_votes_select_own on public.dish_proposal_votes
  for select to authenticated using (user_id = auth.uid());

grant select on public.dish_proposals, public.dish_proposal_counts to anon, authenticated;
grant select on public.dish_proposal_votes to authenticated;

revoke all on function public.refresh_dish_proposal_status(uuid) from public;
revoke all on function public.dish_proposal_votes_status_trigger() from public;

revoke all on function public.propose_dish(uuid, text, bigint, text, text, text[]) from public;
revoke all on function public.vote_dish_proposal(uuid, text) from public;
revoke all on function public.withdraw_dish_proposal(uuid) from public;

grant execute on function public.propose_dish(uuid, text, bigint, text, text, text[]) to authenticated;
grant execute on function public.vote_dish_proposal(uuid, text) to authenticated;
grant execute on function public.withdraw_dish_proposal(uuid) to authenticated;

-- The owner-approval diner path is retired: diner additions now go through
-- dish proposals + community verification.
drop function if exists public.create_dish_request(uuid, text, bigint, text, text, text[]);



