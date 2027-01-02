# DishLog

Multi-venue menu checklist + shared table app. Next.js 16 (App Router, Turbopack) + React 19 + TypeScript + Tailwind, backed by Supabase (Postgres + Auth + RLS). Node ≥ 20.9 (CI/Netlify use 22).

Source plan: `~/.local/share/kilo/plans/1798712393805-dishlog-production-plan.md`
v1 roadmap: `~/.local/share/kilo/plans/1798713860232-dishlog-v1-roadmap.md`

## Status

| Phase | State |
|---|---|
| 0: contracts / schema / acceptance | schema in `supabase/migrations`, decisions in plan docs |
| 1: foundation | repo, CI, migrations, typed schema, auth (magic link + Google), RLS, PWA shell, health endpoint, JSON export/import |
| 2: diner core | discovery + search, menu browse/filter/sort, check/rate/note/tags, flags, community menu verification, derived Picks + real History, read-only offline cache |
| 3: shared table | create/join via 6-char code + link/QR, guest device ids, realtime broadcast cart, qty/split edits with version conflicts, server-side bill snapshot (tax/service, largest-remainder, per-member reconcile), price/menu snapshots, check-off writes the caller's log, host close/expire |
| 4: owner console | `/owner` venue list + `/owner/[slug]`; draft→publish menu workflow (clone published, edit categories/dishes/price/veg/availability, archive old version, clear stale flag), diner report queue resolve/dismiss, verification + counts dashboard, scan intake stub |
| 5: scan pipeline | private `scan-images` bucket (5 MB, jpeg/png/webp, own-folder uploads, member read via job); `scan_jobs` RPCs (owner menu scan, 10/hr rate limit, path ownership); provider adapter (`manual` default, OpenAI-compatible vision behind env); `/api/scan/process`; owner **Scans** tab; **community dishes**: diners propose a dish, other diners confirm/dispute (3 → verified), places added without ownership |
| 6: harden | unit tests in place; e2e/a11y/perf/security passes pending. Pulled forward: stable `venue_dishes` identity, social layer (profiles, follow/approve, visibility, likes, feed, blocks, reports) |
| 7: rollout / ops | not started |

No simulated behaviours ship: the POC's fake room code, fake "verified 3 days ago", fake history and simulated friend orders are gone.

## Testing / staging environment (Netlify)

Site: <https://menumapper.netlify.app> (Netlify project `menumapper`, repo `qvesera/menumapper`).

- `dev` is the integration branch and `main` is the release branch. Every PR targets
  `dev` and gets a deploy preview at `https://<branch>--menumapper.netlify.app`; a
  release PR (`dev` → `main`) is the only thing that moves `main`, and merging it
  deploys the staging site at the URL above. Treat it as **staging/testing** until a
  real production domain exists.
- Both `dev` and `main` are protected by GitHub rulesets: no direct pushes, a pull
  request is required, and the `checks` and `gates` CI jobs must pass. `dev` has no
  bypass actors; `main` lets the owner bypass for the release merge.
- Build settings live in `netlify.toml` (Next.js runtime plugin, Node 20, `noindex` + basic security headers: drop the `X-Robots-Tag` line at public launch).
- Env vars are set in Netlify for all contexts:
  - `NEXT_PUBLIC_SUPABASE_URL=https://ptsduwwizdjizcziypqn.supabase.co`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>` (public by design)
  - `NEXT_PUBLIC_SITE_URL` (optional: absolute origin for link previews; Netlify's `URL` is the fallback)
- Supabase auth allow-list includes `https://menumapper.netlify.app/auth/callback`, `https://*--menumapper.netlify.app/auth/callback` and the local origins.

## Local-first workflow

**Nothing is published until it passes locally.**

```bash
npm run verify     # typecheck + lint + unit tests + next build
npm run smoke      # boots `next start` on :3311 and checks real routes
npm run dev        # optional: click through in the browser on :3000
```

`npm run smoke` covers: `/api/health` (supabase flag), `/` → `/venues` redirect,
`/venues`, `/venue/kora-bistro`, `/login` (+ cross-browser hint), `/table/<code>` join page,
`/auth/confirm` with no token. Set `SUPABASE_SERVICE_ROLE_KEY` to also exercise the full
`token_hash` sign-in round trip (creates and deletes a temp user).

Only when those pass and the change has been eyeballed in the browser:

