<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project: DishLog (menumapper)

Multi-venue menu checklist and shared table bill-split app. Next.js 16 (App
Router, Turbopack) + React 19 + TypeScript + Tailwind, backed by Supabase (Postgres,
Auth, RLS). Node 22 on CI and Netlify. Tests are vitest. `README.md` is the source
of truth for phases, scripts, the seeding flow and the data rules.

```bash
npm install            # install (runs `prepare`, which installs the commit hook)
npm run dev            # dev server on :3000
npm run verify         # typecheck + lint + vitest + next build
npm run smoke          # boots next start on :3311 and checks the real routes
npm run lint           # ESLint 10 (flat config)
npm run typecheck      # tsc --noEmit
npm test               # vitest
```

## Task Tracking: read before any work

No work starts untracked. Full rule: `.clinerules/task-tracking.md`; verb reference:
`.agents/skills/tasks/SKILL.md` (`npm run task:status` first).

1. `npm run task:status`: resumes or closes an open session, reports how many
   triaged rows are **not startable**, and lists untracked GitHub issues (adopt
   them: `python3 scripts/tasks.py intake`).
2. Find it (`npm run task:find "<words>"`) or create and triage it
   (`python3 scripts/tasks.py add --title "…" --type fix --internal` then
   `triage <T-###> --estimate-min <n> --area <category>`), status `triaged`
   before any branch or edit exists. npm swallows flags unless they follow `--`,
   so verbs with flags run through `python3 scripts/tasks.py` (or
   `npm run task:x -- <flags>`).
3. `npm run task:ready`: **before starting anything.** A row is startable only
   when it is `triaged`, estimated, classified (`--area`), linked to an issue or
   marked `internal: true`, and unblocked. `start` refuses an unready row and
   prints why; `--force` overrides. Milestones are not required here yet
   (`REQUIRE_MILESTONE = False` in `scripts/tasks.py`).
4. `npm run task:start <T-###>` opens the timed session and sets **in-progress**.
   Saying **"track bug …"** runs the whole find-or-create-issue-and-start flow in
   one step.
5. Every commit carries a `Task: T-###` trailer. The installed hook stamps it and
   refuses commits while no session is open (a commit staging only `TASKS.yaml` is
   exempt).
6. `python3 scripts/tasks.py stop <T-###> --note "…"` closes the session, attaches
   the PR its commits belong to, and moves the row to **review**.
   `npm run task:validate` must pass before push, and `task:report` totals go in
   the PR.
7. **Decompose at pickup**: before `task:start` on a task estimated at 2400 min or
   more (Tier 1+) or with several independent deliverables, split it into 2 to 6
   linked subtasks (`python3 scripts/tasks.py add --title "…" --parent T-…`),
   **asking first** beyond three, then start a child, never the umbrella.

## Quality Gates

```bash
npm run verify                                            # typecheck + lint + tests + build
npm run smoke                                             # real routes against next start
python3 scripts/changelog.py validate                     # changelog format + package.json sync
python3 scripts/no_em_dash.py --check                     # writing style gate
python3 scripts/migrations.py verify --base origin/dev    # migration rules (CI runs this too)
python3 scripts/tasks.py validate                          # ledger gate (CI runs this too)
```

## Writing style

No em dashes (U+2014) in anything we write: docs, README, CHANGELOG, UI copy,
comments, commit messages, PR and issue bodies, replies. Use a comma, a colon,
parentheses, or two sentences instead. Full rule and examples:
`.clinerules/writing-style.md`. `next dev` writes its own blocks into this file
between its `BEGIN`/`END` markers; those lines are exempt from the gate, everything

## Changelog

`CHANGELOG.md` is Keep a Changelog + SemVer. The `## [Unreleased]` section at the
top is the live accumulation point: add every user-facing change there the moment it
lands (skill: `.agents/skills/changelog/SKILL.md`).

```bash
python3 scripts/changelog.py add <added|changed|fixed|performance|security> "<entry text>"
python3 scripts/changelog.py current        # Unreleased version + per-group counts
python3 scripts/changelog.py backfill       # commits not yet reflected
python3 scripts/changelog.py release 0.2.0  # finalize Unreleased + open a fresh section
python3 scripts/changelog.py validate       # gate: format + package.json sync
```

