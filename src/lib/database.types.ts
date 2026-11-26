// Supabase schema types.
//
// This is a hand-authored subset covering the tables the app code touches today.
// Regenerate the FULL, exact file (all 27 tables) once the project exists with:
//   supabase gen types typescript --linked > src/lib/database.types.ts
// Keep this file until then so the typed clients compile.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Role = "STUDENT" | "TEACHER" | "ADMIN";
export type Level =
  | "BEGINNER"
  | "ELEMENTARY"
  | "PRE_IELTS"
  | "IELTS_INTRODUCTION"
  | "IELTS_GRADUATION";
export type SkillArea =
  | "GRAMMAR"
  | "VOCABULARY"
  | "READING"
  | "LISTENING"
  | "WRITING"
  | "SPEAKING";
export type TaskCategory = "PRACTICE" | "HOMEWORK" | "TEST" | "EXTRA_PRACTICE";
export type QuestionFormat =
  | "MULTIPLE_CHOICE_SINGLE"
  | "MULTIPLE_CHOICE_MULTI"
  | "GAP_FILL"
  | "MATCHING"
  | "REORDERING"
  | "TRANSLATION_UZ_EN"
  | "VOCAB_EXAMPLE_SENTENCE"
  | "WRITING_SENTENCE"
  | "WRITING_EXTENDED"
  | "SPEAKING_AUDIO"
  | "SHORT_ANSWER"
  | "TRUE_FALSE";
export type TestSkillScope =
  | "GRAMMAR"
  | "VOCABULARY"
  | "READING"
  | "LISTENING"
  | "MIXED";
export type TestPurpose = "UNIT" | "MONTHLY" | "PLACEMENT" | "CUSTOM";
export type ResultStatus = "COMPLETED" | "PENDING_REVIEW";
export type BookContentType = "VOCABULARY" | "GRAMMAR" | "READING" | "ARTICLES";

type Timestamps = { created_at: string; updated_at: string };

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type ProfileRow = {
  id: string;
  role: Role;
  first_name: string;
  last_name: string;
  group_id: string | null;
  last_active_at: string | null;
  /** Soft-delete timestamp (migration 0023). null = active; non-null = deleted. */
  deleted_at: string | null;
} & Timestamps;

export type GroupRow = {
  id: string;
  name: string;
  level: Level;
  owner_id: string | null;
} & Timestamps;

export type TestRow = {
  id: string;
  title: string;
  description: string;
  skill_scope: TestSkillScope;
  purpose: TestPurpose;
  level: Level | null;
  group_id: string | null;
  time_limit_sec: number | null;
  share_token: string;
  created_by: string;
  /** Migration 0031 — gates the token RPCs; unpublished tests refuse to open
   *  even for a valid share link. `authenticated` has no direct UPDATE on this
   *  column, only the set_test_published RPC (admin-only). */
  published: boolean;
  /** Migration 0039 — optional due date. DISPLAY ONLY: late submissions are
   *  still accepted everywhere. `authenticated` has no direct UPDATE on this
   *  column, only the set_test_due_at RPC (admin-only). */
  due_at: string | null;
} & Timestamps;

export type TaskRow = {
  id: string;
  title: string;
  category: TaskCategory;
  skill_area: SkillArea;
  unit_id: string | null;
  lesson_id: string | null;
  instructions: string | null;
  teacher_notes: string | null;
  time_limit_sec: number | null;
  created_by: string;
} & Timestamps;

export type PointsLedgerRow = {
  id: string;
  student_id: string;
  reason: string;
  points: number;
  unique_key: string | null;
  created_at: string;
};

export type BadgeRow = {
  id: string;
  code: string;
  name: string;
  description: string;
  skill_area: SkillArea | null;
  threshold: number;
};

export type BadgeUnlockRow = {
  id: string;
  student_id: string;
  badge_id: string;
  unlocked_at: string;
};

export type HtmlTestRow = {
  id: string;
  title: string;
  skill_scope: TestSkillScope;
  level: Level | null;
  storage_path: string;
  share_token: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  /** Migration 0031 — see TestRow.published; same gate for /ht/<token>. */
  published: boolean;
  /** Migration 0039 — see TestRow.due_at; same display-only gate for hosted tests. */
  due_at: string | null;
};

