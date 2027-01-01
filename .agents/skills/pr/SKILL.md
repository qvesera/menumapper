---
name: pr
description: 'Raising a PR in menumapper: task trailer and close-out, the template body, labels/milestone/assignee/issue-link via pr-metadata, the changelog and verification gates. Triggers: "raise a PR", "open a PR", "PR checklist", "PR metadata", "label the PR", "milestone the PR", "link the issue to the PR", "who owns this PR".'
---

# PR Procedure (menumapper)

One PR per task, one task per PR. `.clinerules/pr-checks.md` is the checklist;
this skill is the how-to. PRs target `dev`, the integration branch. `main` is the
release branch and the default branch, and it is what Netlify builds (`menumapper`,
deployed to `menumapper.netlify.app` with auto publishing off). Both branches are
protected: no direct pushes, PR required, `checks` and `gates` required.

## 1. Before you push

```bash
python3 scripts/tasks.py stop <T-###> --note "…"     # closes the session, harvests proof/effort
git add TASKS.yaml && git commit -m "chore(tasks): close <T-###>"   # ledger-only, no session needed
npm run task:validate
python3 scripts/tasks.py validate-commits --base origin/dev
```

Every commit must carry `Task: T-###` (the hook stamps it; ledger-only commits are
exempt). CI fails the PR if any commit lacks a trailer or if the task is not
`review`/`done` **at HEAD**.

## 2. The PR itself

- Branch from `origin/dev`: `git switch -c fix/<symptom> origin/dev`, or
  `gh issue develop <N> --base dev --checkout` when the row has an issue.
- Body: `.github/PULL_REQUEST_TEMPLATE.md`, always. Title: Conventional
  (`feat|fix|refactor|perf|docs|chore:`), subject explains the change.
- The body carries `Fixes #<N>` **alone on its line**, the root cause with
  `path:line`, the exact commands you ran and their result, and the `Task: T-###`
  id. Paste `python3 scripts/tasks.py report` totals for non-trivial PRs.
- Branch naming: `<type>/<slug>` with the type from Conventional Commits and a
  kebab-case slug that names the symptom, at most five words, no issue number.

## 3. Metadata: labels, milestone, assignee, issue link

```bash
python3 scripts/tasks.py pr-metadata <PR#> --dry-run   # show the plan first
python3 scripts/tasks.py pr-metadata <PR#>             # apply (idempotent)
```

`pr-metadata` resolves the PR's task rows from `Task: T-###` trailers (plus rows
already stamped `pr:`) and derives:

| field | rule |
| --- | --- |
| labels | row status label + type (`bug` / `enhancement` / `documentation`) + `category:<area>` + one `size:*`; stale `size:*` / `status:*` are replaced, everything else untouched |
| `size:*` | from `estimate_min`: **xs** up to 60m, **s** up to 240m, **m** up to 960m, **l** up to 2400m, **xl** above (labels created on demand) |
| milestone | row `milestone`, else its issue's, else the earliest open release train, else none |
| assignee | row `assignee` (default `qvesera`) |
| issue link | a bare `Fixes #<N>` line is written into the body when one is missing |
| project | `project: skipped: no board configured`: this repo has no Projects board, and nothing else depends on one |

There is **no `pr-metadata` workflow in this repo yet**: labels first have to exist
(`gh label list`), and release trains do not. So `pr-metadata` is a **local step**
you run when you open the PR. Wire `.github/workflows/pr-metadata.yml` up when the
label families and a milestone exist; until then, `python3 scripts/tasks.py
pr-metadata <PR#>` is the whole procedure.

### 3.1 The issue and PR link

- GitHub has no API for the Development sidebar link: it comes from a closing
  keyword in the PR body, and the keyword must be **alone on its line**. `Fixes
  #257` links; `Closes #186 (parent umbrella)` is only a mention.
- GitHub turns that keyword into a real Development link and auto-closes on merge
  only when the PR targets the default branch, and here the default branch is
  `main` while PRs target `dev`. So on a `dev` PR the keyword is a cross-reference:
  the issue closes when the release PR (`dev` → `main`) merges, and until then close
  it by hand at ship time (`gh issue close <N> --comment "Shipped via PR #<N>"`). Do
  not leave a shipped issue open: `reconcile` demotes a `done` row whose issue is
  still open.
- No tracked task means it derives nothing and guesses nothing. Fix the missing
  `Task:` trailer instead.

## 4. Gates

Run `.clinerules/pr-checks.md` end to end: `npm run verify`, `npm run smoke`,
changelog, README, migrations, tests, env vars, offline behaviour, PR template.
A PR that touches `supabase/migrations/` also runs
`python3 scripts/migrations.py verify --base origin/dev`.

## 5. After merge

Merging a feature PR into `dev` runs CI on `dev` and makes Netlify build a deploy
preview for the branch. Merging a release PR (`dev` → `main`) builds a deploy from
`main` without promoting it. Promotion is deliberate and never part of a PR:

```bash
npm run deploy:publish -- --yes    # promotes the newest ready deploy (needs --yes)
```

## 6. Verify

```bash
gh pr view <N> --json labels,milestone,assignees,state,baseRefName
python3 scripts/tasks.py validate --json 2>/dev/null || python3 scripts/tasks.py validate
gh pr checks <N>
```

## 7. Failure modes

| symptom | cause | fix |
| --- | --- | --- |
| `pr-metadata: … carries no tracked task` | a commit lacks its `Task:` trailer | `task:start`, amend the trailers, rerun |
| `pr-metadata: PR #N does not reference #M` | the body has no bare `Fixes #M` line | rerun `pr-metadata <N>` |
| an old PR shows no link even with the keyword | the keyword shared a line with prose | `pr-metadata <PR#>` appends a bare line |
| `project: skipped: no board configured` | expected here | nothing to do |
| labels drift after a re-triage | the row changed after the PR opened | `pr-metadata <N>` again (idempotent) |
| `doctor` reports the ledger and GitHub disagree on a link | a link was made or dropped outside the ledger | `npm run task:intake` or `gh-sync --relink` |
