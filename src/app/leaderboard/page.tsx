"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Flame,
  Gem,
  Trophy,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Shield,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui";
import { PageHero, ErrorState } from "@/components/ui/page-hero";

const PUBLIC_TOP_N = 5; // only the top N are shown publicly; each student always sees their own row

// ---------------------------------------------------------------------------
// Categories + periods
//
// Real rows come from the leaderboard_board() RPC (migration 0041) — a
// SECURITY DEFINER function that NEVER returns more than the top 5 + the
// caller's own row, scoped to the caller's own group. There is no client-side
// "show all" anymore: the server enforces RANKING_AND_MOTIVATION.md's privacy
// rule directly, so there is nothing left here to hide/reveal.
// ---------------------------------------------------------------------------

type Category = "xp" | "top_score" | "most_improved" | "most_active" | "streak" | "vocab";
type Period = "week" | "month" | "all";

const CATEGORIES: { key: Category; label: string; usesPeriod: boolean }[] = [
  { key: "xp", label: "XP", usesPeriod: true },
  { key: "top_score", label: "Top score", usesPeriod: true },
  { key: "most_improved", label: "Most improved", usesPeriod: false },
  { key: "most_active", label: "Most active", usesPeriod: true },
  { key: "streak", label: "Longest streak", usesPeriod: false },
  { key: "vocab", label: "Vocab champion", usesPeriod: true },
];

// Only the first PRIMARY_CATEGORY_COUNT categories show as tabs by default —
// the rest sit behind the "More rankings" disclosure (fewer tabs visible at
// once; see critique P1 "6 category tabs + 3 period tabs at once"). XP, Top
// score, and Most improved are the three a student checks most often: their
// overall standing, their best result, and whether they're trending up.
const PRIMARY_CATEGORY_COUNT = 3;

const PERIODS: { key: Period; label: string }[] = [
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "all", label: "All time" },
];

// What a visible zero/"no data" row means, per category — shown only when the
// server returns nothing to rank (RANKING_AND_MOTIVATION.md: a leaderboard
// should motivate, never read as a public failure grade, so an empty board
// gets an encouraging next step, not a blank "0%" row for every student).
const EMPTY_COPY: Record<Category, string> = {
  xp: "No XP earned yet in this group for this period. Finish a task, test, or vocab review to get on the board.",
  top_score: "No graded results yet for this period. Take a test to appear here.",
  most_improved: "Nobody has scores in both this month and last month yet. This fills in once you've completed graded work in two different months.",
  most_active: "No completed tasks yet for this period.",
  streak: "No active streaks right now. Keep a scheduled-session streak alive to appear here.",
  vocab: "Complete at least 3 vocabulary exercises to appear on this leaderboard.",
};

// Format the category's raw metric for display. Formats here are intentionally
// terse (this is a leaderboard row, not a stats page).
function formatMetric(category: Category, metric: number): string {
  switch (category) {
    case "xp":
      return `${Math.round(metric).toLocaleString()} xp`;
    case "top_score":
    case "vocab":
      return `${Math.round(metric * 100)}%`;
    case "most_improved": {
      const pts = Math.round(metric * 100);
      return `${pts >= 0 ? "+" : ""}${pts}%`;
    }
    case "most_active": {
      const n = Math.round(metric);
      return `${n} ${n === 1 ? "task" : "tasks"}`;
    }
    case "streak": {
      const n = Math.round(metric);
      return `${n}-day streak`;
    }
  }
}

// Secondary context line under a name — what backs the headline metric.
function formatSupport(category: Category, supportCount: number): string {
  switch (category) {
    case "xp":
      return `${supportCount} ${supportCount === 1 ? "activity" : "activities"}`;
    case "top_score":
      return `${supportCount} graded ${supportCount === 1 ? "result" : "results"}`;
    case "most_improved":
      return `${supportCount} ${supportCount === 1 ? "skill" : "skills"} improving`;
    case "most_active":
      return `${supportCount} completed`;
    case "streak":
      return "scheduled-session streak";
    case "vocab":
      return `${supportCount} ${supportCount === 1 ? "review" : "reviews"}`;
  }
}

// Raw shape returned by leaderboard_board(). Snake_case kept local to this
// file's data boundary; everything downstream uses the camelCase BoardRow.
interface BoardRpcRow {
  rank: number;
  student_id: string;
  display_name: string;
  metric: number;
  support_count: number;
  is_me: boolean;
  group_size: number;
  xp_total: number | null;
  movement_dir: "up" | "down" | "new" | null;
  movement_n: number | null;
}

