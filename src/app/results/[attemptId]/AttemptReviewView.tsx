"use client";

import { useMemo, useState } from "react";
import { Check, X, Clock } from "lucide-react";
import { Card, Badge, LinkButton } from "@/components/ui";
import type { ReviewQuestion } from "@/lib/data/attempt-review";

// Pull renderable choices from a question's content — same contract
// TestTaker.tsx uses (choicesOf): {choices:[{id,text}]} for MCQ, a fixed
// true/false pair otherwise. Never includes a "correct" flag — see
// attempt-review.ts / migration 0040 for why that's safe to assume.
type Choice = { id: string; text: string };

function choicesOf(q: ReviewQuestion): Choice[] {
  const c = q.content as { choices?: unknown } | null;
  if (c && Array.isArray(c.choices)) {
    return c.choices.filter(
      (x): x is Choice =>
        !!x && typeof x === "object" && "id" in x && "text" in x,
    );
  }
  if (q.format === "TRUE_FALSE") {
    return [
      { id: "true", text: "True" },
      { id: "false", text: "False" },
    ];
  }
  return [];
}

const CHOICE_FORMATS = ["MULTIPLE_CHOICE_SINGLE", "MULTIPLE_CHOICE_MULTI", "TRUE_FALSE"];

function selectedIds(response: unknown): string[] {
  if (response && typeof response === "object" && "selected" in response) {
    const sel = (response as { selected?: unknown }).selected;
    return Array.isArray(sel) ? sel.filter((s): s is string => typeof s === "string") : [];
  }
  return [];
}

function responseText(response: unknown): string {
  if (response && typeof response === "object" && "text" in response) {
    const t = (response as { text?: unknown }).text;
    return typeof t === "string" ? t : "";
  }
  return "";
}

type Filter = "mistakes" | "all";

function StatusTag({ isCorrect, needsTeacherCheck }: { isCorrect: boolean | null; needsTeacherCheck: boolean }) {
  if (isCorrect === null) {
    return (
      <Badge tone="amber" className="shrink-0">
        <Clock className="size-3.5" aria-hidden />
        Pending review
      </Badge>
    );
  }
  if (isCorrect) {
    return (
      <Badge tone="success" className="shrink-0">
        <Check className="size-3.5" aria-hidden />
        Correct
      </Badge>
    );
  }
  return (
    <Badge tone="neutral" className="shrink-0 bg-rose-50 text-rose-700 ring-rose-600/15">
      <X className="size-3.5" aria-hidden />
      Incorrect{needsTeacherCheck ? " (flagged for teacher check)" : ""}
    </Badge>
  );
}

function QuestionBody({ q }: { q: ReviewQuestion }) {
  if (CHOICE_FORMATS.includes(q.format)) {
    const choices = choicesOf(q);
    const chosen = new Set(selectedIds(q.response));
    if (choices.length === 0) {
      return <p className="text-sm text-slate-500 italic">No options recorded for this question.</p>;
    }
    return (
      <ul className="space-y-1.5" aria-label="Options">
        {choices.map((c) => {
          const isChosen = chosen.has(c.id);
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
                {c.text}
                {isChosen && <span className="ml-1.5 text-xs font-medium text-brand-700">(your answer)</span>}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }

  const text = responseText(q.response);
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
      <span className="mb-1 block text-xs font-medium text-slate-500">Your answer</span>
      {text.trim() === "" ? (
        <span className="italic text-slate-400">No answer given</span>
      ) : (
        // Rendered as plain text content (no dangerouslySetInnerHTML), same
        // as the prompt below — this is a raw student response, never HTML.
        <span className="whitespace-pre-wrap">{text}</span>
      )}
    </div>
  );
}

export function AttemptReviewView({
  testTitle,
  submittedAt,
  scoreEarned,
  scoreTotal,
  pendingReview,
  questions,
}: {
  testTitle: string;
  submittedAt: number;
  scoreEarned: number;
  scoreTotal: number;
  pendingReview: boolean;
  questions: ReviewQuestion[];
}) {
  const mistakeCount = useMemo(
    () => questions.filter((q) => q.isCorrect === false).length,
    [questions],
  );
  const [filter, setFilter] = useState<Filter>(mistakeCount > 0 ? "mistakes" : "all");

  const visible = useMemo(
    () => (filter === "mistakes" ? questions.filter((q) => q.isCorrect === false) : questions),
    [filter, questions],
  );

  const pct = scoreTotal > 0 ? Math.round((scoreEarned / scoreTotal) * 100) : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <LinkButton href="/results" variant="ghost" className="mb-3 -ml-2 px-2">
          ← Back to results
        </LinkButton>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{testTitle}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Submitted {new Date(submittedAt).toLocaleString()}
        </p>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">Score</p>
          <p className="text-xl font-bold text-slate-900">
            {scoreEarned} / {scoreTotal}{" "}
            <span className={pct >= 50 ? "text-emerald-600" : "text-rose-600"}>({pct}%)</span>
          </p>
        </div>
        {pendingReview && (
          <Badge tone="amber">
            <Clock className="size-3.5" aria-hidden />
            Some answers still pending review
          </Badge>
        )}
      </Card>

      <div role="group" aria-label="Filter questions" className="flex gap-2">
        <FilterButton active={filter === "mistakes"} onClick={() => setFilter("mistakes")} disabled={mistakeCount === 0}>
          Mistakes only{mistakeCount > 0 ? ` (${mistakeCount})` : ""}
        </FilterButton>
        <FilterButton active={filter === "all"} onClick={() => setFilter("all")}>
          All ({questions.length})
        </FilterButton>
      </div>

      {visible.length === 0 ? (
        <Card className="py-10 text-center">
          <p className="text-sm text-slate-600">
            {filter === "mistakes" ? "No mistakes — nice work." : "No questions to show."}
          </p>
        </Card>
      ) : (
        <ol className="space-y-4">
          {visible.map((q) => {
            const originalIndex = questions.findIndex((o) => o.id === q.id);
            return (
              <li key={q.id}>
                <Card className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium text-slate-900">
                      <span className="text-slate-500">Q{originalIndex + 1}.</span>{" "}
                      {q.prompt}
                    </p>
                    <StatusTag isCorrect={q.isCorrect} needsTeacherCheck={q.needsTeacherCheck} />
                  </div>
                  <QuestionBody q={q} />
                  <p className="text-xs font-medium text-slate-500">
                    {q.awardedPoints} / {q.points} pt{q.points === 1 ? "" : "s"}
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
