"use client";

// Tier 3 "compare" card. Replaces the old static link-only Leaderboard card
// with the student's own standing — "You're #3 of 14 this week" — using
// useMyRank, which already throws away everything except the caller's own
// row (RANKING_AND_MOTIVATION.md: never expose the rest of the group here).
//
// On loading/error/not-yet-ranked, this falls back to the same plain link
// the old card always showed — never a guess at a rank that isn't confirmed.
// Movement only ever shows the UP arrow: per the task's instruction, a
// downward move is never called out with an arrow (it would read as a
// shame signal, which RANKING_AND_MOTIVATION.md rules out entirely).
//
// Period is "all" (all-time XP), not "week": the RPC's movement_dir/
// movement_n always compares all-time XP rank now vs 7 days ago (0041), so
// this card's own rank and its movement must be read against the same
// all-time standing, or "You're #3 of 14" and "up 1" would silently refer to
// two different rankings.

import Link from "next/link";
import { TrendingUp, Trophy } from "lucide-react";
import { Card } from "@/components/ui";
import { useMyRank } from "@/lib/data/use-my-rank";

export function RankLineCard() {
  const { rank, groupSize, movementDir, movementN, loading, error } =
    useMyRank("all");

  const showPlain = loading || error || rank === null || groupSize === null;

  return (
    <Card className="!p-5">
      <div className="flex items-center gap-2">
        <Trophy className="h-4 w-4 text-amber-500" />
        <h2 className="text-sm font-bold text-slate-900">Leaderboard</h2>
      </div>
      {showPlain ? (
        <p className="mt-2 text-sm text-slate-500">
          See where you rank in your group.
        </p>
      ) : (
        <p className="mt-2 text-sm text-slate-700">
          You&apos;re <span className="font-bold text-slate-900">#{rank}</span>{" "}
          of {groupSize} overall.
          {movementDir === "up" && movementN ? (
            <span className="ml-1.5 inline-flex items-center gap-0.5 align-middle text-xs font-semibold text-emerald-600">
              <TrendingUp className="h-3 w-3" aria-hidden="true" />
              up {movementN} since last week
            </span>
          ) : null}
        </p>
      )}
      <Link
        href="/leaderboard"
        className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-800 sm:min-h-0"
      >
        View group leaderboard
      </Link>
    </Card>
  );
}
