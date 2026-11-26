"use client";

// Tier 2 weekly recap (PROGRESS_TRACKING.md / RANKING_AND_MOTIVATION.md):
// this rolling 7 days vs. the 7 days before it, in plain language. Rolling
// windows (not Mon-start calendar weeks) to match the "This week" momentum
// card right below it on the dashboard, which already uses the same
// now-7d/now-14d split — two different week definitions on one screen would
// just confuse.
//
// Tests-completed and accuracy come from attempts the dashboard already
// loaded (realAttempts / localMine) — no new query for those. EXP has no
// per-attempt figure on either attempt shape, so this reads the one extra
// thing it needs — `points_ledger.created_at` — directly, the same table
// useStudentXp (xp.ts) already reads for lifetime XP, just with dates. Local/
// offline mode has no ledger, so the EXP line is skipped there, not faked.
//
// Wording follows NO_AI_STYLE_RULES.md: exact numbers, no vague qualifiers,
// and a dropped metric is stated plainly ("down from") rather than hidden or
// spun positive — never shamed, just factual.

import { useEffect, useMemo, useState } from "react";
import { TrendingUp } from "lucide-react";
import { Card } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";

const DAY = 86_400_000;

export interface RecapAttempt {
  submittedAt: number;
  /** 0..1 */
  accuracy: number;
}

function windowOf(attempts: RecapAttempt[], from: number, to: number) {
  return attempts.filter((a) => a.submittedAt >= from && a.submittedAt < to);
}

function avgAccuracy(xs: RecapAttempt[]): number | null {
  if (xs.length === 0) return null;
  return Math.round((xs.reduce((s, a) => s + a.accuracy, 0) / xs.length) * 100);
}

export function WeeklyRecapCard({ attempts }: { attempts: RecapAttempt[] }) {
  // EXP this/last week, read once from points_ledger. null = not yet
  // resolved (or Supabase disabled) — the EXP line is simply left out until
  // it is, rather than claiming 0.
  const [expThisWeek, setExpThisWeek] = useState<number | null>(null);
  const [expLastWeek, setExpLastWeek] = useState<number | null>(null);

  useEffect(() => {
    if (!SUPABASE_ENABLED) return;
    let active = true;
    const supabase = createClient();

    (async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!active || !authUser) return;

      const since = new Date(Date.now() - 14 * DAY).toISOString();
      const { data, error } = await supabase
        .from("points_ledger")
        .select("points, created_at")
        .eq("student_id", authUser.id)
        .gte("created_at", since);

      if (!active || error || !data) return;

      const now = Date.now();
      let thisW = 0;
      let lastW = 0;
      for (const row of data) {
        const t = Date.parse(row.created_at);
        if (Number.isNaN(t)) continue;
        if (t >= now - 7 * DAY) thisW += row.points;
        else if (t >= now - 14 * DAY) lastW += row.points;
      }
      if (!active) return;
      setExpThisWeek(thisW);
      setExpLastWeek(lastW);
    })().catch(() => {
      // Best-effort: leave the EXP line out on any failure.
    });

    return () => {
      active = false;
    };
  }, []);

  const recap = useMemo(() => {
    const now = Date.now();
    const thisWeek = windowOf(attempts, now - 7 * DAY, now);
    const lastWeek = windowOf(attempts, now - 14 * DAY, now - 7 * DAY);
    return {
      testsThisWeek: thisWeek.length,
      testsLastWeek: lastWeek.length,
      accThisWeek: avgAccuracy(thisWeek),
      accLastWeek: avgAccuracy(lastWeek),
    };
  }, [attempts]);

  const lines = useMemo(() => {
    const out: string[] = [];
    const { testsThisWeek, testsLastWeek, accThisWeek, accLastWeek } = recap;

    // Tests completed
    if (testsThisWeek === 0 && testsLastWeek === 0) {
      out.push("No tests completed this week or last week.");
    } else if (testsThisWeek > testsLastWeek) {
      const diff = testsThisWeek - testsLastWeek;
      out.push(
        `${testsThisWeek} test${testsThisWeek === 1 ? "" : "s"} this week, ${diff} more than last week.`,
      );
    } else if (testsThisWeek === testsLastWeek) {
      out.push(
        `${testsThisWeek} test${testsThisWeek === 1 ? "" : "s"} this week, the same as last week.`,
      );
    } else {
      out.push(
        `${testsThisWeek} test${testsThisWeek === 1 ? "" : "s"} this week, down from ${testsLastWeek} last week.`,
      );
    }

    // Overall accuracy (per-skill-by-week isn't available from data the
    // dashboard already loads — see the component note above).
    if (accThisWeek !== null && accLastWeek !== null) {
      const diff = accThisWeek - accLastWeek;
      if (diff > 0) out.push(`Average accuracy up ${diff}% on last week.`);
      else if (diff === 0) out.push("Average accuracy steady this week.");
      else out.push(`Average accuracy down ${Math.abs(diff)}% on last week.`);
    } else if (accThisWeek !== null) {
      out.push(`Average accuracy this week: ${accThisWeek}%.`);
    }

    // EXP
    if (expThisWeek !== null && expLastWeek !== null) {
      const diff = expThisWeek - expLastWeek;
      if (diff > 0) {
        out.push(`${expThisWeek} XP this week, ${diff} more than last week.`);
      } else if (diff === 0) {
        if (expThisWeek > 0) out.push(`${expThisWeek} XP this week, the same as last week.`);
      } else {
        out.push(`${expThisWeek} XP this week, down from ${expLastWeek} last week.`);
      }
    }

    return out;
  }, [recap, expThisWeek, expLastWeek]);

  return (
    <Card className="!p-5">
      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <TrendingUp className="h-4 w-4 text-brand-600" />
        Weekly recap
      </h2>
      <p className="mt-0.5 text-xs text-slate-500">
        Last 7 days vs. the 7 days before that.
      </p>
      <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </Card>
  );
}
