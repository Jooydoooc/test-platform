-- =============================================================================
-- 0039_test_due_dates.sql
--
-- Due dates are DISPLAY ONLY. An admin can set an optional due date on a test
-- (DB-backed `tests` or hosted `html_tests`). Students see "Due in 2 days" /
-- "Due today" / "Overdue" before starting, and "Submitted late" on a
-- completed attempt finished after the due date. Late submissions are still
-- accepted everywhere — nothing in this migration blocks or alters grading,
-- attempt creation, or submission. It is pure metadata plus the read/write
-- paths needed to show it safely.
--
-- WHY NEW READ RPCs, NOT A WIDER `tests`/`html_tests` SELECT POLICY:
--   Since 0025, `tests_select` / `html_tests_select` only return a row to a
--   student once they already hold an ATTEMPT on it. A student who has not
--   started yet — exactly the person who needs to see "Due in 2 days" on the
--   /t/<token> or /tests/hosted/<token> start screen — cannot read the row
--   directly. Widening those SELECT policies would also hand back every
--   other column on the row (title, description, etc. are already covered
--   by the token RPCs, but widening raw table access is a bigger, riskier
--   change than this feature needs). Instead this migration adds two new,
--   narrow, SECURITY DEFINER, token-gated functions that return nothing but
--   `due_at` — modelled byte-for-byte on resolve_share_test /
--   resolve_share_html_test's gating (0025/0031): auth required, token must
--   match, and the test must be published unless the caller is a teacher.
--
-- WHY NOT CHANGE resolve_share_test / resolve_share_html_test's RETURN TYPE:
--   Postgres cannot CREATE OR REPLACE a function to change its return type
--   (it requires a DROP, which is riskier mid-migration-chain and would
--   momentarily remove a function other code depends on). Adding `due_at` to
--   those existing RPCs' result would also mean touching the start-screen
--   page logic for state that already round-trips below. Two small sibling
--   functions are additive and leave every existing RPC byte-identical.
--
-- WHO CAN WRITE due_at:
--   Same admin-only pattern as set_test_published/set_html_test_published
--   (0031): `authenticated` gets NO direct UPDATE on tests.due_at /
--   html_tests.due_at. The only path is set_test_due_at / set_html_test_due_at,
--   which re-check profiles.role = 'ADMIN' server-side and raise 42501
--   otherwise. A null p_due_at clears the due date (it's an optional column).
--
-- PURELY ADDITIVE. No table is dropped or truncated, no student data is
-- touched, and no existing RPC's signature or behaviour changes.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Columns.
-- ---------------------------------------------------------------------------

alter table tests add column if not exists due_at timestamptz;
alter table html_tests add column if not exists due_at timestamptz;

-- ---------------------------------------------------------------------------
-- 2. Student-facing read: due date only, token-gated, before any attempt
--    exists. Mirrors resolve_share_test / resolve_share_html_test's gating
--    exactly (0025/0031) so it is exactly as strict, and never leaks whether
--    a token/test exists to an unauthorized or wrong-token caller — a bad
--    token, an unpublished test (for a non-teacher), or no session all yield
--    no rows, never an error that distinguishes those cases.
-- ---------------------------------------------------------------------------

create or replace function share_test_due_at(p_token text)
returns table (due_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.due_at
  from tests t
  where auth.uid() is not null
    and t.share_token::text = p_token
    and (t.published or is_teacher());
$$;

create or replace function share_html_test_due_at(p_token text)
returns table (due_at timestamptz)
language sql stable security definer set search_path = public as $$
  select h.due_at
  from html_tests h
  where auth.uid() is not null
    and h.share_token::text = p_token
    and (h.published or is_teacher());
$$;

revoke all on function share_test_due_at(text) from public, anon;
revoke all on function share_html_test_due_at(text) from public, anon;
grant execute on function share_test_due_at(text) to authenticated;
grant execute on function share_html_test_due_at(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Admin-only write. Routed through an RPC, not a column grant, same
--    reasoning as set_test_published (0031): a column-level UPDATE grant
--    would still hand `authenticated` (which includes every student) write
--    access to the column, relying on nothing but client-side discipline to
--    not call it. The SECURITY DEFINER function keeps the ADMIN check in one
--    place and `authenticated` ends up with no write privilege on
--    tests/html_tests at all.
-- ---------------------------------------------------------------------------

create or replace function set_test_due_at(p_test_id uuid, p_due_at timestamptz)
returns timestamptz
language plpgsql volatile security definer set search_path = public as $$
declare
  v_role text;
begin
  select p.role::text into v_role from profiles p where p.id = auth.uid();
  if v_role is distinct from 'ADMIN' then
    raise exception 'Only admins set due dates.' using errcode = '42501';
  end if;

  update tests set due_at = p_due_at, updated_at = now() where id = p_test_id;
  if not found then
    raise exception 'Test not found.' using errcode = 'P0002';
  end if;
  return p_due_at;
end;
$$;

create or replace function set_html_test_due_at(p_test_id uuid, p_due_at timestamptz)
returns timestamptz
language plpgsql volatile security definer set search_path = public as $$
declare
  v_role text;
begin
  select p.role::text into v_role from profiles p where p.id = auth.uid();
  if v_role is distinct from 'ADMIN' then
    raise exception 'Only admins set due dates.' using errcode = '42501';
  end if;

  update html_tests set due_at = p_due_at, updated_at = now() where id = p_test_id;
  if not found then
    raise exception 'Test not found.' using errcode = 'P0002';
  end if;
  return p_due_at;
end;
$$;

revoke all on function set_test_due_at(uuid, timestamptz) from public, anon;
revoke all on function set_html_test_due_at(uuid, timestamptz) from public, anon;
grant execute on function set_test_due_at(uuid, timestamptz) to authenticated;
grant execute on function set_html_test_due_at(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Verification — fail loudly if any of the above didn't land.
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'tests' and column_name = 'due_at'
  ) then
    raise exception '0039: tests.due_at was not created';
  end if;

  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'html_tests' and column_name = 'due_at'
  ) then
    raise exception '0039: html_tests.due_at was not created';
  end if;

  if has_column_privilege('authenticated', 'public.tests', 'due_at', 'UPDATE') then
    raise exception '0039: authenticated can UPDATE tests.due_at directly';
  end if;

  if has_column_privilege('authenticated', 'public.html_tests', 'due_at', 'UPDATE') then
    raise exception '0039: authenticated can UPDATE html_tests.due_at directly';
  end if;

  if has_function_privilege('anon', 'public.share_test_due_at(text)', 'execute') then
    raise exception '0039: anon must not execute share_test_due_at';
  end if;
  if not has_function_privilege('authenticated', 'public.share_test_due_at(text)', 'execute') then
    raise exception '0039: authenticated must be able to execute share_test_due_at';
  end if;

  if has_function_privilege('anon', 'public.share_html_test_due_at(text)', 'execute') then
    raise exception '0039: anon must not execute share_html_test_due_at';
  end if;
  if not has_function_privilege('authenticated', 'public.share_html_test_due_at(text)', 'execute') then
    raise exception '0039: authenticated must be able to execute share_html_test_due_at';
  end if;

  if has_function_privilege('anon', 'public.set_test_due_at(uuid, timestamptz)', 'execute') then
    raise exception '0039: anon must not execute set_test_due_at';
  end if;
  if not has_function_privilege('authenticated', 'public.set_test_due_at(uuid, timestamptz)', 'execute') then
    raise exception '0039: authenticated must be able to execute set_test_due_at';
  end if;

  if has_function_privilege('anon', 'public.set_html_test_due_at(uuid, timestamptz)', 'execute') then
    raise exception '0039: anon must not execute set_html_test_due_at';
  end if;
  if not has_function_privilege('authenticated', 'public.set_html_test_due_at(uuid, timestamptz)', 'execute') then
    raise exception '0039: authenticated must be able to execute set_html_test_due_at';
  end if;

  raise notice '0039_test_due_dates.sql: due_at columns + RPCs installed.';
end $$;
