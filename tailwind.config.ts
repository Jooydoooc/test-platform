import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        // Sora — headings / display / key numbers (DESIGN_STYLE.md).
        display: ["var(--font-display)", "var(--font-sans)", "ui-sans-serif", "sans-serif"],
        // IBM Plex Mono — scores, percentages, ranks (tabular numerals).
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        // Neutral scale, driven by CSS variables (see globals.css :root / .dark)
        // so `bg-slate-50`, `text-slate-900`, `border-slate-200`, etc. flip to a
        // dark-mode-appropriate value everywhere in the app without editing the
        // ~760 page-level color classes that already use them. Light values are
        // byte-identical to Tailwind's default slate scale, so light mode is
        // pixel-identical to before dark mode existed.
        slate: {
          50: "rgb(var(--c-slate-50) / <alpha-value>)",
          100: "rgb(var(--c-slate-100) / <alpha-value>)",
          200: "rgb(var(--c-slate-200) / <alpha-value>)",
          300: "rgb(var(--c-slate-300) / <alpha-value>)",
          400: "rgb(var(--c-slate-400) / <alpha-value>)",
          500: "rgb(var(--c-slate-500) / <alpha-value>)",
          600: "rgb(var(--c-slate-600) / <alpha-value>)",
          700: "rgb(var(--c-slate-700) / <alpha-value>)",
          800: "rgb(var(--c-slate-800) / <alpha-value>)",
          900: "rgb(var(--c-slate-900) / <alpha-value>)",
          950: "rgb(var(--c-slate-950) / <alpha-value>)",
        },
        // Brand = dark navy (DESIGN_STYLE.md #1B2130). Primary actions, identity,
        // current selection. Gold is the deliberate accent, kept separate below.
        // Also theme-variable-driven (see globals.css) — the dark-mode ramp is
        // hand-tuned, not a mechanical inversion, because brand-600 doubles as a
        // solid button fill behind literal `text-white` across many page files
        // this change cannot edit; it must stay dark/saturated enough in BOTH
        // themes to keep that white text at >=4.5:1 contrast.
        brand: {
          50: "rgb(var(--c-brand-50) / <alpha-value>)",
          100: "rgb(var(--c-brand-100) / <alpha-value>)",
          200: "rgb(var(--c-brand-200) / <alpha-value>)",
          300: "rgb(var(--c-brand-300) / <alpha-value>)",
          400: "rgb(var(--c-brand-400) / <alpha-value>)",
          500: "rgb(var(--c-brand-500) / <alpha-value>)",
          600: "rgb(var(--c-brand-600) / <alpha-value>)",
          700: "rgb(var(--c-brand-700) / <alpha-value>)",
          800: "rgb(var(--c-brand-800) / <alpha-value>)",
          900: "rgb(var(--c-brand-900) / <alpha-value>)",
        },
        // Warm gold accent — used sparingly (DESIGN_STYLE.md #E3A82B).
        accent: {
          50: "rgb(var(--c-accent-50) / <alpha-value>)",
          100: "rgb(var(--c-accent-100) / <alpha-value>)",
          200: "rgb(var(--c-accent-200) / <alpha-value>)",
          300: "rgb(var(--c-accent-300) / <alpha-value>)",
          400: "rgb(var(--c-accent-400) / <alpha-value>)",
          500: "rgb(var(--c-accent-500) / <alpha-value>)",
          600: "rgb(var(--c-accent-600) / <alpha-value>)",
          700: "rgb(var(--c-accent-700) / <alpha-value>)",
          800: "rgb(var(--c-accent-800) / <alpha-value>)",
          900: "rgb(var(--c-accent-900) / <alpha-value>)",
        },
        // Status-tinted pastel families actually used across pages (bg-*-50/100
        // for tinted panels, text-*-600/700 for their labels, etc). Each is
        // theme-variable-driven with the light values identical to Tailwind's
        // defaults, and the dark values are that same family's scale read in
        // reverse (so a 50-tint background becomes a 900-tint dark panel, and a
        // 700 label becomes a 200-bright label) — see globals.css.
        amber: {
          50: "rgb(var(--c-amber-50) / <alpha-value>)",
          100: "rgb(var(--c-amber-100) / <alpha-value>)",
          200: "rgb(var(--c-amber-200) / <alpha-value>)",
          300: "rgb(var(--c-amber-300) / <alpha-value>)",
          400: "rgb(var(--c-amber-400) / <alpha-value>)",
          500: "rgb(var(--c-amber-500) / <alpha-value>)",
          600: "rgb(var(--c-amber-600) / <alpha-value>)",
          700: "rgb(var(--c-amber-700) / <alpha-value>)",
          800: "rgb(var(--c-amber-800) / <alpha-value>)",
          900: "rgb(var(--c-amber-900) / <alpha-value>)",
        },
        emerald: {
          50: "rgb(var(--c-emerald-50) / <alpha-value>)",
          100: "rgb(var(--c-emerald-100) / <alpha-value>)",
          200: "rgb(var(--c-emerald-200) / <alpha-value>)",
          300: "rgb(var(--c-emerald-300) / <alpha-value>)",
          400: "rgb(var(--c-emerald-400) / <alpha-value>)",
          500: "rgb(var(--c-emerald-500) / <alpha-value>)",
          600: "rgb(var(--c-emerald-600) / <alpha-value>)",
          700: "rgb(var(--c-emerald-700) / <alpha-value>)",
          800: "rgb(var(--c-emerald-800) / <alpha-value>)",
          900: "rgb(var(--c-emerald-900) / <alpha-value>)",
        },
        red: {
          50: "rgb(var(--c-red-50) / <alpha-value>)",
          100: "rgb(var(--c-red-100) / <alpha-value>)",
          200: "rgb(var(--c-red-200) / <alpha-value>)",
          300: "rgb(var(--c-red-300) / <alpha-value>)",
          400: "rgb(var(--c-red-400) / <alpha-value>)",
          500: "rgb(var(--c-red-500) / <alpha-value>)",
          600: "rgb(var(--c-red-600) / <alpha-value>)",
          700: "rgb(var(--c-red-700) / <alpha-value>)",
          800: "rgb(var(--c-red-800) / <alpha-value>)",
          900: "rgb(var(--c-red-900) / <alpha-value>)",
        },
        rose: {
          50: "rgb(var(--c-rose-50) / <alpha-value>)",
          100: "rgb(var(--c-rose-100) / <alpha-value>)",
          200: "rgb(var(--c-rose-200) / <alpha-value>)",
          300: "rgb(var(--c-rose-300) / <alpha-value>)",
          400: "rgb(var(--c-rose-400) / <alpha-value>)",
          500: "rgb(var(--c-rose-500) / <alpha-value>)",
          600: "rgb(var(--c-rose-600) / <alpha-value>)",
          700: "rgb(var(--c-rose-700) / <alpha-value>)",
          800: "rgb(var(--c-rose-800) / <alpha-value>)",
          900: "rgb(var(--c-rose-900) / <alpha-value>)",
        },
        teal: {
          50: "rgb(var(--c-teal-50) / <alpha-value>)",
          100: "rgb(var(--c-teal-100) / <alpha-value>)",
          200: "rgb(var(--c-teal-200) / <alpha-value>)",
          300: "rgb(var(--c-teal-300) / <alpha-value>)",
          400: "rgb(var(--c-teal-400) / <alpha-value>)",
          500: "rgb(var(--c-teal-500) / <alpha-value>)",
          600: "rgb(var(--c-teal-600) / <alpha-value>)",
          700: "rgb(var(--c-teal-700) / <alpha-value>)",
          800: "rgb(var(--c-teal-800) / <alpha-value>)",
          900: "rgb(var(--c-teal-900) / <alpha-value>)",
        },
        violet: {
          50: "rgb(var(--c-violet-50) / <alpha-value>)",
          100: "rgb(var(--c-violet-100) / <alpha-value>)",
          200: "rgb(var(--c-violet-200) / <alpha-value>)",
          300: "rgb(var(--c-violet-300) / <alpha-value>)",
          400: "rgb(var(--c-violet-400) / <alpha-value>)",
          500: "rgb(var(--c-violet-500) / <alpha-value>)",
          600: "rgb(var(--c-violet-600) / <alpha-value>)",
          700: "rgb(var(--c-violet-700) / <alpha-value>)",
          800: "rgb(var(--c-violet-800) / <alpha-value>)",
          900: "rgb(var(--c-violet-900) / <alpha-value>)",
        },
        blue: {
          50: "rgb(var(--c-blue-50) / <alpha-value>)",
          100: "rgb(var(--c-blue-100) / <alpha-value>)",
          200: "rgb(var(--c-blue-200) / <alpha-value>)",
          300: "rgb(var(--c-blue-300) / <alpha-value>)",
          400: "rgb(var(--c-blue-400) / <alpha-value>)",
          500: "rgb(var(--c-blue-500) / <alpha-value>)",
          600: "rgb(var(--c-blue-600) / <alpha-value>)",
          700: "rgb(var(--c-blue-700) / <alpha-value>)",
          800: "rgb(var(--c-blue-800) / <alpha-value>)",
          900: "rgb(var(--c-blue-900) / <alpha-value>)",
        },
        orange: {
          50: "rgb(var(--c-orange-50) / <alpha-value>)",
          100: "rgb(var(--c-orange-100) / <alpha-value>)",
          200: "rgb(var(--c-orange-200) / <alpha-value>)",
          300: "rgb(var(--c-orange-300) / <alpha-value>)",
          400: "rgb(var(--c-orange-400) / <alpha-value>)",
          500: "rgb(var(--c-orange-500) / <alpha-value>)",
          600: "rgb(var(--c-orange-600) / <alpha-value>)",
          700: "rgb(var(--c-orange-700) / <alpha-value>)",
          800: "rgb(var(--c-orange-800) / <alpha-value>)",
          900: "rgb(var(--c-orange-900) / <alpha-value>)",
        },
        // Semantic tokens (muted, not alarm-toned — the "don't embarrass"
        // principle extends to color). Left as fixed hex: each is already a
        // calm mid-tone that reads fine against both a near-white and a dark
        // surface, and they're used far too sparsely (progress fills, a few
        // labels) to be worth a per-mode ramp.
        success: "#3F8F5F",
        error: "#C1473A",
        info: "#3E6FA0",
        // Soft warm grey border/divider (light mode only usage today).
        line: "#E3E1DB",
      },
      boxShadow: {
        // Soft, low, product-grade elevation. Not a drop-shadow slab.
        card: "0 1px 2px 0 rgb(27 33 48 / 0.04), 0 1px 3px 0 rgb(27 33 48 / 0.06)",
        "card-hover":
          "0 2px 4px -1px rgb(27 33 48 / 0.06), 0 6px 16px -4px rgb(27 33 48 / 0.10)",
      },
    },
  },
  plugins: [],
} satisfies Config;