```bash
git switch -c fix/<symptom> origin/dev               # branch off dev, never main
git push -u origin fix/<symptom>
gh pr create --base dev --fill                       # PR into dev; CI gates run on it
gh pr merge --squash                                 # merge once checks and gates are green
# release: a PR from dev into main builds the deploy (not published)
npm run deploy:publish -- --yes                       # promotes the newest ready deploy to the live URL
```

`deploy:publish` refuses to run without `--yes` on purpose: publishing is a deliberate step.

**Auto publishing is off** on the Netlify site: pushes build a deploy but leave
`menumapper.netlify.app` on the previous one until it is promoted.

Notes / limits:

- Staging currently shares the Supabase project with dev (only the labeled sample venue, no real users). Move to a separate Supabase project or branch database before real diners sign up.
- **Do not run `supabase config push` with the generated `supabase/config.jsonc`**: it declares local defaults and would rewrite remote Auth settings (OTP length, email confirmations, MFA). Push auth changes with a trimmed config or the dashboard.
- Offline/PWA shell works on HTTPS only; `menumapper.netlify.app` is HTTPS.
- **Next.js 16 specifics**: `middleware.ts` became `proxy.ts` (`export function proxy`, Node runtime); `cookies()`, `params` and `searchParams` are async and awaited everywhere; `next lint` is gone: linting is ESLint 10 via flat `eslint.config.mjs` (`npm run lint` → `eslint .`); builds use Turbopack by default.


## Setup

1. `cp .env.example .env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from the Supabase dashboard (Project Settings → API).
2. Apply migrations to the project:
   ```bash
   supabase login
   supabase link --project-ref <project-ref>
   supabase db push
   ```
3. Enable auth providers in Supabase → Authentication → Providers: **Email (magic link)** and **Google**. Add `<app-url>/auth/callback` to the redirect allow-list.
4. `npm install && npm run dev`.

Without Supabase env vars the app shows a setup notice instead of fake data.

## Auth notes

- Sign-in methods: **magic link**, **password** (email + password tab) and **Google** via Supabase Auth (`@supabase/ssr` cookies; middleware refreshes the session).
- **Magic links are PKCE**: the browser that requests the link stores a verifier cookie, so the email link must be opened in that same browser. Opening it in another browser/device fails with `error=auth` (the login page explains why via `reason=`). Google sign-in has no such limit.
- Cross-device magic links use the `token_hash` flow: `/auth/confirm` handles `?token_hash=…&type=…` server-side with `verifyOtp`. Templates live in `supabase/templates/` and are declared in `supabase/config.jsonc`. **They cannot be pushed on the free tier with the default email provider** (`entitlement_required: auth.email_templates`): configure custom SMTP or upgrade, push a trimmed config containing only the `auth.email.template` block, and the cross-device flow starts working with no code change.
- Error reasons are surfaced on `/login?error=auth&reason=…` (mapped in `app/login/page.tsx`).

## Test accounts

`npm run seed:test-users` creates four confirmed accounts in the linked Supabase
project, wires roles on the sample venue, and prints fresh sign-in links
(no email sent, so the built-in rate limit doesn't apply):

| Account | Password | Role |
|---|---|---|
| `diner@dishlog.test` | `TestDiner123!` | diner: 2 seeded logs at Kora Bistro |
| `diner2@dishlog.test` | `TestDiner2!` | second diner (needed to reach the 3-voter threshold) |
| `owner@dishlog.test` | `TestOwner123!` | `venue_members` owner on Kora Bistro |
| `manager@dishlog.test` | `TestManager123!` | `venue_members` manager on Kora Bistro |

```bash
node scripts/seed-owner-fixtures.mjs                                            # demo reports + needs_review scan
SUPABASE_SERVICE_ROLE_KEY=... npm run seed:test-users                         # localhost:3000 links
SUPABASE_SERVICE_ROLE_KEY=... npm run seed:test-users -- --base https://menumapper.netlify.app
```

Idempotent: safe to re-run for fresh links. There is no platform-wide "super admin"
role yet; owner membership is the highest privilege in v1 (Phase 4 adds the console
that consumes it). `SUPABASE_SERVICE_ROLE_KEY` is server-only: never expose it.

Supabase's built-in email provider is capped at a couple of mails per hour; the login
form now explains that instead of showing the raw API error.

## Scripts

```bash
npm run verify            # typecheck + lint + unit tests + next build
npm run smoke             # boots next start on :3311 and checks the real routes
npm run test:e2e          # builds, boots next start on :3312, runs Playwright (functional + visual)
npm run test:e2e:only     # reuse an existing build / running server
npm run test:visual:update  # accept new screenshot baselines in tests/visual
```

### Browser tests (Playwright)

`tests/e2e` drives the production build in a 430x932 phone viewport: bottom nav
layout, token colours, chip and sheet behaviour, the dish sheet, the shared table
entry, the service worker reload path, and a signed-in flow (rate a dish, passport,
feed, settings). `tests/visual` compares viewport screenshots against the committed
baselines in `tests/visual/screens.spec.ts-snapshots/`; regenerate them on purpose
with `npm run test:visual:update` and look at the diff before merging.

The suite talks to the Supabase project in `.env.local`, so it is not run in CI.
The signed-in specs use the seeded accounts from `npm run seed:test-users`
(`diner@dishlog.test` by default, override with `E2E_EMAIL` / `E2E_PASSWORD`). The owner
console specs sign in as `owner@dishlog.test` and expect the demo reports and scan
created by `node scripts/seed-owner-fixtures.mjs` (idempotent, dev only).

Dev sign-in without email (rate limits don't apply, no inbox needed):

```bash
SUPABASE_SERVICE_ROLE_KEY=... node scripts/dev-login.mjs you@example.com
# prints a /auth/confirm?token_hash=... URL — open it in any browser
```

```bash
npm run dev        # dev server
npm run build      # production build
npm run typecheck  # tsc --noEmit
npm test           # vitest (pure logic + repo)
npm run lint       # next lint
node scripts/check-shared-table.mjs   # Phase 3 acceptance against the linked DB (two devices)
node scripts/check-owner-console.mjs  # Phase 4 acceptance (draft → publish, RLS, reports, stats)
node scripts/check-scan-pipeline.mjs  # Phase 5 acceptance (storage upload, scan jobs, approve → draft)
node scripts/check-manual-additions.mjs  # manual dish request + user-added places
node scripts/check-taxonomy.mjs       # taxonomy seeds ↔ TS parity, place/dish category validation, draft clone
node scripts/check-social.mjs         # profiles, follows, visibility RLS, blocks, likes, reports, community dish rating
node scripts/check-dish-families.mjs  # dish families: variant identity, RLS, draft clone with id remaps
node scripts/check-venue-claims.mjs   # owner claims: submit, RLS privacy, service-role review, ownership grant
node scripts/review-claims.mjs list   # operator queue: list | approve <id> [note] | reject <id> <reason> (service key)
```

CI runs lint, typecheck, tests and build on every push/PR, plus a `gates` job with
the repo gates below (`.github/workflows/ci.yml`).

### Repo workflow (task ledger, changelog, gates)

Every unit of work is tracked in `TASKS.yaml` with a timed session, and every
commit carries a `Task: T-###` trailer stamped by the installed commit hook. The
full rule is `.clinerules/task-tracking.md`; `AGENTS.md` summarises it.

