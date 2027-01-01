# Database Migrations (MANDATORY)

Migrations live in `supabase/migrations/` and are applied with the Supabase CLI
(`supabase link` + `supabase db push`) against the shared project
(`https://ptsduwwizdjizcziypqn.supabase.co`), so every rule below protects live
data as well as history.

## Hard rules

1. **An applied migration is immutable. Never edit or delete one.** The runner
   records versions in `supabase_migrations.schema_migrations` and never
   re-executes them, so an edit silently misses every environment that already ran
   it, the staging site and production included. Change the schema with a **new**
   migration.
2. **Every migration must be idempotent**: safe to run twice on a database that
   already has the change. `if not exists`, `on conflict do nothing`,
   `create or replace`, `drop … if exists`, guarded `do $$ … $$` blocks.
3. **Number new files above the current maximum**, named
   `YYYYMMDDHHMMSS_lower_snake_case.sql` (the CLI's `supabase migration new` does
   this for you). `db push` only applies versions above the newest known one, so a
   lower number is silently skipped. Never reuse a version.
4. **Do not widen grants on `profiles`.** `20261231000001_init.sql` already grants
   table level `select, insert, update, delete` on `profiles` to `authenticated`,
   and that migration is applied, so the grant stays. RLS gates rows, not columns,
   and a user may update their own row: anything that must not be user writable
   does not belong on `profiles`, and no new table level grant on it gets added.
   When a feature needs a server owned column, put it in a table only `service_role`
   writes (see `20261231000007_service_role_grants.sql`), or grant the specific
   columns instead of the table.
5. **`security definer` functions keep `set search_path = public` and check
   `auth.uid()` themselves.** They run as the owner, so RLS no longer protects the
   caller: every one of them in these migrations carries the `search_path` line,
   and the ones reachable by `anon` or `authenticated` are the place an ownership
   check goes missing. When you add one, grant `execute` explicitly (the default is
   `public`) and pin the search path.
6. **RLS on every new table**, with the policy written in the same migration that
   creates the table. A table with no policy is either unreadable or, if grants
   are wrong, world-readable: decide which on purpose.

## Adding a migration

```bash
supabase migration new add_thing                 # creates supabase/migrations/<timestamp>_add_thing.sql
python3 scripts/migrations.py verify --base origin/main   # the same checks CI runs
supabase db push                                 # applies to the linked project
```

Then check the live result, not just the exit code: `supabase migration list
--linked` shows local against remote history, and the change itself (column,
policy, function) should be readable in the SQL editor.

## What `verify` checks

| Check | Severity |
| --- | --- |
| modified or deleted migration that exists on the base branch | error |
| duplicate version numbers, when one of them is added by this change | error |
| new version not above the highest existing one | error |
| empty file | error |
| filename that does not match `YYYYMMDDHHMMSS_lower_snake_case.sql` | error |
| DDL that looks non-idempotent (`create table`, `create index`, `add column` without `if not exists`) | warning |
| duplicate numbers that already exist on the base branch | warning |

`--base` is what makes the git checks run; without it only the static checks
happen. `--canonical` (default `origin/main`) is the branch that records what was
applied: a difference from `--base` that matches `--canonical` means the base is
behind, not that this change edited history.

`baseline` compares local versions against a project's recorded history
(`supabase migration list --linked`) and fails on out-of-order drift and on orphan
history rows. Repair rewrites `schema_migrations` only: **it asserts a migration
is applied, it never runs it.** Confirm the DDL exists in that database before
recording a version, or the migration is skipped for good.

## Not idempotent by accident

`create table` and `create policy` are the usual repeat-run failures. `create
policy` has no `if not exists`, so write `drop policy if exists … on …;` first, or
`create table if not exists` plus a `do $$ begin if not exists (select 1 from
pg_policies where …) then create policy …; end if; end $$;` guard.
