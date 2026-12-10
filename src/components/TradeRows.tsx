import Link from "next/link";
import { fmtR, fmtUsd, plannedRR } from "@/lib/calc";
import type { FullTrade } from "@/lib/queries";
import { PlanChip, RText, StatusChip } from "@/components/ui";

/** Notion-style database list: one clean row per trade. */
export function TradeRows({ trades, tz }: { trades: FullTrade[]; tz: string }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {trades.map((t) => (
        <li key={t.id}>
          <Link href={`/trades/${t.id}`} className="-mx-2 flex items-center gap-3 rounded px-2 py-2.5 hover:bg-paper-2">
            <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-bold ${t.direction === "buy" ? "bg-good/15 text-good" : "bg-bad/15 text-bad"}`}>
              {t.direction === "buy" ? "▲" : "▼"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium">{t.pair}</span>
                <StatusChip status={t.status} />
                <PlanChip onPlan={t.onPlan} zone={t.zone} />
              </span>
              <span className="block text-xs text-ink-muted">
                {new Date(t.opened_at ?? t.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz })}
              </span>
            </span>
            <span className="text-right">
              {t.status === "closed" ? (
                <>
                  <span className="block font-medium"><RText r={t.r} /></span>
                  {t.usd != null && <span className="block text-xs text-ink-muted">{fmtUsd(t.usd)}</span>}
                </>
              ) : (
                <span className="text-sm text-ink-muted">{plannedRR(t) != null ? `aim ${fmtR(plannedRR(t), 1)}` : ""}</span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
