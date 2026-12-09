import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Trading Diary",
  description: "Price-action trade journal focused on patience and trade management",
  appleWebApp: { title: "Diary", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0b0d10",
  viewportFit: "cover",
};

const nav = [
  { href: "/", label: "Dashboard", icon: "📊" },
  { href: "/trades", label: "Trades", icon: "📒" },
  { href: "/trades/new", label: "New", icon: "➕" },
  { href: "/review", label: "Review", icon: "🗓️" },
  { href: "/settings", label: "Rules", icon: "⚙️" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <header className="sticky top-0 z-10 border-b border-white/10 bg-[#0b0d10]/90 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
            <Link href="/" className="font-semibold tracking-tight">
              📓 Trading Diary
            </Link>
            <nav className="hidden gap-4 text-sm text-white/60 md:flex">
              {nav.filter((n) => n.href !== "/trades/new").map((n) => (
                <Link key={n.href} href={n.href} className="hover:text-white">
                  {n.label}
                </Link>
              ))}
            </nav>
            <span className="ml-auto hidden md:block">
              <Link href="/trades/new" className="btn-primary">
                + New setup
              </Link>
            </span>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-3 py-4 pb-28 md:px-4 md:py-6 md:pb-6">{children}</main>

        {/* Mobile tab bar */}
        <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-white/10 bg-[#0b0d10]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] active:text-white ${n.href === "/trades/new" ? "font-semibold text-emerald-400" : "text-white/60"}`}>
              {n.href === "/trades/new" ? (
                <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-emerald-500 text-sm leading-none text-black">+</span>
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
