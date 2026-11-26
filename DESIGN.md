---
name: Lexora
description: A private, teacher-run practice platform that treats every screen as "how am I doing / what's next" — restrained navy-and-gold, serious in both light and dark.
colors:
  primary: "#1b2130"
  primary-hover: "#151a28"
  primary-active: "#0f131d"
  primary-tint: "#f4f4f2"
  neutral-bg: "#fafaf8"
  neutral-bg-dark: "#0d1117"
  neutral-surface: "#ffffff"
  neutral-surface-dark: "#161b26"
  neutral-ink: "#1b2130"
  neutral-ink-dark: "#e6e8ec"
  neutral-border: "#e3e1db"
  accent-gold: "#e3a82b"
  accent-gold-strong: "#c58c1f"
  accent-gold-tint: "#fdf7ea"
  success: "#3f8f5f"
  error: "#c1473a"
  info: "#3e6fa0"
typography:
  display:
    fontFamily: "Sora, var(--font-sans), ui-sans-serif, sans-serif"
    fontSize: "clamp(1.5rem, 4vw, 2.25rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "normal"
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: "normal"
  numeric:
    fontFamily: "IBM Plex Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: "normal"
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
  full: "9999px"
spacing:
  xs: "8px"
  sm: "16px"
  md: "24px"
  lg: "32px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-primary-active:
    backgroundColor: "{colors.primary-active}"
  button-secondary:
    backgroundColor: "{colors.neutral-surface}"
    textColor: "#334155"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "#475569"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  card:
    backgroundColor: "{colors.neutral-surface}"
    rounded: "{rounded.lg}"
    padding: "20px"
  badge-brand:
    backgroundColor: "{colors.primary-tint}"
    textColor: "{colors.primary}"
    rounded: "{rounded.full}"
    padding: "2px 10px"
  badge-amber:
    backgroundColor: "{colors.accent-gold-tint}"
    textColor: "{colors.accent-gold-strong}"
    rounded: "{rounded.full}"
    padding: "2px 10px"
---

# Design System: Lexora

## 1. Overview

**Creative North Star: "The Quiet Study Desk"**

Lexora is built for a student sitting down between classes with a few minutes to practise. The interface is a quiet desk in good light, not a storefront: near-white paper, near-black ink, one dark navy brand color carrying identity and every primary action, and a single warm gold accent spent on the rare moment that deserves it — a best score, a badge, a streak worth noticing. Nothing on the screen competes with the task. Every view answers "how am I doing, what's next" before it answers anything else; scores, streaks, and completion are load-bearing content, not decoration dressed up as a dashboard.

This system explicitly rejects the **childish quiz site** (confetti, cartoon mascots, comic fonts, rainbow buttons — motivation here is earned progress, not noise), the **generic course marketplace** (stock-photo heroes, dense catalog grids, "enroll now" pressure — there is no funnel, everyone here already belongs), and the **generic AI-generated dashboard** (SaaS-cream body tint, a tiny tracked-uppercase eyebrow above every section, identical icon-heading-text card grids). If a screen looks auto-generated, it is wrong.

Dark mode is a first-class, fully worked theme, not an afterthought bolted on later: every neutral and status color has a hand-checked dark counterpart (`:root.dark` in `globals.css`), toggled instantly and flicker-free via a pre-paint inline script, with light as the honest default because sessions are short and mostly daytime.

**Key Characteristics:**
- One dark navy brand color for identity and action; one warm gold accent reserved for achievement; muted (not alarm-toned) success/error/info for grading.
- Sora for display type, Inter for everything else, IBM Plex Mono for every score and percentage — three families, each with exactly one job.
- Flat-by-default surfaces with one soft, low elevation step; no drop-shadow slabs, no gradients, no glassmorphism.
- Fully worked light and dark themes, driven by CSS variables so ~760 existing page files flip automatically without per-page edits.
- Restraint as the house style: color, motion, and iconography are all rationed, and the radar chart is the one place the design is allowed to be bold.

## 2. Colors

The palette reads as tinted-neutral paper with one confident dark accent and one rationed warm highlight — restrained, not colorful.

