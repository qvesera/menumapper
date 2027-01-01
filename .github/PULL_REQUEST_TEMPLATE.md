## Description

<!-- Provide a clear summary of the changes -->

## Type of Change

<!-- Mark with an `x` the type that applies -->

- [ ] Bug fix (non-breaking change that fixes an issue)
- [ ] New feature (non-breaking change that adds functionality)
- [ ] Breaking change (fix or feature that changes existing behavior)
- [ ] Documentation update
- [ ] Refactor (code change that neither fixes a bug nor adds a feature)
- [ ] Performance improvement

## How Has This Been Tested?

- [ ] `npm run verify` passes (typecheck, lint, vitest, next build)
- [ ] `npm run smoke` passes
- [ ] `python3 scripts/changelog.py validate` exits 0
- [ ] `python3 scripts/no_em_dash.py --check` exits 0
- [ ] `python3 scripts/migrations.py verify --base origin/dev` (only when `supabase/migrations/` changed)
- [ ] Manual walk-through in `npm run dev` (say which flow below)

## Checklist

- [ ] Code follows the project conventions (TypeScript strict, ESLint 10 flat config)
- [ ] Documentation updated (`README.md`) if behavior, scripts, env vars or deploy steps changed
- [ ] Tests added or updated for new logic in `lib/`
- [ ] `CHANGELOG.md` updated under `## [Unreleased]`
- [ ] Works in light and dark themes; new UI is keyboard reachable
- [ ] Offline behavior still degrades to the read-only cache

## Task & metadata

<!-- Filled by `python3 scripts/tasks.py pr-metadata <PR#>`; this repo has no board,
     so that step prints `project: skipped: no board configured`. -->

- [ ] `pr-metadata` applied: labels (`status:*` + type + `category:*` + `size:*`) and assignee
- [ ] Every linked issue referenced by a bare `Fixes #N` line, alone on its line
- Task: <!-- T-### -->

## Screenshots (if applicable)

<!-- Add screenshots of UI changes -->

## Related Issues

<!-- One `Fixes #<issue>` per line, ALONE on that line: a closing keyword with prose
     on the same line is only a mention, never a link. PRs target `dev`; `main` is the
     default branch, so the keyword closes the issue when the release PR merges (or
     close it by hand at ship time). -->
