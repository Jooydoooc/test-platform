"use client";

// Reusable per-category test listing. The Test Center is split into one page per
// skill (/tests/grammar, /tests/vocabulary, /tests/reading, /tests/listening);
// each renders this component locked to a single TestGroup. It shows hosted
// (interactive) tests first, then local-store tests, with search + status +
// level (+ skill, when the page mixes more than one) filters.
//
// Ported from the former single-page /tests view (the group rail is gone — the
// page IS the category).

import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Lock,
  ListChecks,
  PlayCircle,
  Search,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import { Badge, Card, LinkButton, ProgressBar } from "@/components/ui";
import { useSession } from "@/lib/auth";
import { bookOf, groupOf, maxScore, useAttempts, useTests } from "@/lib/store";
import { type Test, type TestGroup } from "@/lib/types";
import {
  useHostedTests,
  HOSTED_LEVEL_LABEL,
  type HostedTest,
} from "@/lib/data/hosted-tests";
import { DueBadge } from "@/components/tests/DueBadge";
import { getDueInfo } from "@/lib/due";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";
import type { TestSkillScope } from "@/lib/database.types";

type IconType = ComponentType<{ className?: string }>;

// Hosted skill scope -> group (MIXED shows in every skill page).
const SCOPE_TO_GROUP: Record<TestSkillScope, TestGroup | null> = {
  GRAMMAR: "Grammar Tests",
  VOCABULARY: "Vocabulary Tests",
  READING: "Reading Tests",
  LISTENING: "Listening Tests",
  MIXED: null,
};

function scopeLabel(scope: TestSkillScope): string {
  const g = SCOPE_TO_GROUP[scope];
  return g ? g.replace(" Tests", "") : "Mixed";
}

function hostedInGroup(h: HostedTest, g: TestGroup): boolean {
  const mapped = SCOPE_TO_GROUP[h.skillScope];
  // MIXED shows on every skill page; the three category pages are all skills.
  return mapped === null ? true : mapped === g;
}

function difficultyOf(test: Test): {
  label: string;
  tone: "success" | "amber" | "brand";
} {
  const m = maxScore(test);
  if (m <= 5) return { label: "Easy", tone: "success" };
  if (m <= 12) return { label: "Medium", tone: "amber" };
  return { label: "Hard", tone: "brand" };
}

function estMinutes(test: Test): number {
  return test.durationMinutes || Math.max(3, Math.round(maxScore(test) * 0.9));
}

const STATUS_OPTS = ["All", "Not Started", "Completed"] as const;
type StatusOpt = (typeof STATUS_OPTS)[number];

const ALL = "All";

// ---------------------------------------------------------------------------
// Persisted filter state (migration-free, display-only; see DueBadge/due.ts).
// Shared across every category page on this device — one "last search" per
// student, not per skill. Every read/write is wraped in try/catch: a student
// with storage disabled (private window, quota, etc.) must still get a fully
// working, just unpersisted, filter bar.
// ---------------------------------------------------------------------------

const FILTERS_KEY = "lexora.tests.filters";

interface PersistedFilters {
  query: string;
  status: StatusOpt;
  level: string;
  skill: string;
  due: string;
}

const DEFAULT_FILTERS: PersistedFilters = {
  query: "",
  status: ALL,
  level: ALL,
  skill: ALL,
  due: ALL,
};

function loadFilters(): PersistedFilters {
  try {
    const raw = window.localStorage.getItem(FILTERS_KEY);
    if (!raw) return DEFAULT_FILTERS;
    const parsed = JSON.parse(raw) as Partial<PersistedFilters>;
    return {
      query: typeof parsed.query === "string" ? parsed.query : "",
      status: STATUS_OPTS.includes(parsed.status as StatusOpt)
        ? (parsed.status as StatusOpt)
        : ALL,
      level: typeof parsed.level === "string" ? parsed.level : ALL,
      skill: typeof parsed.skill === "string" ? parsed.skill : ALL,
      due: typeof parsed.due === "string" ? parsed.due : ALL,
    };
  } catch {
    return DEFAULT_FILTERS;
  }
}

function saveFilters(f: PersistedFilters) {
  try {
    window.localStorage.setItem(FILTERS_KEY, JSON.stringify(f));
  } catch {
    // Storage unavailable — filters just won't persist this session.
  }
}

const DUE_OPTS = ["All", "Overdue", "Due soon"] as const;