interface BoardRow {
  rank: number;
  id: string;
  name: string;
  metric: number;
  supportCount: number;
  isMe: boolean;
  groupSize: number;
  xpTotal: number | null;
  movementDir: "up" | "down" | "new" | null;
  movementN: number | null;
}

interface TierCountRpcRow {
  tier_key: string;
  cnt: number;
}

type Tier = {
  key: string;
  /** Plain, non-gaming label: "Level N Name" — shown next to the chip
      everywhere a tier is identified, so colour is never the only signal. */
  label: string;
  min: number;
  span: number;
  text: string;
  badge: string;
};

/* Nine tiers, flattened: a single Shield line icon for every level (no
   bevelled/gem SVGs — DESIGN_STYLE.md's "one consistent line-icon set" rule),
   coloured by TierChip below. Names are plain English a Beginner understands
   (never implying level 1 is "the bottom"); keys are unchanged and mirrored
   EXACTLY in leaderboard_tier_counts() (migration 0041) — keep the two in
   sync if thresholds ever change. */
const TIERS: Tier[] = [
  { key: "iron", label: "Level 1 Starter", min: 0, span: 200, text: "text-slate-600", badge: "bg-slate-100 text-slate-600" },
  { key: "bronze", label: "Level 2 Explorer", min: 200, span: 300, text: "text-slate-600", badge: "bg-slate-100 text-slate-600" },
  { key: "silver", label: "Level 3 Builder", min: 500, span: 400, text: "text-slate-700", badge: "bg-slate-100 text-slate-700" },
  { key: "gold", label: "Level 4 Achiever", min: 900, span: 500, text: "text-brand-600", badge: "bg-brand-50 text-brand-700" },
  { key: "platinum", label: "Level 5 Skilled", min: 1400, span: 600, text: "text-brand-600", badge: "bg-brand-50 text-brand-700" },
  { key: "diamond", label: "Level 6 Advanced", min: 2000, span: 800, text: "text-brand-700", badge: "bg-brand-100 text-brand-700" },
  { key: "master", label: "Level 7 Expert", min: 2800, span: 1000, text: "text-brand-700", badge: "bg-brand-100 text-brand-800" },
  { key: "grandmaster", label: "Level 8 Master", min: 3800, span: 1200, text: "text-amber-700", badge: "bg-amber-100 text-amber-800" },
  { key: "challenger", label: "Level 9 Top", min: 5000, span: 1500, text: "text-amber-700", badge: "bg-amber-100 text-amber-800" },
];
// Gold is reserved for these top two levels only; every other tier reads as
// navy/slate (DESIGN_STYLE.md: accent colour "used deliberately, not
// everywhere"). Colour never carries the signal alone — the level number and
// name are always printed alongside it.
const GOLD_TIER_KEYS = new Set(["grandmaster", "challenger"]);
const DIVISIONS = ["III", "II", "I"];

function tierFor(xp: number): Tier {
  return [...TIERS].reverse().find((t) => xp >= t.min) || TIERS[0];
}
function tierIndex(tier: Tier): number {
  return TIERS.findIndex((t) => t.key === tier.key);
}
// What to do next, in plain language: name the next level by its real name
// rather than a slogan that risks reading as "every climb starts here" (i.e.
// reminding level-1 students they're at the bottom). The top level gets a
// factual close-out line instead of a next step that doesn't exist.
function tierNextStep(tier: Tier): string {
  const next = TIERS[tierIndex(tier) + 1];
  return next ? `Earn more XP to reach ${next.label}.` : "You have reached the highest level.";
}
function divisionInfo(xp: number, tier: Tier) {
  const third = tier.span / 3;
  const position = xp - tier.min;
  const divisionIdx = Math.min(2, Math.floor(position / third));
  const remainder = position - divisionIdx * third;
  const progressPct = Math.min(100, Math.round((remainder / third) * 100));
  const idx = tierIndex(tier);
  const next = idx < TIERS.length - 1 ? TIERS[idx + 1] : null;
  if (divisionIdx < 2) {
    return {
      label: DIVISIONS[divisionIdx],
      progressPct,
      xpToNext: Math.ceil(third - remainder),
      nextLabel: `${tier.label} ${DIVISIONS[divisionIdx + 1]}`,
    };
  }
  return {
    label: DIVISIONS[2],
    progressPct,
    xpToNext: next ? Math.ceil(third - remainder) : null,
    nextLabel: next ? `${next.label} ${DIVISIONS[0]}` : null,
  };
}

