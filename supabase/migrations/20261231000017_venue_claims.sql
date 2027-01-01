-- ============================================================
-- Owner claims: a signed-in user claims a venue they added or represent
--
-- create_venue (0013) deliberately grants no venue_members row: ownership is
-- claimed here and reviewed before it becomes real. An approved claim
--   * upserts venue_members (role owner, status active) so the owner console works
--   * flips venues.verification_status to 'verified' (the public badge)
--
-- RLS: a user reads only their own claims. There is no insert/update/delete
-- grant on the table at all: writes go through submit_venue_claim (any signed-in
-- user) and review_venue_claim (service_role only, the operator).
-- ============================================================

create table if not exists public.venue_claims (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  contact text not null check (length(trim(contact)) between 5 and 120),
  note text not null default '' check (length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists venue_claims_venue on public.venue_claims (venue_id);
create index if not exists venue_claims_user on public.venue_claims (user_id);
-- one open claim per user per venue
create unique index if not exists venue_claims_one_pending
  on public.venue_claims (venue_id, user_id) where status = 'pending';

alter table public.venue_claims enable row level security;

drop policy if exists venue_claims_select_own on public.venue_claims;
create policy venue_claims_select_own on public.venue_claims
  for select to authenticated using (user_id = auth.uid());

grant select on public.venue_claims to authenticated;

-- ------------------------------------------------------------
-- Submit: any signed-in user, rate limited, one pending claim per venue
-- ------------------------------------------------------------
create or replace function public.submit_venue_claim(
  p_venue_id uuid,
  p_contact text,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contact text := trim(coalesce(p_contact, ''));
  v_note text := trim(coalesce(p_note, ''));
  v_recent int;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'auth_required' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.venues where id = p_venue_id) then
    raise exception 'venue_not_found' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.venue_members
    where venue_id = p_venue_id and user_id = auth.uid() and status = 'active'
  ) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  if length(v_contact) < 5 or length(v_contact) > 120 then
    raise exception 'invalid_contact' using errcode = '22023';
  end if;
  if length(v_note) > 500 then
    raise exception 'invalid_note' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.venue_claims
    where venue_id = p_venue_id and user_id = auth.uid() and status = 'pending'
  ) then
    raise exception 'claim_pending' using errcode = 'P0001';
  end if;

  select count(*) into v_recent
  from public.venue_claims
  where user_id = auth.uid() and created_at > now() - interval '24 hours';
  if v_recent >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.venue_claims (venue_id, user_id, contact, note)
  values (p_venue_id, auth.uid(), v_contact, v_note)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'status', 'pending');
end;
$$;
revoke all on function public.submit_venue_claim(uuid, text, text) from public;
grant execute on function public.submit_venue_claim(uuid, text, text) to authenticated;

-- ------------------------------------------------------------
-- Review: operator only (service_role), never a signed-in diner
-- ------------------------------------------------------------
create or replace function public.review_venue_claim(
  p_claim_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claim public.venue_claims;
begin
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;

  select * into v_claim from public.venue_claims where id = p_claim_id for update;
  if not found then
    raise exception 'claim_not_found' using errcode = 'P0002';
  end if;
  if v_claim.status <> 'pending' then
    raise exception 'claim_not_pending' using errcode = 'P0001';
  end if;

  update public.venue_claims
     set status = p_decision,
         review_note = nullif(trim(coalesce(p_note, '')), ''),
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = p_claim_id;

  if p_decision = 'approved' then
    insert into public.venue_members (venue_id, user_id, role, status)
    values (v_claim.venue_id, v_claim.user_id, 'owner', 'active')
    on conflict (venue_id, user_id)
    do update set role = 'owner', status = 'active';

    update public.venues
       set verification_status = 'verified'
     where id = v_claim.venue_id;
  end if;

  return jsonb_build_object(
    'id', p_claim_id,
    'status', p_decision,
    'venue_id', v_claim.venue_id,
    'user_id', v_claim.user_id
  );
end;
$$;
revoke all on function public.review_venue_claim(uuid, text, text) from public;
revoke all on function public.review_venue_claim(uuid, text, text) from authenticated;
revoke all on function public.review_venue_claim(uuid, text, text) from anon;
grant execute on function public.review_venue_claim(uuid, text, text) to service_role;