```bash
npm run task:status                       # where am I: open session, totals, untracked issues
npm run task:ready                        # what can I start (the start gate)
npm run task:add -- --title "..." --type fix --internal
npm run task:triage -- T-002 --estimate-min 120 --area menu
npm run task:start T-002                  # opens the timed session
npm run task:stop -- T-002 --note "..."   # closes it, harvests commits and effort
npm run task:validate                     # ledger structural gate
npm run task:hooks                        # reinstall the commit hook (npm install does this)
python3 scripts/changelog.py add fixed "..."   # Unreleased entry
npm run style:check                       # no em dashes in authored text
python3 scripts/migrations.py verify --base origin/dev   # migration rules
```

The gates themselves:

```bash
npm run verify                            # typecheck + lint + vitest + next build
npm run smoke                             # boots next start on :3311
npm run style:check                       # no em dash in authored text (python3 scripts/no_em_dash.py --check)
npm run changelog:validate                # changelog format + package.json sync
npm run migrations:verify -- --base origin/dev
python3 scripts/tasks.py selftest         # the ledger engine's own checks
```

Rules live in `.clinerules/` (`task-tracking.md`, `pr-checks.md`, `migrations.md`,
`writing-style.md`); skill procedures in `.agents/skills/` and workflow runbooks in
`.agents/workflows/`.

## Structure