/* Flat tier chip: one Shield icon (currentColor, 1.75 stroke) in a rounded
   square, coloured by tier. Replaces the bevelled/specular SVG medallions —
   DESIGN_STYLE.md calls for "a single, consistent line-icon set", not
   filigreed gems. */
function TierChip({ tier, size = 52 }: { tier: Tier; size?: number }) {
  const gold = GOLD_TIER_KEYS.has(tier.key);
  return (
    <div
      role="img"
      aria-label={`${tier.label} rank badge`}
      className={`flex shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${gold ? "bg-amber-50 ring-amber-200" : "bg-slate-50 ring-slate-200"}`}
      style={{ width: size, height: size }}
    >
      <Shield className={tier.text} style={{ width: size * 0.52, height: size * 0.52 }} strokeWidth={1.75} aria-hidden="true" />
    </div>
  );
}

/* Plain rank disc used by every non-XP category (tiers are an XP concept —
   see TIERS comment above; other categories get a simple numbered circle
   instead of an XP gem that would not mean anything for, say, a streak). */
function RankDisc({ rank, size = 52 }: { rank: number; size?: number }) {
  const tone =
    rank === 1 ? "bg-amber-100 text-amber-700 ring-2 ring-amber-300" : rank === 2 ? "bg-slate-100 text-slate-600 ring-1 ring-slate-200" : rank === 3 ? "bg-orange-100 text-orange-700 ring-1 ring-orange-200" : "bg-slate-50 text-slate-500 ring-1 ring-slate-200";
  return (
    <div
      className={`shrink-0 rounded-full flex items-center justify-center font-bold tabular-nums ${tone}`}
      style={{ width: size, height: size, fontSize: size * 0.34 }}
      aria-hidden="true"
    >
      #{rank}
    </div>
  );
}

type Badge = { Icon: LucideIcon; label: string };

function getBadges(row: BoardRow, category: Category): Badge[] {
  const badges: Badge[] = [];
  if (category === "streak" && row.metric >= 7) badges.push({ Icon: Flame, label: "7-day streak" });
  if (category === "xp" && (row.xpTotal ?? 0) >= 3000) badges.push({ Icon: Gem, label: "3,000+ XP" });
  return badges;
}

// Rank movement vs 7 days ago (xp category only). Text + aria-label, never
// colour alone; drops are styled no louder than "unchanged" (muted slate, same
// weight as the up arrow) — the spec is explicit that movement must never
// shame. No animation is added at all, which is the simplest way to respect
// prefers-reduced-motion by construction rather than by a media-query escape
// hatch.
function Movement({ dir, n }: { dir: "up" | "down" | "new" | null; n: number | null }) {
  if (!dir) return null;
  if (dir === "new") {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-brand-600" aria-label="New to the rankings this week">
        <Sparkles className="h-3 w-3" aria-hidden="true" /> new
      </span>
    );
  }
  const up = dir === "up";
  const label = up ? `Moved up ${n} place${n === 1 ? "" : "s"} since last week` : `Moved down ${n} place${n === 1 ? "" : "s"} since last week`;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${up ? "text-emerald-600" : "text-slate-400"}`}
      aria-label={label}
      title={label}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {n}
    </span>
  );
}

const PODIUM_STYLE: Record<number, { h: string; ring: string; medal: string; order: string }> = {
  1: { h: "pt-2 pb-5", ring: "ring-2 ring-amber-300", medal: "bg-amber-400 text-amber-900", order: "order-2" },
  2: { h: "pt-6 pb-4", ring: "ring-1 ring-slate-200", medal: "bg-slate-300 text-slate-700", order: "order-1" },
  3: { h: "pt-6 pb-4", ring: "ring-1 ring-slate-200", medal: "bg-orange-300 text-orange-900", order: "order-3" },
};

function PodiumCard({
  row,
  rank,
  category,
  showMovement,
}: {
  row: BoardRow;
  rank: number;
  category: Category;
  showMovement: boolean;
}) {
  const s = PODIUM_STYLE[rank];
  const tier = category === "xp" && row.xpTotal != null ? tierFor(row.xpTotal) : null;
  return (
    <div className={`${s.order} min-w-[104px] sm:min-w-0 sm:flex-1 flex flex-col items-center bg-white rounded-2xl ${s.ring} ${s.h} px-3 relative shrink-0 transition-transform hover:-translate-y-1`}>
      {rank === 1 && <Trophy className="w-5 h-5 text-amber-400 absolute -top-3" strokeWidth={2} aria-hidden="true" />}
      <div className="relative mt-2">
        {tier ? <TierChip tier={tier} size={52} /> : <RankDisc rank={rank} size={52} />}
        <span className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center ${s.medal}`}>{rank}</span>
      </div>
      <p className={`mt-2.5 font-semibold text-sm truncate max-w-[90px] ${row.isMe ? "text-slate-900" : "text-slate-800"}`}>
        {row.name}
        {row.isMe && " (you)"}
      </p>
      <p className="text-xs font-semibold text-slate-600 tabular-nums">{formatMetric(category, row.metric)}</p>
      {showMovement && <Movement dir={row.movementDir} n={row.movementN} />}
    </div>
  );
}

