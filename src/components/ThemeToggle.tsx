"use client";

import { useSyncExternalStore } from "react";

type Theme = "system" | "light" | "dark";
const OPTIONS: { value: Theme; icon: string; label: string }[] = [
  { value: "system", icon: "🖥️", label: "Auto" },
  { value: "light", icon: "☀️", label: "Light" },
  { value: "dark", icon: "🌙", label: "Dark" },
];

const EVENT = "theme-change";
const read = (): Theme => {
  const t = localStorage.getItem("theme");
  return t === "light" || t === "dark" ? t : "system";
};
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};

function apply(t: Theme) {
  if (t === "system") {
    localStorage.removeItem("theme");
    delete document.documentElement.dataset.theme;
  } else {
    localStorage.setItem("theme", t);
    document.documentElement.dataset.theme = t;
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Auto / Light / Dark switch. "Auto" follows the phone or computer setting. */
export function ThemeToggle({ compact }: { compact?: boolean }) {
  const theme = useSyncExternalStore(subscribe, read, () => "system" as Theme);
  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-md border border-line p-0.5 text-xs">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={theme === o.value}
          onClick={() => apply(o.value)}
          className={`rounded px-2 py-1 ${theme === o.value ? "bg-paper-2 text-ink" : "text-ink-muted hover:text-ink"}`}
        >
          <span aria-hidden>{o.icon}</span>
          {!compact && <span className="ml-1">{o.label}</span>}
          {compact && <span className="sr-only">{o.label}</span>}
        </button>
      ))}
    </div>
  );
}