- `app/venues` venue discovery (search by name/area/cuisine)
- `app/venue/[slug]` menu, picks, profile tabs for one venue
- `app/table` shared-table entry (join with a code; start one from a venue page)
- `app/owner` + `components/owner` owner console: attention-first overview, draft menu editor with explicit save and a publish confirmation sheet, diner reports inbox and scans inbox
- `app/passport` opens your own `/u/[handle]` profile (the Passport nav slot)
- `app/login`, `app/auth/callback`, `app/auth/signout` auth (magic link + Google)
- `app/api/health` health/feature probe
- `components/ui` design primitives (`Button`, `IconButton`, `Chip`, `Tag`, `Card`, `StatCard`, `Stars`, `Avatar`, `ProgressBar`, `SegmentedControl`, `Banner`, `EmptyState`) plus `AppShell`/`AppBar` and the five-slot bottom navigation (Discover, Feed, Table, Passport, Settings; active slot derived from the pathname in `lib/nav.ts`)
- `lib/supabase/{client,server}.ts` browser + request-scoped clients (`@supabase/ssr`)
- `lib/supabase-repo.ts` postgres repo implementing `Repo`
- `lib/repo.ts` `Repo` interface, types, `LocalStorageRepo` (tests/offline reference)
- `lib/split.ts` bill maths, largest-remainder rounding (Phase 3 groundwork)
- `lib/verification.ts` community menu freshness thresholds
- `lib/transfer.ts` jSON export/import with zod validation
- `supabase/migrations` schema, RLS policies, seed sample venue

## Data rules worth knowing

