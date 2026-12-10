import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTrade, getTz } from "@/lib/queries";
import { checklist, currentStop, filledFraction, fmtPct, fmtPrice, fmtR, fmtUsd, mfeR, pips, plannedRR, rAt } from "@/lib/calc";
import { addExit, addNote, addStopEvent, deleteNote, deleteRow, deleteTrade, saveReview, setStatus } from "@/lib/actions";
import { Callout, PlanChip, Prop, RText, StatusChip, Toggle } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export default function Page(props: PageProps<"/trades/[id]">) {
  return (
    <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
      <Detail params={props.params} />
    </Suspense>
  );
}

const STOP_LABEL = { be: "Break-even", trail: "Trailed", away: "Moved away ⚠️", other: "Moved" } as const;
const EXIT_LABEL = { partial: "Partial", tp: "TP hit", sl: "Stopped out", trail: "Trailed out", be: "Break-even", manual: "Closed by hand" } as const;
const FEEL = ["", "😌 Calm", "🙂 OK", "😐 Unsure", "😬 Anxious", "🔥 FOMO"];

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const [t, tz] = await Promise.all([getTrade(Number(id)), getTz()]);
  if (!t) notFound();

  const time = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz });
  const stop = currentStop(t, t.stops);
  const lockedR = rAt(t, stop);
  const remaining = Math.max(0, 1 - filledFraction(t.exits));
  const live = t.status === "open";
  const rr = plannedRR(t);
  const mfe = mfeR(t);
  const buy = t.direction === "buy";
  const items = checklist(t);
  const slPips = pips(t.pair, Math.abs(t.entry_price - t.sl_initial));
  const reviewDone = t.mfe_price != null && !!t.lesson;

  type Row = { at: string; key: string; table: string; id: number; icon: string; text: React.ReactNode; r: number };
  const stopRows: Row[] = t.stops.map((s) => ({
    at: s.at,
    key: `s${s.id}`,
    table: "stop_events",
    id: s.id,
    icon: "🛡️",
    text: (
      <>
        {STOP_LABEL[s.kind]} → {fmtPrice(t.pair, s.price)}
        {!s.structure_based && s.kind !== "away" && <span className="chip ml-1.5 bg-warn/15 text-warn">early</span>}
        {s.note && <span className="text-ink-muted"> · {s.note}</span>}
      </>
    ),
    r: rAt(t, s.price),
  }));
  const exitRows: Row[] = t.exits.map((e) => ({
    at: e.at,
    key: `e${e.id}`,
    table: "exits",
    id: e.id,
    icon: "🏁",
    text: (
      <>
        {EXIT_LABEL[e.kind]} {fmtPct(e.fraction)} @ {fmtPrice(t.pair, e.price)}
        {e.reason === "emotional" && <span className="chip ml-1.5 bg-warn/15 text-warn">fear</span>}
        {e.note && <span className="text-ink-muted"> · {e.note}</span>}
      </>
    ),
    r: rAt(t, e.price),
  }));
  const timeline = [...stopRows, ...exitRows].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div>
      <Link href="/trades" className="text-sm text-ink-muted hover:text-ink">← Trades</Link>

      <header className="mb-4 mt-4">
        <div className="text-4xl" aria-hidden>{buy ? "📈" : "📉"}</div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">
          {t.pair} <span className={buy ? "text-good" : "text-bad"}>{buy ? "Buy" : "Sell"}</span>
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <StatusChip status={t.status} />
          <PlanChip onPlan={t.onPlan} zone={t.zone} />
        </div>
      </header>

      {/* Properties */}
      <section className="border-b border-line pb-3">
        {t.status === "closed" && (
          <Prop label="Result">
            <span className="text-base font-semibold"><RText r={t.r} /></span>
            {t.usd != null && <span className="ml-2 text-ink-muted">{fmtUsd(t.usd)}</span>}
          </Prop>
        )}
        <Prop label="Entry"><span className="tabular-nums">{fmtPrice(t.pair, t.entry_price)}</span> <span className="text-ink-muted">· {time(t.opened_at ?? t.created_at)}</span></Prop>
        <Prop label="Stop loss">
          <span className="tabular-nums">{fmtPrice(t.pair, t.sl_initial)}</span>
          <span className="text-ink-muted"> · {slPips.toFixed(0)} pips{t.risk_usd != null && ` · ${fmtUsd(t.risk_usd)}`}{t.risk_pct != null && ` (${t.risk_pct}%)`}</span>
        </Prop>
        {t.tp_price != null && (
          <Prop label="Take profit"><span className="tabular-nums">{fmtPrice(t.pair, t.tp_price)}</span> {rr != null && <span className="text-ink-muted">· {fmtR(rr, 1)}</span>}</Prop>
        )}
        {t.stops.length > 0 && (
          <Prop label="Stop now"><span className="tabular-nums">{fmtPrice(t.pair, stop)}</span> <span className="text-ink-muted">· locks</span> <RText r={lockedR} /></Prop>
        )}
        {t.zone_low != null && (
          <Prop label="Zone">
            <span className="tabular-nums">{fmtPrice(t.pair, t.zone_low)} – {fmtPrice(t.pair, t.zone_high)}</span>
            {t.fib_level && t.fib_level !== "none" && <span className="text-ink-muted"> · {t.fib_level}%</span>}
          </Prop>
        )}
        <Prop label="Setup">
          <span className="text-ink-soft">
            {t.trend_tf ?? "?"} trend · {t.impulse_type === "continuation" ? "with trend" : t.impulse_type ?? "no impulse"} · {t.order_type === "market" ? "manual" : "limit"}
            {t.lots ? ` · ${t.lots} lots` : ""}
          </span>
        </Prop>
        {t.emotion_before != null && <Prop label="Feeling">{FEEL[t.emotion_before]}{t.emotion_tags && <span className="text-ink-muted"> · {t.emotion_tags.split(",").join(", ")}</span>}</Prop>}
        {(t.chart_before || t.chart_after) && (
          <Prop label="Charts">
            {t.chart_before && <a className="underline" href={t.chart_before} target="_blank" rel="noreferrer">Before ↗</a>}
            {t.chart_before && t.chart_after && " · "}
            {t.chart_after && <a className="underline" href={t.chart_after} target="_blank" rel="noreferrer">After ↗</a>}
          </Prop>
        )}
        <div className="pt-1">
          <Toggle title={`Checklist ${items.filter((i) => i.ok).length}/${items.length}`}>
            <ul className="space-y-1 text-sm">
              {items.map((i) => (
                <li key={i.key} className={i.ok ? "text-ink-soft" : "text-bad"}>{i.ok ? "☑" : "☐"} {i.label}</li>
              ))}
            </ul>
            {t.rule_break_reason && <p className="mt-2 text-sm text-warn">Why anyway: {t.rule_break_reason}</p>}
          </Toggle>
        </div>
      </section>

      {/* Waiting limit order */}
      {t.status === "planned" && (
        <div className="mt-6">
          <Callout icon="⏳" tone="info">
            <div className="mb-2 font-medium">Waiting for your limit. What happened?</div>
            <div className="flex flex-wrap gap-2">
              <StatusButton id={t.id} status="open" className="btn-primary">Filled</StatusButton>
              <StatusButton id={t.id} status="missed" className="btn-ghost bg-card">Never reached 👏</StatusButton>
              <StatusButton id={t.id} status="cancelled" className="btn-ghost bg-card">Cancelled</StatusButton>
            </div>
          </Callout>
        </div>
      )}

      {/* Live trade actions */}
      {live && (
        <section className="mt-6 grid gap-3 md:grid-cols-2">
          <details className="rounded-lg border border-line p-3" open={!t.stops.length}>
            <summary className="flex items-center gap-1.5 text-sm font-medium"><span className="caret text-xs text-ink-muted">▶</span> 🛡️ Move stop</summary>
            <form action={addStopEvent} className="mt-3 space-y-2">
              <input type="hidden" name="trade_id" value={t.id} />
              <div className="grid grid-cols-2 gap-2">
                <select name="kind" className="input" defaultValue={t.stops.some((s) => s.kind === "be") ? "trail" : "be"} aria-label="Kind">
                  <option value="be">Break-even</option>
                  <option value="trail">Trail</option>
                  <option value="away">Moved away</option>
                  <option value="other">Other</option>
                </select>
                <input name="price" required inputMode="decimal" placeholder="New stop" className="input" />
              </div>
              <input name="note" placeholder={buy ? "behind higher low" : "behind lower high"} className="input" />
              <label className="flex items-center gap-2 text-sm text-ink-soft">
                <input type="checkbox" name="structure_based" defaultChecked className="accent-accent" /> Structure broke first
              </label>
              <SubmitButton className="btn-ghost w-full">Move stop</SubmitButton>
            </form>
          </details>
          {remaining > 0 && (
            <details className="rounded-lg border border-line p-3">
              <summary className="flex items-center gap-1.5 text-sm font-medium"><span className="caret text-xs text-ink-muted">▶</span> 🏁 Close / partial</summary>
              <form action={addExit} className="mt-3 space-y-2">
                <input type="hidden" name="trade_id" value={t.id} />
                <div className="grid grid-cols-2 gap-2">
                  <select name="kind" className="input" defaultValue="trail" aria-label="How">
                    <option value="tp">TP hit</option>
                    <option value="trail">Trailed out</option>
                    <option value="be">Break-even</option>
                    <option value="sl">Stopped out</option>
                    <option value="manual">Closed by hand</option>
                    <option value="partial">Partial</option>
                  </select>
                  <input name="price" required inputMode="decimal" placeholder="Exit price" className="input" />
                  <label className="flex items-center gap-1.5 text-xs text-ink-muted">
                    Partial %
                    <input name="percent" inputMode="decimal" className="input" defaultValue={50} />
                  </label>
                  <select name="reason" className="input" defaultValue="planned" aria-label="Why">
                    <option value="planned">Planned</option>
                    <option value="emotional">Fear / impatience</option>
                  </select>
                </div>
                <input name="note" placeholder="Why did you exit?" className="input" />
                <input name="at" type="datetime-local" className="input" aria-label="Exit time (empty = now)" />
                <SubmitButton className="btn-ghost w-full">Save exit</SubmitButton>
              </form>
            </details>
          )}
        </section>
      )}

      {/* Timeline: stop moves + exits */}
      {(t.stops.length > 0 || t.exits.length > 0) && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold">Timeline</h2>
          <ul className="space-y-1.5 text-sm">
            {timeline
              .map((row) => (
                <li key={row.key} className="group flex items-start gap-2">
                  <span aria-hidden>{row.icon}</span>
                  <span className="min-w-0 flex-1">{row.text} <span className="text-xs text-ink-muted">{time(row.at)}</span></span>
                  <RText r={row.r} />
                  <DeleteRow tradeId={t.id} table={row.table} rowId={row.id} />
                </li>
              ))}
          </ul>
          {t.partial_plan && <p className="mt-2 text-xs text-ink-muted">Partial plan: {t.partial_plan}</p>}
        </section>
      )}

      {/* Thinking */}
      <section className="mt-8">
        <h2 className="mb-2 text-lg font-semibold">Thoughts</h2>
        {t.thesis ? (
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{t.thesis}</p>
        ) : (
          <p className="text-sm text-ink-muted">No plan written.</p>
        )}
        {t.notes.length > 0 && (
          <ul className="mt-4 space-y-3 border-l-2 border-line pl-4">
            {t.notes.map((n) => (
              <li key={n.id} className="group">
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  {time(n.at)}
                  <form action={deleteNote}>
                    <input type="hidden" name="trade_id" value={t.id} />
                    <input type="hidden" name="note_id" value={n.id} />
                    <button className="opacity-60 hover:text-bad hover:opacity-100" aria-label="Delete note">✕</button>
                  </form>
                </div>
                <p className="whitespace-pre-wrap text-[15px]">{n.text}</p>
              </li>
            ))}
          </ul>
        )}
        <form action={addNote} className="mt-3 flex items-end gap-2">
          <input type="hidden" name="trade_id" value={t.id} />
          <textarea name="text" required rows={1} className="input flex-1 resize-none field-sizing-content" placeholder="Add a note… what do you see or feel?" />
          <SubmitButton className="btn-ghost">Add</SubmitButton>
        </form>
      </section>

      {/* Review */}
      {(t.status === "closed" || t.status === "open") && (
        <section className="mt-8">
          {t.lesson && (
            <div className="mb-3">
              <Callout icon="💡">{t.lesson}</Callout>
            </div>
          )}
          <details className="rounded-lg border border-line p-3" open={t.status === "closed" && !reviewDone}>
            <summary className="flex items-center gap-1.5 text-sm font-medium">
              <span className="caret text-xs text-ink-muted">▶</span> 🔍 Review {reviewDone && <span className="text-good">✓</span>}
            </summary>
            <form action={saveReview} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={t.id} />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label" htmlFor="mfe_price">Best price reached</label>
                  <input id="mfe_price" name="mfe_price" inputMode="decimal" className="input" defaultValue={t.mfe_price ?? ""} />
                </div>
                <div>
                  <label className="label" htmlFor="price_hit_tp_after">Hit TP after you left?</label>
                  <select id="price_hit_tp_after" name="price_hit_tp_after" className="input" defaultValue={t.price_hit_tp_after == null ? "" : String(t.price_hit_tp_after)}>
                    <option value="">Not sure</option>
                    <option value="1">Yes</option>
                    <option value="0">No</option>
                  </select>
                </div>
              </div>
              {mfe != null && <p className="text-xs text-ink-muted">It offered {fmtR(mfe)}. You kept {fmtR(t.r)}.</p>}
              <div>
                <label className="label" htmlFor="lesson">Lesson (one line)</label>
                <textarea id="lesson" name="lesson" rows={2} className="input" defaultValue={t.lesson ?? ""} />
              </div>
              <div>
                <label className="label" htmlFor="chart_after">Chart after (link)</label>
                <input id="chart_after" name="chart_after" type="url" className="input" defaultValue={t.chart_after ?? ""} />
              </div>
              <SubmitButton className="btn-primary w-full">Save review</SubmitButton>
            </form>
          </details>
        </section>
      )}

      <form action={deleteTrade} className="mt-10 border-t border-line pt-4">
        <input type="hidden" name="id" value={t.id} />
        <button className="btn-danger">🗑 Delete trade</button>
      </form>
    </div>
  );
}

function StatusButton({ id, status, className, children }: { id: number; status: string; className: string; children: React.ReactNode }) {
  return (
    <form action={setStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton className={className}>{children}</SubmitButton>
    </form>
  );
}

function DeleteRow({ tradeId, table, rowId }: { tradeId: number; table: string; rowId: number }) {
  return (
    <form action={deleteRow}>
      <input type="hidden" name="trade_id" value={tradeId} />
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="row_id" value={rowId} />
      <button className="text-xs text-ink-muted opacity-60 hover:text-bad hover:opacity-100" aria-label="Delete">✕</button>
    </form>
  );
}
