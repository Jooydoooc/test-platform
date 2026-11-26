import "server-only";
import { createClient } from "@/lib/supabase/server";

// Tier-ladder aggregate counts only. The row-level leaderboard itself
// (leaderboard_board(), migration 0041) has no server-component reader: both
// src/app/leaderboard/page.tsx and src/lib/data/use-my-rank.ts are "use
// client" and call the RPC directly via the browser Supabase client, so a
// server-only helper here would never be importable from either. (A
// getGroupLeaderboard() used to live here for that purpose; it had zero
// importers and was removed rather than kept as dead code — see git history
// if a server-side reader is ever needed again.)

export interface TierCount {
  tierKey: string;
  count: number;
}

export async function getLeaderboardTierCounts(): Promise<TierCount[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("leaderboard_tier_counts");
  if (error) throw error;
  return ((data ?? []) as { tier_key: string; cnt: number }[]).map((r) => ({
    tierKey: r.tier_key,
    count: r.cnt,
  }));
}
