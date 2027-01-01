# Task Tracking (MANDATORY, before any work)

Source of truth: `TASKS.yaml`, owned by `scripts/tasks.py`. Every unit of work is
a row; every working session is a timestamped entry on that row; every commit
carries a `Task: T-###` trailer stamped by an installed `prepare-commit-msg`
hook; CI re-validates on every PR. AGENTS.md only points here, **this rule is
the gate, and no task may start until these steps have run.**

## Before starting anything

1. `npm run task:status`: it reports the open session, totals, and any
   **untracked GitHub issues**. If a session is already open, resume it or close
   it (`npm run task:stop <id>`) first; two open sessions fail validation.
2. If it reports untracked issues, adopt them before any other work:
   `python3 scripts/tasks.py intake --dry-run` (show what would change) then
   `python3 scripts/tasks.py intake`. Issues filed directly on GitHub land here,
   they become `triaged` rows (or `done` records if already closed) without
   asking, because the ledger is the union of local tasks and GitHub issues.
3. Identify the task: `npm run task:find "<words>"`. Not found, create it and
   classify it (`status: triaged` is required before any branch or edit exists):
   ```bash
   python3 scripts/tasks.py add --title "…" --type <feat|fix|refactor|perf|docs|infra|research|task>
   python3 scripts/tasks.py triage <T-###> --estimate-min <n> [--tier 0|1|2] --area <category> \
       [--blocked-by T-00x]
   ```
   (npm swallows flags unless they follow `--`, so `npm run task:add -- --title …`
   works too; verbs with flags are shown here as `python3 scripts/tasks.py …`.)
   Both commands mirror the row immediately: `gh-sync` creates or relabels the
   issue, `sync-details` writes its details block. `TASKS_NO_SYNC=1` turns that
   off (CI, tests, offline); a missing `gh` or an exhausted quota prints
   `sync: skipped (…)` and never blocks the ledger write.
4. `npm run task:ready`: **the start gate**, and the shape of the queue. It scans
   the **triaged** set by default, because that is the "can I start this now" set
   (`--all` widens the scan to backlog rows, which are ungroomed by design). A
   row is startable only when it is `triaged` (or already in `review`, for a
   follow-up session), estimated, classified (`--area`), linked to an issue (or
   `internal: true`), and unblocked.
   `start` refuses an unready row and prints the reasons (`--force` overrides),
   and `validate` **fails** on an unready `triaged` row, so the CI `tasks` job
   enforces it on every PR.

   This repo has no release trains (milestones) yet, so a milestone is **not**
   part of readiness here: `REQUIRE_MILESTONE = False` in `scripts/tasks.py`.
   Flip it to `True` once milestones exist and `ready`, `start` and `validate`
   all pick the check up from that one constant.
5. `npm run task:start <T-###>`: opens the timed session and sets the row
   **in-progress**. Refuses when the row is not ready, when another session is
   open (WIP limit 1), or when the row is a decomposed umbrella.

## Trigger phrases (say these instead of narrating intent)

| you say | the agent does |
| --- | --- |
| `track bug <description>` | `tasks.py track bug "<description>" [--area …]`: dedupes against **both** the ledger and GitHub, then creates/attaches and starts the clock |
| `track feature …` / `track task …` | same, `type` feat/task, `enhancement` label |
| `track #180` / `track T-006` | `tasks.py attach <ref>`: no search, no creation |
| `track new bug …` | `track --new`: skips the search and files it |
| `track <anything> --dry-run` | prints the match decision and the issue it *would* file; writes nothing |

`track` scoring: at or above 0.75 it attaches (a closed match attaches as a
*recurrence*, never refilled); 0.45 to 0.75, or two candidates within 0.1,
**stop and ask the user which candidate**, never attach to a lookalike; below 0.45
it creates. Always show the `DECISION` line and why (candidate, score, state)
before continuing.

## While working

- Commits must carry a `Task: T-###` trailer. The installed hook stamps it from
  the open session and **refuses a commit when no session is open**
  (`git commit --no-verify` / `SKIP_TASK_HOOK=1` are the escape hatches: record
  the time manually if you use one).
- Never edit `TASKS.yaml` by hand: use `start` / `stop` / `set-status` / `note` /
  `record-session`. `validate` rejects a file that is not canonical. A back-fill
  recorded twice is corrected with `record-session … --replace` (it drops the
  closed sessions the new window overlaps): without it an overlap is a hard
  `validate` failure with no way back.
- `done` means shipped, and shipped needs proof: a commit or PR ref somewhere, or
  a row whose time was never measured (`time_source: none|reconstructed`).
- Scope grew, `npm run task:note <id> "…"`; genuinely new scope, a new task.

### The ledger is one file, so branches collide

