import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTrade, getTz } from "@/lib/queries";
import {
  checklist,
  currentStop,
  filledFraction,
  fmtPct,
  fmtR,
  mfeR,
  pips,
  plannedRR,
  rAt,
  fmtUsd,
  fmtPrice,
} from "@/lib/calc";
import { addExit, addNote, addStopEvent, deleteNote, deleteRow, deleteTrade, saveReview, setStatus } from "@/lib/actions";
import { PlanChip, RText, StatusChip } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export default function Page(props: PageProps<"/trades/[id]">) {
  return (
    <Suspense fallback={<p className="text-white/40">Loading…</p>}>
      <Detail params={props.params} />
    </Suspense>
  );
}

const STOP_LABEL = { be: "Break-even", trail: "Trail", away: "Moved AWAY ⚠", other: "Other" } as const;
const EXIT_LABEL = { partial: "Partial", tp: "TP hit", sl: "Stopped (initial SL)", trail: "Trailed stop hit", be: "Break-even stop hit", manual: "Manual close" } as const;
const fmtTime = (iso: string, tz: string) =>
  new Date(iso).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: tz });

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const [t, tz] = await Promise.all([getTrade(Number(id)), getTz()]);
  if (!t) notFound();

  const stop = currentStop(t, t.stops);
  const lockedR = rAt(t, stop);
  const remaining = Math.max(0, 1 - filledFraction(t.exits));
  const live = t.status === "open";
  const rr = plannedRR(t);
  const mfe = mfeR(t);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/trades" className="text-sm text-white/50 hover:text-white">← Trades</Link>
        <h1 className="text-2xl font-semibold">
          {t.pair}{" "}
          <span className={t.direction === "buy" ? "text-emerald-400" : "text-rose-400"}>{t.direction.toUpperCase()}</span>
        </h1>
        <StatusChip status={t.status} />
        <PlanChip onPlan={t.onPlan} zone={t.zone} />
        {t.status === "closed" && (
          <span className="ml-auto text-right text-2xl font-semibold">
            <RText r={t.r} />
            {t.usd != null && (
              <span className={`block text-sm font-normal ${t.usd >= 0 ? "text-emerald-400/80" : "text-rose-400/80"}`}>{fmtUsd(t.usd)}</span>
            )}
          </span>
        )}
      </div>

      {/* Levels */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Level label="Entry" v={fmtPrice(t.pair, t.entry_price)} />
        <Level label="Initial SL" v={fmtPrice(t.pair, t.sl_initial)} sub={`${pips(t.pair, Math.abs(t.entry_price - t.sl_initial)).toFixed(1)} pips · ${t.risk_usd != null ? `${fmtUsd(t.risk_usd)} · ` : ""}${t.risk_pct ?? "?"}%${t.lots ? ` · ${t.lots} lots` : ""}`} />
        <Level label="TP" v={t.tp_price == null ? null : fmtPrice(t.pair, t.tp_price)} sub={rr != null ? `planned ${fmtR(rr, 1)}` : undefined} />
        <Level label="Zone" v={t.zone_low != null ? `${fmtPrice(t.pair, t.zone_low)} – ${fmtPrice(t.pair, t.zone_high)}` : null} sub={t.fib_level && t.fib_level !== "none" ? `fib ${t.fib_level}%` : undefined} />
        <Level
          label="Current stop"
          v={fmtPrice(t.pair, stop)}
          sub={<span className={lockedR >= 0 ? "text-emerald-400" : "text-rose-400"}>locks {fmtR(lockedR)}</span>}
        />
      </section>

      {/* Planned trade: did it fill? */}
      {t.status === "planned" && (
        <section className="card flex flex-wrap items-center gap-3 border-sky-500/30">
          <span className="text-sm">Limit order waiting. What happened?</span>
          <StatusButton id={t.id} status="open" className="btn-primary">Filled, trade is live</StatusButton>
          <StatusButton id={t.id} status="missed" className="btn-ghost">Price never reached zone (didn&apos;t chase ✓)</StatusButton>
          <StatusButton id={t.id} status="cancelled" className="btn-ghost">Cancelled, setup invalidated</StatusButton>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          {/* Stop management */}
          <section className="card">
            <div className="label">Step 8 · Stop management</div>
            <ol className="mb-3 space-y-1 text-sm">
              <li className="flex justify-between text-white/50">
                <span>Initial SL @ {fmtPrice(t.pair, t.sl_initial)}</span>
                <span>−1R</span>
              </li>
              {t.stops.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2">
                  <span>
                    <span className={s.kind === "away" ? "text-rose-300" : ""}>{STOP_LABEL[s.kind]}</span> @ {fmtPrice(t.pair, s.price)}
                    {!s.structure_based && s.kind !== "away" && <span className="chip ml-2 bg-amber-500/15 text-amber-300">no structure</span>}
                    {s.note && <span className="text-white/50"> · {s.note}</span>}
                    <span className="ml-2 text-xs text-white/30">{fmtTime(s.at, tz)}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <RText r={rAt(t, s.price)} />
                    <DeleteRow tradeId={t.id} table="stop_events" rowId={s.id} />
                  </span>
                </li>
              ))}
            </ol>
            {live && (
              <form action={addStopEvent} className="grid grid-cols-2 gap-2 border-t border-white/5 pt-3 md:grid-cols-3">
                <input type="hidden" name="trade_id" value={t.id} />
                <select name="kind" className="input" defaultValue={t.stops.some((s) => s.kind === "be") ? "trail" : "be"}>
                  <option value="be">Break-even</option>
                  <option value="trail">Trail</option>
                  <option value="away">Moved away</option>
                  <option value="other">Other</option>
                </select>
                <input name="price" required inputMode="decimal" placeholder="New SL price" className="input" />
                <input name="note" placeholder={t.direction === "sell" ? "behind lower high…" : "behind higher low…"} className="input col-span-2 md:col-span-1" />
                <label className="flex items-center gap-2 text-sm text-white/70 md:col-span-2">
                  <input type="checkbox" name="structure_based" defaultChecked className="accent-emerald-400" />
                  Structure broke first
                </label>
                <SubmitButton className="btn-ghost">Move stop</SubmitButton>
              </form>
            )}
            <p className="mt-2 text-xs text-white/40">
              Rule: BE only after price breaks the next {t.direction === "sell" ? "lower low" : "higher high"}. Then trail behind each new{" "}
              {t.direction === "sell" ? "lower high" : "higher low"}.
            </p>
          </section>

          {/* Exits */}
          <section className="card">
            <div className="label">Exits · {fmtPct(1 - remaining)} closed</div>
            <ul className="mb-3 space-y-1 text-sm">
              {t.exits.map((e) => (
                <li key={e.id} className="flex items-center justify-between">
                  <span>
                    {EXIT_LABEL[e.kind]} · {fmtPct(e.fraction)} @ {fmtPrice(t.pair, e.price)}
                    {e.reason === "emotional" && <span className="chip ml-2 bg-amber-500/15 text-amber-300">emotional</span>}
                    {e.note && <span className="text-white/50"> · {e.note}</span>}
                    <span className="ml-2 text-xs text-white/30">{fmtTime(e.at, tz)}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <RText r={rAt(t, e.price)} />
                    <DeleteRow tradeId={t.id} table="exits" rowId={e.id} />
                  </span>
                </li>
              ))}
              {!t.exits.length && <li className="text-white/40">No exits yet.</li>}
            </ul>
            {live && remaining > 0 && (
              <form action={addExit} className="grid grid-cols-2 gap-2 border-t border-white/5 pt-3 md:grid-cols-3">
                <input type="hidden" name="trade_id" value={t.id} />
                <select name="kind" className="input" defaultValue="trail">
                  <option value="partial">Partial</option>
                  <option value="tp">TP hit</option>
                  <option value="trail">Trailed stop hit</option>
                  <option value="be">BE stop hit</option>
                  <option value="sl">Initial SL hit</option>
                  <option value="manual">Manual close</option>
                </select>
                <input name="price" required inputMode="decimal" placeholder="Exit price" className="input" />
                <input name="percent" inputMode="decimal" placeholder="% (partial)" className="input" defaultValue={50} />
                <select name="reason" className="input" defaultValue="planned" aria-label="Why did you exit?">
                  <option value="planned">Planned: TP / trail / structure</option>
                  <option value="emotional">Emotional: fear / impatience</option>
                </select>
                <input name="note" placeholder="what made you exit?" className="input md:col-span-2" />
                <input name="at" type="datetime-local" className="input" aria-label="Exit time (empty = now)" title="Exit time (empty = now)" />
                <SubmitButton className="btn-ghost">Record exit</SubmitButton>
              </form>
            )}
            {t.partial_plan && <p className="mt-2 text-xs text-white/40">Partial plan: {t.partial_plan}</p>}
          </section>

          {/* Notes timeline: what you think and feel while the trade runs */}
          <section className="card">
            <div className="label">Notes · thought process</div>
            {t.thesis && (
              <div className="mb-2 rounded-lg bg-white/5 p-2 text-sm">
                <span className="text-xs text-white/40">Plan · {fmtTime(t.created_at, tz)}</span>
                <p className="whitespace-pre-wrap">{t.thesis}</p>
              </div>
            )}
            <ul className="mb-3 space-y-2 text-sm">
              {t.notes.map((n) => (
                <li key={n.id} className="flex items-start justify-between gap-2 border-l-2 border-white/10 pl-3">
                  <span>
                    <span className="text-xs text-white/40">{fmtTime(n.at, tz)}</span>
                    <span className="block whitespace-pre-wrap">{n.text}</span>
                  </span>
                  <form action={deleteNote}>
                    <input type="hidden" name="trade_id" value={t.id} />
                    <input type="hidden" name="note_id" value={n.id} />
                    <button className="text-xs text-white/30 hover:text-rose-300" aria-label="Delete note">✕</button>
                  </form>
                </li>
              ))}
            </ul>
            <form action={addNote} className="flex flex-col gap-2 md:flex-row">
              <input type="hidden" name="trade_id" value={t.id} />
              <textarea name="text" required rows={2} className="input flex-1" placeholder="What are you seeing / feeling right now? e.g. price stalling under 175.466, nervous" />
              <SubmitButton className="btn-ghost md:self-end">Add note</SubmitButton>
            </form>
          </section>

          {/* Review */}
          {(t.status === "closed" || t.status === "open") && (
            <form action={saveReview} className="card grid gap-3 md:grid-cols-2">
              <input type="hidden" name="id" value={t.id} />
              <div className="label md:col-span-2">Review</div>
              <div>
                <label className="label">Best price reached (MFE)</label>
                <input name="mfe_price" inputMode="decimal" className="input" defaultValue={t.mfe_price ?? ""} />
                {mfe != null && <p className="mt-1 text-xs text-white/50">Trade offered {fmtR(mfe)}; you kept {fmtR(t.r)}.</p>}
              </div>
              <div>
                <label className="label">After you were out, did price reach your TP?</label>
                <select name="price_hit_tp_after" className="input" defaultValue={t.price_hit_tp_after == null ? "" : String(t.price_hit_tp_after)}>
                  <option value="">Don&apos;t know yet</option>
                  <option value="1">Yes, I got out too early</option>
                  <option value="0">No, the exit was right</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="label">TradingView snapshot (after)</label>
                <input name="chart_after" type="url" className="input" defaultValue={t.chart_after ?? ""} />
              </div>
              <div className="md:col-span-2">
                <label className="label">Lesson (one line)</label>
                <textarea name="lesson" rows={2} className="input" defaultValue={t.lesson ?? ""} />
              </div>
              <span className="md:col-span-2"><SubmitButton className="btn-ghost w-full">Save review</SubmitButton></span>
            </form>
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-3">
          <div className="card">
            <div className="label">Checklist</div>
            <ul className="space-y-1 text-sm">
              {checklist(t).map((i) => (
                <li key={i.key} className={i.ok ? "text-emerald-300" : "text-rose-300"}>
                  {i.ok ? "✓" : "✗"} {i.label}
                </li>
              ))}
            </ul>
            {t.rule_break_reason && <p className="mt-2 text-xs text-amber-300">Off-plan reason: {t.rule_break_reason}</p>}
          </div>
          <div className="card space-y-2 text-sm">
            <div className="label">Context</div>
            <p className="text-white/60">
              Feeling {t.emotion_before ?? "?"}/5 {t.emotion_tags && `· ${t.emotion_tags}`}
            </p>
            <p className="text-white/60">Trend {t.trend_tf ?? "–"} · {t.impulse_type ?? "impulse –"} · entry {t.entry_tf} · {t.order_type === "market" ? "manual" : "limit"} entry</p>
            {t.chart_before && <a className="block underline" href={t.chart_before} target="_blank" rel="noreferrer">Chart before ↗</a>}
            {t.chart_after && <a className="block underline" href={t.chart_after} target="_blank" rel="noreferrer">Chart after ↗</a>}
            {t.lesson && <p className="rounded bg-white/5 p-2">💡 {t.lesson}</p>}
          </div>
          <form action={deleteTrade}>
            <input type="hidden" name="id" value={t.id} />
            <button className="btn-danger w-full">Delete trade</button>
          </form>
        </aside>
      </div>
    </div>
  );
}

function Level({ label, v, sub }: { label: string; v: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card">
      <div className="label">{label}</div>
      <div className="font-mono tabular-nums">{v ?? "–"}</div>
      {sub && <div className="text-xs text-white/50">{sub}</div>}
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
      <button className="text-xs text-white/30 hover:text-rose-300" aria-label="Delete">✕</button>
    </form>
  );
}
