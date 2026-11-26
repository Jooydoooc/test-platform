import type { ComponentType, ReactNode } from "react";

type IconType = ComponentType<{ className?: string }>;

// The one page header for student surfaces (Dashboard, Leaderboard, Test
// Center). Flat navy, no gradient or glow orbs: DESIGN_STYLE.md keeps colour
// restrained, and three pages had drifted into two different hero styles.
//
// Text on the hero uses white + opacity, never slate-*: the slate scale is
// mirrored in dark mode (globals.css), so `text-slate-200` would turn into
// dark grey on navy. White is never remapped. accent-400 stays gold in both
// themes.
export function PageHero({
  icon: Icon,
  leading,
  kicker,
  title,
  description,
  aside,
  children,
}: {
  /** Line icon in a small chip above the title. Ignored when `leading` is set. */
  icon?: IconType;
  /** Custom leading element (e.g. the dashboard's initial avatar). */
  leading?: ReactNode;
  /** Short line above the title, e.g. a greeting. Sentence case, not an eyebrow. */
  kicker?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Right column on large screens (usually a HeroStats row). */
  aside?: ReactNode;
  /** Full-width content under the title block. */
  children?: ReactNode;
}) {
  return (
    <header className="overflow-hidden rounded-2xl border border-brand-700 bg-brand-600 text-white shadow-card">
      <div
        className={`grid gap-6 p-6 sm:p-8 ${
          aside ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:items-end" : ""
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-4">
            {leading ??
              (Icon && (
                <span
                  aria-hidden
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-inset ring-white/15"
                >
                  <Icon className="size-5 text-accent-400" />
                </span>
              ))}
            {kicker && <p className="text-sm text-white/75">{kicker}</p>}
          </div>
          <h1 className="mt-4 text-balance text-2xl font-bold tracking-tight sm:text-3xl">
            {title}
          </h1>
          {description && (
            <p className="mt-2 max-w-xl text-pretty text-sm leading-relaxed text-white/80">
              {description}
            </p>
          )}
        </div>
        {aside && <div className="min-w-0">{aside}</div>}
      </div>
      {children && <div className="px-6 pb-6 sm:px-8 sm:pb-8">{children}</div>}
    </header>
  );
}

// A row of stat tiles inside PageHero. Hairline dividers (gap-px over a
// translucent track) rather than separate floating cards.
export function HeroStats({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-px overflow-hidden rounded-xl bg-white/15 ring-1 ring-inset ring-white/15">
      {children}
    </dl>
  );
}

export function HeroStat({
  icon: Icon,
  label,
  value,
}: {
  icon: IconType;
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="min-w-0 bg-brand-600 px-3 py-3.5 sm:px-4 sm:py-4">
      <dt className="flex items-center gap-1.5 text-xs font-medium leading-tight text-white/75">
        <Icon className="size-3.5 shrink-0 text-accent-400" />
        <span className="break-words">{label}</span>
      </dt>
      <dd className="mt-1.5 font-mono text-xl font-semibold leading-none tabular-nums">
        {value}
      </dd>
    </div>
  );
}

// Shared "request failed" state: same weight on every page, plain language,
// one recovery action.
export function ErrorState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: IconType;
  title: string;
  body: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center shadow-card"
    >
      <span
        aria-hidden
        className="flex size-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200"
      >
        <Icon className="size-5" />
      </span>
      <h2 className="mt-4 text-lg font-bold text-slate-900">{title}</h2>
      <p className="mt-1.5 max-w-sm text-pretty text-sm leading-relaxed text-slate-600">
        {body}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
