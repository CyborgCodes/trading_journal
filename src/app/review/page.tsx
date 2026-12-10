import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { q } from "@/lib/db";
import { getAccount, getTz, weekStart } from "@/lib/queries";
import { fmtPct, fmtR, fmtUsd, hasEmotionalExit } from "@/lib/calc";
import { saveWeeklyReview } from "@/lib/actions";
import { Callout, PageHeader, RText, SectionTitle, Stat, Toggle } from "@/components/ui";
import { TradeRows } from "@/components/TradeRows";
import { SubmitButton } from "@/components/SubmitButton";

export default function Page(props: PageProps<"/review">) {
  return (
    <div>
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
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
  "Did I wait for my zone every time?",
  "Did I exit any trade out of fear? What happened next?",
  "Which trade am I proudest of, win or lose?",
  "One rule to focus on next week:",
];

async function Review({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const [{ trades }, tz, sp] = await Promise.all([getAccount(), getTz(), searchParams]);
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
      <PageHeader
        icon="🗓️"
        title="Weekly review"
        sub={`${fmtDay(week)} – ${fmtDay(shift(week, 6))}${week === thisWeek ? " · this week" : ""}`}
        right={
          <div className="flex gap-1">
            <Link href={`/review?w=${shift(week, -7)}`} className="btn-ghost" aria-label="Previous week">←</Link>
            <Link href={`/review?w=${shift(week, 7)}`} className={`btn-ghost ${week >= thisWeek ? "pointer-events-none opacity-30" : ""}`} aria-label="Next week">→</Link>
          </div>
        }
      />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Result" value={<RText r={closed.length ? totalR : null} />} sub={`${fmtUsd(totalUsd)} · ${inWeek.length} ${inWeek.length === 1 ? "trade" : "trades"}`} />
        <Stat
          label="On-plan"
          value={inWeek.length ? fmtPct(onPlan / inWeek.length) : "–"}
          sub={`${onPlan} of ${inWeek.length}`}
          tone={inWeek.length ? (onPlan / inWeek.length >= 0.8 ? "good" : "bad") : undefined}
        />
        <Stat label="Early entries" value={early} sub={`${missed} not chased`} tone={early ? "bad" : "good"} />
        <Stat label="Fear exits" value={emotional} tone={emotional ? "warn" : "good"} sub={maxRisk != null ? `max risk ${maxRisk.toFixed(1)}%` : undefined} />
      </section>

      {tags.size > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-ink-muted">Felt:</span>
          {[...tags.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => (
            <span key={k} className="chip bg-paper-2 text-ink-soft">{k} {n > 1 && `×${n}`}</span>
          ))}
        </div>
      )}

      {needsReview.length > 0 && (
        <div className="mt-6">
          <Callout icon="📝" tone="warn">
            Finish {needsReview.length === 1 ? "this review" : `these ${needsReview.length} reviews`}:{" "}
            {needsReview.map((t, i) => (
              <span key={t.id}>{i > 0 && ", "}<Link className="underline" href={`/trades/${t.id}`}>{t.pair} {fmtR(t.r)}</Link></span>
            ))}
          </Callout>
        </div>
      )}

      <SectionTitle>Trades</SectionTitle>
      {inWeek.length ? <TradeRows trades={inWeek} tz={tz} /> : <p className="text-sm text-ink-muted">No trades this week.</p>}
      {inWeek.some((t) => t.lesson) && (
        <div className="mt-4 space-y-2">
          {inWeek.filter((t) => t.lesson).map((t) => (
            <Callout key={t.id} icon="💡"><span className="text-ink-muted">{t.pair}:</span> {t.lesson}</Callout>
          ))}
        </div>
      )}

      <SectionTitle>Reflection</SectionTitle>
      <form action={saveWeeklyReview} className="space-y-3">
        <input type="hidden" name="week" value={week} />
        <Toggle title="Questions to think about">
          <ul className="list-disc space-y-1 pl-4 text-sm text-ink-soft">
            {PROMPTS.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </Toggle>
        <textarea name="text" rows={8} className="input text-[15px] leading-relaxed" defaultValue={saved?.text ?? ""} placeholder="Write freely. Only you read this." />
        {sp.saved && <p className="text-sm text-good">✓ Saved</p>}
        <SubmitButton className="btn-primary">Save reflection</SubmitButton>
      </form>
    </>
  );
}
