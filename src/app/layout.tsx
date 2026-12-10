import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { SideNav, SideNavView, TabBar, TabBarView } from "@/components/Nav";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata: Metadata = {
  title: "Trading Journal",
  description: "A price-action trading journal for patience, discipline and trade management",
  appleWebApp: { title: "Journal", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#191919" },
  ],
  viewportFit: "cover",
};

// Applies a saved Light/Dark choice before the first paint (no flash).
const THEME_SCRIPT = `try{var t=localStorage.getItem('theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans">
        <div className="md:flex">
          {/* Desktop sidebar */}
          <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-side px-3 py-4 md:flex">
            <Link href="/" className="mb-4 flex items-center gap-2 px-2 text-sm font-semibold">
              <span aria-hidden>📓</span> Trading Journal
            </Link>
            <Link href="/trades/new" className="btn-primary mb-4 w-full">
              + New trade
            </Link>
            <Suspense fallback={<SideNavView path="" />}>
              <SideNav />
            </Suspense>
            <div className="mt-auto px-1">
              <ThemeToggle compact />
            </div>
          </aside>

          <main className="mx-auto w-full max-w-3xl px-4 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-28 md:px-10 md:py-12">{children}</main>
        </div>
        <Suspense fallback={<TabBarView path="" />}>
          <TabBar />
        </Suspense>
      </body>
    </html>
  );
}