Row ids are allocated above the local max **and** the base branch's, so a branch
cut before `main` moved on cannot mint an id `main` just used. Two branches cut
from the same base still can, and an older copy silently **reverts** rows it never
saw, and `validate` reads one file and cannot see any of it. So after a rebase, or
before a PR:

```bash
python3 scripts/tasks.py validate-merge --base origin/main   # collisions FAIL, reverts warn
python3 scripts/tasks.py renumber <T-id> --next              # the sanctioned repair
```

Re-derive the affected rows with the tooling: never resolve a ledger conflict by
taking one side wholesale. `TASKS_BASE_REF` moves the allocation base. CI runs
`validate-merge` on every PR.

### One writer per surface

The ledger is the source of truth; GitHub is a **projection**, with exactly one
writer per field:

| Surface | Writer | Scope it may touch |
| --- | --- | --- |
| issue `status:*` labels | `gh-sync` | the row's own issue |
| issue body details block | `sync-details` | between the `task-details` markers |
| PR labels, milestone, assignee | `pr-metadata` | the PR's own metadata |

This repo has no GitHub project board, so `pr-metadata` and `sync-details` print
`project: skipped: no board configured` and everything else still works. Never run
two sync verbs from two sessions at once: the second pass sees the first one's
half-finished state and the two fight.

## Closing

- `python3 scripts/tasks.py stop <T-###> --note "…"` closes the session and harvests
  proof
  and effort (commits, files, insertions/deletions) from git. It resolves the PR
  **from that session's own commits** (`/commits/<sha>/pulls`), attaches it to the
  row, and moves `in-progress → review`. With no resolvable PR (the PR was opened
  afterwards, or the session was verify-only) `stop` prints the command to finish
  the job: `python3 scripts/tasks.py attach-pr <T-###> <PR#>`.
- **Then commit the close-out**: `git add TASKS.yaml && git commit -m
  "chore(tasks): close T-###"`. A commit that stages *only* `TASKS.yaml` needs no
  open session and gets no trailer, that is how `stop`, `intake` and `gh-sync`
  writes reach the repo. Skip this and `validate` warns that the ledger is dirty
  while `validate-commits` fails, because the gate judges status **at HEAD**.
- Status machine: `triaged → in-progress → review → done`, plus `blocked`,
  `parked`, `wontfix`; `set-status` refuses illegal jumps and refuses `done`
  without proof.
- `python3 scripts/tasks.py doctor` must report no drift (ledger to issues, both
  directions; it needs `gh`), and `npm run task:validate` must pass before every
  push.

## Before a PR

```bash
git add TASKS.yaml && git commit -m "chore(tasks): close <T-###>"  # ledger-only, no session needed
npm run task:validate                                          # structural gate (CI runs this too)
python3 scripts/tasks.py validate-commits --base origin/main    # trailers + status at HEAD
python3 scripts/tasks.py report                                 # time rollup: paste totals into the PR
```

CI fails the PR if any commit lacks a `Task: T-###` trailer, names an unknown
task, or if that task is not in `review`/`done` with recorded time.

## Hierarchy: subtasks

`parent: T-###` links a task under another (its issue becomes a GitHub
sub-issue). It is a *different graph* from `blocked_by`: parent is work
breakdown, `blocked_by` is dependency; both are kept acyclic by `validate`.

- **Decompose at pickup, not at triage.** Before `start` on a task whose estimate
  is at least 2400 min (Tier 1+) or whose body holds several independent
  deliverables: split it into 2 to 6 subtasks, each independently shippable with
  its own estimate:
  ```bash
  python3 scripts/tasks.py add --title "…" --parent T-006 --estimate-min <n>
  python3 scripts/tasks.py triage <child> --area <category>
  python3 scripts/tasks.py gh-sync              # creates the issues + --parent links
  ```
  **Ask the user before creating more than three**, or when the split is a
  judgement call. Then `start` the *first child*: `start` on a parent that has
  children is refused ("decomposed umbrella").
- Nothing is pre-decomposed: a flat backlog is valid.
- Never let a parent close with children open (`validate` fails it), and never let
  a child be `internal` under an issue-backed parent (`validate` fails that too).
- Inspect with `python3 scripts/tasks.py tree` or `children <T-id>`; move with
  `reparent <T-id> --parent …` or `--detach`.

## Verbs

`status · find · add · triage · ready · start · stop · attach-pr ·
record-session · set-status · note · track · attach · intake · import-todo ·
gh-sync · sync-details · reconcile · doctor · report · children · tree · reparent ·
validate · validate-commits · validate-merge · renumber · fmt · install-hooks ·
selftest`

`python3 scripts/tasks.py <verb> -h` for flags.

