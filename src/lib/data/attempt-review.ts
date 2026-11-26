"use server";

// Data layer for the per-attempt "Review answers" page (DB-backed rail only:
// /results/<attemptId>). Reads go through the `attempt_review` SECURITY
// DEFINER RPC (migration 0040), which is the only place this ever asks the
// database for a student's own graded answers.
//
// THE CORRECT ANSWER IS NEVER SENT. `attempt_review` selects from `questions`
// and `attempt_answers` only — it never selects `questions.answer_key`, and
// this file never requests that column from anywhere else either. The
// student only ever learns right/wrong (+ points awarded), never what the
// correct option/text was. See the migration's header comment for how we
// confirmed `questions.content` itself carries no embedded answer for any
// format currently authored (MCQ/TRUE_FALSE options are `{id,text}` with no
// `correct` flag; the key lives exclusively in the separate `answer_key`
// column).

import { createClient } from "@/lib/supabase/server";
import { getServerUser } from "@/lib/auth-server";
import type { Json, QuestionFormat } from "@/lib/database.types";

// Row shape returned by the attempt_review(uuid) RPC (mirrors database.types.ts).
interface AttemptReviewRow {
  question_id: string;
  order: number;
  format: QuestionFormat;
  prompt: string;
  content: Json;
  points: number;
  response: Json;
  is_correct: boolean | null;
  awarded_points: number;
  needs_teacher_check: boolean;
}

export interface ReviewQuestion {
  id: string;
  order: number;
  format: QuestionFormat;
  prompt: string;
  /** Renderable content (choices, etc). Never carries answer data — see above. */
  content: Json;
  points: number;
  /** The student's own raw response. Never the correct answer. */
  response: Json;
  /** null = pending AI/teacher review (Writing/Speaking, or a low-confidence fuzzy match). */
  isCorrect: boolean | null;
  awardedPoints: number;
  needsTeacherCheck: boolean;
}

export type AttemptReviewResult =
  | {
      ok: true;
      testTitle: string;
      submittedAt: number;
      scoreEarned: number;
      scoreTotal: number;
      /** True if any question is still awaiting AI/teacher grading. */
      pendingReview: boolean;
      questions: ReviewQuestion[];
    }
  | {
      ok: false;
      /**
       * "not-db-backed" -> this attempt id belongs to the hosted-HTML rail
       *   (or doesn't exist / isn't the caller's) and has no per-question
       *   review data to show.
       * "not-reviewable" -> exists and is the caller's, but not submitted yet
       *   (or was superseded by a reopen) — nothing to review right now.
       * "error" -> infra failure; never silently claim a result when one
       *   wasn't confirmed (CLAUDE.md: Supabase errors are values, not throws).
       */
      reason: "not-db-backed" | "not-reviewable" | "error";
      error?: string;
    };

export async function getAttemptReview(
  attemptId: string,
): Promise<AttemptReviewResult> {
  const user = await getServerUser();
  if (!user) return { ok: false, reason: "error", error: "Not signed in." };
  // Admin/teacher review of a student's attempt is out of scope for this
  // page (see task note) — only the student's own session can open it, and
  // the RPC itself re-enforces `student_id = auth.uid()` regardless.
  if (user.role !== "STUDENT") {
    return { ok: false, reason: "not-reviewable" };
  }

  const supabase = await createClient();

  // Step 1 — the per-question rows. This is the ONLY query that can leak
  // anything: attempt_review fails closed (zero rows, no error) unless the
  // attempt belongs to this student, is a DB-backed (test_id) attempt, is
  // submitted, and was not superseded by a reopen (0037).
  const { data: rows, error: rpcErr } = await supabase.rpc("attempt_review", {
    p_attempt_id: attemptId,
  });

  if (rpcErr) {
    console.error("[getAttemptReview] attempt_review RPC failed", {
      message: rpcErr.message,
      code: rpcErr.code,
      attemptId,
      studentId: user.id,
    });
    return { ok: false, reason: "error", error: "Could not load your review." };
  }

  const typed = (rows ?? []) as unknown as AttemptReviewRow[];
  if (typed.length === 0) {
    // Ambiguous by design (same "quietly nothing" convention the RPC itself
    // uses): could be a hosted attempt, someone else's attempt, an
    // in-progress attempt, or a superseded one. Distinguish only as far as
    // the UI needs to pick a message — check whether this id belongs to a
    // hosted attempt at all (own-row SELECT, allowed by attempts_select RLS)
    // so we can show "review lives inside the test itself" instead of a
    // generic refusal.
    const { data: attemptRow, error: attErr } = await supabase
      .from("attempts")
      .select("html_test_id, test_id")
      .eq("id", attemptId)
      .maybeSingle<{ html_test_id: string | null; test_id: string | null }>();

    if (attErr) {
      // Swallowing this would risk reporting the wrong reason; not a grading
      // path, so fail with the generic error message rather than guessing.
      return { ok: false, reason: "error", error: "Could not load your review." };
    }

    if (attemptRow?.html_test_id) {
      return { ok: false, reason: "not-db-backed" };
    }
    return { ok: false, reason: "not-reviewable" };
  }

  // Step 2 — test title + submitted_at. Both reads are allowed by existing
  // RLS (tests_select via "student has an attempt on it", 0025; attempts_select
  // via student_id = auth.uid(), 0002) — no new grants needed.
  const { data: attemptMeta, error: metaErr } = await supabase
    .from("attempts")
    .select("test_id, submitted_at")
    .eq("id", attemptId)
    .maybeSingle<{ test_id: string | null; submitted_at: string | null }>();

  if (metaErr || !attemptMeta || !attemptMeta.test_id || !attemptMeta.submitted_at) {
    return { ok: false, reason: "error", error: "Could not load your review." };
  }

  const { data: testRow, error: testErr } = await supabase
    .from("tests")
    .select("title")
    .eq("id", attemptMeta.test_id)
    .maybeSingle<{ title: string }>();

  if (testErr) {
    return { ok: false, reason: "error", error: "Could not load your review." };
  }

  const questions: ReviewQuestion[] = typed
    .sort((a, b) => a.order - b.order)
    .map((r) => ({
      id: r.question_id,
      order: r.order,
      format: r.format,
      prompt: r.prompt,
      content: r.content,
      points: r.points,
      response: r.response,
      isCorrect: r.is_correct,
      awardedPoints: r.awarded_points,
      needsTeacherCheck: r.needs_teacher_check,
    }));

  const scoreEarned = questions.reduce((sum, q) => sum + q.awardedPoints, 0);
  const scoreTotal = questions.reduce((sum, q) => sum + q.points, 0);
  const pendingReview = questions.some((q) => q.isCorrect === null);

  return {
    ok: true,
    testTitle: testRow?.title ?? "Test",
    submittedAt: Date.parse(attemptMeta.submitted_at),
    scoreEarned,
    scoreTotal,
    pendingReview,
    questions,
  };
}
