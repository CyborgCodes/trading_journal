import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getTz, listTrades } from "@/lib/queries";
import { plannedRR, fmtR } from "@/lib/calc";
import { PlanChip, RText, StatusChip } from "@/components/ui";

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Trades</h1>
      <Suspense fallback={<p className="text-white/40">Loading…</p>}>
        <List />
      </Suspense>
    </div>
  );
}

async function List() {
  await connection();
  const [trades, tz] = await Promise.all([listTrades(), getTz()]);
  if (!trades.length)
    return (
      <p className="card text-sm text-white/60">
        No trades yet. <Link href="/trades/new" className="underline">Log your first setup →</Link>
      </p>
    );
  return (
    <>
    {/* Mobile: cards */}
    <ul className="space-y-2 md:hidden">
      {trades.map((t) => (
        <li key={t.id}>
          <Link href={`/trades/${t.id}`} className="card flex items-center gap-3 active:bg-white/5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-medium">{t.pair}</span>
                <span className={`text-xs ${t.direction === "buy" ? "text-emerald-300" : "text-rose-300"}`}>{t.direction}</span>
                <StatusChip status={t.status} />
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-white/50">
                {new Date(t.opened_at ?? t.created_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: tz })}
                <PlanChip onPlan={t.onPlan} zone={t.zone} />
              </div>
            </div>
            <div className="text-right text-lg font-semibold">
              {t.status === "closed" ? <RText r={t.r} /> : <span className="text-sm text-white/40">{fmtR(plannedRR(t), 1)}</span>}
            </div>
          </Link>
        </li>
      ))}
    </ul>

    {/* Desktop: table */}
    <div className="card hidden overflow-x-auto p-0 md:block">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-white/40">
          <tr className="border-b border-white/10">
            <th className="p-3">Date</th>
            <th>Pair</th>
            <th>Side</th>
            <th>Plan</th>
            <th>Status</th>
            <th className="text-right">Planned</th>
            <th className="p-3 text-right">Result</th>
          </tr>
        </thead>
        <tbody>
          {trades.map((t) => (
            <tr key={t.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.03]">
              <td className="p-3 text-white/60">
                <Link href={`/trades/${t.id}`} className="hover:text-white">
                  {new Date(t.opened_at ?? t.created_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: tz })}
                </Link>
              </td>
              <td className="font-medium">
                <Link href={`/trades/${t.id}`}>{t.pair}</Link>
              </td>
              <td className={t.direction === "buy" ? "text-emerald-300" : "text-rose-300"}>{t.direction}</td>
              <td><PlanChip onPlan={t.onPlan} zone={t.zone} /></td>
              <td><StatusChip status={t.status} /></td>
              <td className="text-right tabular-nums text-white/50">{fmtR(plannedRR(t), 1)}</td>
              <td className="p-3 text-right">{t.status === "closed" ? <RText r={t.r} /> : <span className="text-white/30">–</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}
