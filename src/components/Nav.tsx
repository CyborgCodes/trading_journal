"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV = [
  { href: "/", label: "Today", icon: "📖" },
  { href: "/trades", label: "Trades", icon: "🗂️" },
  { href: "/trades/new", label: "New", icon: "➕" },
  { href: "/review", label: "Review", icon: "🗓️" },
  { href: "/settings", label: "Rules", icon: "📏" },
];

function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/trades") return path === "/trades" || (/^\/trades\/\d+/.test(path));
  return path.startsWith(href);
}

/** Desktop sidebar links (Notion-style). */
export function SideNav() {
  return <SideNavView path={usePathname()} />;
}

export function SideNavView({ path }: { path: string }) {
  return (
    <nav className="space-y-0.5">
      {NAV.filter((n) => n.href !== "/trades/new").map((n) => (
        <Link
          key={n.href}
          href={n.href}
          className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm ${isActive(path, n.href) ? "bg-paper-2 font-medium text-ink" : "text-ink-soft hover:bg-paper-2"}`}
        >
          <span aria-hidden className="w-5 text-center">{n.icon}</span>
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

/** Phone bottom tabs. */
export function TabBar() {
  return <TabBarView path={usePathname()} />;
}

export function TabBarView({ path }: { path: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {NAV.map((n) => {
        const active = isActive(path, n.href);
        const isNew = n.href === "/trades/new";
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active ? "font-medium text-ink" : "text-ink-muted"}`}
          >
            {isNew ? (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-base leading-none text-white">+</span>
            ) : (
              <span aria-hidden className={`text-lg leading-none ${active ? "" : "opacity-70 grayscale"}`}>{n.icon}</span>
            )}
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