/**
 * Server-side answer key for a hosted HTML test (migration 0027). Readable only
 * by the service-role client — RLS is on with no policies. When a row exists the
 * submit route re-grades the student's answers instead of trusting the score the
 * test file reports.
 */
export type HtmlTestAnswerKeyRow = {
  html_test_id: string;
  answer_key: Json;
  require_answers: boolean;
  created_at: string;
};

export type QuestionRow = {
  id: string;
  task_id: string;
  order: number;
  format: QuestionFormat;
  skill_area: SkillArea;
  prompt: string;
  content: Json;
  answer_key: Json;
  points: number;
};

export type TestItemRow = {
  id: string;
  test_id: string;
  task_id: string;
  order: number;
};

export type AttemptRow = {
  id: string;
  student_id: string;
  task_id: string | null;
  test_id: string | null;
  html_test_id: string | null;
  /** Client-side vocab unit id (e.g. "eew1-u1") — text, not a FK uuid.
   *  Added by migration 0016 to support the vocab skills-test pipeline. */
  vocab_source_id: string | null;
  started_at: string;
  submitted_at: string | null;
  /** Migration 0037 — set by reopen_test_attempt() (admin-only). Non-null
   *  means this attempt was superseded by a fresh one and is kept purely as
   *  historical record; it is excluded from the "one attempt per student per
   *  target, ever" unique indexes and from every completed-test gate. */
  superseded_at: string | null;
};

export type AttemptAnswerRow = {
  id: string;
  attempt_id: string;
  question_id: string;
  response: Json;
  is_correct: boolean | null;
  awarded_points: number;
  needs_teacher_check: boolean;
  ai_feedback: string | null;
};

export type ResultRow = {
  id: string;
  attempt_id: string;
  student_id: string;
  status: ResultStatus;
  excluded_from_progress: boolean;
  created_at: string;
  // Anti-cheat telemetry (migration 0024). Client-reported, best-effort; null/0
  // when nothing was reported. Never affects grading.
  integrity_violations: number;
  integrity_flags: Json | null;
};

export type ResultSkillScoreRow = {
  id: string;
  result_id: string;
  skill_area: SkillArea;
  correct_count: number;
  total_count: number;
  accuracy: number;
};

export type UnitRow = {
  id: string;
  textbook_id: string;
  title: string;
  order: number;
};

// Standalone vocab-quiz model (migration 0004) — separate from vocabulary_items.
export type WordRow = {
  id: string;
  unit_id: string;
  word: string;
  part_of_speech: string | null;
  definition_en: string;
  translation_uz: string;
  examples: Json; // string[] at runtime
  created_at: string;
};

export type UserProgressRow = {
  id: string;
  user_id: string;
  unit_id: string;
  exercise_type: string;
  score: number;
  total: number;
  attempt_number: number;
  completed_at: string;
};

// Uploaded books (migration 0005).
export type BookRow = {
  id: string;
  title: string;
  content_type: BookContentType;
  level: Level | null;
  description: string;
  source_filename: string | null;
  source_path: string | null;
  created_by: string;
} & Timestamps;

export type BookQuestionRow = {
  id: string;
  book_id: string;
  order: number;
  format: QuestionFormat;
  prompt: string;
  choices: Json; // string[] at runtime
  correct: Json; // string[] at runtime
  points: number;
};

export type BookPassageRow = {
  id: string;
  book_id: string;
  title: string;
  body: string;
  order: number;
};

export type BookGlossaryRow = {
  id: string;
  book_id: string;
  word: string;
  definition_en: string;
  translation_uz: string;
  example: string;
  part_of_speech: string | null;
};

