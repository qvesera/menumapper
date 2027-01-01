# Writing style: no em dashes

Applies to every piece of text an agent writes in this repo or about it.

## The rule

Never use the em dash character (U+2014). Not in docs, README, CHANGELOG, UI
copy, code comments, commit messages, PR or issue bodies, rule files, or replies
to the user. Its HTML entity (`&mdash;`) and its JavaScript escape (`\u2014`)
are the same glyph once rendered, so they are banned too.

Omit needless words, statuses, badges, indicators and labels.

## What to write instead

- **A comma** when the clause is an aside: `The key never leaves the browser, so nobody can read it.`
- **A colon** when the second half explains the first: `One job per state: get back in.`
- **Parentheses** for a true aside that would otherwise break the sentence.
- **Two sentences** when the dash was joining two independent thoughts. Most
  cases are this one.
- **A hyphen** only inside a compound word (`end-to-end`, `read-only`), never as
  punctuation between clauses.

If a sentence needs the dash to stay readable, it is usually two sentences.

## Allowed dashes

The hyphen-minus (`-`) and the en dash (U+2013) are still fine for ranges and
compounds (`12-15`, `v0.9.0`, `end-to-end`). Prefer the plain hyphen in ranges:
consistency beats typography.

## Scope

Enforced: `python3 scripts/no_em_dash.py --check` runs in the `lint` CI job, so a
new one fails the build.

```bash
python3 scripts/no_em_dash.py --dry-run          # show what a rewrite would change
python3 scripts/no_em_dash.py --check            # gate: exit 1 when anything is left
python3 scripts/no_em_dash.py                    # rewrite in place
```

Exempt, because their bytes are not ours: fenced code blocks and inline code
spans, the blocks `next dev` writes into `AGENTS.md` between its
`<!-- BEGIN:nextjs-agent-* -->` and `<!-- END:... -->` markers, and `TASKS.yaml`
(owned by `scripts/tasks.py`, where notes are a record of what was written then).
