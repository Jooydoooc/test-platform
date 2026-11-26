"use client";

// Lightweight client hook exposing just the signed-in student's own standing
// in the XP leaderboard category — e.g. for a dashboard card reading
// "You're #3 of 14 (↑1)". Deliberately does NOT expose the rest of the group:
// it calls the same leaderboard_board() RPC the leaderboard page uses
// (migration 0041), which already enforces the top-5-or-own-row cut
// server-side, and this hook then throws away everything except the caller's
// own row.
//
// Mirrored from the useStreak() / useMyAttempts() pattern:
//   - SUPABASE_ENABLED gate (no localStorage fallback — this is Supabase-only)
//   - one-shot fetch on mount; `active` flag for safe async teardown
//   - no `any` leaking into the public return type

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";

export interface MyRank {
  /** Caller's standing, or null while loading, on error, or if they don't qualify yet (no XP this period). */
  rank: number | null;
  /** Size of the qualifying group this rank is "out of". */
  groupSize: number | null;
  /** All-time cumulative XP (independent of the all-time/week/month period passed in). */
  xpTotal: number | null;
  /** Rank movement vs 7 days ago: 'up' | 'down' | 'new' | null (unchanged). */
  movementDir: "up" | "down" | "new" | null;
  /** Magnitude of the movement; null when unchanged or 'new'. */
  movementN: number | null;
  loading: boolean;
  /** True when the fetch failed — lets a caller avoid claiming "no rank yet" when it's actually a network error. */
  error: boolean;
}

interface RpcRow {
  rank: number;
  is_me: boolean;
  group_size: number;
  xp_total: number | null;
  movement_dir: "up" | "down" | "new" | null;
  movement_n: number | null;
}

const EMPTY: MyRank = {
  rank: null,
  groupSize: null,
  xpTotal: null,
  movementDir: null,
  movementN: null,
  loading: false,
  error: false,
};

/**
 * Returns the signed-in student's own XP-category rank, the qualifying
 * group size, and their rank movement vs. 7 days ago.
 *
 * @param period defaults to "all" (all-time XP), matching the leaderboard
 *   page's default tab. Pass "week"/"month" to match a different tab —
 *   movement is always computed on all-time XP regardless (see 0041).
 */
export function useMyRank(period: "week" | "month" | "all" = "all"): MyRank {
  const [state, setState] = useState<MyRank>({ ...EMPTY, loading: SUPABASE_ENABLED });

  useEffect(() => {
    if (!SUPABASE_ENABLED) {
      setState({ ...EMPTY, loading: false });
      return;
    }
    let active = true;
    setState((s) => ({ ...s, loading: true, error: false }));

    createClient()
      .rpc("leaderboard_board", { p_category: "xp", p_period: period })
      .then(({ data, error }: { data: RpcRow[] | null; error: unknown }) => {
        if (!active) return;
        if (error) {
          setState({ ...EMPTY, loading: false, error: true });
          return;
        }
        const mine = (data ?? []).find((r) => r.is_me) ?? null;
        if (!mine) {
          // Not signed in as a ranked student, no group, or no qualifying XP
          // this period — not an error, just nothing to show.
          setState({ ...EMPTY, loading: false, error: false });
          return;
        }
        setState({
          rank: mine.rank,
          groupSize: mine.group_size,
          xpTotal: mine.xp_total,
          movementDir: mine.movement_dir,
          movementN: mine.movement_n,
          loading: false,
          error: false,
        });
      });

    return () => {
      active = false;
    };
  }, [period]);

  return state;
}
