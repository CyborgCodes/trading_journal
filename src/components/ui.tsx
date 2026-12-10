import type { ReactNode } from "react";
import { fmtPct, fmtR } from "@/lib/calc";
import type { Bucket } from "@/lib/queries";

/** Notion-style page header: big emoji, bold title, optional one-line subtitle. */
export function PageHeader({ icon, title, sub, right }: { icon: string; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="mb-6 flex items-end gap-4">
      <div className="min-w-0 flex-1">
        <div className="mb-2 text-4xl leading-none" aria-hidden>
          {icon}
        </div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {sub && <div className="mt-1 text-sm text-ink-muted">{sub}</div>}
      </div>
      {right}
    </header>
  );
}

/** A property row: muted label on the left, value on the right. */
export function Prop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[120px_1fr] items-baseline gap-3 py-1.5 text-sm md:grid-cols-[150px_1fr]">
      <span className="text-ink-muted">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

const TONE: Record<string, string> = {
  neutral: "bg-paper-2",
  good: "bg-good/10",
  bad: "bg-bad/10",
  warn: "bg-warn/10",
  info: "bg-info/10",
};

export function Callout({ icon, tone = "neutral", children }: { icon: string; tone?: keyof typeof TONE; children: ReactNode }) {
  return (
    <div className={`flex gap-3 rounded-md p-3 text-sm ${TONE[tone]}`}>
      <span aria-hidden>{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** Collapsible section (Notion toggle). */
export function Toggle({ title, children, open }: { title: ReactNode; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group">
      <summary className="-mx-1 flex items-center gap-1.5 rounded px-1 py-1 text-sm font-medium text-ink-soft hover:bg-paper-2">
        <span className="caret text-xs text-ink-muted">▶</span>
        {title}
      </summary>
      <div className="mt-2 pl-5">{children}</div>
    </details>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 mt-8 text-lg font-semibold first:mt-0">{children}</h2>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" | "warn" }) {
  const color = tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "";
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="text-xs text-ink-muted">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 truncate text-xs text-ink-muted">{sub}</div>}
    </div>
  );
}

export function RText({ r }: { r: number | null }) {
  if (r == null) return <span className="text-ink-muted">–</span>;
  const c = r > 0.05 ? "text-good" : r < -0.05 ? "text-bad" : "text-ink-soft";
  return <span className={`tabular-nums ${c}`}>{fmtR(r)}</span>;
}

const STATUS: Record<string, [string, string]> = {
  planned: ["Waiting", "bg-info/15 text-info"],
  open: ["Live", "bg-warn/15 text-warn"],
  closed: ["Closed", "bg-paper-2 text-ink-soft"],
  missed: ["Missed", "bg-plum/15 text-plum"],
  cancelled: ["Cancelled", "bg-paper-2 text-ink-muted"],
};

export function StatusChip({ status }: { status: string }) {
  const [label, cls] = STATUS[status] ?? [status, "bg-paper-2"];
  return <span className={`chip ${cls}`}>{label}</span>;
}

export function PlanChip({ onPlan, zone }: { onPlan: boolean; zone: string }) {
  return (
    <>
      <span className={`chip ${onPlan ? "bg-good/15 text-good" : "bg-bad/15 text-bad"}`}>{onPlan ? "A-setup" : "Off-plan"}</span>
      {zone === "early" && <span className="chip bg-bad/15 text-bad">FOMO</span>}
    </>
  );
}

/** Two groups side by side: the habit you want vs the one you don't. */
export function Versus({ title, a, b, aLabel, bLabel, footer }: { title: string; a: Bucket; b: Bucket; aLabel: string; bLabel: string; footer?: ReactNode }) {
  const side = (label: string, x: Bucket, good: boolean) => (
    <div className="flex-1">
      <div className={`text-xs ${good ? "text-good" : "text-bad"}`}>{label}</div>
      <div className="mt-1 text-xl font-semibold">
        <RText r={x.n ? x.totalR / x.n : null} />
      </div>
      <div className="text-xs text-ink-muted">
        {x.n} {x.n === 1 ? "trade" : "trades"}
        {x.n ? ` · ${fmtPct(x.wins / x.n)} win` : ""}
      </div>
    </div>
  );
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="mb-2 text-sm font-medium">{title}</div>
      <div className="flex gap-4">
        {side(aLabel, a, true)}
        <div className="w-px bg-line" />
        {side(bLabel, b, false)}
      </div>
      {footer && <div className="mt-2 text-xs text-ink-muted">{footer}</div>}
    </div>
  );
}

type Guard = {
  locked: boolean;
  lossHit: boolean;
  takenCount: number;
  pnlPct: number;
  settings: { max_trades_per_day: number; daily_max_loss_pct: number };
};

export function GuardBanner({ guard }: { guard: Guard }) {
  const s = guard.settings;
  if (guard.locked)
    return (
      <Callout icon="⛔" tone="bad">
        <span className="font-medium">Done for today.</span>{" "}
        {guard.lossHit ? `Daily loss limit hit (${guard.pnlPct.toFixed(1)}%).` : `${guard.takenCount}/${s.max_trades_per_day} trades taken.`}
      </Callout>
    );
  return (
    <Callout icon="✅" tone="good">
      Cleared to trade · {guard.takenCount}/{s.max_trades_per_day} trades ·{" "}
      <span className={guard.pnlPct >= 0 ? "text-good" : "text-bad"}>
        {guard.pnlPct >= 0 ? "+" : ""}
        {guard.pnlPct.toFixed(1)}%
      </span>{" "}
      today
    </Callout>
  );
}

export function EquityCurve({ points }: { points: { label: string; r: number }[] }) {
  const W = 600;
  const H = 140;
  const vals = [0, ...points.map((p) => p.r)];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const x = (i: number) => (i / (vals.length - 1)) * W;
  const y = (v: number) => H - ((v - min) / span) * H;
  const d = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = vals.at(-1)!;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full" preserveAspectRatio="none" role="img" aria-label={`Equity curve, ending at ${fmtR(last)}`}>
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="currentColor" className="text-line" strokeDasharray="4 4" />
      <path d={d} fill="none" stroke="currentColor" className={last >= 0 ? "text-good" : "text-bad"} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
