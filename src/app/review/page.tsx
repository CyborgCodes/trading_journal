import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { q } from "@/lib/db";
import { getAccount, getTz, weekStart } from "@/lib/queries";
import { fmtPct, fmtR, fmtUsd, exitType, hasEmotionalExit } from "@/lib/calc";
import { saveWeeklyReview } from "@/lib/actions";
import { PlanChip, RText, Stat } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export default function Page(props: PageProps<"/review">) {
  return (
    <div className="space-y-4">
      <Suspense fallback={<p className="text-white/40">Loading…</p>}>
        <Review searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const shift = (week: string, days: number) => {
  const d = new Date(week + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const PROMPTS = [
  "Did I wait for my zone every time? Which entry was the hardest to wait for, and why?",
  "Did I exit any trade out of fear? What did price do afterwards?",
  "Which trade am I most proud of, win or lose, because I followed my plan?",
  "One rule I'll focus on next week:",
];

async function Review({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const [{ trades, settings }, tz, sp] = await Promise.all([getAccount(), getTz(), searchParams]);
  const thisWeek = weekStart(new Date().toISOString(), tz);
  const wParam = typeof sp.w === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.w) ? sp.w : thisWeek;
  const week = weekStart(wParam + "T12:00:00Z", "UTC");

  const inWeek = trades.filter((t) => t.opened_at && weekStart(t.opened_at, tz) === week);
  const closed = inWeek.filter((t) => t.status === "closed");
  const totalR = closed.reduce((s, t) => s + t.r, 0);
  const totalUsd = closed.reduce((s, t) => s + (t.usd ?? 0), 0);
  const onPlan = inWeek.filter((t) => t.onPlan).length;
  const early = inWeek.filter((t) => t.zone === "early").length;
  const emotional = closed.filter((t) => hasEmotionalExit(t.exits)).length;
  const risks = inWeek.map((t) => t.risk_pct).filter((x): x is number => x != null);
  const maxRisk = risks.length ? Math.max(...risks) : null;
  const tags = new Map<string, number>();
  for (const t of inWeek) for (const tag of (t.emotion_tags ?? "").split(",").filter(Boolean)) tags.set(tag, (tags.get(tag) ?? 0) + 1);
  const needsReview = closed.filter((t) => t.mfe_price == null || !t.lesson);
  const missed = trades.filter((t) => (t.status === "missed" || t.status === "cancelled") && weekStart(t.created_at, tz) === week).length;

  const [saved] = await q<{ text: string }>("SELECT text FROM weekly_reviews WHERE week = $1", [week]);
  const fmtDay = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Link href={`/review?w=${shift(week, -7)}`} className="btn-ghost" aria-label="Previous week">←</Link>
        <h1 className="text-center text-lg font-semibold">
          Week of {fmtDay(week)} – {fmtDay(shift(week, 6))}
          {week === thisWeek && <span className="block text-xs font-normal text-white/50">this week</span>}
        </h1>
        <Link href={`/review?w=${shift(week, 7)}`} className={`btn-ghost ${week >= thisWeek ? "pointer-events-none opacity-30" : ""}`} aria-label="Next week">→</Link>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Result" value={<RText r={closed.length ? totalR : null} />} hint={`${fmtUsd(totalUsd)} · ${closed.length} closed / ${inWeek.length} taken`} />
        <Stat
          label="On-plan"
          value={inWeek.length ? fmtPct(onPlan / inWeek.length) : "–"}
          hint={`${onPlan} of ${inWeek.length} A-setups`}
          tone={inWeek.length ? (onPlan / inWeek.length >= 0.8 ? "good" : "bad") : undefined}
        />
        <Stat label="FOMO entries" value={early} hint={`${missed} setups you didn't chase`} tone={early ? "bad" : "good"} />
        <Stat label="Fear exits" value={emotional} hint="exits tagged emotional" tone={emotional ? "warn" : "good"} />
        <Stat
          label="Biggest risk"
          value={maxRisk != null ? `${maxRisk.toFixed(1)}%` : "–"}
          hint={`your rule: ${settings.risk_pct}% per trade`}
          tone={maxRisk != null ? (maxRisk > settings.risk_pct + 0.05 ? "bad" : "good") : undefined}
        />
        <div className="card col-span-1 md:col-span-3">
          <div className="label">Feelings logged</div>
          <div className="flex flex-wrap gap-2">
            {[...tags.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => (
              <span key={k} className="chip bg-white/10">{k} × {n}</span>
            ))}
            {!tags.size && <span className="text-sm text-white/40">None tagged this week.</span>}
          </div>
        </div>
      </section>

      {needsReview.length > 0 && (
        <section className="card border-amber-500/30">
          <div className="label text-amber-300">Finish these reviews (best price + lesson)</div>
          <ul className="space-y-1 text-sm">
            {needsReview.map((t) => (
              <li key={t.id}><Link className="underline" href={`/trades/${t.id}`}>{t.pair} {t.direction} · {fmtR(t.r)}</Link></li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <div className="label">Trades & lessons</div>
        {!inWeek.length && <p className="text-sm text-white/40">No trades this week.</p>}
        <ul className="divide-y divide-white/5">
          {inWeek.map((t) => (
            <li key={t.id} className="py-2">
              <Link href={`/trades/${t.id}`} className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{t.pair}</span>
                <span className={`text-xs ${t.direction === "buy" ? "text-emerald-300" : "text-rose-300"}`}>{t.direction}</span>
                <PlanChip onPlan={t.onPlan} zone={t.zone} />
                {hasEmotionalExit(t.exits) && <span className="chip bg-amber-500/15 text-amber-300">fear exit</span>}
                <span className="ml-auto text-sm">
                  {t.status === "closed" ? <><RText r={t.r} /> <span className="text-white/40">{fmtUsd(t.usd)}</span></> : <span className="text-white/40">{t.status}</span>}
                </span>
              </Link>
              {t.lesson && <p className="mt-1 text-sm text-white/70">💡 {t.lesson}</p>}
              {t.status === "closed" && !t.lesson && exitType(t.exits) && <p className="mt-1 text-xs text-white/30">No lesson written yet.</p>}
            </li>
          ))}
        </ul>
      </section>

      <form action={saveWeeklyReview} className="card space-y-3">
        <input type="hidden" name="week" value={week} />
        <div className="label">Weekly reflection</div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-white/60">
          {PROMPTS.map((p) => <li key={p}>{p}</li>)}
        </ul>
        <textarea name="text" rows={8} className="input" defaultValue={saved?.text ?? ""} placeholder="Write freely. Only you read this." />
        {sp.saved && <p className="text-sm text-emerald-300">✓ Saved</p>}
        <SubmitButton className="btn-primary w-full">Save reflection</SubmitButton>
      </form>
    </>
  );
}