### Primary
- **Ink Navy** (`#1b2130`): the brand color. Fills every primary button, drives active nav state, current-selection highlights, and the strongest text accents. It is also the page's foreground ink color in light mode — brand and "the darkest thing on the page" are the same value by design.

### Secondary
- **Warm Gold** (`#e3a82b`): the one deliberate accent, spent on achievement and celebration — best scores, badges, leaderboard spotlight, the native-control `accent-color` app-wide. It is never a second button color or a decorative flourish; its rarity is the point.

### Neutral
- **Study Paper** (`#fafaf8` light / `#0d1117` dark): page background. Warm near-white, never cream, never flat white; in dark mode a near-black blue-grey, never pure black, so cards still read as raised above it.
- **Card Surface** (`#ffffff` light / `#161b26` dark): every `Card`, popup, and sticky header sits on this surface.
- **Primary Text** (`#1b2130` light / `#e6e8ec` dark): body and heading ink, driven by `--foreground`.
- **Slate scale** (`slate-50`…`slate-950`, CSS-variable-backed): secondary text, borders, disabled states, hover fills. Light values are byte-identical to Tailwind's stock slate ramp; dark values mirror the scale around its midpoint so `text-slate-900` becomes near-white and `bg-slate-50` becomes the darkest fill.
- **Soft Border** (`#e3e1db`): card borders and dividers in light mode (token `line`).

### Status (meaning-bearing, never decorative)
- **Calm Success** (`#3f8f5f`): correct answers, positive trends. Muted, not neon.
- **Calm Error** (`#c1473a`): incorrect answers. A muted brick red, deliberately calm rather than alarm-toned — the platform's "don't embarrass weak students" principle extends to color itself. Wrong reads as informational, never punitive.
- **Info Blue** (`#3e6fa0`): progress bars and informational states that are neither success nor failure.
- Pastel status families actually used in UI (`amber`, `emerald`, `red`, `rose`, `teal`, `violet`, `blue`, `orange`) follow the same rule in both themes: light values match Tailwind's stock scale; each family's dark value is that same scale read in reverse, so a light tint-background-with-dark-label badge becomes a dark tint-background-with-bright-label badge at the same relative contrast.

### Named Rules
**The One Accent Rule.** Gold is spent on achievement only — a best score, a badge, a leaderboard spotlight — never on a second button style or a hover flourish. If gold shows up more than once per screen, it has stopped being an accent.

**The Pass/Fail Is Never Color-Alone Rule.** Correct/incorrect, and any grading state, must pair its color with text or an icon. Color alone never carries that meaning.

## 3. Typography

**Display Font:** Sora (`var(--font-display)`, weights 500/600/700), falling back to the body sans.
**Body Font:** Inter (`var(--font-sans)`, `next/font`), falling back to system UI sans-serif.
**Label/Mono Font:** IBM Plex Mono (`var(--font-mono)`, weights 500/600) — reserved for numerals.

**Character:** a confident geometric display face used sparingly against a plain, highly legible body face, with a distinct monospace carved out purely for numbers. The pairing should feel precise and graded, not decorative.

### Hierarchy
- **Display** (Sora, 700, `text-3xl` → `sm:text-4xl`, tight line-height, `text-balance`): page-level h1s only.
- **Headline** (Sora, 600, `text-lg`/`text-2xl`): section h2s, card group titles.
- **Title** (Inter, 600, `text-sm`/`text-base`): card headings, question prompts.
- **Body** (Inter, 400, `text-sm`/base, `text-slate-600`, `text-pretty`): the interface's working text. Line length capped near 75ch.
- **Label** (Inter, 500, `text-xs`): form labels, short status text; uppercase reserved for short badges/labels only, never a tracked-uppercase eyebrow above every section.
- **Numeric** (IBM Plex Mono, 500/600, `tabular-nums`): every score, percentage, count, timer, and leaderboard figure, with no exceptions — this is the platform's quiet signature detail.

