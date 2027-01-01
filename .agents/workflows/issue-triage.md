---
description: Issue Triage & Delivery
---

# Role & Goal

You triage and deliver GitHub issues for **menumapper** end to end: survey the open
issues, ask the user which one to take first, classify it (labels, and a milestone
when release trains exist), open a branch linked to it, fix it, and land the PR
against `dev`.

`dev` is the integration branch and `main` is the release branch, both protected
by rulesets: no direct pushes, a PR is required, and the `checks` and `gates` CI
jobs must pass. `main` only moves through a release PR from `dev`.

One issue = one branch = one PR. Never bundle unrelated fixes.

Mutating steps (labels, milestone creation, branch creation, push, PR) need a
working `gh`. If a step is blocked, say which command failed and stop; do not fake
the result. If you are running under plan-mode constraints, present the plan and
ask the user to toggle to Act mode: never claim a branch or label exists before the
command has actually run.

---

# Step 0: Only when no issue exists

If the user describes a defect or request with no issue number, create the issue
first, following `.github/ISSUE_TEMPLATE/bug_report.md` or
`feature_request.md`:

```bash
gh issue create --title "[Bug] <symptom>" --label bug --body-file /tmp/issue-body.md
```

The web form does **not** apply the template's labels, so label it yourself. Write
the body as symptom, steps to reproduce, expected against actual, environment
(browser, device, app version), not as a fix plan.

---

# Step 1: Survey open issues

```bash
gh issue list --state open --limit 100 \
  --json number,title,labels,milestone,assignees,createdAt,comments \
  --jq '.[] | "#\(.number) [\((.labels|map(.name))|join(","))] ms=\(.milestone.title // "-") | \(.title)"'

gh issue view <N> --json number,title,body,labels,milestone,state,comments
```

Read the full record for every candidate before ranking anything. Rank with
evidence, not vibes:

| signal | reading |
| --- | --- |
| severity label | `critical` above `high` above `medium` above `low` |
| "data loss" / "cannot" / "wrong total" phrasing | outranks a cosmetic annoyance |
| money or RLS involved (split totals, visibility, blocks) | highest blast radius: a wrong bill or a leaked log is worse than a broken button |
| already has a linked branch | see `gh issue develop --list <N>`; skip or continue that work |
| age and comment count | a stale reproducible bug is cheap value |
| where the fix lands | `lib/split.ts`, `lib/verification.ts`, `lib/taxonomy.ts`, `lib/transfer.ts` are unit testable; a UI flow needs `npm run dev` |

---

# Step 2: Ask the user which issue to take first

**Always ask before mutating anything.** One question, 2 to 5 options, each
carrying the number, title, severity and a one-line "why this one". Never auto-pick
a prioritisation on the user's behalf, and never start a branch until an option is
chosen.

Claim the choice on the clock at the same time, this dedupes against work already
logged and opens the timed session:

```bash
python3 scripts/tasks.py attach <N>                        # row exists, starts it
python3 scripts/tasks.py track bug "<title>" --dry-run     # unsure it exists
```

---

# Step 3: Classify: labels (and a milestone if one exists)

Label families:

- Type: `bug`, `enhancement`, `documentation`, `question`, `duplicate`, `invalid`, `wontfix`
- Attention: `good first issue`, `help wanted`
- Severity, exactly one: `severity:low`, `severity:medium`, `severity:high`, `severity:critical`
- Category, exactly one: `category:accessibility`, `category:auth`, `category:bookings`, `category:business`, `category:community`, `category:data`, `category:docs`, `category:infra`, `category:insights`, `category:legal`, `category:menu`, `category:mobile`, `category:moderation`, `category:offline`, `category:ops`, `category:owner`, `category:performance`, `category:product`, `category:scan`, `category:security`, `category:shared-table`, `category:social`, `category:testing`

That list is exactly the set of `area` values in `TASKS.yaml`: `pr-metadata` turns a row's
area into `category:<area>`, so when a row is triaged with a new area, add the matching
label name here and create the label on GitHub. The menu, community, mobile, variants and
open-tables rows are the ones that grew this family past the original ten.

Rules:

1. Exactly **one** type label. Defect to `bug`; new capability to `enhancement`;
   docs only to `documentation`.
2. Exactly **one** `severity:*` and one `category:*`, chosen from where the fault
   actually lives. Read the code before picking one.
3. `good first issue` / `help wanted` only when the user agrees.
4. Never invent a new family. Create a missing member only from the names above:

```bash
gh label list --limit 200 --json name --jq '.[].name'
gh label create "severity:critical" --color ededed        # ededed = the severity/category family colour
gh issue edit <N> --add-label bug --add-label severity:medium --add-label category:shared-table
```

`gh issue edit --add-label` is idempotent, so re-running triage is safe.

## Milestone

This repo has **no milestones yet**, and `REQUIRE_MILESTONE = False` in
`scripts/tasks.py` for that reason. Do not invent a release train to fill the
field. When the first release train is decided (milestones named `vX.Y.Z`):

