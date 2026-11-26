"use client";

import { useEffect, useState } from "react";
import { getDueInfo, type DueInfo } from "@/lib/due";

// Tone classes mirror the Badge component's look (rounded-full, ring-1
// ring-inset) without importing it, so this stays usable in any surface
// without pulling that component's other tones in. Standard Tailwind
// palette classes only (slate/amber/rose/emerald) — no hard-coded hex, so
// dark-mode theming layered on top of the palette still applies here.
const TONE_CLASS: Record<DueInfo["status"], string> = {
  upcoming: "bg-slate-100 text-slate-600 ring-slate-500/15",
  "due-today": "bg-amber-50 text-amber-700 ring-amber-600/20",
  overdue: "bg-rose-50 text-rose-700 ring-rose-600/20",
  late: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

/**
 * Display-only due-date badge (migration 0039). Renders nothing when there
 * is no due date, or when a finished attempt was submitted on time — the
 * text itself carries the meaning (not color alone), so it stays legible to
 * screen readers and in both light/dark contrast.
 *
 * Computed client-side, after mount: "today"/"overdue" depend on the
 * VIEWER's local clock, which the server render doesn't know, so an
 * eager/server-evaluated label here would mismatch on hydration for anyone
 * outside the server's timezone. Rendering nothing until mount avoids that
 * mismatch; the badge appears a tick after paint, which is an acceptable
 * trade for correctness on a label that never gates anything.
 */
export function DueBadge({
  dueAt,
  submittedAt = null,
}: {
  dueAt: string | null;
  submittedAt?: string | null;
}) {
  const [info, setInfo] = useState<DueInfo | null>(null);

  useEffect(() => {
    setInfo(getDueInfo(dueAt, submittedAt));
  }, [dueAt, submittedAt]);

  if (!info) return null;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE_CLASS[info.status]}`}
    >
      {info.label}
    </span>
  );
}