### Named Rules
**The One Job Per Family Rule.** Sora is for display only, Inter is for everything functional, IBM Plex Mono is for numerals only. A fourth family is never added without removing one of the three.

**The No Eyebrow Rule.** No tiny tracked-uppercase label sits above every section as a template reflex — that pattern reads as generated, per `PRODUCT.md`'s anti-references.

## 4. Elevation

Lexora is flat by default, with exactly one soft, low elevation step reserved for cards and popups. Depth is conveyed mostly through tonal layering (card surface vs. page background) rather than shadow; the shadow that does exist is a diffuse product-grade lift, never a hard drop-shadow slab.

### Shadow Vocabulary
- **`shadow-card`** (`0 1px 2px 0 rgb(27 33 48 / 0.04), 0 1px 3px 0 rgb(27 33 48 / 0.06)`): resting state for every `Card`.
- **`shadow-card-hover`** (`0 2px 4px -1px rgb(27 33 48 / 0.06), 0 6px 16px -4px rgb(27 33 48 / 0.10)`): hover lift on interactive cards, paired with a `-translate-y-0.5` nudge.
- **Popup shadow** (menu/dropdown `shadow-lg`): the one place a heavier shadow is allowed, because the popup is floating above the whole page, not sitting on it.

### Named Rules
**The Flat-By-Default Rule.** Surfaces are flat at rest. Shadow appears only as a response to state — hover, a floating popup — never as ambient decoration on static content.

## 5. Components

### Buttons
- **Shape:** `rounded-lg` (8px), 44px minimum touch target on mobile, `sm:min-h-0` on desktop.
- **Primary:** Ink Navy fill (`bg-brand-600`/`#1b2130`), white text, `hover:bg-brand-700`, `active:bg-brand-800`, `shadow-sm`.
- **Secondary:** white/card-surface fill, slate border, `hover:border-slate-400 hover:bg-slate-50`.
- **Ghost:** no fill or border, `text-slate-600`, `hover:bg-slate-100`.
- **Danger:** white fill, red-200 border, red-600 text, `hover:bg-red-50`.
- All variants share `transition-colors duration-150` and `disabled:opacity-50 disabled:pointer-events-none`.

### Cards / Containers
- **Corner Style:** `rounded-xl` (12px).
- **Background:** `bg-white` (light) / `#161b26` (dark), `border-slate-200/80`.
- **Shadow Strategy:** `shadow-card` resting; `shadow-card-hover` + lift on interactive cards only. No nested cards; a card is used when it is the right affordance, not the default container.
- **Internal Padding:** `p-5` (20px) as the standard; tighter variants override explicitly (`!p-5` etc.) rather than drifting.

### Badges
- `rounded-full`, ring-inset tint chip, four tones: `brand` (navy-tinted), `amber` (gold-tinted, for achievement), `success` (emerald-tinted), `neutral` (slate-tinted).

### Progress Bar
- 2px-tall track (`h-2 bg-slate-100`, `rounded-full`), animated fill (`transition-[width] duration-500`), `role="progressbar"` with full `aria-value*` set. Fill tone follows the same brand/success/amber/error vocabulary as badges.

### Inputs / Fields
- `rounded-lg`, slate-300 border, white background, 16px text on mobile (`text-base`, stepping to `sm:text-sm`) to prevent iOS auto-zoom on focus.
- **Focus:** `focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30` — a visible navy glow, never a bare outline removal.

### Navigation / Menus
- Dropdown and context menus (`components/ui/menu.tsx`) are `rounded-xl`, white popup, `shadow-lg`, `border-slate-200`, with a 150ms scale+opacity entrance/exit. Items are `rounded-md`, highlight on `data-[highlighted]` with a slate-100 fill; destructive items switch to red on highlight.
- Theme toggle (light/dark/system) is a three-way `role="radiogroup"` pill, each option a 44px (mobile) touch target, selected state a white chip with navy text inside a slate-50 track.

### Icons
20px line icons, 1.75 stroke, `currentColor`, round caps/joins (`components/icons.tsx`), supplemented by `lucide-react` at matching weight. Decorative by default (`aria-hidden`); never emoji in polished UI.

