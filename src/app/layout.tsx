import type { Metadata, Viewport } from "next";
import { Inter, Sora, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { AuthGate } from "@/components/AuthGate";
import { BackButton } from "@/components/BackButton";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

// Sora (headings) + IBM Plex Mono (scores/numbers) per DESIGN_STYLE.md.
const sora = Sora({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
  weight: ["500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-mono",
  weight: ["500", "600"],
});

export const metadata: Metadata = {
  title: "Lexora",
  description: "Private English practice and progress platform",
  appleWebApp: {
    capable: true,
    title: "Lexora",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Allow zoom for accessibility; do not lock scaling.
  maximumScale: 5,
  viewportFit: "cover",
};

// Sets the `dark` class on <html> before first paint, so there's no flash of
// the wrong theme. Reads `lexora.theme` ("light" | "dark" | "system", default
// "system") from localStorage; ThemeToggle writes that same key and keeps the
// class in sync afterwards. Must stay a plain inline script (no module, no
// external file) to run synchronously ahead of CSS/hydration; wrapped in
// try/catch since localStorage can throw (private mode, disabled storage).
const THEME_INIT_SCRIPT = `(function () {
  try {
    var v = localStorage.getItem("lexora.theme");
    var dark =
      v === "dark" ||
      (v !== "light" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) document.documentElement.classList.add("dark");
  } catch (e) {}
})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${sora.variable} ${plexMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <SiteHeader />
        <main className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
          <BackButton />
          <AuthGate>{children}</AuthGate>
        </main>
      </body>
    </html>
  );
}
