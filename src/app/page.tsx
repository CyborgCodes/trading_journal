import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getAccount, getStats, getTz, todayGuard } from "@/lib/queries";
import { fmtPct, fmtR, fmtUsd } from "@/lib/calc";
import { Callout, EquityCurve, GuardBanner, PageHeader, RText, SectionTitle, Stat, Toggle, Versus } from "@/components/ui";
import { TradeRows } from "@/components/TradeRows";

export default function Page() {
  return (
    <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
      <Dashboard />
    </Suspense>
  );
}

const EXIT_LABEL: Record<string, string> = {
  tp: "TP hit",
  trail: "Trailed out",
  be: "Break-even",
  sl: "Stopped out",
  manual: "Closed by hand",
  partial: "Partial only",
};

async function Dashboard() {
  await connection();
  const [s, guard, acct, tz] = await Promise.all([getStats(), todayGuard(), getAccount(), getTz()]);
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: tz });
  const o = s.overall;
  const week = s.weeks[0]?.[1];
  const recent = acct.trades.slice(0, 5);

  return (
    <div>
      <PageHeader icon="📖" title="Today" sub={today} />

      <GuardBanner guard={guard} />

      {!acct.trades.length && (
        <div className="mt-3">
          <Callout icon="👋" tone="info">
            Log a setup <b>before</b> you place the order.{" "}
            <Link href="/trades/new" className="font-medium underline">Start your first entry →</Link>
          </Callout>
        </div>
      )}

      <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Balance" value={fmtUsd(acct.balance)} sub={`${acct.pnl >= 0 ? "+" : ""}${fmtUsd(acct.pnl)} so far`} tone={acct.pnl > 0 ? "good" : acct.pnl < 0 ? "bad" : undefined} />
        <Stat label="Total" value={<RText r={o.n ? o.totalR : null} />} sub={`${o.n} closed · ${o.n ? fmtPct(o.wins / o.n) : "–"} win`} />
        <Stat
          label="On-plan this week"
          value={week ? fmtPct(week.onPlan / week.n) : "–"}
          sub="A-setups"
          tone={week ? (week.onPlan / week.n >= 0.8 ? "good" : "bad") : undefined}
        />
        <Stat label="Didn't chase" value={s.patience.missed + s.patience.cancelled} sub="setups skipped 👏" tone="good" />
      </section>

      <SectionTitle>Your two habits</SectionTitle>
      <div className="grid gap-3 md:grid-cols-2">
        <Versus title="⏳ Waiting for the zone" a={s.inZone} b={s.early} aLabel="Waited" bLabel="Entered early" />
        <Versus
          title="🧘 Holding to the plan"
          a={s.plannedExit}
          b={s.emotionalExit}
          aLabel="Planned exit"
          bLabel="Fear exit"
          footer={s.leftOnTableAvg != null ? `Fear exits left ${fmtR(s.leftOnTableAvg)} on the table, on average.` : undefined}
        />
      </div>

      <SectionTitle>Recent trades</SectionTitle>
      {recent.length ? (
        <>
          <TradeRows trades={recent} tz={tz} />
          {acct.trades.length > recent.length && (
            <Link href="/trades" className="mt-2 inline-block text-sm text-ink-muted hover:text-ink">
              All {acct.trades.length} trades →
            </Link>
          )}
        </>
      ) : (
        <p className="text-sm text-ink-muted">Nothing yet.</p>
      )}

      <div className="mt-8 border-t border-line pt-4">
        <Toggle title="More stats">
          <div className="space-y-6">
            <div>
              <div className="mb-1 flex items-baseline justify-between text-sm">
                <span className="text-ink-muted">Equity curve</span>
                <RText r={o.totalR} />
              </div>
              {s.equity.length >= 2 ? <EquityCurve points={s.equity} /> : <p className="text-sm text-ink-muted">Shows up after 2 closed trades.</p>}
            </div>

            <Versus title="A-setups vs off-plan" a={s.onPlan} b={s.offPlan} aLabel="A-setup" bLabel="Off-plan" />
            <Versus title="Partial profits" a={s.withPartial} b={s.noPartial} aLabel="Took a partial" bLabel="No partial" />

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Avg per trade" value={<RText r={o.n ? o.totalR / o.n : null} />} />
              <Stat label="Profit captured" value={s.captureRatio == null ? "–" : fmtPct(s.captureRatio)} sub="of the best move" />
              <Stat label="Stop moved early" value={s.premature} tone={s.premature ? "warn" : undefined} sub="before structure broke" />
              <Stat label="Stop moved away" value={s.movedAway} tone={s.movedAway ? "bad" : "good"} sub="should be 0" />
            </div>

            <Table title="How trades end" rows={Object.entries(s.byExit).map(([k, b]) => [EXIT_LABEL[k] ?? k, b])} />
            <Table title="By fib level" rows={Object.entries(s.byFib).map(([k, b]) => [k === "none" ? "No fib" : `${k}%`, b])} />
            <Table title="By trend timeframe" rows={Object.entries(s.byTrendTf).map(([k, b]) => [k, b])} />
            <Table title="By impulse" rows={Object.entries(s.byImpulse).map(([k, b]) => [k[0].toUpperCase() + k.slice(1), b])} />
            {s.trailedOrBeOut > 0 && (
              <p className="text-sm text-ink-soft">
                Trailed out, then price hit TP anyway: <b>{s.trailedOutThenTp}/{s.trailedOrBeOut}</b>
              </p>
            )}
          </div>
        </Toggle>
      </div>
    </div>
  );
}

function Table({ title, rows }: { title: string; rows: [string, { n: number; wins: number; totalR: number }][] }) {
  if (!rows.length) return null;
  return (
    <div>
      <div className="mb-1 text-sm text-ink-muted">{title}</div>
      <table className="w-full text-sm">
        <tbody>
          {rows.map(([k, b]) => (
            <tr key={k} className="border-t border-line">
              <td className="py-1.5">{k}</td>
              <td className="text-right tabular-nums text-ink-muted">{b.n}×</td>
              <td className="w-20 text-right tabular-nums text-ink-muted">{fmtPct(b.wins / b.n)}</td>
              <td className="w-20 text-right"><RText r={b.totalR / b.n} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