function RankRow({
  row,
  category,
  badges,
  showMovement,
}: {
  row: BoardRow;
  category: Category;
  badges: Badge[];
  showMovement: boolean;
}) {
  const tier = category === "xp" && row.xpTotal != null ? tierFor(row.xpTotal) : null;
  return (
    <div className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${row.isMe ? "bg-brand-50" : "hover:bg-slate-50"}`}>
      <span className={`text-sm font-bold w-7 text-center shrink-0 tabular-nums ${row.rank <= 3 ? "text-slate-700" : "text-slate-500"}`}>#{row.rank}</span>
      {tier ? <TierChip tier={tier} size={32} /> : <RankDisc rank={row.rank} size={32} />}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <p className={`text-sm truncate ${row.isMe ? "font-semibold text-brand-700" : "font-medium text-slate-700"}`}>{row.name}</p>
          {row.isMe && <span className="text-[10px] bg-brand-600 text-white px-1.5 py-0.5 rounded-full font-semibold">you</span>}
          {showMovement && <Movement dir={row.movementDir} n={row.movementN} />}
          {badges.map((b) => (
            <span key={b.label} aria-label={b.label} title={b.label} className="inline-flex">
              <b.Icon className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
            </span>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">{formatSupport(category, row.supportCount)}</p>
      </div>
      <span className="text-sm font-semibold text-slate-700 shrink-0 tabular-nums">{formatMetric(category, row.metric)}</span>
    </div>
  );
}

/* Compact side-panel row for one tier — de-emphasised so the standings stay
   the focus. Counts come straight from leaderboard_tier_counts() (an
   aggregate, no names) — never from reconstructing a full member list
   client-side. */
function TierListItem({ tier, count, isCurrent, stepsDone }: { tier: Tier; count: number | null; isCurrent: boolean; stepsDone: number }) {
  return (
    <div className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors ${isCurrent ? "bg-brand-50 ring-1 ring-brand-200" : "hover:bg-slate-50"}`}>
      <TierChip tier={tier} size={30} />
      <div className="min-w-0 flex-1">
        <p className={`text-xs font-bold leading-tight ${tier.text}`}>
          {tier.label}
          {isCurrent && <span className="ml-1 text-[9px] font-semibold uppercase tracking-wide text-brand-600">· you</span>}
        </p>
        <div className="mt-1 flex gap-1">
          {DIVISIONS.map((d, i) => {
            const done = i < stepsDone;
            const current = isCurrent && i === stepsDone - 1;
            return (
              <span
                key={d}
                title={`${tier.label} division ${d}`}
                className={`flex-1 rounded text-center text-[9px] font-bold leading-4 ${current ? "bg-brand-600 text-white" : done ? tier.badge : "bg-slate-100 text-slate-300"}`}
              >
                {d}
              </span>
            );
          })}
        </div>
      </div>
      {count !== null && (
        <span className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${count > 0 ? tier.badge : "bg-slate-50 text-slate-300"}`}>{count}</span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Accessible tablist keyboard navigation (shared by category + period tabs).
// Arrow keys move focus AND selection (per WAI-ARIA tabs pattern); Home/End
// jump to the first/last tab. Looks up sibling [role="tab"] buttons from the
// event target rather than threading refs through every caller.
// ---------------------------------------------------------------------------
function onTabsKeyDown<T extends string>(e: React.KeyboardEvent<HTMLButtonElement>, keys: T[], select: (key: T) => void) {
  const list = e.currentTarget.closest('[role="tablist"]');
  if (!list) return;
  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const idx = tabs.indexOf(e.currentTarget);
  let nextIdx = idx;
  if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
  else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
  else if (e.key === "Home") nextIdx = 0;
  else if (e.key === "End") nextIdx = tabs.length - 1;
  else return;
  e.preventDefault();
  tabs[nextIdx]?.focus();
  select(keys[nextIdx]);
}

export default function LeaderboardPage() {
  const [category, setCategory] = useState<Category>("xp");
  const [period, setPeriod] = useState<Period>("all");
  // "More rankings" disclosure — false shows only the 3 primary category tabs.
  const [showMoreCategories, setShowMoreCategories] = useState(false);
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tierCounts, setTierCounts] = useState<Record<string, number>>({});
  // True once leaderboard_tier_counts() has returned successfully at least
  // once this session; false after any error/rejection, so the ladder can
  // render without implying every tier is empty (0) when counts just failed
  // to load.
  const [tierCountsAvailable, setTierCountsAvailable] = useState(true);

  const activeCategory = CATEGORIES.find((c) => c.key === category)!;
  const effectivePeriod: Period = activeCategory.usesPeriod ? period : "all";

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Guards against a stale-response race: switching tabs quickly (e.g. XP ->
  // Streak) fires a new request before the previous one resolves. Each call
  // captures the current counter value as its own id; a response is only
  // applied if that id is still the latest by the time it comes back,
  // otherwise a slow XP response landing after a fast Streak response can no
  // longer clobber it.
  const requestIdRef = useRef(0);

  // Real data: leaderboard_board() (migration 0041) is SECURITY DEFINER and
  // already enforces the top-5-or-own-row cut + group/role scoping server
  // side — this client never receives, and so can never leak, the rest of
  // the group. Re-fetched whenever the category or (for categories that use
  // it) the period changes.
  const loadBoard = useCallback(() => {
    setRows(null);
    setFailed(false);
    const reqId = ++requestIdRef.current;
    // Wrapped in Promise.resolve(): the Supabase query builder's own
    // .then() returns a bare PromiseLike (no .catch), so a rejected
    // promise — a thrown network error, not a returned `{ error }` —
    // would otherwise have nowhere to land.
    Promise.resolve(
      createClient().rpc("leaderboard_board", { p_category: category, p_period: effectivePeriod }),
    )
      .then(({ data, error }: { data: BoardRpcRow[] | null; error: unknown }) => {
        if (!mounted.current || reqId !== requestIdRef.current) return;
        if (error) {
          setFailed(true);
          setRows([]);
          return;
        }
        setRows(
          (data ?? []).map((r): BoardRow => ({
            rank: r.rank,
            id: r.student_id,
            name: r.display_name || "Student",
            metric: r.metric,
            supportCount: r.support_count,
            isMe: r.is_me,
            groupSize: r.group_size,
            xpTotal: r.xp_total,
            movementDir: r.movement_dir,
            movementN: r.movement_n,
          })),
        );
      })
      .catch(() => {
        // A rejected promise (network drop, etc.) must land in the same
        // failed state as an `{ error }` response — otherwise rows stays
        // null forever and the page is stuck on "Loading standings…".
        if (!mounted.current || reqId !== requestIdRef.current) return;
        setFailed(true);
        setRows([]);
      });
  }, [category, effectivePeriod]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  // Tier-ladder aggregate counts (no names) — fetched once; only rendered on
  // the XP tab, since tiers are an XP concept.
  useEffect(() => {
    let active = true;
    // See loadBoard() above: Promise.resolve() wraps the query builder's
    // PromiseLike so a rejected promise has a .catch to land in.
    Promise.resolve(createClient().rpc("leaderboard_tier_counts"))
      .then(({ data, error }: { data: TierCountRpcRow[] | null; error: unknown }) => {
        if (!active) return;
        if (error) {
          setTierCountsAvailable(false);
          return;
        }
        const map: Record<string, number> = {};
        for (const r of data ?? []) map[r.tier_key] = r.cnt;
        setTierCounts(map);
        setTierCountsAvailable(true);
      })
      .catch(() => {
        if (!active) return;
        setTierCountsAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sorted = useMemo(() => [...(rows ?? [])].sort((a, b) => a.rank - b.rank), [rows]);
  const top = useMemo(() => sorted.filter((r) => r.rank <= PUBLIC_TOP_N), [sorted]);
  const top3 = top.slice(0, 3);
  const me = sorted.find((r) => r.isMe) ?? null;
  const meInTop = !!me && me.rank <= PUBLIC_TOP_N;

  // Badges computed per visible row only (top5 + own row) — never over a full
  // member list that the client no longer has.
  const badgesByRow = useMemo(() => {
    const map = new Map<string, Badge[]>();
    for (const r of sorted) map.set(r.id, getBadges(r, category));
    return map;
  }, [sorted, category]);

  // "Your Progress" card — tier/division only make sense on the XP tab, and
  // only use the caller's own all-time xpTotal (never another student's).
  const myTier = category === "xp" && me?.xpTotal != null ? tierFor(me.xpTotal) : null;
  const myDiv = myTier && me?.xpTotal != null ? divisionInfo(me.xpTotal, myTier) : null;
  const myTierIdx = myTier ? tierIndex(myTier) : -1;
  const myDivIdx = myDiv ? DIVISIONS.indexOf(myDiv.label) : -1;

  // Distance to the public top 5: only ever measured against the #5 row,
  // which is already publicly named in the standings above — never against
  // an unnamed student outside the returned top-5-or-own-row set.
  const fifthPlace = top.length === PUBLIC_TOP_N ? top[PUBLIC_TOP_N - 1] : null;
  const gapToTop5 = me && fifthPlace && !meInTop ? Math.max(0, Math.round(fifthPlace.metric - me.metric)) : null;

  const rankScope = effectivePeriod === "all" ? "overall" : effectivePeriod === "week" ? "this week" : "this month";

  // The RPC's movement_dir/movement_n always compare ALL-TIME XP rank now vs
  // 7 days ago (see leaderboard.ts / 0041) — showing it on the week/month tab
  // would misrepresent movement as being relative to that period's ranking,
  // which it never is. Only the "all time" XP tab shows it.
  const showMovement = category === "xp" && effectivePeriod === "all";

  const legendBadges: Badge[] = [];
  {
    const seen = new Set<string>();
    for (const list of badgesByRow.values())
      for (const b of list)
        if (!seen.has(b.label)) {
          seen.add(b.label);
          legendBadges.push(b);
        }
  }

  const loading = rows === null;
  const hasData = sorted.length > 0;

  // Tier journey: populated tiers + the viewer's own tier and its neighbours
  // stay expanded by default; fully empty, far-away tiers collapse. Mirrors
  // the prior UX but counts now come from the server aggregate.
  const [showAllTiers, setShowAllTiers] = useState(false);
  const tierShownCollapsed = (idx: number): boolean =>
    (tierCounts[TIERS[idx].key] ?? 0) > 0 || (myTierIdx >= 0 && Math.abs(idx - myTierIdx) <= 1);
  const hiddenTierCount = myTier ? TIERS.filter((_, i) => !tierShownCollapsed(i)).length : 0;

  // Fewer tabs visible at once: the three categories a student checks most
  // (their overall standing, their best result, whether they're trending up)
  // show as tabs by default; the rest sit behind "More rankings" — still part
  // of the same tablist once revealed, so onTabsKeyDown's arrow/Home/End
  // navigation keeps working over whatever is currently visible.
  const primaryCategories = CATEGORIES.slice(0, PRIMARY_CATEGORY_COUNT);
  const visibleCategories = showMoreCategories ? CATEGORIES : primaryCategories;

  function toggleMoreCategories() {
    setShowMoreCategories((shown) => {
      const next = !shown;
      // Collapsing while a hidden category is selected would leave a
      // tab selected that no longer renders — fall back to XP.
      if (!next && !primaryCategories.some((c) => c.key === category)) setCategory("xp");
      return next;
    });
  }

  return (
    <div className="max-w-5xl mx-auto">
      <PageHero icon={Trophy} title="Leaderboard" description="See how you compare in your own group. Only the top 5 are shown publicly in each category, and you always know your own rank." />

      {/* Category tabs — primary 3, "More rankings" reveals the rest */}
      <div className="mb-4 mt-6 flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1.5">
        <div role="tablist" aria-label="Leaderboard category" className="flex flex-wrap gap-1.5">
          {visibleCategories.map((c) => (
            <button
              key={c.key}
              role="tab"
              id={`cat-tab-${c.key}`}
              aria-selected={category === c.key}
              aria-controls="leaderboard-panel"
              tabIndex={category === c.key ? 0 : -1}
              onClick={() => setCategory(c.key)}
              onKeyDown={(e) => onTabsKeyDown(e, visibleCategories.map((x) => x.key), setCategory)}
              className={`min-h-11 rounded-lg px-3 text-xs font-semibold transition-colors sm:text-sm ${
                category === c.key ? "bg-white text-brand-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={toggleMoreCategories}
          aria-expanded={showMoreCategories}
          className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs font-semibold text-slate-500 transition-colors hover:text-slate-700 sm:text-sm"
        >
          {showMoreCategories ? "Fewer rankings" : "More rankings"}
          {showMoreCategories ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      <div id="leaderboard-panel" role="tabpanel" aria-labelledby={`cat-tab-${category}`}>
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-10 text-center text-sm text-slate-500">
          Loading standings…
        </div>
      ) : failed ? (
        <ErrorState
          icon={AlertTriangle}
          title="Couldn't load standings"
          body="The leaderboard is temporarily unavailable. Check your connection and try again."
          action={
            <Button variant="secondary" onClick={loadBoard}>
              Try again
            </Button>
          }
        />
      ) : (
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-6 lg:items-start">
      {/* MAIN COLUMN — the students' current standings are the focus */}
      <div className="min-w-0 space-y-6">
      {hasData ? (
      <>
      {/* Your Progress Card — only when the viewer qualifies for this category */}
      {me && (
      <div className="relative bg-brand-600 rounded-2xl px-5 py-5 text-white overflow-hidden">
        <div className="flex items-center gap-4 mb-2">
          {myTier ? (
            <div className="bg-white/15 rounded-2xl p-1.5 shrink-0">
              <TierChip tier={myTier} size={48} />
            </div>
          ) : (
            <div className="bg-white/15 rounded-2xl p-1.5 shrink-0">
              <RankDisc rank={me.rank} size={48} />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm text-white/75">
              You&apos;re <span className="font-bold text-white">#{me.rank}</span> of {me.groupSize} {rankScope} in{" "}
              {activeCategory.label}
            </p>
            <p className="text-xl font-black leading-tight tabular-nums">
              {myTier && myDiv ? (
                <>
                  {myTier.label} {myDiv.label} ·{" "}
                </>
              ) : null}
              {formatMetric(category, me.metric)}
            </p>
            {myTier && <p className="mt-0.5 text-xs text-white/75">{tierNextStep(myTier)}</p>}
          </div>
          {showMovement && <Movement dir={me.movementDir} n={me.movementN} />}
        </div>

        {myDiv && (
          <div
            className="h-2 bg-white/15 rounded-full overflow-hidden mt-3"
            role="progressbar"
            aria-valuenow={myDiv.progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Progress through ${myTier!.label} ${myDiv.label}`}
          >
            <div className="h-full bg-white rounded-full transition-all duration-700 ease-out motion-reduce:transition-none" style={{ width: `${myDiv.progressPct}%` }} />
          </div>
        )}

        {myDiv?.nextLabel && (
          <p className="text-xs text-white/75 mt-2">You are on your way to {myDiv.nextLabel}.</p>
        )}

        {gapToTop5 !== null && gapToTop5 > 0 && (
          <p className="text-xs text-white/75 mt-1">
            <span className="font-semibold text-white">{formatMetric(category, gapToTop5)}</span> behind the public top {PUBLIC_TOP_N}
          </p>
        )}

        {(badgesByRow.get(me.id) ?? []).length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {(badgesByRow.get(me.id) ?? []).map((b) => (
              <span key={b.label} className="flex items-center gap-1 text-[11px] bg-white/15 rounded-full px-2 py-1 font-medium">
                <b.Icon className="h-3 w-3" aria-hidden="true" /> {b.label}
              </span>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Time period filter — hidden for categories where it isn't meaningful */}
      {activeCategory.usesPeriod && (
        <div className="flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Time period" className="flex bg-slate-100 rounded-xl p-1 gap-1">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                role="tab"
                aria-selected={period === p.key}
                tabIndex={period === p.key ? 0 : -1}
                onClick={() => setPeriod(p.key)}
                onKeyDown={(e) => onTabsKeyDown(e, PERIODS.map((x) => x.key), setPeriod)}
                className={`min-h-11 text-xs sm:text-sm px-3 rounded-lg font-medium transition-colors ${period === p.key ? "bg-white text-brand-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Top 3 podium */}
      <div className="space-y-2">
        <p className="text-sm font-semibold text-slate-700 px-1">
          Top 3 · {activeCategory.label}
          {activeCategory.usesPeriod ? ` · ${effectivePeriod === "all" ? "all time" : effectivePeriod === "week" ? "this week" : "this month"}` : ""}
        </p>
        <div className="flex items-end gap-3 overflow-x-auto pb-1 sm:overflow-visible">
          {top3.map((r) => (
            <PodiumCard key={r.id} row={r} rank={r.rank} category={category} showMovement={showMovement} />
          ))}
        </div>
      </div>

      {/* Standings — top 5 + own row, never more */}
      <div className="space-y-2">
        <p className="text-sm font-semibold text-slate-700 px-1">Standings</p>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card divide-y divide-slate-100 overflow-hidden">
          {top.map((r) => (
            <RankRow key={r.id} row={r} category={category} badges={badgesByRow.get(r.id) ?? []} showMovement={showMovement} />
          ))}
          {!meInTop && me && (
            <>
              <div className="text-center text-slate-300 text-xs py-1 select-none" aria-hidden="true">
                ···
              </div>
              <RankRow row={me} category={category} badges={badgesByRow.get(me.id) ?? []} showMovement={showMovement} />
            </>
          )}
        </div>
        {legendBadges.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pt-0.5">
            <span className="text-[11px] font-medium text-slate-500">Badges</span>
            {legendBadges.map((b) => (
              <span key={b.label} className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <b.Icon className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" /> {b.label}
              </span>
            ))}
          </div>
        )}
        <p className="text-[11px] text-slate-500 px-1">
          Only the top {PUBLIC_TOP_N} are shown publicly{me ? `. You're #${me.rank} of ${me.groupSize}` : ""}.
        </p>
      </div>
      </>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-10 text-center">
          <p className="text-lg font-bold text-slate-900">No standings yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">{EMPTY_COPY[category]}</p>
        </div>
      )}
      </div>
      {/* end main column */}

      {/* SIDE PANEL — rank ladder, XP tab only (tiers are an XP concept) */}
      {category === "xp" && (
      <aside className="mt-6 lg:mt-0 lg:sticky lg:top-6 space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-3">
          <p className="text-sm font-semibold text-slate-700 px-1 mb-1">Rank journey</p>
          <p className="text-[11px] text-slate-500 px-1 mb-2">
            Each tier has three steps (III → II → I) · rank comes from all-time XP and never drops.
            {!tierCountsAvailable && " Counts unavailable right now."}
          </p>
          <div className="space-y-0.5">
            {[...TIERS].reverse().map((tier) => {
              const ti = tierIndex(tier);
              if (!showAllTiers && !tierShownCollapsed(ti)) return null;
              const isCurrent = !!myTier && tier.key === myTier.key;
              const stepsDone = myTier ? (ti < myTierIdx ? 3 : isCurrent ? myDivIdx + 1 : 0) : 0;
              return (
                <TierListItem
                  key={tier.key}
                  tier={tier}
                  count={tierCountsAvailable ? tierCounts[tier.key] ?? 0 : null}
                  isCurrent={isCurrent}
                  stepsDone={stepsDone}
                />
              );
            })}
          </div>
          {hiddenTierCount > 0 && (
            <button
              onClick={() => setShowAllTiers((v) => !v)}
              className="mt-1.5 w-full rounded-lg px-2 py-1.5 text-[11px] font-semibold text-brand-600 transition-colors hover:bg-brand-50 hover:text-brand-700"
              aria-expanded={showAllTiers}
            >
              {showAllTiers ? "Show fewer tiers" : `Show full ladder (${hiddenTierCount} more)`}
            </button>
          )}
        </div>
      </aside>
      )}
      </div>
      )}
      {/* end grid */}
      </div>
    </div>
  );
}