export interface Database {
  public: {
    Tables: {
      profiles: Table<ProfileRow>;
      groups: Table<GroupRow>;
      tests: Table<TestRow>;
      tasks: Table<TaskRow>;
      questions: Table<QuestionRow>;
      test_items: Table<TestItemRow>;
      attempts: Table<AttemptRow>;
      attempt_answers: Table<AttemptAnswerRow>;
      results: Table<ResultRow>;
      result_skill_scores: Table<ResultSkillScoreRow>;
      points_ledger: Table<PointsLedgerRow>;
      badges: Table<BadgeRow>;
      badge_unlocks: Table<BadgeUnlockRow>;
      html_tests: Table<HtmlTestRow>;
      html_test_answer_keys: Table<HtmlTestAnswerKeyRow>;
      units: Table<UnitRow>;
      words: Table<WordRow>;
      user_progress: Table<UserProgressRow>;
      books: Table<BookRow>;
      book_questions: Table<BookQuestionRow>;
      book_passages: Table<BookPassageRow>;
      book_glossary: Table<BookGlossaryRow>;
    };
    Views: Record<string, never>;
    Functions: {
      group_leaderboard: {
        Args: Record<string, never>;
        Returns: {
          student_id: string;
          display_name: string;
          avg_accuracy: number;
          results_count: number;
          is_me: boolean;
        }[];
      };
      group_xp_leaderboard: {
        Args: Record<string, never>;
        Returns: {
          student_id: string;
          display_name: string;
          xp_total: number;
          xp_week: number;
          xp_month: number;
          streak: number;
          activity_count: number;
          is_me: boolean;
        }[];
      };
      // 0040: the caller's own submitted, non-superseded DB-backed attempt.
      // Never carries answer_key — right/wrong only.
      attempt_review: {
        Args: { p_attempt_id: string };
        Returns: {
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
        }[];
      };
      // 0041: top 5 + the caller's own row only, per category/period.
      leaderboard_board: {
        Args: { p_category: string; p_period?: string };
        Returns: {
          rank: number;
          student_id: string;
          display_name: string;
          metric: number;
          support_count: number;
          is_me: boolean;
          group_size: number;
          xp_total: number | null;
          movement_dir: "up" | "down" | "new" | null;
          movement_n: number | null;
        }[];
      };
      // 0041: aggregate per-tier counts for the rank ladder (no names).
      leaderboard_tier_counts: {
        Args: Record<string, never>;
        Returns: { tier_key: string; cnt: number }[];
      };
      /**
       * Atomically claim + persist a graded test attempt in one PG transaction.
       * Fixes High #6 (non-transactional finalize) and High #7 (points-weighted accuracy).
       * Called exclusively from submit.ts via the service-role admin client.
       */
      // Hosted-HTML sibling of finalize_test_attempt (migration 0036). Writes
      // the attempt stamp, result and skill scores in one transaction; XP is
      // granted separately by awardHtmlTestExp so it keeps its own reason.
      finalize_html_test_attempt: {
        Args: {
          p_attempt_id: string;
          p_student_id: string;
          p_skill_scores: Json;
          p_exp: number;
          p_exp_unique_key: string | null;
          p_integrity_violations?: number;
          p_integrity_flags?: Json | null;
        };
        Returns: {
          result_id: string;
          exp_awarded: number;
          was_already_submitted: boolean;
        }[];
      };
      finalize_test_attempt: {
        Args: {
          p_attempt_id: string;
          p_student_id: string;
          p_status: ResultStatus;
          p_excluded: boolean;
          p_answers: Json;
          p_skill_scores: Json;
          p_exp: number;
          p_exp_unique_key: string | null;
        };
        Returns: {
          result_id: string;
          status: ResultStatus;
          exp_awarded: number;
          was_already_submitted: boolean;
        }[];
      };
      /**
       * Link-gated tests (migration 0025). Students cannot list `tests` /
       * `html_tests` rows they have no attempt on, so every student-facing
       * entry point resolves the admin-sent SHARE TOKEN through these
       * SECURITY DEFINER functions. Holding the token IS the permission.
       */
      resolve_share_test: {
        Args: { p_token: string };
        Returns: {
          id: string;
          title: string;
          description: string;
          time_limit_sec: number | null;
        }[];
      };
      resolve_share_html_test: {
        Args: { p_token: string };
        Returns: {
          id: string;
          title: string;
          storage_path: string;
        }[];
      };
      /** Questions for a shared test. Never returns answer_key. */
      share_test_questions: {
        Args: { p_token: string };
        Returns: {
          id: string;
          order: number;
          format: QuestionFormat;
          prompt: string;
          content: Json;
          points: number;
        }[];
      };
      /**
       * Create-or-resume the student's single attempt, keyed by share token.
       * Minting the attempt is what opens the tests read policy, so this must
       * never accept a bare test id (that would let ids be guessed).
       */
      start_share_attempt: {
        Args: { p_token: string };
        Returns: {
          attempt_id: string;
          test_id: string;
          started_at: string;
          submitted_at: string | null;
          time_limit_sec: number | null;
        }[];
      };
      /**
       * Read-only completion check (migration 0032): reports whether this
       * student already has a submitted attempt on the shared test, WITHOUT
       * inserting an attempt row or anchoring started_at. Safe to call during
       * Server Component render, unlike start_share_attempt. Returns no rows
       * for a non-student, a bad token, or an unpublished test.
       */
      share_attempt_state: {
        Args: { p_token: string };
        Returns: {
          submitted_at: string | null;
          result_id: string | null;
        }[];
      };
      /**
       * Hosted-HTML twin of start_share_attempt (migration 0026). Direct INSERT
       * on `attempts` is revoked from `authenticated`, so this is the only way a
       * browser session can mint an attempt on a hosted test. Returns no rows
       * for a teacher/admin — they get the file in unscored preview mode.
       */
      start_share_html_attempt: {
        Args: { p_token: string };
        Returns: {
          attempt_id: string;
          html_test_id: string;
          submitted_at: string | null;
        }[];
      };
      /**
       * Admin-only publish toggles (migration 0031). `authenticated` has no
       * direct UPDATE on tests.published/html_tests.published — these RPCs are
       * the only path, and they raise 42501 for non-admins. Return the new
       * published value on success.
       */
      set_test_published: {
        Args: { p_test_id: string; p_published: boolean };
        Returns: boolean;
      };
      set_html_test_published: {
        Args: { p_test_id: string; p_published: boolean };
        Returns: boolean;
      };
      /**
       * Due date only, token-gated (migration 0039). Lets a student who has
       * not yet started the test read its due date on the /t/<token> and
       * /tests/hosted/<token> start screens, where a direct table SELECT
       * would be blocked by the attempt-based 0025 RLS. Same gating as
       * resolve_share_test/resolve_share_html_test: auth required, token
       * must match, published unless the caller is a teacher. Display only —
       * never gates access.
       */
      share_test_due_at: {
        Args: { p_token: string };
        Returns: { due_at: string | null }[];
      };
      share_html_test_due_at: {
        Args: { p_token: string };
        Returns: { due_at: string | null }[];
      };
      /**
       * Admin-only due-date set/clear (migration 0039). `authenticated` has
       * no direct UPDATE on tests.due_at/html_tests.due_at — these RPCs are
       * the only path, and they raise 42501 for non-admins. A null p_due_at
       * clears the due date. Returns the new value on success.
       */
      set_test_due_at: {
        Args: { p_test_id: string; p_due_at: string | null };
        Returns: string | null;
      };
      set_html_test_due_at: {
        Args: { p_test_id: string; p_due_at: string | null };
        Returns: string | null;
      };
      /**
       * Admin-only "reopen a completed test" (migration 0037). Supersedes the
       * given attempt (attempts.superseded_at := now()), flags its result
       * excluded_from_progress, and writes an attempt_reopens audit row —
       * never deletes or overwrites anything. Raises 42501 for a non-admin,
       * P0002 for not-found / already-superseded / not-yet-submitted.
       */
      reopen_test_attempt: {
        Args: { p_attempt_id: string; p_reason?: string | null };
        Returns: { attempt_id: string; student_id: string }[];
      };
    };
    Enums: {
      role: Role;
      level: Level;
      skill_area: SkillArea;
      task_category: TaskCategory;
      question_format: QuestionFormat;
      test_skill_scope: TestSkillScope;
      test_purpose: TestPurpose;
      result_status: ResultStatus;
      book_content_type: BookContentType;
    };
    CompositeTypes: Record<string, never>;
  };
}
