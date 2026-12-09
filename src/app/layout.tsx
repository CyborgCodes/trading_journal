import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Caveat, Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"] });
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Trading Journal",
  description: "A price-action trading journal for patience, discipline and trade management",
  appleWebApp: { title: "Journal", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f6f1e7",
  viewportFit: "cover",
};

const nav = [
  { href: "/", label: "Today", icon: "📖" },
  { href: "/trades", label: "Trades", icon: "🗂️" },
  { href: "/trades/new", label: "New", icon: "+" },
  { href: "/review", label: "Review", icon: "🗓️" },
  { href: "/settings", label: "Rules", icon: "📏" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} ${caveat.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        <header className="sticky top-0 z-10 border-b border-line bg-paper/90 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
            <Link href="/" className="font-serif text-lg font-semibold tracking-tight">
              Trading Journal
            </Link>
            <nav className="hidden gap-5 text-sm text-ink-soft md:flex">
              {nav
                .filter((n) => n.href !== "/trades/new")
                .map((n) => (
                  <Link key={n.href} href={n.href} className="hover:text-ink">
                    {n.label}
                  </Link>
                ))}
            </nav>
            <span className="ml-auto hidden md:block">
              <Link href="/trades/new" className="btn-primary">
                + New entry
              </Link>
            </span>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-3 py-5 pb-28 md:px-4 md:py-8 md:pb-8">{children}</main>

        {/* Mobile tab bar */}
        <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] active:text-ink ${n.href === "/trades/new" ? "font-semibold text-ink" : "text-ink-muted"}`}
            >
              {n.href === "/trades/new" ? (
                <span className="flex h-[20px] w-[20px] items-center justify-center rounded-full bg-ink text-sm leading-none text-paper">+</span>
              ) : (
                <span className="text-lg leading-none">{n.icon}</span>
              )}
              {n.label}
            </Link>
          ))}
        </nav>
      </body>
    </html>
  );
}
