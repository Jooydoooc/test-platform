// Pure, display-only due-date helper (migration 0039). Due dates never gate
// access anywhere in this app — late submissions are always accepted — so
// this file has exactly one job: turn a due date (and, once an attempt is
// finished, when it was submitted) into a status + human label. Nothing here
// talks to Supabase or touches access control.
//
// Uses the VIEWER's local timezone. "Today" means the due date falls on the
// same local calendar day as right now, not within the last 24 hours.

export type DueStatus = "upcoming" | "due-today" | "overdue" | "late";

export interface DueInfo {
  status: DueStatus;
  label: string;
}

function startOfLocalDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Given a test's due date and, if the student has already finished it, when
 * they submitted, returns what to show — or `null` when there is nothing to
 * say (no due date set at all, or a submission that landed on or before the
 * due date, which needs no callout).
 *
 * `dueAt` / `submittedAt` are ISO timestamp strings (as returned by Supabase)
 * or null. An unparsable timestamp is treated the same as "nothing to show"
 * — this function never throws, because a failure here must never block or
 * alter the page it's rendered on.
 */
export function getDueInfo(
  dueAt: string | null | undefined,
  submittedAt?: string | null,
): DueInfo | null {
  if (!dueAt) return null;
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return null;

  if (submittedAt) {
    const submitted = new Date(submittedAt);
    if (Number.isNaN(submitted.getTime())) return null;
    if (submitted.getTime() > due.getTime()) {
      return { status: "late", label: "Submitted late" };
    }
    // Submitted on or before the due date — nothing worth calling out.
    return null;
  }

  const now = new Date();
  const dayDiff = Math.round(
    (startOfLocalDay(due) - startOfLocalDay(now)) / 86_400_000,
  );

  if (dayDiff < 0) {
    return { status: "overdue", label: "Overdue" };
  }
  if (dayDiff === 0) {
    // Same calendar day — but if the due TIME has already passed today,
    // call it overdue rather than "due today".
    if (now.getTime() > due.getTime()) {
      return { status: "overdue", label: "Overdue" };
    }
    return { status: "due-today", label: "Due today" };
  }
  return {
    status: "upcoming",
    label: `Due in ${dayDiff} day${dayDiff === 1 ? "" : "s"}`,
  };
}