// "Due soon" = due within the next 3 days (and not yet overdue). Matches the
// "Overdue / due-soon" grouping requested for the status filter without
// overloading the completion-status select with due-date semantics.
function isDueSoon(dueAt: string | null): boolean {
  if (!dueAt) return false;
  const due = new Date(dueAt).getTime();
  if (Number.isNaN(due)) return false;
  const diff = due - Date.now();
  return diff >= 0 && diff <= 3 * 86_400_000;
}

function isOverdue(dueAt: string | null, submittedAt: string | null): boolean {
  if (!dueAt) return false;
  const info = getDueInfo(dueAt, submittedAt);
  return info?.status === "overdue";
}

export function CategoryTests({ group }: { group: TestGroup }) {
  const { user } = useSession();
  // Local-store tests are prototype/offline data with no share token and no
  // server grading. Tests are link-gated (migration 0025), so once the real
  // backend is on they must not be browsable here — a student reaches a test
  // only through the link an admin sends them.
  const localTests = useTests().filter((t) => t.questions.length > 0);
  const tests = SUPABASE_ENABLED ? [] : localTests;
  const allAttempts = useAttempts();
  const { hosted, loading: hostedLoading } = useHostedTests();

  // Scope stats to the signed-in student (attempts share one localStorage store).
  const attempts = useMemo(() => {
    if (!user) return [];
    const me = user.name.trim().toLowerCase();
    return allAttempts.filter((a) => a.takerName.trim().toLowerCase() === me);
  }, [allAttempts, user]);

  const stats = useMemo(() => {
    const map = new Map<string, { count: number; bestPct: number }>();
    for (const a of attempts) {
      const pct = a.maxScore > 0 ? (a.score / a.maxScore) * 100 : 0;
      const cur = map.get(a.testId);
      if (!cur) map.set(a.testId, { count: 1, bestPct: pct });
      else {
        cur.count++;
        cur.bestPct = Math.max(cur.bestPct, pct);
      }
    }
    return map;
  }, [attempts]);

  const isCompleted = (t: Test) => (stats.get(t.id)?.count ?? 0) > 0;
  const bestPctOf = (t: Test) => Math.round(stats.get(t.id)?.bestPct ?? 0);

  // Start from defaults on the server/first client render (no SSR mismatch),
  // then hydrate from localStorage in an effect once mounted.
  const [query, setQuery] = useState(DEFAULT_FILTERS.query);
  const [status, setStatus] = useState<StatusOpt>(DEFAULT_FILTERS.status);
  const [level, setLevel] = useState(DEFAULT_FILTERS.level);
  const [skill, setSkill] = useState(DEFAULT_FILTERS.skill);
  const [due, setDue] = useState(DEFAULT_FILTERS.due);
  const hydrated = useRef(false);

  useEffect(() => {
    const f = loadFilters();
    setQuery(f.query);
    setStatus(f.status);
    setLevel(f.level);
    setSkill(f.skill);
    setDue(f.due);
    hydrated.current = true;
  }, []);

  useEffect(() => {
    // Skip the first (default-state) render so a device that has never
    // touched the filters doesn't write the defaults over whatever hydration
    // is about to load.
    if (!hydrated.current) return;
    saveFilters({ query, status, level, skill, due });
  }, [query, status, level, skill, due]);

  // Distinct level labels actually present, so the select never offers a
  // choice that would always empty the list.
  const levelOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of tests) if (groupOf(t) === group && t.category) set.add(t.category);
    for (const h of hosted)
      if (hostedInGroup(h, group) && h.level) set.add(HOSTED_LEVEL_LABEL[h.level]);
    return [ALL, ...Array.from(set).sort()];
  }, [tests, hosted, group]);

  // Distinct skills present. Local tests on a category page are always that
  // one skill; hosted MIXED tests show on every page labelled "Mixed", so a
  // page can genuinely contain more than one skill value. Hide the control
  // entirely when there's nothing to choose between.
  const skillOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of tests) if (groupOf(t) === group) set.add(group.replace(" Tests", ""));
    for (const h of hosted) if (hostedInGroup(h, group)) set.add(scopeLabel(h.skillScope));
    return [ALL, ...Array.from(set).sort()];
  }, [tests, hosted, group]);

  const anyDueDates = useMemo(() => hosted.some((h) => hostedInGroup(h, group) && h.dueAt), [hosted, group]);

  // Level/skill/due are persisted globally (one filter bar shared across every
  // category page — see FILTERS_KEY above), but their controls only render on
  // this page when `levelOptions`/`skillOptions`/`anyDueDates` say there's
  // something to choose between. A value left over from a page where the
  // control WAS visible must not keep filtering here where it's hidden and
  // the student has no way to see or clear it — so each one falls back to ALL
  // whenever its own control isn't rendered on this page. The raw state
  // (level/skill/due) is left untouched so the other page's filter survives
  // navigating back to it.
  const effectiveLevel = levelOptions.length > 2 ? level : ALL;
  const effectiveSkill = skillOptions.length > 2 ? skill : ALL;
  const effectiveDue = anyDueDates ? due : ALL;

  const shown = useMemo(() => {
    let list = tests.filter((t) => groupOf(t) === group);
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q),
      );
    }
    if (status !== ALL) {
      const wantDone = status === "Completed";
      list = list.filter((t) => isCompleted(t) === wantDone);
    }
    if (effectiveLevel !== ALL) list = list.filter((t) => t.category === effectiveLevel);
    if (effectiveSkill !== ALL) list = list.filter(() => group.replace(" Tests", "") === effectiveSkill);
    // Local tests have no due date — a due filter other than "All" excludes
    // all of them rather than silently ignoring the filter.
    if (effectiveDue !== ALL) list = [];
    return [...list].sort((a, b) => b.createdAt - a.createdAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tests, group, query, status, effectiveLevel, effectiveSkill, effectiveDue, stats]);

  const shownHosted = useMemo(() => {
    let list = hosted.filter((h) => hostedInGroup(h, group));
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((h) => h.title.toLowerCase().includes(q));
    if (status !== ALL) {
      const wantDone = status === "Completed";
      list = list.filter((h) => (h.completedAt !== null) === wantDone);
    }
    if (effectiveLevel !== ALL)
      list = list.filter((h) => h.level && HOSTED_LEVEL_LABEL[h.level] === effectiveLevel);
    if (effectiveSkill !== ALL) list = list.filter((h) => scopeLabel(h.skillScope) === effectiveSkill);
    if (effectiveDue === "Overdue") {
      list = list.filter((h) =>
        isOverdue(h.dueAt, h.completedAt !== null ? new Date(h.completedAt).toISOString() : null),
      );
    } else if (effectiveDue === "Due soon") {
      list = list.filter((h) => h.completedAt === null && isDueSoon(h.dueAt));
    }
    // Due-soon-first within what's still outstanding, otherwise newest first.
    return [...list].sort((a, b) => {
      const aSoon = a.completedAt === null && a.dueAt ? new Date(a.dueAt).getTime() : null;
      const bSoon = b.completedAt === null && b.dueAt ? new Date(b.dueAt).getTime() : null;
      if (aSoon !== null && bSoon !== null) return aSoon - bSoon;
      if (aSoon !== null) return -1;
      if (bSoon !== null) return 1;
      return b.createdAt - a.createdAt;
    });
  }, [hosted, group, query, status, effectiveLevel, effectiveSkill, effectiveDue]);

  const nothing = shown.length === 0 && shownHosted.length === 0;
  const totalAvailable = tests.filter((t) => groupOf(t) === group).length + hosted.filter((h) => hostedInGroup(h, group)).length;
  // Mirrors what's actually applied above (effective*, not raw state) so
  // "Clear filters" only appears, and only claims to do something, when a
  // filter the student can see and interact with on THIS page is active.
  const filtersActive =
    query.trim() !== "" ||
    status !== ALL ||
    effectiveLevel !== ALL ||
    effectiveSkill !== ALL ||
    effectiveDue !== ALL;

  function clearFilters() {
    setQuery("");
    setStatus(ALL);
    setLevel(ALL);
    setSkill(ALL);
    setDue(ALL);
  }

  return (
    <div className="space-y-6">
      {/* Filter bar. Same rounded-2xl / border-slate-200 / shadow-card
          treatment as the test cards below it, just without the hover-lift
          (it isn't a link) — one card language for the whole page. */}
      <Card className="!rounded-2xl !p-3 sm:!p-4">
        <div className="flex flex-col gap-3">
          <label className="flex min-h-[44px] w-full items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/25">
            <span className="sr-only">Search tests</span>
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tests…"
              className="w-full bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400 sm:text-sm"
            />
          </label>
          {/* Filters stay in a 2-col grid on mobile instead of stacking one
              per row — five controls at once used to mean five full-width
              rows. From sm up they flow in a single wrapping row instead. */}
          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
            {skillOptions.length > 2 && (
              <div className="sm:w-40">
                <FilterSelect label="Skill" value={skill} onChange={setSkill} options={skillOptions} />
              </div>
            )}
            <div className="sm:w-44">
              <FilterSelect
                label="Status"
                value={status}
                onChange={(v) => setStatus(v as StatusOpt)}
                options={STATUS_OPTS}
              />
            </div>
            {levelOptions.length > 2 && (
              <div className="sm:w-44">
                <FilterSelect label="Level" value={level} onChange={setLevel} options={levelOptions} />
              </div>
            )}
            {anyDueDates && (
              <div className="sm:w-40">
                <FilterSelect label="Due" value={due} onChange={setDue} options={DUE_OPTS} />
              </div>
            )}
            {filtersActive && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-600 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 sm:min-h-0 sm:py-2"
              >
                <X className="h-3.5 w-3.5" />
                Clear filters
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Result count. aria-live so screen-reader users hear the updated
          count as they type/filter, without having to re-read the list. */}
      <p aria-live="polite" className="sr-only">
        {shown.length + shownHosted.length} of {totalAvailable} test
        {totalAvailable === 1 ? "" : "s"} shown
      </p>

      {hostedLoading && nothing ? (
        <SkeletonGrid />
      ) : nothing ? (
        <EmptyState label={group.replace(" Tests", "")} filtersActive={filtersActive} onClear={clearFilters} />
      ) : (
        <div className="space-y-5">
          {shownHosted.length > 0 && (
            <div className="grid gap-5 md:grid-cols-2">
              {shownHosted.map((h) => (
                <HostedTestCard key={h.id} test={h} />
              ))}
            </div>
          )}
          {shown.length > 0 && (
            <div className="grid gap-5 md:grid-cols-2">
              {shown.map((t) => (
                <TestCard
                  key={t.id}
                  test={t}
                  completed={isCompleted(t)}
                  best={bestPctOf(t)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================
// Cards + sub-components (shared)
// ============================================================
//
// Hosted and local tests come from different rails with different metadata,
// but must read as one visual family — same shell, same badge row, same
// heading scale, same footer treatment. The pieces below (CARD_SHELL,
// CardHeading, CardMeta, CompletedFooter) are the single source of truth for
// that shared treatment; each card supplies only the metadata that differs.

const CARD_SHELL =
  "flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-card-hover sm:p-6";

function CardHeading({ title }: { title: string }) {
  return (
    <h2 className="mt-3 text-lg font-extrabold tracking-tight text-slate-900">
      {title}
    </h2>
  );
}

function CardBlurb({ children }: { children: string }) {
  return (
    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
      {children}
    </p>
  );
}

function CardMeta({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={`mt-4 grid grid-cols-2 gap-2 text-[13px] font-semibold text-slate-600 ${className}`}
    >
      {children}
    </div>
  );
}

// Terminal state footer, identical for hosted and local cards: a completed
// test is NOT reopenable from here. Reopening was a review affordance, but it
// handed the student the question content back on demand — which contradicts
// the access model: a test is reachable only while it is published AND the
// student holds the link. Completion is terminal, and there is deliberately
// no "review answers" / answer-key link anywhere in this state.
function CompletedFooter() {
  return (
    <p className="flex min-w-[8rem] flex-1 items-center justify-center gap-2 rounded-lg bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-600">
      <CheckCircle2 className="h-4 w-4 text-success" />
      Completed
    </p>
  );
}

function HostedTestCard({ test }: { test: HostedTest }) {
  const completed = test.completedAt !== null;
  return (
    <article className={CARD_SHELL}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="brand">{scopeLabel(test.skillScope)}</Badge>
        {test.level && (
          <Badge tone="neutral">{HOSTED_LEVEL_LABEL[test.level]}</Badge>
        )}
        <Badge tone="brand">
          <ShieldCheck className="h-3 w-3" />
          Secure
        </Badge>
        {completed && (
          <Badge tone="success">
            <CheckCircle2 className="h-3 w-3" />
            Completed
          </Badge>
        )}
        {test.dueAt && (
          <DueBadge
            dueAt={test.dueAt}
            submittedAt={completed ? new Date(test.completedAt as number).toISOString() : null}
          />
        )}
      </div>
      <CardHeading title={test.title} />
      <CardBlurb>
        {completed
          ? "Completed. Your result is saved to your progress."
          : "One attempt. Switch away from this tab twice and it submits automatically."}
      </CardBlurb>
      <CardMeta>
        <Meta icon={Lock} label="Single attempt" />
        <Meta icon={CheckCircle2} label="Auto-graded" />
      </CardMeta>
      <div className="mt-5 flex flex-wrap gap-2">
        {completed ? (
          <CompletedFooter />
        ) : (
          <LinkButton
            href={`/tests/hosted/${test.shareToken}`}
            className="group min-w-[8rem] flex-1"
          >
            <PlayCircle className="h-4 w-4" />
            View test
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </LinkButton>
        )}
      </div>
    </article>
  );
}

function TestCard({
  test,
  completed,
  best,
}: {
  test: Test;
  completed: boolean;
  best: number;
}) {
  const diff = difficultyOf(test);
  const mins = estMinutes(test);
  const points = maxScore(test);

  return (
    <article className={CARD_SHELL}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="brand">{groupOf(test).replace(" Tests", "")}</Badge>
        {test.category && <Badge tone="neutral">{test.category}</Badge>}
        <Badge tone="neutral">{bookOf(test)}</Badge>
        <Badge tone={diff.tone}>{diff.label}</Badge>
        {completed && (
          <Badge tone="success">
            <CheckCircle2 className="h-3 w-3" />
            Completed
          </Badge>
        )}
      </div>
      <CardHeading title={test.title} />
      {test.description && <CardBlurb>{test.description}</CardBlurb>}
      <CardMeta className="sm:grid-cols-4">
        <Meta icon={ListChecks} label={`${test.questions.length} Qs`} />
        <Meta icon={Star} label={`${points} pts`} />
        <Meta icon={Clock} label={`~${mins}m`} />
        <Meta icon={Lock} label="One attempt" />
      </CardMeta>
      {completed && (
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-500">Best score</span>
            <span className="text-brand-700 tabular-nums">{best}%</span>
          </div>
          <ProgressBar
            value={best}
            tone={best >= 80 ? "success" : best >= 40 ? "brand" : "amber"}
          />
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        {completed ? (
          <CompletedFooter />
        ) : (
          <LinkButton href={`/tests/${test.id}`} className="group min-w-[8rem] flex-1">
            <PlayCircle className="h-4 w-4" />
            Start Test
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </LinkButton>
        )}
      </div>
    </article>
  );
}

function Meta({ icon: Icon, label }: { icon: IconType; label: string }) {
  return (
    <span className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
      <Icon className="h-3.5 w-3.5 text-brand-600" />
      {label}
    </span>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <span className="relative flex items-center">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-[44px] w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-8 text-base font-medium text-slate-700 outline-none transition-colors hover:border-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 sm:min-h-0 sm:text-sm"
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {o === ALL ? `${label}: All` : o}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-slate-400" />
      </span>
    </label>
  );
}

// Loading placeholder shown while hosted tests resolve. Skeleton over spinner
// (product register): mirrors the card shape so layout doesn't jump on load.
// Motion is a single pulse, neutralised under prefers-reduced-motion globally.
function SkeletonGrid() {
  return (
    <div
      className="grid gap-5 md:grid-cols-2"
      aria-busy="true"
      aria-label="Loading tests"
    >
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6 shadow-card"
        >
          <div className="flex gap-1.5">
            <div className="h-5 w-16 rounded-full bg-slate-100" />
            <div className="h-5 w-20 rounded-full bg-slate-100" />
          </div>
          <div className="mt-3 h-6 w-3/4 rounded bg-slate-100" />
          <div className="mt-2 h-4 w-full rounded bg-slate-100" />
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="h-8 rounded-lg bg-slate-100" />
            <div className="h-8 rounded-lg bg-slate-100" />
            <div className="h-8 rounded-lg bg-slate-100" />
          </div>
          <div className="mt-5 h-11 rounded-xl bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({
  label,
  filtersActive,
  onClear,
}: {
  label: string;
  filtersActive: boolean;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center shadow-card">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <FileText className="h-8 w-8" />
      </div>
      <h2 className="mt-4 text-lg font-bold text-slate-900">
        {filtersActive ? "No tests match your filters" : `No ${label} tests unlocked`}
      </h2>
      <p className="mt-1.5 max-w-sm text-sm text-slate-600">
        {filtersActive
          ? "Try a different search term or clear your filters to see everything available."
          : "Your teacher sends tests as a private link. Open the link they give you and the test appears here. There is nothing to browse until then."}
      </p>
      {filtersActive && (
        <button
          type="button"
          onClick={onClear}
          className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50"
        >
          <X className="h-3.5 w-3.5" />
          Clear filters
        </button>
      )}
    </div>
  );
}