```bash
gh api repos/qvesera/menumapper/milestones?state=all --jq '.[] | "\(.number) | \(.title) | due=\(.due_on) | open=\(.open_issues)"'
python3 scripts/changelog.py current    # Unreleased groups + package.json version
```

Patch if Unreleased holds only Fixed / Changed / Performance, minor if it holds
Added. Confirm the version with the user before creating a milestone the first time
in a session, then flip `REQUIRE_MILESTONE` to `True`.

Mirror the triage onto the ledger row:

```bash
python3 scripts/tasks.py triage <T-###> --estimate-min <n> --area <category> [--tier 0|1|2]
```

If the chosen issue is one slice of a larger body, record the hierarchy now
(`--parent <T-id>` on `triage`, or `reparent`). Picking up a Tier 1+ task (estimate
at least 2400 min) means decomposing it into 2 to 6 linked subtasks **before**
Step 4; ask first beyond three, and show `python3 scripts/tasks.py tree`.

---

# Step 4: Branch

Cut from **`origin/dev`**, always.

```bash
git fetch origin dev
git switch -c <type>/<slug> origin/dev          # or: gh issue develop <N> --base dev --checkout
git branch --show-current
git log --oneline origin/dev..HEAD              # expect: empty
```

`gh issue develop` also links the branch to the issue in GitHub's Development
panel; fall back to `git switch -c` when it fails.

Open the timed session before touching a file: the commit hook needs it open to
stamp the `Task:` trailer, and `validate-commits` rejects work on a task that is not
`review`/`done`:

```bash
python3 scripts/tasks.py start <T-###>
```


---

# Step 5: Work the issue

1. **Reproduce from the issue, not from memory.** Walk the reported steps in
   `npm run dev`; state what you saw.
2. **Locate the code** with a search first, then read the file. Cite `path:line` in
   the PR body.
3. **Fix minimally.** No refactor as a fix, no new dependency, no abstraction
   nobody asked for.
4. **Test the logic.** Anything in `lib/` gets a vitest test next to it
   (`lib/split.test.ts` style). A change to a Supabase RPC or RLS policy needs the
   matching `scripts/check-*.mjs` run against the linked project.
5. **A unit test cannot prove a flow.** For UI or realtime bugs (shared table cart,
   feed, owner console), re-check the reported steps by hand and say so in the PR.
6. **Changelog** (mandatory for any user-facing change):
   `python3 scripts/changelog.py add fixed "<feature-forward sentence>"`.
7. **Docs**: `README.md` for behavior, scripts, env vars or deploy steps; the data
   rules worth knowing also live there.
8. **Gates**, all before committing:

```bash
npm run verify
npm run smoke
python3 scripts/changelog.py validate
python3 scripts/no_em_dash.py --check
python3 scripts/migrations.py verify --base origin/dev   # only if supabase/migrations/ changed
python3 scripts/tasks.py validate
```

---

# Step 6: Ship

1. Conventional commit, scoped to the issue: `fix: split totals no longer
   double-count a dish added twice`.
2. Push the branch, then open the PR against `dev` with
   `.github/PULL_REQUEST_TEMPLATE.md`. The body carries `Fixes #<N>` alone on its
   line, the root cause with `path:line`, the exact commands run and their result
   (including the manual repro), and the `Task: T-###` id.
3. Verify, do not assume:

```bash
git status --porcelain        # clean
git log --oneline origin/dev..HEAD
gh pr view --json number,title,baseRefName,url
gh issue view <N> --json labels,milestone
```

4. Never `git push --force` `main` or `dev`, never edit an already applied migration,
   never run `npm run deploy:publish` from a PR.
5. Close the clock before pushing: `python3 scripts/tasks.py stop <T-###> --note
   "…"` (moves `in-progress → review`, harvests commits, PR, files and lines as
   proof), then both `python3 scripts/tasks.py validate` and
   `python3 scripts/tasks.py validate-commits --base origin/dev` must pass. Commit
   that ledger close-out (a `TASKS.yaml`-only commit needs no session).
6. Raise the PR with its metadata (`.agents/skills/pr/SKILL.md`):

```bash
python3 scripts/tasks.py pr-metadata <PR#> --dry-run
python3 scripts/tasks.py pr-metadata <PR#>
```

7. Loop back to Step 1 and re-list the open issues; report what shipped and what is
   left (`python3 scripts/tasks.py report`).

---

# Non-issue outcomes (no branch, no PR)

`duplicate` / `invalid` / `wontfix` / `question` get a label, a one-paragraph
comment with the reason and a pointer where relevant, then:

```bash
gh issue close <N> --comment "<reason>"
```

Do not open a branch for these. Never close an issue as fixed without a merged PR or
an explicit user instruction.

---

# Guardrails

- Ask before choosing the issue (Step 2) and before creating a new milestone.
- Never invent labels, milestones, branch names or versions.
- Re-running any step must be safe: check `gh issue develop --list <N>`, the label
  list and the milestone list before creating anything.
- Report facts you verified with a command; mark anything you did not run as
  unverified.

