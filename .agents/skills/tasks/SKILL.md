---
name: tasks
description: 'Task tracking for menumapper: TASKS.yaml ledger, timed sessions, status machine, GitHub issue dedupe. Triggers: "track", "track bug", "track this", "start task", "stop task", "time spent", "how long did", "triaged", "which tasks are open", "task report". Drive it with python3 scripts/tasks.py (status, find, add, triage, ready, start, stop, record-session, set-status, note, track, attach, intake, import-todo, gh-sync, sync-details, reconcile, doctor, report, validate, validate-commits, validate-merge, fmt, install-hooks, selftest) or the npm run task:* wrappers.'
---

# Task Tracking (menumapper)

`TASKS.yaml` is the single source of truth for what is being worked on, in which
state, and how much time and effort it took. It is a *union*: rows created by
`track` / `add` here **and** issues raised directly on GitHub (`intake`). The file
is owned by `scripts/tasks.py`: never edit it by hand.

## Golden rules

1. **No untracked work.** Every unit of work needs a row *before* the first edit,
   and exactly one open session while it is in progress (WIP limit 1).
2. **Time is measured, not claimed.** Sessions come from `start` / `stop`; `stop`
   harvests commits, files and lines from git as effort proof. Back-fills use
   `record-session --reconstructed`, visibly marked (`measured: false`,
   `time_source: reconstructed`) so measured and inferred time never blend.
3. **One issue per row, one row per issue.** `validate` hard-fails on duplicates,
   `doctor` proves 1:1 coverage against GitHub.
4. **Dedupe before creating.** `track` scores the ledger and all GitHub issues;
   ambiguity means asking, never a guess. `--dry-run` shows the decision first.
5. **Labels are not the record.** They say what *kind* of row it is; the estimate,
   tier and blockers live in the ledger. `sync-details` mirrors the row onto GitHub
   between `<!-- task-details:begin/end -->`, so hand-written prose survives.
6. **Structural integrity over prose.** `validate` (and CI) enforce canonical form,
   status legality, session arithmetic, blockers and WIP.

## Status machine

```
backlog → triaged → in-progress → review → done
     ↑↓ blocked / parked / wontfix (anywhere legal)
```

| status | means | advanced by |
| --- | --- | --- |
| `triaged` | classified, estimated, nothing started | `triage`, `track`, `intake` |
| `in-progress` | a session is open (validate: exactly one open) | `start` |
| `review` | PR open, waiting on merge | `stop` / `attach-pr` |
| `done` | merged or closed, with proof or `time_source: none\|reconstructed` | `set-status`, `reconcile --apply` |
| `blocked` / `parked` / `wontfix` | deliberately not moving | `set-status` |
| `backlog` | filed, not yet groomed | `triage` |


## Definition of ready (one function, three gates)

`readiness_issues()` is the single source: `start` refuses on it, `ready` prints
it, `validate` fails on it. A row is startable when it is:

- `triaged` (or `review`, for a follow-up session)
- estimated (`estimate_min > 0`)
- classified (`area` set: it becomes the `category:*` label)
- linked to an issue, or `internal: true`
- unblocked: every `blocked_by` entry is `done` / `wontfix`

A milestone is **not** part of readiness in this repo: `REQUIRE_MILESTONE = False`
in `scripts/tasks.py`, because there are no release trains yet. Flip it to `True`
when milestones exist and all three gates start enforcing it. `--force` on `start`
overrides everything.

`internal: true` is how work that will never have a GitHub issue stays legal: the
three seeded backlog rows (Phase 6 harden, security review, Phase 7 rollout) are
internal for that reason.

## Verb reference

| intent | command |
| --- | --- |
| Where am I? open session, totals, untracked issues | `npm run task:status` |
| What can I start? (the start gate) | `python3 scripts/tasks.py ready [--strict] [--all]` |
| Search rows | `python3 scripts/tasks.py find "social feed"` |
| Find-or-create issue + row, start timing | `python3 scripts/tasks.py track bug "…" [--area --severity --issue --id --new --dry-run --no-start --local --body]` |
| Attach to `#180` / `T-006` and start | `python3 scripts/tasks.py attach 180` |
| Adopt issues filed on GitHub | `python3 scripts/tasks.py intake [--state all] [--dry-run]` |
| Attach a PR to a row | `python3 scripts/tasks.py attach-pr <T-###> <PR#>` |
| Ledger to GitHub (create missing issues, mirror labels) | `python3 scripts/tasks.py gh-sync [--dry-run] [--status-only]` |
| Ledger to GitHub (issue body, details block) | `python3 scripts/tasks.py sync-details [--dry-run] [--issue N]` |
| GitHub state to status | `python3 scripts/tasks.py reconcile [--apply]` |
| Ledger and GitHub drift proof | `python3 scripts/tasks.py doctor [--json]` |
| Time and estimate rollup | `python3 scripts/tasks.py report [--since 2026-12-01] [--json]` |
| Structural gate | `python3 scripts/tasks.py validate` |
| Commit gate | `python3 scripts/tasks.py validate-commits --base origin/main` |
| Merge sanity (id collisions, reverts) | `python3 scripts/tasks.py validate-merge --base origin/main` |
| Back-fill a session | `python3 scripts/tasks.py record-session <id> --start … --end … --reconstructed --proof <sha>` |
| Reinstall the commit hook | `npm run task:hooks` |
| Engine self-check | `python3 scripts/tasks.py selftest` |
| PR labels, milestone, assignee, issue link | `python3 scripts/tasks.py pr-metadata <PR#> [--dry-run]` |

## Failure modes

| symptom | cause | fix |
| --- | --- | --- |
| `not canonical` | hand edit or derived drift | `python3 scripts/tasks.py fmt` |
| `WIP limit 1` | another row is `in-progress` | `stop` it, or `set-status … parked` |
| `T-0xx is not ready to start` | not triaged, no estimate, no area, no issue and not internal, or blocked | fix the listed reasons, or `start --force` on purpose |
| `no issue and not internal` (validate FAIL) | a row has neither | link an issue, `gh-sync` one, or add `internal: true` |
| `no PR found for this session's commits` | PR opened after the session closed, or no commits | open the PR, then `attach-pr T-0xx <PR#>` |
| commit refused by hook | no open session | `npm run task:start <id>` (escape: `--no-verify`) |
| `validate-commits` FAIL | missing `Task:` trailer, or the task is not `review`/`done` **at HEAD** | `task:stop <id>`, then commit `TASKS.yaml` (ledger-only, needs no session) |
| `TASKS.yaml has uncommitted changes` (WARN) | `stop`'s close-out not committed | `git add TASKS.yaml && git commit -m "chore(tasks): close <id>"` |
| `doctor: … no ledger row` | issue filed on GitHub outside `track` | `npm run task:intake` |
| `project: skipped: no board configured` | expected: this repo has no board | nothing to do |
| `sync: skipped (…)` | `TASKS_NO_SYNC=1`, or `gh` missing or throttled | nothing to do, the ledger write already happened |
| `start` says "decomposed umbrella" | the row has children | `start` a child instead (`python3 scripts/tasks.py tree`) |
| ambiguous `track` (exit 3) | candidate in the 0.45 to 0.75 band | show candidates, ask, or rerun with `--new` |