Map Conventional Commits to a group: `feat` to Added, `fix` to Fixed, `perf` to
Performance, `refactor` / `style` / `docs` (user visible) to Changed, `security` to
Security. Skip `chore` / `build` / `ci` / `test` with no user impact.

## Database Migrations

Migrations live in `supabase/migrations/` and are applied with the Supabase CLI
(`supabase link` + `supabase db push`) against the shared project. Full rules:
`.clinerules/migrations.md`. The short version:

1. **An applied migration is immutable.** Never edit or delete one: add a new
   migration. `supabase_migrations.schema_migrations` records versions, so an edit
   silently misses every environment that already ran it.
2. **Every migration is idempotent** (`if not exists`, `create or replace`,
   `drop … if exists`, guarded `do $$ … $$` blocks). `create policy` has no
   `if not exists`: drop it first or guard it.
3. **Number above the current maximum**, named
   `YYYYMMDDHHMMSS_lower_snake_case.sql`; `supabase db push` only appends, so a
   lower number is skipped.
4. **Do not widen grants on `profiles`**, and every `security definer` function keeps
   `set search_path = public` and checks `auth.uid()` itself.
5. **RLS on every new table**, written in the migration that creates it.

```bash
supabase migration new add_thing
python3 scripts/migrations.py verify --base origin/dev
```

`baseline` compares local versions against a project's recorded history; repair
rewrites history only and never runs DDL, so confirm the change exists before
recording a version.

## Issue Triage & Delivery

Working a GitHub issue (survey open issues, ask which one first, labels, branch,
fix, PR): follow `.agents/workflows/issue-triage.md`. One issue = one branch = one PR,
and one ledger row per issue: `python3 scripts/tasks.py attach <N>` claims it and
opens the timed session.

PRs target `dev`, the integration branch; `main` is the release branch that Netlify
builds. Both are protected by rulesets: no direct pushes, PR required, `checks` and
`gates` CI jobs required, and `main` only moves through a release PR from `dev`.
Because GitHub auto-closes issues only on default-branch merges and `main` is the
default branch, a `Fixes #<N>` line closes the issue when the release PR merges, so
close shipped issues by hand at release time (`gh issue close <N> --comment
"Shipped via PR #<N>"`). `pr-metadata` sets labels, milestone and assignee; this
repo has no project board, so it prints `project: skipped`. Procedure:
`.agents/skills/pr/SKILL.md`, checklist: `.clinerules/pr-checks.md`.

## Landing the Plane (Session Completion)

**MANDATORY WORKFLOW:**

0. **Close the task first**: `python3 scripts/tasks.py stop <T-###> --note "…"`
   records the session's time and effort (harvested from git) and
   `npm run task:validate` must pass: CI fails a PR whose commits lack a
   `Task: T-###` trailer or whose task is
   not in `review`/`done` with recorded time **at HEAD**. Commit the ledger close-out
   too (`git add TASKS.yaml && git commit -m "chore(tasks): close T-###"`): a commit
   staging only `TASKS.yaml` needs no open session and gets no trailer.
1. **Run quality gates**: `npm run verify && npm run smoke`, plus
   `python3 scripts/no_em_dash.py --check` and
   `python3 scripts/migrations.py verify --base origin/dev` when migrations moved.
2. **Update CHANGELOG.md**: add an entry for meaningful changes via
   `python3 scripts/changelog.py add <group> "..."`.
3. **Update package.json**: keep `version` in sync with the changelog
   (`python3 scripts/changelog.py validate`).
4. **Commit changes**: conventional commit message.
5. **PR metadata**: `python3 scripts/tasks.py pr-metadata <PR#> --dry-run` then
   `--apply`. Never raise a bare PR.
6. **PUSH TO REMOTE**: this is MANDATORY.
7. **Verify**: all changes committed AND pushed.

**CRITICAL RULES:**

- Work is NOT complete until `git push` succeeds
- Work is NOT tracked until `npm run task:status` shows no open session
- NEVER force push `main` or `dev`
- NEVER push directly to `main` or `dev`: both are protected, open a PR into `dev`
- NEVER run `npm run deploy:publish` as part of a PR: the release merge into `main`
  builds a Netlify deploy, and promotion is a deliberate step
- NEVER edit an applied migration
- NEVER stop before pushing
- NEVER say "ready to push when you are": YOU must push

we author here is not.
