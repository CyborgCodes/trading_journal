import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getAccount, getStats, getTz, todayGuard } from "@/lib/queries";
import { fmtPct, fmtR, fmtUsd } from "@/lib/calc";
import { Compare, EquityCurve, GuardBanner, RText, Stat } from "@/components/ui";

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
  sl: "Full stop",
  manual: "Manual close",
  partial: "Partial only",
};

async function Dashboard() {
  await connection();
  const [s, guard, acct, tz] = await Promise.all([getStats(), todayGuard(), getAccount(), getTz()]);
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: tz });
  const o = s.overall;
  const lastWeek = s.weeks[0]?.[1];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">{today}</h1>
        <p className="hand text-ink-soft">Wait for the zone. Let the trade work.</p>
      </div>

      <GuardBanner guard={guard} />

      {o.n === 0 && (
        <div className="card text-sm text-ink-soft">
          <p className="font-medium text-ink">Welcome. Log your first setup before you place the order.</p>
          <p className="mt-1">
            Set your risk rules first in <Link href="/settings" className="underline">Rules</Link>, then hit{" "}
            <Link href="/trades/new" className="underline">+ New setup</Link>. The checklist follows the 8 steps:
            trend → impulse → corrective pullback → zone (S/R + fib) → SL → TP → entry in the zone → manage.
          </p>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Expectancy" value={<RText r={o.n ? o.totalR / o.n : null} />} hint={`${o.n} closed trades`} />
        <Stat
          label="Account"
          value={fmtUsd(acct.balance)}
          hint={
            <>
              <RText r={o.totalR} /> · {`${acct.pnl >= 0 ? "+" : ""}${fmtUsd(acct.pnl)}`} from {fmtUsd(acct.start)} · win{" "}
              {o.n ? fmtPct(o.wins / o.n) : "–"}
              {acct.untracked > 0 && ` · ${acct.untracked} trade(s) without lot size not counted`}
            </>
          }
          tone={acct.pnl > 0 ? "good" : acct.pnl < 0 ? "bad" : undefined}
        />
        <Stat
          label="Discipline this week"
          value={lastWeek ? fmtPct(lastWeek.onPlan / lastWeek.n) : "–"}
          hint="trades that followed every checklist step"
          tone={lastWeek ? (lastWeek.onPlan / lastWeek.n >= 0.8 ? "good" : "bad") : undefined}
        />
        <Stat
          label="Patience"
          value={s.patience.missed + s.patience.cancelled}
          hint="setups you didn't chase (missed / cancelled). That's a win."
          tone="good"
        />
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <Compare
          title="Your #1 leak: entering before the zone"
          a={s.inZone}
          b={s.early}
          aLabel="Waited for the zone"
          bLabel="FOMO early entry"
          note="Early = bought above / sold below your planned zone. If the bottom row is worse, the data is telling you to wait."
        />
        <Compare
          title="Your #2 leak: exiting out of fear"
          a={s.plannedExit}
          b={s.emotionalExit}
          aLabel="Planned exits (TP / trail / structure)"
          bLabel="Emotional exits (fear / impatience)"
          note={
            s.leftOnTableAvg != null
              ? `On emotional exits, the market went on to offer ${fmtR(s.leftOnTableAvg)} more than you kept, on average.`
              : "Add the best price reached in each review to see what early exits leave on the table."
          }
        />
      </section>

      <section>
        <Compare
          title="Following the plan"
          a={s.onPlan}
          b={s.offPlan}
          aLabel="A-setups (every checklist step)"
          bLabel="Off-plan trades"
        />
      </section>

      <section className="card">
        <div className="mb-2 flex items-baseline justify-between">
          <div className="label">Equity curve (R)</div>
          <RText r={o.totalR} />
        </div>
        <EquityCurve points={s.equity} />
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <div className="card md:col-span-2">
          <div className="label">Trade management: how trades end</div>
          {Object.keys(s.byExit).length === 0 && <p className="text-sm text-ink-muted">No closed trades yet.</p>}
          <table className="w-full text-sm">
            <tbody>
              {Object.entries(s.byExit).map(([k, b]) => (
                <tr key={k} className="border-b border-line/70 last:border-0">
                  <td className="py-1.5">{EXIT_LABEL[k] ?? k}</td>
                  <td className="text-right tabular-nums text-ink-soft">{b.n}</td>
                  <td className="text-right tabular-nums text-ink-soft">{fmtPct(b.n / o.n)}</td>
                  <td className="w-24 text-right">
                    <RText r={b.totalR / b.n} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-3">
          <Stat
            label="Capture ratio"
            value={s.captureRatio == null ? "–" : fmtPct(s.captureRatio)}
            hint="realized R ÷ best R the trade offered (needs MFE in review)"
          />
          <Stat
            label="Trailed out, then TP hit"
            value={`${s.trailedOutThenTp}/${s.trailedOrBeOut}`}
            hint="high = trailing / BE too tight"
            tone={s.trailedOrBeOut && s.trailedOutThenTp / s.trailedOrBeOut > 0.4 ? "warn" : undefined}
          />
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <Stat
          label="Off-structure stop moves"
          value={s.premature}
          hint="BE/trail moved without a structure break"
          tone={s.premature ? "warn" : undefined}
        />
        <Stat label="Stops moved further away" value={s.movedAway} hint="should always be 0" tone={s.movedAway ? "bad" : "good"} />
        <Compare
          title="Partial profits"
          a={s.withPartial}
          b={s.noPartial}
          aLabel="Took a partial"
          bLabel="No partial"
        />
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <div className="card">
          <div className="label">Results by fib entry level</div>
          {Object.entries(s.byFib).map(([k, b]) => (
            <div key={k} className="flex justify-between py-1 text-sm">
              <span>{k === "none" ? "No fib" : `${k}%`}</span>
              <span className="flex gap-4 tabular-nums text-ink-soft">
                {b.n} trades · <RText r={b.totalR / b.n} /> avg
              </span>
            </div>
          ))}
          {!Object.keys(s.byFib).length && <p className="text-sm text-ink-muted">No data yet.</p>}
        </div>
        <div className="card">
          <div className="label">Results by trend timeframe & impulse type</div>
          {[...Object.entries(s.byTrendTf).map(([k, b]) => [`Trend ${k}`, b] as const), ...Object.entries(s.byImpulse).map(([k, b]) => [k === "not set" ? "Impulse not set" : `${k[0].toUpperCase()}${k.slice(1)} impulse`, b] as const)].map(([k, b]) => (
            <div key={k} className="flex justify-between py-1 text-sm">
              <span>{k}</span>
              <span className="flex gap-4 tabular-nums text-ink-soft">
                {b.n} trades · <RText r={b.totalR / b.n} /> avg
              </span>
            </div>
          ))}
          {!Object.keys(s.byTrendTf).length && <p className="text-sm text-ink-muted">No data yet.</p>}
        </div>
        <div className="card">
          <div className="label">Weekly discipline</div>
          {s.weeks.slice(0, 8).map(([wk, w]) => (
            <div key={wk} className="flex justify-between py-1 text-sm">
              <span className="text-ink-soft">Week of {wk}</span>
              <span className="flex gap-4 tabular-nums">
                <span>{fmtPct(w.onPlan / w.n)} on-plan</span>
                <RText r={w.r} />
              </span>
            </div>
          ))}
          {!s.weeks.length && <p className="text-sm text-ink-muted">No trades yet.</p>}
        </div>
      </section>
    </div>
  );
}