### Signature Component: Skill Radar
The six-skill spider/radar chart (Grammar, Vocabulary, Reading, Listening, Writing, Speaking) on the student dashboard is the one place the system is allowed to be visually bold — a plain SVG polygon chart, grid rings in slate-200, value polygon filled at the brand color. Everything else on the page stays quiet and disciplined around it.

## 6. Do's and Don'ts

### Do:
- **Do** fill every primary action with Ink Navy (`#1b2130`) and keep Warm Gold (`#e3a82b`) reserved for achievement moments only.
- **Do** use `tabular-nums` / IBM Plex Mono for every score, percentage, count, and rank figure, with no exceptions.
- **Do** pair every pass/fail or correct/incorrect state with text or an icon, never color alone.
- **Do** keep touch targets at a 44px minimum on mobile and a visible focus-visible ring (navy in light mode, light outline `#e6e8ec` in dark mode) on every interactive element.
- **Do** honor `prefers-reduced-motion: reduce` for any animation.
- **Do** keep the radar chart as the single bold visual moment; keep everything else quiet around it.

### Don't:
- **Don't** build "childish quiz site" patterns — confetti, cartoon mascots, comic fonts, rainbow buttons. Motivation here is earned progress, not noise.
- **Don't** reach for "generic public course marketplace" styling — dense stock-photo heroes, catalog grids, "enroll now" pressure.
- **Don't** ship a "generic AI-generated dashboard": no SaaS-cream body tint, no tiny tracked-uppercase eyebrow above every section, no identical icon-heading-text card grids, no hero-metric templates. If it looks auto-generated, it's wrong.
- **Don't** use gold for anything but achievement — never a second button color, never a decorative flourish.
- **Don't** use a hard drop-shadow slab; the only shadows are `shadow-card`, `shadow-card-hover`, and the floating popup's `shadow-lg`.
- **Don't** hand-roll a new hex value for the brand color in a one-off component — reference the `brand-*` CSS-variable scale so it stays correct in both themes (see Known drift below).

### Known drift

Where `DESIGN_STYLE.md` and the code disagree, this document follows the code (`tailwind.config.ts` / `globals.css`). Open disagreements:

- **Brand color.** `DESIGN_STYLE.md` and the previous `DESIGN.md` both describe an indigo-violet brand (`#5a3fca`, with a `brand-600`/`700`/`800` indigo ramp). The shipped code defines `brand` as a dark navy scale (`#1b2130` at 600) in both `tailwind.config.ts` and `globals.css`, and `PRODUCT.md` still says "Indigo is identity and action." The navy value is what every button, nav, and focus ring actually renders — this document treats navy as current and indigo as superseded.
- **Dark mode.** The previous `DESIGN.md` called dark mode "a future addition, not the base," and `DESIGN_STYLE.md`'s quality floor says "light mode only for v1 — no dark mode required." `globals.css` now ships a complete `:root.dark` palette (neutrals, brand, accent, and every pastel status family individually mirrored or hand-tuned) plus a pre-paint theme-init script and a three-way light/dark/system `ThemeToggle`. Dark mode is live and documented here as a first-class theme, not a future addition.
- **Legacy hardcoded hex.** The dashboard's `SkillRadar` component (`src/app/dashboard/page.tsx`) still hardcodes the old indigo value (`#5a3fca`) directly in its SVG fill/stroke rather than reading the current `brand-600` navy token. This is a leftover from before the brand color changed, not an intentional second accent — it should be migrated to the live `brand` token.
- **Typography scope.** `DESIGN_STYLE.md` describes Sora/Inter/IBM Plex Mono as the intended system-wide pairing. In code, Sora and IBM Plex Mono are wired globally via `layout.tsx` (`--font-display`, `--font-mono`) and applied to all `h1`–`h4` and anywhere `font-mono`/`tabular-nums` is used; a second, narrower `src/lib/fonts.ts` export of the same two faces exists specifically for the Multiple Choice question runner. Functionally the same pairing, just two call sites — not a real disagreement, noted here for completeness.
