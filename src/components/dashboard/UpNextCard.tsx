"use client";

// Tier 1 "Up next" card (STUDENT_EXPERIENCE.md): the one thing to do right now.
//
// Sources only HOSTED tests with a due date, because DB-backed tests are
// link-gated by RLS (share-link model) — a student can't see one they
// haven't opened, so there is nothing to list for that rail here. A hosted
// test's `completedAt` (useHostedTests) already reflects this student's own
// attempt on it (matched server-side by html_test_id), so no separate
// cross-reference against useMyAttempts is needed — that hook only covers
// the DB-backed rail (test_id), which never overlaps with hosted tests.
//
// Sort is simply "earliest due date first": an overdue test has a due date
// in the past, so it always sorts before a due-today or upcoming one without
// any separate status bucketing.
//
// When nothing is due, this card falls back to the same recommended-practice
// / focus-area action Tier 2's "Focus area" card shows in more detail — one
// real next step, not a second, differently-worded version of it.

import { useMemo } from "react";
import { ListChecks } from "lucide-react";
import { Card, LinkButton } from "@/components/ui";
import { DueBadge } from "@/components/tests/DueBadge";
import { useHostedTests } from "@/lib/data/hosted-tests";

const DAY = 86_400_000;
const UPCOMING_WINDOW_DAYS = 7;
const MAX_SHOWN = 3;

export interface FocusInfo {
  label: string;
  avg: number;
  attempted: boolean;
}

export function UpNextCard({
  focus,
  masteryError,
}: {
  focus: FocusInfo | null;
  masteryError: boolean;
}) {
  const { hosted, loading } = useHostedTests();

  const dueSoon = useMemo(() => {
    const now = Date.now();
    return hosted
      .filter((h) => h.dueAt && h.completedAt === null)
      .map((h) => ({ test: h, due: Date.parse(h.dueAt as string) }))
      .filter(
        ({ due }) =>
          !Number.isNaN(due) && due - now <= UPCOMING_WINDOW_DAYS * DAY,
      )
      .sort((a, b) => a.due - b.due)
      .slice(0, MAX_SHOWN)
      .map(({ test }) => test);
  }, [hosted]);

  return (
    <Card className="!p-5">
      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <ListChecks className="h-4 w-4 text-brand-600" />
        Up next
      </h2>

      {loading ? (
        <div className="mt-3 space-y-2">
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
        </div>
      ) : dueSoon.length > 0 ? (
        <ul className="mt-3 divide-y divide-slate-100">
          {dueSoon.map((t) => (
            <li
              key={t.id}
              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">
                  {t.title}
                </p>
                <div className="mt-1">
                  <DueBadge dueAt={t.dueAt} />
                </div>
              </div>
              <LinkButton
                href={`/tests/hosted/${t.shareToken}`}
                variant="secondary"
                className="shrink-0"
              >
                Start
              </LinkButton>
            </li>
          ))}
        </ul>
      ) : masteryError ? (
        <p className="mt-3 text-sm text-slate-500">
          Nothing due right now.
        </p>
      ) : focus ? (
        <div className="mt-3">
          <p className="text-sm text-slate-600">
            {focus.attempted
              ? `Nothing due. Your weakest skill is ${focus.label} at ${focus.avg}%.`
              : `Nothing due. You haven't tried ${focus.label} yet.`}
          </p>
          <LinkButton href="/practice" className="mt-3 w-full">
            Practise {focus.label}
          </LinkButton>
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-500">
          Nothing due right now. Great balance across every skill.
        </p>
      )}
    </Card>
  );
}
