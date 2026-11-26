-- ---------------------------------------------------------------------------
-- 0040 — Per-attempt review RPC for the DB-backed test rail.
--
-- Feature: after a student submits a /t/<token> test, they can open a
-- "Review answers" page listing every question with their own response and a
-- Correct / Incorrect / Pending-check mark. THE CORRECT ANSWER IS NEVER SENT:
-- this RPC selects from `questions` and `attempt_answers` only, and never
-- selects `questions.answer_key` anywhere in its body. (It is checked below,
-- in the verification block, that the function source never mentions
-- answer_key.)
--
-- Is `questions.content` itself safe to return? Yes, by an existing invariant
-- this migration does not change: `share_test_questions` (0031/0033/0037)
-- already serializes `content` straight to the student's browser WHILE THEY
-- ARE TAKING THE LIVE TEST, before they have answered a single question. If
-- `content` ever embedded a correct-answer marker (e.g. a `correct` flag on
-- an option), the exam itself would already leak the key before submission —
-- a far worse exposure than this review page. Confirmed directly against how
-- the authoring path builds rows (src/lib/data/publish-test.ts#mapQuestion /
-- supabase/seed.sql): MCQ/TRUE_FALSE content is `{"choices":[{"id","text"}]}`
-- with no correctness flag; the correct answer lives exclusively in the
-- separate `answer_key` column, which this function does not select.
--
-- Fail-closed gate (three independent conditions, all required):
--   1. a.student_id = auth.uid()          -- only the owning student
--   2. a.submitted_at is not null         -- never review an in-progress attempt
--   3. a.superseded_at is null            -- a reopened attempt (0037) is back
--                                            "in progress" in spirit: the
--                                            student may be mid-retake on a
--                                            FRESH attempt row for the same
--                                            test, and the superseded row's
--                                            historical answers must not leak
--                                            as if they were the live result.
--   4. a.test_id is not null              -- DB-backed rail only; hosted HTML
--                                            attempts (html_test_id) have no
--                                            attempt_answers rows at all (that
--                                            rail grades client-side inside
--                                            the hosted page and only posts a
--                                            score back), so this is also
--                                            naturally enforced by the join
--                                            through test_items — included
--                                            explicitly anyway for clarity.
-- Any attempt that fails one of these returns ZERO ROWS, never an error and
-- never a partial/best-effort result — same "quietly nothing" convention as
-- share_attempt_state (0032) and share_test_questions (0033).
--
-- Additive only: new function, no table/column changes, no data touched.
-- Modelled on 0032_share_attempt_state.sql / 0037_reopen_attempt.sql for
-- structure (SQL body, SECURITY DEFINER, search_path pinned, revoke/grant,
-- verification DO block).
-- ---------------------------------------------------------------------------

create or replace function attempt_review(p_attempt_id uuid)
returns table (
  question_id         uuid,
  "order"             int,
  format              question_format,
  prompt              text,
  content             jsonb,
  points              int,
  response            jsonb,
  is_correct          boolean,
  awarded_points      int,
  needs_teacher_check boolean
)
language sql stable security definer set search_path = public as $$
  select
    q.id,
    (ti."order" * 1000 + q."order") as "order",
    q.format,
    q.prompt,
    q.content,
    q.points,
    aa.response,
    aa.is_correct,
    aa.awarded_points,
    aa.needs_teacher_check
  from attempts a
  join test_items ti on ti.test_id = a.test_id
  join questions q on q.task_id = ti.task_id
  join attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
  where a.id = p_attempt_id
    and a.student_id = auth.uid()
    and a.test_id is not null
    and a.submitted_at is not null
    and a.superseded_at is null
  order by 2;
$$;

revoke all on function attempt_review(uuid) from public, anon;
grant execute on function attempt_review(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Verification.
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'attempt_review'
  ) then
    raise exception '0040: attempt_review was not created';
  end if;

  if has_function_privilege('anon', 'public.attempt_review(uuid)', 'execute') then
    raise exception '0040: anon must not execute attempt_review';
  end if;

  if not has_function_privilege('authenticated', 'public.attempt_review(uuid)', 'execute') then
    raise exception '0040: authenticated must be able to execute attempt_review';
  end if;

  -- The function body must never reference answer_key — belt-and-suspenders
  -- against a future edit accidentally selecting it back in.
  if pg_get_functiondef('public.attempt_review(uuid)'::regprocedure) ilike '%answer_key%' then
    raise exception '0040 invariant violated: attempt_review must never select answer_key';
  end if;

  -- The three fail-closed conditions must all be present in the function body.
  if pg_get_functiondef('public.attempt_review(uuid)'::regprocedure)
       not like '%a.student_id = auth.uid()%' then
    raise exception '0040 invariant violated: attempt_review no longer scopes to the owning student';
  end if;
  if pg_get_functiondef('public.attempt_review(uuid)'::regprocedure)
       not like '%a.submitted_at is not null%' then
    raise exception '0040 invariant violated: attempt_review no longer requires a submitted attempt';
  end if;
  if pg_get_functiondef('public.attempt_review(uuid)'::regprocedure)
       not like '%a.superseded_at is null%' then
    raise exception '0040 invariant violated: attempt_review no longer excludes superseded attempts';
  end if;

  raise notice '0040_attempt_review.sql: attempt_review installed and verified.';
end $$;
