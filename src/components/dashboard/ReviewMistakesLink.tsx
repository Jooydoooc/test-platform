"use client";

// "Review N mistakes" CTA on the latest DB-backed result (Tier 1).
//
// Calls the attempt_review server action after mount — never blocking the
// dashboard's own render. Hidden entirely (returns null) while loading and
// on any failure/ineligible reason: there's nothing useful to say to the
// student about a count we couldn't confirm, and NO_AI_STYLE_RULES.md rules
// out a vague "Review your answers" placeholder standing in for a real one.
//
// Never call this for a hosted-HTML attempt id — attempt_review only has
// data for the DB-backed rail (test_id attempts) and reports
// `{ ok: false, reason: "not-db-backed" }` for anything else, which this
// also just hides.

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { getAttemptReview } from "@/lib/data/attempt-review";

export function ReviewMistakesLink({ attemptId }: { attemptId: string }) {
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLabel(null);
    getAttemptReview(attemptId)
      .then((res) => {
        if (!active) return;
        if (!res.ok) return;
        const mistakes = res.questions.filter((q) => q.isCorrect === false).length;
        setLabel(
          mistakes > 0
            ? `Review ${mistakes} mistake${mistakes === 1 ? "" : "s"}`
            : "Review answers",
        );
      })
      .catch(() => {
        // Non-blocking by design — a failed fetch just means no button.
      });
    return () => {
      active = false;
    };
  }, [attemptId]);

  if (!label) return null;

  return (
    <Link
      href={`/results/${attemptId}`}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-brand-700 transition-colors hover:border-brand-300 hover:text-brand-800 sm:min-h-0 sm:py-1.5"
    >
      <ClipboardCheck className="h-3.5 w-3.5" />
      {label}
    </Link>
  );
}