- Money is integer minor units (paise).
- `user_dish_logs` is owner-only under RLS; flags (`reports`) are reporter-readable and venue-member-readable.
- Community verification: any signed-in diner with ≥1 log at the venue may vote `accurate` / `changed` once per menu version. 3 accurate votes → fresh; 1 changed vote → `menu_versions.stale_at` set (trigger), cron sweep comes in Phase 6.
- Sample venue (`is_sample = true`) is labelled in the UI; production venues are owner-entered.
- **Dish ids are per menu version, but logs no longer depend on them**: `dishes.venue_dish_id` maps every snapshot row onto the stable `venue_dishes` row, and logs/votes/ratings key on `venue_dishes.id`, so a republish keeps history. `npm run seed:test-users` still re-points its seeded logs at the published version.
- Owner flow: edits happen on a draft (`ensure_menu_draft` clones published), `publish_menu_version` archives the old version, publishes the draft and clears `stale_at`.
- **Taxonomy (migration 0013)**: curated lookup tables, `venue_kinds`, `cuisines`, `dish_categories` (public read, SQL-curated) + `venue_cuisines` M2M + `venues.city` / `price_band` / `dietary_profile`. `dishes`, per-menu `categories` and `dish_proposals` carry a `category_slug`; `ensure_menu_draft` clones it across versions. `create_venue` takes kind + up to 3 cuisines + city + price band; `propose_dish` takes a category. TS mirror: `lib/taxonomy.ts` (check-taxonomy.mjs asserts DB ↔ TS parity).
- **Places are added without ownership**: `create_venue` records `created_by` (rate limit 5 places / 24h) and grants nothing, no `venue_members` row. Ownership claim + verification ships in a later phase. Existing owners (seeded fixtures) keep working.
- **Community dishes**: any signed-in diner can suggest a dish (`propose_dish`: name, optional price, veg/non-veg, description, ≤5 photos). Other diners vote `confirm` / `dispute` (`vote_dish_proposal`, no self-voting). 3 distinct confirmations with no dispute → `verified`; any dispute → `disputed`. Duplicate names merge into a confirmation vote. Proposer can `withdraw_dish_proposal`. Verified community dishes are **rateable and reviewable** like menu dishes (same log sheet, keyed on `venue_dish_id`); they stay out of the venue's `menu_versions` snapshots, so they can't be checked off in the menu checklist yet.
- **Ownerless venues** (all user-added places, and the sample venue on a fresh DB): menu editing, publishing, report resolution, scan review and `owner_venue_stats` all raise `not_venue_member`; community votes and dish proposals still work. `reports` and diner scan requests for such venues queue with no consumer until ownership/claim exists.
- **Stable dish identity (migration 0014)**: `venue_dishes` is "dish at a venue": menu snapshots (`dishes`), community `dish_proposals` and `user_dish_logs` all point at it. Logs key on `venue_dish_id` (unique per user), so republishing a menu no longer orphans logs/reviews; `dish_id` is legacy/nullable (needed for community dishes, which have no menu-version row).
- **Owner claims (migration 0017)**: `create_venue` grants no membership, so a venue added by the community belongs to nobody until someone claims it. The venue page shows **Own this place?** to any signed-in non-member: it opens a short form (contact plus an optional proof note) and calls `submit_venue_claim`, which is rate limited to 5 claims per 24h and keeps one pending claim per venue and user. Claims are private: a user reads only their own, and the table has no insert/update/delete grant at all. An operator reviews the queue with `node scripts/review-claims.mjs list|approve|reject` (service role only: `review_venue_claim` is revoked from `anon` and `authenticated`). Approving upserts `venue_members` (owner, active) so the owner console opens up, and sets `venues.verification_status = 'verified'`, which shows as the **Verified owner** badge on the venue page. Rejecting grants nothing; the claimant sees the reason and can send another claim.
- **Dish families (migration 0016)**: a dish with variants is a `dish_families` row (never purchasable) plus one `dishes` row per variant, linked by `dishes.family_id` and labelled by `dishes.variant_label` (`Half`, `Full`, `Chicken`, ...). Every variant stays a normal dish, so it keeps its own price, dietary flag, availability, `venue_dishes` identity, logs, ratings, likes and cart line. Identity is composed as `Name (Label)` by `dish_identity_name`, so "Paneer Tikka (Half)" and "Paneer Tikka (Full)" are two identities and rate separately. Add-ons are `dish_family_addons` on the family (`price_delta_minor`, non-negative): they are price modifiers, never rateable, so they get no identity. `ensure_menu_draft` clones families, variants and add-ons with id remaps, so the family link survives a republish. A dish with no family is a family of one and behaves as before.
- **Social layer (authenticated-only, private by default)**: `profiles.handle/bio/city/is_public/require_follow_approval/default_log_visibility`; `follows` (asymmetric, `pending` until accepted for non-public/approval accounts); `blocks`; `log_likes`; `profile_favourites` (≤4); `content_reports`. Log visibility `private|followers|public` enforced by RLS via `can_view_log`; blocks hide profiles/logs both ways. RPCs: `follow_user`, `unfollow_user`, `respond_follow_request`, `block_user`/`unblock_user`, `like_log`/`unlike_log`, `set_favourites`, `report_content`, `get_profile`, `list_connections`, `list_blocks`. Rating aggregates (`venue_dish_ratings`, `log_like_counts`) run with invoker RLS so you only average what you can see.
- **Social UI**: `/u/[handle]` (stats, favourites, activity, follow/block), `/u/[handle]/connections` (followers/following + pending requests), `/feed` (activity from accepted follows, like/report), `/settings` (handle/bio/city/visibility/approval/blocks), venue page "Recent reviews" + per-dish ★ averages, community dishes are now rateable/reviewable.
- **People search**: Discover has a "Find people" field. It runs two lookups and merges them (`lib/people.ts`, `socialApi.searchPeople`): an RLS-filtered fuzzy match on `profiles` for public accounts (handle or display name), and an exact handle lookup through `get_profile`, which also resolves a private account (shown as "private profile": its passport is locked, the follow control still works). Blocked handles are dropped from both. Guests see a sign-in prompt because the directory returns nothing to anon. No migration: `is_public` defaults to false, so most accounts are only reachable by their exact handle.
- **Theme and loading**: the palette is CSS variables in `app/globals.css` (`--ink-rgb` and friends) and `tailwind.config.js` reads them, so a `prefers-color-scheme: dark` block flips every screen, sheet, chip and toast; there is no in-app toggle. Route `loading.tsx` files (Discover, a venue, `/table`, `/table/[code]`) render skeleton cards. Signed-in routes deliberately have no loading file: streaming a shell would swallow their server redirect, and `npm run smoke` checks those redirects.
- **Client cache**: every tab route is `force-dynamic`, and Next keeps a dynamic segment in the client router cache for 0 seconds by default, so the bottom nav refetched the page it had just left. `experimental.staleTimes` in `next.config.js` sets 30 seconds for dynamic and 300 for static: a revisit renders from cache, and anything that changes data calls `router.refresh()`, which bypasses that cache. Measured with Playwright: RSC requests per tab switch were 1, 2, 1, 1, 1 before and 1, 1, 0, 0, 0 after.
- **Share and previews**: `lib/share.ts` builds the payload (path, title, sentence, native-sheet-or-clipboard) for a venue, a review and a table. Review links open `/u/<handle>#log-<id>`; `generateMetadata` fills the preview for a venue, a passport and a table code, `app/opengraph-image.tsx` is the fallback card, and `metadataBase` reads `NEXT_PUBLIC_SITE_URL`. Hidden and missing profiles get a neutral preview so the card never confirms a handle exists.
- Offline is read-only: cached pages render, mutations are disabled with a banner.
