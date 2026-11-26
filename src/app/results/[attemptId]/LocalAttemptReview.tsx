"use client";

// Review for the LOCAL/OFFLINE fallback rail (Supabase disabled — see
// src/lib/store.ts). This data lives entirely in `localStorage` ("tp.attempts"
// / "tp.tests"), so it can only be read client-side; there is no server
// component path for it the way the DB-backed rail has.
//
// Local attempts DO store per-question answers (Attempt.answers) and the test
// that was taken already carries its own correct-answer key in-memory
// (Test.questions[].correct) — this whole rail is client-side and advisory
// (CLAUDE.md: "treat its guarantees as advisory"), unlike the DB rail where
// the key never leaves the server. Even so, this view only ever surfaces
// right/wrong + points, exactly like the DB-backed review — it never renders
// `q.correct` or `q.explanation`'s answer-revealing content, for a consistent
// student-facing contract across rails.
import { useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { Card, Badge, LinkButton } from "@/components/ui";
import { getTest, gradeQuestion, useAttempts } from "@/lib/store";
import { useSession } from "@/lib/auth";
import type { Question, Test } from "@/lib/types";

type Filter = "mistakes" | "all";

function choiceText(q: Question, id: string): string {
  if (q.type === "boolean") return id === "true" ? "True" : "False";
  return q.choices.find((c) => c.id === id)?.text ?? id;
}

export function LocalAttemptReview({ attemptId }: { attemptId: string }) {
  const { user } = useSession();
  const attempts = useAttempts();

  // useAttempts() renders [] on the server/first client paint (localStorage
  // can't be read there) and only reflects the real store once its own mount
  // effect has run — so `attempts.find(...)` returning undefined is
  // ambiguous: it means either "still loading" or "no such attempt". This
  // flag disambiguates them: it only flips true after THIS component has
  // mounted, by which point useAttempts' own mount effect (declared earlier
  // in this component) has already populated the real list.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);

  // Shared-device safety: local attempts are one array in one localStorage
  // key for every student who has ever used this browser (see store.ts) —
  // matches the same takerName/signed-in-name filter src/app/results/page.tsx
  // applies to the results list, so a student can't open another student's
  // local attempt just by guessing/pasting its id.
  const attempt = useMemo(() => {
    if (!user) return undefined;
    const name = user.name.trim().toLowerCase();
    return attempts.find(
      (a) => a.id === attemptId && a.takerName.trim().toLowerCase() === name,
    );
  }, [attempts, attemptId, user]);

  // getTest() reads localStorage directly (not reactive) — a one-time lookup
  // once the attempt is known is fine; the test a past attempt refers to
  // does not change underneath this page.
  const [test, setTest] = useState<Test | null | undefined>(undefined);
  useEffect(() => {
    setTest(attempt ? getTest(attempt.testId) ?? null : null);
  }, [attempt]);

  const mistakeCount = useMemo(() => {
    if (!attempt || !test) return 0;
    return test.questions.filter(
      (q) => gradeQuestion(q, attempt.answers[q.id] ?? []) < q.points,
    ).length;
  }, [attempt, test]);
  const [filter, setFilter] = useState<Filter | null>(null);
  const effectiveFilter: Filter = filter ?? (mistakeCount > 0 ? "mistakes" : "all");

  if (!hydrated) {
    return <p className="py-16 text-center text-slate-500">Loading…</p>;
  }
  if (!attempt) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <h1 className="text-lg font-bold text-slate-900">Can’t open this review</h1>
        <p className="mt-2 text-sm text-slate-600">
          This attempt isn’t available to review right now.
        </p>
        <LinkButton href="/results" variant="secondary" className="mt-4">
          Back to results
        </LinkButton>
      </Card>
    );
  }
  if (test === undefined) {
    return <p className="py-16 text-center text-slate-500">Loading…</p>;
  }
  if (!test) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <h1 className="text-lg font-bold text-slate-900">Can’t open this review</h1>
        <p className="mt-2 text-sm text-slate-600">
          The test behind this attempt is no longer available.
        </p>
        <LinkButton href="/results" variant="secondary" className="mt-4">
          Back to results
        </LinkButton>
      </Card>
    );
  }

  const visible =
    effectiveFilter === "mistakes"
      ? test.questions.filter(
          (q) => gradeQuestion(q, attempt.answers[q.id] ?? []) < q.points,
        )
      : test.questions;

  const pct = attempt.maxScore > 0 ? Math.round((attempt.score / attempt.maxScore) * 100) : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <LinkButton href="/results" variant="ghost" className="mb-3 -ml-2 px-2">
          ← Back to results
        </LinkButton>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{attempt.testTitle}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Submitted {new Date(attempt.submittedAt).toLocaleString()}
        </p>
      </div>

      <Card>
        <p className="text-sm text-slate-600">Score</p>
        <p className="text-xl font-bold text-slate-900">
          {attempt.score} / {attempt.maxScore}{" "}
          <span className={pct >= 50 ? "text-emerald-600" : "text-rose-600"}>({pct}%)</span>
        </p>
      </Card>

      <div role="group" aria-label="Filter questions" className="flex gap-2">
        <FilterButton
          active={effectiveFilter === "mistakes"}
          onClick={() => setFilter("mistakes")}
          disabled={mistakeCount === 0}
        >
          Mistakes only{mistakeCount > 0 ? ` (${mistakeCount})` : ""}
        </FilterButton>
        <FilterButton active={effectiveFilter === "all"} onClick={() => setFilter("all")}>
          All ({test.questions.length})
        </FilterButton>
      </div>

      {visible.length === 0 ? (
        <Card className="py-10 text-center">
          <p className="text-sm text-slate-600">
            {effectiveFilter === "mistakes" ? "No mistakes — nice work." : "No questions to show."}
          </p>
        </Card>
      ) : (
        <ol className="space-y-4">
          {visible.map((q) => {
            const originalIndex = test.questions.findIndex((o) => o.id === q.id);
            const given = attempt.answers[q.id] ?? [];
            const earned = gradeQuestion(q, given);
            const isCorrect = given.length > 0 && earned >= q.points;
            return (
              <li key={q.id}>
                <Card className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium text-slate-900">
                      <span className="text-slate-500">Q{originalIndex + 1}.</span> {q.prompt}
                    </p>
                    {isCorrect ? (
                      <Badge tone="success" className="shrink-0">
                        <Check className="size-3.5" aria-hidden />
                        Correct
                      </Badge>
                    ) : (
                      <Badge tone="neutral" className="shrink-0 bg-rose-50 text-rose-700 ring-rose-600/15">
                        <X className="size-3.5" aria-hidden />
                        Incorrect
                      </Badge>
                    )}
                  </div>

                  {q.type === "short" || q.type === "gap" ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                      <span className="mb-1 block text-xs font-medium text-slate-500">Your answer</span>
                      {given[0]?.trim() ? (
                        <span className="whitespace-pre-wrap">{given[0]}</span>
                      ) : (
                        <span className="italic text-slate-400">No answer given</span>
                      )}
                    </div>
                  ) : (
                    <ul className="space-y-1.5" aria-label="Options">
                      {(q.type === "boolean"
                        ? [{ id: "true", text: "True" }, { id: "false", text: "False" }]
                        : q.choices
                      ).map((c) => {
                        const isChosen = given.includes(c.id);
                        return (
                          <li
                            key={c.id}
                            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                              isChosen
                                ? "border-brand-500 bg-brand-50 text-slate-900"
                                : "border-slate-200 text-slate-600"
                            }`}
                          >
                            <span
                              aria-hidden
                              className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${
                                isChosen ? "border-brand-500 bg-brand-500 text-white" : "border-slate-300"
                              }`}
                            >
                              {isChosen && <Check className="size-2.5" strokeWidth={3} />}
                            </span>
                            <span>
                              {choiceText(q, c.id)}
                              {isChosen && (
                                <span className="ml-1.5 text-xs font-medium text-brand-700">(your answer)</span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <p className="text-xs font-medium text-slate-500">
                    {earned} / {q.points} pt{q.points === 1 ? "" : "s"}
                  </p>
                </Card>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function FilterButton({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[40px] rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-50 ${
        active
          ? "border-brand-500 bg-brand-50 text-brand-700"
          : "border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}
