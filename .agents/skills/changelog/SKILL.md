---
name: changelog
description: 'Maintain CHANGELOG.md for this repo the robust way (Keep a Changelog + SemVer). Triggers: "changelog", "update the changelog", "add changelog entry", "finalize the changelog", "release", "keep a changelog", "CHANGELOG.md". Drive it with `python3 scripts/changelog.py` (add / current / backfill / validate / release).'
---

# Changelog Maintenance (menumapper)

`CHANGELOG.md` is the public history of user-facing change. Format: [Keep a
Changelog](https://keepachangelog.com/en/1.0.0/), versioning: [SemVer](https://semver.org/spec/v2.0.0.html).
One canonical file. The `## [Unreleased]` section at the top is the live
accumulation point for the next release.

## Golden rules

1. **Log on landing.** Every user-facing change gets an entry in the Unreleased
   section the moment it merges: never backfill from memory at release time.
2. **Group by type.** Map Conventional Commits: `feat` to Added, `fix` to Fixed,
   `perf` to Performance, `refactor` / `style` / `docs` (user visible) to Changed,
   `security` to Security. `chore` / `build` / `ci` / `test` with no user impact:
   skip.
3. **Write sentences, not hashes.** Feature-forward prose about what a diner,
   owner or operator can now do. No PR or issue numbers.
4. **The script is the source of truth** for structure. Use it over ad-hoc edits.

## Command inventory

| Intent | Command |
|---|---|
| Add one entry to Unreleased | `python3 scripts/changelog.py add <group> "<text>"` |
| Show current Unreleased version + group counts | `python3 scripts/changelog.py current` |
| List commits not yet reflected | `python3 scripts/changelog.py backfill` |
| Check format and consistency before commit | `python3 scripts/changelog.py validate` (exit 0 = OK) |
| Finalize a release | `python3 scripts/changelog.py release <version> [YYYY-MM-DD]` |

Groups accepted by `add`: `added`, `changed`, `fixed`, `removed`, `deprecated`,
`performance` (or `perf`), `security`.

## Workflows

### 1. Daily: capture a change

```bash
python3 scripts/changelog.py add fixed "shared table totals no longer double-count a dish added twice by the same guest"
```

Bullets are feature first, sentence case. `add` finds the Unreleased section, the
`### <Group>` heading (creating it when missing), and appends a `- ` bullet.

### 2. Ship a release

1. `python3 scripts/changelog.py release 0.2.0`: renames the top section to
   `## [0.2.0] - <date>` and opens a fresh `## [Unreleased]` above it.
2. `package.json` `version` must then match (`npm version` or edit by hand):
   `python3 scripts/changelog.py validate` warns until they agree.
3. Optionally `git tag v0.2.0` on the release commit.
4. `npm run verify`.

### 3. Periodic: reconcile omissions

`backfill` lists Conventional Commits whose subject is not already reflected. For
each, write a proper entry under Unreleased with `add`. Never paste raw
`feat(crawl): …` lines: rewrite them into what changed for the user.

### 4. Quality gate

`validate` must exit 0 before committing any changelog change. It enforces:

- exactly one Unreleased section at the very top;
- no duplicate version headings;
- every released heading `## [X] - YYYY-MM-DD` carries a real date;
- `package.json` version agrees with the released heading;
- no `TODO` / `TBD` / `FIXME` stubs.

## Boundaries

- One canonical `CHANGELOG.md`; do not split versions into files.
- Entries stay user-facing; internal restructuring lives in commits unless it
  changes visible behavior.
- Never rewrite released (dated) sections except to correct an obviously wrong
  entry: historical accuracy wins.
- A migration that changes what users see (for example a taxonomy reseed) still
  gets a changelog entry: the schema work is invisible, the new categories are not.
