# PR Checklist (MANDATORY)

Applies whenever raising a PR. Do not open the PR until every applicable item
passes. PRs target `dev`, the integration branch; `main` is the release branch
Netlify builds (auto publishing is off, so a merge builds a deploy without
promoting it). Both are protected by rulesets: no direct pushes, PR required,
`checks` and `gates` CI jobs required. `main` only moves through a release PR from
`dev`.

## 0. Task trailer and PR metadata (MANDATORY)

```bash
python3 scripts/tasks.py stop <T-###> --note "…"      # closes the session, harvests proof/effort
git add TASKS.yaml && git commit -m "chore(tasks): close <T-###>"
python3 scripts/tasks.py pr-metadata <PR#> --dry-run  # show the derived plan
python3 scripts/tasks.py pr-metadata <PR#>            # apply it
```

`pr-metadata` resolves the task from the `Task: T-###` trailers and sets labels
(status, type, `category:<area>`, one `size:*`), the milestone when the row or its
issue has one, the assignee, and a bare `Fixes #<N>` line for every linked issue.
There is no project board here, so it prints `project: skipped: no board
configured`. Details, failure modes and the issue link rules live in
`.agents/skills/pr/SKILL.md`.

Every commit carries `Task: T-###`; the hook stamps it. A commit staging only
`TASKS.yaml` is exempt.

## 1. Quality gates: run all, must pass

```bash
npm run verify                                    # typecheck + lint + vitest + next build
npm run smoke                                     # boots next start on :3311, checks real routes
python3 scripts/changelog.py validate             # changelog format + package.json sync
python3 scripts/no_em_dash.py --check             # writing style gate
python3 scripts/migrations.py verify --base origin/dev   # only if supabase/migrations changed
```

CI (`.github/workflows/ci.yml`) runs all of these on every push and PR: catch
failures locally first.

## 2. Changelog updated

- Every user-facing change gets an entry in `## [Unreleased]`:
  `python3 scripts/changelog.py add <added|changed|fixed|performance|security> "..."`
- `python3 scripts/changelog.py validate` must exit 0.
- `package.json` version stays in sync with the changelog.

## 3. README updated

If the PR changes user-visible behavior, a script, an env var or a deploy step,
update `README.md`. Skip only for pure internals.

## 4. Migrations

- A migration that has been applied is **immutable**. Never edit or delete one:
  change the schema with a new migration.
- New files are named `YYYYMMDDHHMMSS_lower_snake_case.sql` with a number above the
  current maximum, and every statement must be safe to run twice. Full rules:
  `.clinerules/migrations.md`.
- Supabase rules (RLS policies, `security definer` RPCs, grant statements) are the
  part of a migration a reviewer cannot eyeball: say in the PR body what the policy
  now allows and who is allowed to do it. A function granted to `anon` gets a
  sentence explaining why an unauthenticated caller may run it.

## 5. Tests

- New logic in `lib/` gets a vitest test next to it (`*.test.ts`); the split maths,
  verification thresholds, taxonomy and transfer code are the highest value targets.
- UI changes: `npm run verify` must still pass and the flow must be clickable in
  `npm run dev` (state which flow you walked in the PR).
- Acceptance scripts that hit the linked Supabase project (`scripts/check-*.mjs`)
  need `SUPABASE_SERVICE_ROLE_KEY`: run the matching one when the PR touches that
  area, and say which you ran.

## 6. Env vars

If the PR adds or renames an env var, update `.env.example` and note it in the PR
body. `SUPABASE_SERVICE_ROLE_KEY` is server-only: never expose it to the client.

## 7. PWA and offline

Anything that changes data loading must still degrade to the read-only offline
cache, and mutations must stay disabled behind the banner while offline.

## Project-specific checks

- **PR template**: always use `.github/PULL_REQUEST_TEMPLATE.md`.
- **Conventional commits**: `feat|fix|perf|refactor|docs|test|chore`: the type maps
  to the changelog group.
- **Next.js 16 specifics**: `proxy.ts` (not `middleware.ts`), async `cookies()`,
  `params` and `searchParams`, ESLint 10 via `eslint.config.mjs`, Turbopack builds.
- **Accessibility and theme**: new UI is keyboard reachable and works in light and
  dark themes.
- **Deploy**: never run `npm run deploy:publish` from a PR. Promotion is a
  deliberate step after the change is verified on the deploy preview.
