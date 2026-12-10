"use client";

import { useMemo, useState } from "react";
import { createTrade } from "@/lib/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { checklist, defaultPipValue, fmtUsd, MIN_LOT, pips, plannedRR, positionRisk, type Trade, zoneStatus } from "@/lib/calc";

const EMOTIONS = ["FOMO", "revenge", "bored", "impatient", "confident", "calm", "tired"];
const FEELINGS = [
  { v: 1, icon: "😌", label: "Calm" },
  { v: 2, icon: "🙂", label: "OK" },
  { v: 3, icon: "😐", label: "Unsure" },
  { v: 4, icon: "😬", label: "Anxious" },
  { v: 5, icon: "🔥", label: "FOMO" },
];

export function TradeForm({
  targetRiskPct,
  balance,
  pipValues,
  locked,
}: {
  targetRiskPct: number;
  balance: number;
  pipValues: Record<string, number>;
  locked: boolean;
}) {
  const [v, setV] = useState({
    pair: "",
    direction: "buy" as "buy" | "sell",
    htf_trend_ok: false,
    trend_tf: "4H",
    impulse_type: "",
    corrective_ok: false,
    zone_low: "",
    zone_high: "",
    fib_level: "61.8",
    sr_confluence: false,
    retest_ok: false,
    entry_tf: "5m",
    order_type: "limit" as "limit" | "market",
    status: "planned",
    entry_price: "",
    sl_initial: "",
    tp_price: "",
    lots: "",
    pip_value: "",
    risk_usd: "",
    emotion_before: "2",
  });
  const [override, setOverride] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV((s) => ({ ...s, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const pick = (k: keyof typeof v, value: string) => setV((s) => ({ ...s, [k]: value }));

  const n = (s: string) => (s.trim() === "" ? null : Number(s));
  const t = useMemo(
    () =>
      ({
        ...v,
        htf_trend_ok: +v.htf_trend_ok,
        impulse_ok: v.impulse_type ? 1 : 0,
        impulse_type: v.impulse_type || null,
        corrective_ok: +v.corrective_ok,
        sr_confluence: +v.sr_confluence,
        retest_ok: +v.retest_ok,
        zone_low: n(v.zone_low),
        zone_high: n(v.zone_high),
        entry_price: n(v.entry_price) ?? NaN,
        sl_initial: n(v.sl_initial) ?? NaN,
        tp_price: n(v.tp_price),
      }) as unknown as Trade,
    [v],
  );

  const ready = Number.isFinite(t.entry_price) && Number.isFinite(t.sl_initial) && t.entry_price !== t.sl_initial;
  const failed = checklist(t).filter((i) => !i.ok);
  const zone = ready ? zoneStatus(t) : "no-zone";
  const rr = ready ? plannedRR(t) : null;
  const slPips = ready && v.pair ? pips(v.pair, Math.abs(t.entry_price - t.sl_initial)) : null;
  const pairKey = v.pair.trim().toUpperCase();
  const pipValueUsed = n(v.pip_value) ?? pipValues[pairKey] ?? defaultPipValue(pairKey);
  const risk = positionRisk({ slPips, pipValue: pipValueUsed, lots: n(v.lots), balance, targetRiskPct });
  const riskUsd = n(v.risk_usd) ?? risk?.riskUsd ?? null;
  const riskPct = riskUsd != null && balance > 0 ? (riskUsd / balance) * 100 : null;
  const overRisk = riskPct != null && riskPct > targetRiskPct + 0.05;
  const slWrongSide = ready && (v.direction === "buy" ? t.sl_initial > t.entry_price : t.sl_initial < t.entry_price);
  const buy = v.direction === "buy";

  return (
    <form action={createTrade} className="space-y-8">
      {/* Pair + direction */}
      <div className="flex gap-2">
        <input name="pair" required aria-label="Pair" className="input flex-1 text-lg font-medium uppercase placeholder:normal-case placeholder:font-normal" placeholder="Pair, e.g. EURJPY" value={v.pair} onChange={set("pair")} />
        <Segmented name="direction" value={v.direction} onChange={(x) => pick("direction", x)} options={[["buy", "Buy"], ["sell", "Sell"]]} tone />
      </div>

      {/* Checklist: the 8 steps, one line each */}
      <Section title="Checklist" hint={failed.length ? `${failed.length} left` : "All set ✓"}>
        <ul className="space-y-2.5">
          <Todo name="htf_trend_ok" checked={v.htf_trend_ok} onChange={set("htf_trend_ok")}>
            Trend agrees on
            <Inline name="trend_tf" value={v.trend_tf} onChange={set("trend_tf")} options={["4H", "1H", "15m"]} />
          </Todo>
          <li className="flex flex-wrap items-center gap-2 text-[15px]">
            <span className={`flex h-[18px] w-[18px] items-center justify-center rounded border text-[11px] ${v.impulse_type ? "border-accent bg-accent text-white" : "border-ink-muted/60"}`} aria-hidden>
              {v.impulse_type && "✓"}
            </span>
            Impulse
            <Segmented name="impulse_type" value={v.impulse_type} onChange={(x) => pick("impulse_type", x)} options={[["", "None"], ["continuation", "With trend"], ["reversal", "Reversal"]]} small />
          </li>
          <Todo name="corrective_ok" checked={v.corrective_ok} onChange={set("corrective_ok")}>
            Pullback is slow and choppy
          </Todo>
          <Todo name="sr_confluence" checked={v.sr_confluence} onChange={set("sr_confluence")}>
            Zone = S/R +
            <Inline name="fib_level" value={v.fib_level} onChange={set("fib_level")} options={[["50", "50%"], ["61.8", "61.8%"], ["78.6", "78.6%"], ["none", "no fib"]]} />
          </Todo>
          <Todo name="retest_ok" checked={v.retest_ok} onChange={set("retest_ok")}>
            Price is in the zone, retest on
            <Inline name="entry_tf" value={v.entry_tf} onChange={set("entry_tf")} options={["5m", "15m"]} />
          </Todo>
        </ul>
      </Section>

      {/* Prices */}
      <Section title="Prices">
        <div className="grid grid-cols-3 gap-2">
          <Num name="entry_price" label="Entry" value={v.entry_price} onChange={set("entry_price")} required />
          <Num name="sl_initial" label="Stop loss" value={v.sl_initial} onChange={set("sl_initial")} required />
          <Num name="tp_price" label="Take profit" value={v.tp_price} onChange={set("tp_price")} />
          <Num name="zone_low" label="Zone low" value={v.zone_low} onChange={set("zone_low")} />
          <Num name="zone_high" label="Zone high" value={v.zone_high} onChange={set("zone_high")} />
          <Num name="lots" label="Lots" value={v.lots} onChange={set("lots")} placeholder="0.01" />
        </div>
        {slWrongSide && <p className="mt-2 text-sm text-bad">Stop is on the wrong side for a {v.direction}.</p>}
        {zone === "early" && (
          <p className="mt-3 rounded-md bg-bad/10 p-3 text-sm text-bad">
            ⚠️ <b>FOMO check:</b> your entry is {buy ? "above" : "below"} the zone. Set a limit at the zone instead.
          </p>
        )}
        {risk?.tooSmall && (
          <p className="mt-2 text-xs text-ink-muted">
            Even {MIN_LOT} lots risks {risk.minLotRiskPct?.toFixed(1)}% here. A tighter stop lowers that.
          </p>
        )}
        {risk && !risk.tooSmall && overRisk && (
          <p className="mt-2 text-xs text-ink-muted">For {targetRiskPct}% risk: {risk.suggestedLots.toFixed(2)} lots.</p>
        )}
      </Section>

      {/* Order */}
      <Section title="Order">
        <div className="flex flex-wrap gap-2">
          <Segmented name="order_type" value={v.order_type} onChange={(x) => pick("order_type", x)} options={[["limit", "Limit order"], ["market", "Entered manually"]]} />
          <Segmented name="status" value={v.status} onChange={(x) => pick("status", x)} options={[["planned", "Waiting"], ["open", "Live now"]]} />
        </div>
      </Section>

      {/* Thinking */}
      <Section title="What are you thinking?">
        <div className="mb-3 flex gap-1.5" role="radiogroup" aria-label="How do you feel?">
          {FEELINGS.map((f) => (
            <label key={f.v} className={`flex flex-1 cursor-pointer flex-col items-center rounded-md border py-1.5 text-xs ${v.emotion_before === String(f.v) ? "border-accent bg-accent/10 text-ink" : "border-line text-ink-muted"}`}>
              <input type="radio" name="emotion_before" value={f.v} className="sr-only" checked={v.emotion_before === String(f.v)} onChange={set("emotion_before")} />
              <span className="text-xl">{f.icon}</span>
              {f.label}
            </label>
          ))}
        </div>
        <textarea name="thesis" rows={4} className="input" placeholder={"Why this trade? What's in the way? What proves me wrong?"} />
        {ready && failed.length > 0 && (
          <div className="mt-3">
            <label className="label text-warn" htmlFor="rule_break_reason">Not every box is ticked. Why take it anyway?</label>
            <textarea id="rule_break_reason" name="rule_break_reason" required rows={2} className="input" />
          </div>
        )}
      </Section>

      <Section title="More (optional)" collapsible>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 flex flex-wrap gap-1.5">
            {EMOTIONS.map((e) => (
              <label key={e} className="chip cursor-pointer border border-line px-2 py-1 text-ink-soft has-[:checked]:border-warn has-[:checked]:bg-warn/15 has-[:checked]:text-ink">
                <input type="checkbox" name="emotion_tags" value={e} className="sr-only" />
                {e}
              </label>
            ))}
          </div>
          <div className="col-span-2">
            <label className="label">Partial profit plan</label>
            <input name="partial_plan" className="input" placeholder="e.g. 50% at resistance" />
          </div>
          <div className="col-span-2">
            <label className="label">TradingView link</label>
            <input name="chart_before" type="url" className="input" placeholder="https://www.tradingview.com/x/…" />
          </div>
          <div>
            <label className="label">Opened at (empty = now)</label>
            <input name="opened_at" type="datetime-local" className="input" />
          </div>
          <div>
            <label className="label">Pip value per lot ($)</label>
            <input name={v.pip_value ? "pip_value" : undefined} inputMode="decimal" className="input" placeholder={pipValueUsed != null ? String(pipValueUsed) : "e.g. 6.2"} value={v.pip_value} onChange={set("pip_value")} />
            {!v.pip_value && pipValueUsed != null && <input type="hidden" name="pip_value" value={pipValueUsed} />}
          </div>
          <div className="col-span-2">
            <label className="label">Loss at SL shown in MT5 ($) — overrides the maths</label>
            <input name="risk_usd" inputMode="decimal" className="input" value={v.risk_usd} onChange={set("risk_usd")} />
          </div>
        </div>
      </Section>

      {locked && (
        <label className="flex items-start gap-2 rounded-md bg-bad/10 p-3 text-sm">
          <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} className="mt-0.5" />
          You hit today&apos;s limit. Tick to break your own rule.
        </label>
      )}

      {/* Sticky summary + save */}
      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] z-10 -mx-2 flex items-center gap-3 rounded-lg border border-line bg-card/95 p-2.5 pl-4 shadow-lg backdrop-blur md:bottom-4">
        <div className="min-w-0 flex-1 text-sm leading-tight">
          <div>
            <span className="text-ink-muted">R:R </span>
            <b className={rr == null ? "" : rr >= 2 ? "text-good" : "text-warn"}>{rr == null ? "–" : `${rr.toFixed(1)}`}</b>
            {slPips != null && <span className="text-ink-muted"> · {slPips.toFixed(0)} pips</span>}
          </div>
          <div className={`truncate text-xs ${overRisk ? "text-bad" : "text-ink-muted"}`}>
            {riskUsd != null && riskPct != null ? `Risk ${fmtUsd(riskUsd)} · ${riskPct.toFixed(1)}%` : "Add entry, stop, lots"}
          </div>
        </div>
        <SubmitButton className="btn-primary px-4 py-2" disabled={!ready || slWrongSide || (locked && !override)}>
          {failed.length ? "Save" : "Save A-setup"}
        </SubmitButton>
      </div>
    </form>
  );
}

function Section({ title, hint, children, collapsible }: { title: string; hint?: string; children: React.ReactNode; collapsible?: boolean }) {
  if (collapsible)
    return (
      <details>
        <summary className="-mx-1 flex items-center gap-1.5 rounded px-1 py-1 text-sm font-semibold text-ink-soft hover:bg-paper-2">
          <span className="caret text-xs text-ink-muted">▶</span> {title}
        </summary>
        <div className="mt-3">{children}</div>
      </details>
    );
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between border-b border-line pb-1.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {hint && <span className="text-xs text-ink-muted">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function Todo({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: React.ChangeEventHandler<HTMLInputElement>; children: React.ReactNode }) {
  return (
    <li>
      <label className="flex cursor-pointer flex-wrap items-center gap-2 text-[15px]">
        <input type="checkbox" name={name} checked={checked} onChange={onChange} className="h-[18px] w-[18px] accent-accent" />
        <span className={`flex flex-wrap items-center gap-1.5 ${checked ? "text-ink-muted line-through decoration-ink-muted/40" : ""}`}>{children}</span>
      </label>
    </li>
  );
}

/** Small inline dropdown that sits inside a sentence. */
function Inline({ name, value, onChange, options }: { name: string; value: string; onChange: React.ChangeEventHandler<HTMLSelectElement>; options: (string | [string, string])[] }) {
  return (
    <select
      name={name}
      value={value}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      className="rounded bg-paper-2 px-1.5 py-0.5 text-sm font-medium text-ink no-underline outline-none"
    >
      {options.map((o) => {
        const [val, label] = typeof o === "string" ? [o, o] : o;
        return <option key={val} value={val}>{label}</option>;
      })}
    </select>
  );
}

function Segmented({ name, value, onChange, options, tone, small }: { name: string; value: string; onChange: (v: string) => void; options: [string, string][]; tone?: boolean; small?: boolean }) {
  return (
    <div role="radiogroup" className="inline-flex rounded-md bg-paper-2 p-0.5">
      {options.map(([val, label]) => {
        const on = value === val;
        const color = tone && on ? (val === "buy" ? "bg-good text-white" : "bg-bad text-white") : on ? "bg-card text-ink shadow-sm" : "text-ink-muted";
        return (
          <label key={val} className={`cursor-pointer rounded ${small ? "px-2 py-0.5 text-xs" : "px-3 py-1.5 text-sm"} font-medium ${color}`}>
            <input type="radio" name={name} value={val} checked={on} onChange={() => onChange(val)} className="sr-only" />
            {label}
          </label>
        );
      })}
    </div>
  );
}

function Num({ name, label, value, onChange, required, placeholder }: { name: string; label: string; value: string; onChange: React.ChangeEventHandler<HTMLInputElement>; required?: boolean; placeholder?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} required={required} inputMode="decimal" className="input tabular-nums" placeholder={placeholder} value={value} onChange={onChange} />
    </div>
  );
}
