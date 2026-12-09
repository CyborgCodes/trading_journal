import Link from "next/link";
import type { ReactNode } from "react";
import { fmtPct, fmtR } from "@/lib/calc";
import type { Bucket } from "@/lib/queries";

export function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "good" | "bad" | "warn";
}) {
  const color =
    tone === "good" ? "text-emerald-400" : tone === "bad" ? "text-rose-400" : tone === "warn" ? "text-amber-300" : "";
  return (
    <div className="card">
      <div className="label">{label}</div>
      <div className={`text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-white/50">{hint}</div>}
    </div>
  );
}

export function RText({ r }: { r: number | null }) {
  if (r == null) return <span className="text-white/40">–</span>;
  const c = r > 0.05 ? "text-emerald-400" : r < -0.05 ? "text-rose-400" : "text-white/60";
  return <span className={`tabular-nums ${c}`}>{fmtR(r)}</span>;
}

export function StatusChip({ status }: { status: string }) {
  const map: Record<string, string> = {
    planned: "bg-sky-500/15 text-sky-300",
    open: "bg-amber-500/15 text-amber-300",
    closed: "bg-white/10 text-white/70",
    missed: "bg-violet-500/15 text-violet-300",
    cancelled: "bg-white/5 text-white/40",
  };
  return <span className={`chip ${map[status] ?? ""}`}>{status}</span>;
}

export function PlanChip({ onPlan, zone }: { onPlan: boolean; zone: string }) {
  return (
    <span className="flex gap-1">
      <span className={`chip ${onPlan ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>
        {onPlan ? "A-setup" : "off-plan"}
      </span>
      {zone === "early" && <span className="chip bg-rose-500/15 text-rose-300">FOMO early</span>}
    </span>
  );
}

/** Compare two groups of trades side by side. */
export function Compare({
  title,
  a,
  b,
  aLabel,
  bLabel,
  note,
}: {
  title: string;
  a: Bucket;
  b: Bucket;
  aLabel: string;
  bLabel: string;
  note?: string;
}) {
  const row = (label: string, x: Bucket, good: boolean) => (
    <div className="flex flex-wrap items-center justify-between gap-x-3 py-1.5">
      <span className={`text-sm ${good ? "text-emerald-300" : "text-rose-300"}`}>{label}</span>
      <span className="flex gap-3 text-sm tabular-nums text-white/70">
        <span>{x.n} trades</span>
        <span>{x.n ? fmtPct(x.wins / x.n) : "–"} win</span>
        <span className="w-20 text-right">
          <RText r={x.n ? x.totalR / x.n : null} /> <span className="text-white/40">avg</span>
        </span>
      </span>
    </div>
  );
  return (
    <div className="card">
      <div className="label">{title}</div>
      {row(aLabel, a, true)}
      <div className="border-t border-white/5" />
      {row(bLabel, b, false)}
      {note && <p className="mt-2 text-xs text-white/50">{note}</p>}
    </div>
  );
}

export function GuardBanner({
  guard,
}: {
  guard: { locked: boolean; lossHit: boolean; countHit: boolean; takenCount: number; pnlPct: number; settings: { max_trades_per_day: number; daily_max_loss_pct: number } };
}) {
  const { settings: s } = guard;
  if (!guard.locked)
    return (
      <div className="card flex flex-wrap items-center gap-x-6 gap-y-1 border-emerald-500/20 text-sm">
        <span className="text-emerald-300">✓ Cleared to trade</span>
        <span className="text-white/60">
          Trades today: {guard.takenCount}/{s.max_trades_per_day}
        </span>
        <span className="text-white/60">
          Today: <span className={guard.pnlPct >= 0 ? "text-emerald-400" : "text-rose-400"}>{guard.pnlPct.toFixed(2)}%</span> (max loss −{s.daily_max_loss_pct}%)
        </span>
      </div>
    );
  return (
    <div className="card border-rose-500/40 bg-rose-500/10">
      <div className="font-semibold text-rose-300">⛔ Done for today</div>
      <p className="mt-1 text-sm text-white/70">
        {guard.lossHit
          ? `Daily loss limit hit (${guard.pnlPct.toFixed(2)}% / −${s.daily_max_loss_pct}%).`
          : `Max trades reached (${guard.takenCount}/${s.max_trades_per_day}).`}{" "}
        Close the charts. Review today&apos;s trades instead. <Link className="underline" href="/trades">Open journal →</Link>
      </p>
    </div>
  );
}

export function EquityCurve({ points }: { points: { label: string; r: number }[] }) {
  if (points.length < 2)
    return <p className="text-sm text-white/40">Close at least two trades to see your equity curve (in R).</p>;
  const W = 600;
  const H = 160;
  const vals = [0, ...points.map((p) => p.r)];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const x = (i: number) => (i / (vals.length - 1)) * W;
  const y = (v: number) => H - ((v - min) / span) * H;
  const d = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = vals.at(-1)!;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-40 w-full" preserveAspectRatio="none" role="img" aria-label={`Equity curve, ending at ${fmtR(last)}`}>
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="currentColor" className="text-white/15" strokeDasharray="4 4" />
      <path d={d} fill="none" stroke={last >= 0 ? "#34d399" : "#fb7185"} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
