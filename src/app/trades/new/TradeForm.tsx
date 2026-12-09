"use client";

import { useMemo, useState } from "react";
import { createTrade } from "@/lib/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { checklist, defaultPipValue, fmtR, fmtUsd, MIN_LOT, pips, plannedRR, positionRisk, type Trade, zoneStatus } from "@/lib/calc";

const EMOTIONS = ["FOMO", "revenge", "bored", "impatient", "confident", "calm", "tired"];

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
    direction: "sell" as "buy" | "sell",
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
    entry_price: "",
    sl_initial: "",
    tp_price: "",
    lots: "",
    pip_value: "",
    risk_usd: "",
  });
  const [override, setOverride] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV((s) => ({ ...s, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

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
  const items = checklist(t);
  const failed = items.filter((i) => !i.ok);
  const zone = ready ? zoneStatus(t) : "no-zone";
  const rr = ready ? plannedRR(t) : null;
  const slPips = ready && v.pair ? pips(v.pair, Math.abs(t.entry_price - t.sl_initial)) : null;
  // Pip value: what you typed, else what you used last time on this pair, else $10 for xxxUSD pairs.
  const pairKey = v.pair.trim().toUpperCase();
  const pipValueUsed = n(v.pip_value) ?? pipValues[pairKey] ?? defaultPipValue(pairKey);
  const risk = positionRisk({
    slPips,
    pipValue: pipValueUsed,
    lots: n(v.lots),
    balance,
    targetRiskPct,
  });
  const mt5Risk = n(v.risk_usd);
  const riskUsd = mt5Risk ?? risk?.riskUsd ?? null;
  const riskPct = riskUsd != null && balance > 0 ? (riskUsd / balance) * 100 : null;
  const overRisk = riskPct != null && riskPct > targetRiskPct + 0.05;

  const slWrongSide = ready && (v.direction === "buy" ? t.sl_initial > t.entry_price : t.sl_initial < t.entry_price);

  return (
    <form action={createTrade} className="grid gap-4 md:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        {/* 1. Market */}
        <fieldset className="card grid grid-cols-2 gap-3 md:grid-cols-4">
          <legend className="px-1 text-sm font-semibold">Market</legend>
          <div className="col-span-2">
            <label className="label">Pair</label>
            <input name="pair" required className="input uppercase" placeholder="EURUSD, XAUUSD…" value={v.pair} onChange={set("pair")} />
          </div>
          <div className="col-span-2">
            <label className="label">Direction</label>
            <div className="flex gap-2">
              {(["buy", "sell"] as const).map((d) => (
                <label key={d} className={`btn flex-1 cursor-pointer border ${v.direction === d ? (d === "buy" ? "border-emerald-400 bg-emerald-500/15" : "border-rose-400 bg-rose-500/15") : "border-white/10"}`}>
                  <input type="radio" name="direction" value={d} className="sr-only" checked={v.direction === d} onChange={set("direction")} />
                  {d.toUpperCase()}
                </label>
              ))}
            </div>
          </div>
        </fieldset>

        {/* 2. Steps 1-3 */}
        <fieldset className="card space-y-2">
          <legend className="px-1 text-sm font-semibold">Steps 1–3 · Structure</legend>
          <div className="grid grid-cols-[auto_1fr] items-center gap-3">
            <select name="trend_tf" className="input w-24" value={v.trend_tf} onChange={set("trend_tf")} aria-label="Trend timeframe">
              <option>4H</option>
              <option>1H</option>
              <option>15m</option>
            </select>
            <Check name="htf_trend_ok" checked={v.htf_trend_ok} onChange={set("htf_trend_ok")}>
              Trend on {v.trend_tf} agrees: {v.direction === "buy" ? "higher highs + higher lows" : "lower lows + lower highs"}
            </Check>
          </div>
          <div>
            <label className="label" htmlFor="impulse_type">Impulse</label>
            <select id="impulse_type" name="impulse_type" className="input" value={v.impulse_type} onChange={set("impulse_type")}>
              <option value="">No clear impulse yet</option>
              <option value="continuation">
                Continuation: made a new {v.direction === "buy" ? "higher high" : "lower low"} with the trend
              </option>
              <option value="reversal">
                Reversal: broke the last {v.direction === "buy" ? "lower high" : "higher low"}, trend flipped
              </option>
            </select>
          </div>
          <Check name="corrective_ok" checked={v.corrective_ok} onChange={set("corrective_ok")}>
            Pullback is corrective (slow, overlapping), not impulsive
          </Check>
        </fieldset>

        {/* 3. Step 4 */}
        <fieldset className="card grid grid-cols-2 gap-3 md:grid-cols-4">
          <legend className="px-1 text-sm font-semibold">Step 4 · Entry zone</legend>
          <div>
            <label className="label">Zone low</label>
            <input name="zone_low" inputMode="decimal" className="input" value={v.zone_low} onChange={set("zone_low")} />
          </div>
          <div>
            <label className="label">Zone high</label>
            <input name="zone_high" inputMode="decimal" className="input" value={v.zone_high} onChange={set("zone_high")} />
          </div>
          <div>
            <label className="label">Fib level</label>
            <select name="fib_level" className="input" value={v.fib_level} onChange={set("fib_level")}>
              <option value="50">50%</option>
              <option value="61.8">61.8% (golden)</option>
              <option value="78.6">78.6%</option>
              <option value="none">None</option>
            </select>
          </div>
          <div className="flex items-end">
            <Check name="sr_confluence" checked={v.sr_confluence} onChange={set("sr_confluence")}>
              Lines up with S/R
            </Check>
          </div>
          <div className="col-span-2 flex items-end md:col-span-3">
            <Check name="retest_ok" checked={v.retest_ok} onChange={set("retest_ok")}>
              Price is IN the zone and I saw the retest on the lower timeframe
            </Check>
          </div>
          <div>
            <label className="label">Entry TF</label>
            <select name="entry_tf" className="input" value={v.entry_tf} onChange={set("entry_tf")}>
              <option>5m</option>
              <option>15m</option>
            </select>
          </div>
        </fieldset>

        {/* 4. Steps 5-7 */}
        <fieldset className="card grid grid-cols-2 gap-3 md:grid-cols-4">
          <legend className="px-1 text-sm font-semibold">Steps 5–7 · Levels & entry</legend>
          <div>
            <label className="label">Entry</label>
            <input name="entry_price" required inputMode="decimal" className="input" value={v.entry_price} onChange={set("entry_price")} />
          </div>
          <div>
            <label className="label">Stop loss</label>
            <input name="sl_initial" required inputMode="decimal" className="input" value={v.sl_initial} onChange={set("sl_initial")} />
          </div>
          <div>
            <label className="label">Take profit</label>
            <input name="tp_price" inputMode="decimal" className="input" placeholder="impulse length" value={v.tp_price} onChange={set("tp_price")} />
          </div>
          <div>
            <label className="label">Opened at</label>
            <input name="opened_at" type="datetime-local" className="input" aria-describedby="opened-hint" />
            <p id="opened-hint" className="mt-1 text-[11px] text-white/40">Empty = now</p>
          </div>
          <div className="col-span-2">
            <label className="label">Order type</label>
            <select name="order_type" className="input" value={v.order_type} onChange={set("order_type")}>
              <option value="limit">Limit order at zone</option>
              <option value="market">Manual entry (market)</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="label">Partial plan (optional)</label>
            <input name="partial_plan" className="input" placeholder="e.g. 50% at 1R / previous low" />
          </div>
          <div className="col-span-2 md:col-span-4">
            <label className="label">Status</label>
            <select name="status" className="input" defaultValue="planned">
              <option value="planned">Limit order placed, waiting for fill</option>
              <option value="open">Already filled, trade is live</option>
            </select>
          </div>
        </fieldset>

        {/* Position size: the money side of the trade */}
        <fieldset className="card space-y-3">
          <legend className="px-1 text-sm font-semibold">Position size</legend>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <div>
              <label className="label">Lots</label>
              <input name="lots" inputMode="decimal" className="input" placeholder="0.01" value={v.lots} onChange={set("lots")} />
            </div>
            <div>
              <label className="label">Pip value / 1 lot ($)</label>
              <input
                name={v.pip_value ? "pip_value" : undefined}
                inputMode="decimal"
                className="input"
                placeholder={pipValueUsed != null ? String(pipValueUsed) : "e.g. 6.2"}
                value={v.pip_value}
                onChange={set("pip_value")}
              />
              {/* Persist the value actually used, even when it came from memory/defaults */}
              {!v.pip_value && pipValueUsed != null && <input type="hidden" name="pip_value" value={pipValueUsed} />}
            </div>
            <div className="col-span-2 md:col-span-1">
              <label className="label">Loss at SL in MT5 ($, optional)</label>
              <input name="risk_usd" inputMode="decimal" className="input" placeholder="overrides the maths" value={v.risk_usd} onChange={set("risk_usd")} />
            </div>
          </div>
          <p className="text-xs text-white/40">
            Pip value per 1.00 lot: xxxUSD pairs ≈ $10. For others, take $/pip from MT5 ÷ lots
            (your EURJPY: $0.31 ÷ 0.05 ≈ $6.2). It&apos;s remembered per pair.
          </p>

          {riskUsd != null && riskPct != null ? (
            <div className={`rounded-lg p-3 text-sm ${overRisk ? "bg-rose-500/10 text-rose-200" : "bg-emerald-500/10 text-emerald-200"}`}>
              <div className="font-semibold">
                Risking {fmtUsd(riskUsd)} = {riskPct.toFixed(1)}% of {fmtUsd(balance)}
                {overRisk && ` · above your ${targetRiskPct}% rule`}
              </div>
              {overRisk && riskPct >= 5 && (
                <div className="mt-1 text-xs">5 losses in a row at this size ≈ −{(100 - 100 * Math.pow(1 - riskPct / 100, 5)).toFixed(0)}% of the account.</div>
              )}
            </div>
          ) : (
            <p className="text-xs text-white/40">Enter entry, stop and lots to see what this trade risks.</p>
          )}
          {risk && (
            <p className="text-xs text-white/60">
              {risk.tooSmall
                ? `For ${targetRiskPct}% you'd need under ${MIN_LOT} lots. The minimum (${MIN_LOT}) risks ${risk.minLotRiskPct?.toFixed(1)}%. A tighter stop or a bigger account fixes that.`
                : `For ${targetRiskPct}% risk: ${risk.suggestedLots.toFixed(2)} lots.`}
            </p>
          )}
        </fieldset>

        {/* Mobile: show R:R and the FOMO warning right under the prices */}
        <div className="space-y-2 md:hidden">
          {rr != null && (
            <div className="card flex items-baseline justify-between py-3">
              <span className="label mb-0">Planned R:R</span>
              <span className={`text-xl font-semibold tabular-nums ${rr >= 2 ? "text-emerald-400" : "text-amber-300"}`}>
                {rr.toFixed(1)} : 1 {slPips != null && <span className="text-xs font-normal text-white/50">· SL {slPips.toFixed(1)} pips</span>}
              </span>
            </div>
          )}
          {zone === "early" && (
            <div className="card border-rose-500/50 bg-rose-500/10 text-sm">
              <span className="font-semibold text-rose-300">⚠ FOMO check: </span>
              entry is {v.direction === "buy" ? "above" : "below"} your zone. Set a limit at the zone and walk away.
            </div>
          )}
        </div>

        {/* 5. Mind */}
        <fieldset className="card space-y-3">
          <legend className="px-1 text-sm font-semibold">Mindset</legend>
          <div>
            <label className="label">How do you feel? (1 calm … 5 urgent / FOMO)</label>
            <input type="range" name="emotion_before" min={1} max={5} defaultValue={2} className="w-full accent-emerald-400" />
          </div>
          <div className="flex flex-wrap gap-2">
            {EMOTIONS.map((e) => (
              <label key={e} className="chip cursor-pointer border border-white/10 has-[:checked]:border-amber-400 has-[:checked]:bg-amber-500/15">
                <input type="checkbox" name="emotion_tags" value={e} className="sr-only" />
                {e}
              </label>
            ))}
          </div>
          <div>
            <label className="label">Thought process</label>
            <textarea
              name="thesis"
              rows={4}
              className="input"
              placeholder={"Why this trade? (4H bullish, impulse broke LH, 61.8 + support)\nTarget and what's in the way? (TP 175.901, resistance 175.466 → partial there)\nWhat would prove me wrong?"}
            />
          </div>
          <div>
            <label className="label">TradingView snapshot link (before)</label>
            <input name="chart_before" type="url" className="input" placeholder="https://www.tradingview.com/x/…" />
          </div>
        </fieldset>
      </div>

      {/* Sidebar: live checklist */}
      <aside className="space-y-3 md:sticky md:top-20 md:self-start">
        <div className="card">
          <div className="label">Planned R:R</div>
          <div className={`text-3xl font-semibold tabular-nums ${rr != null && rr >= 2 ? "text-emerald-400" : rr != null ? "text-amber-300" : ""}`}>
            {rr == null ? "–" : fmtR(rr, 1).replace("R", "")}
            <span className="text-base text-white/40"> : 1</span>
          </div>
          {slPips != null && <div className="text-xs text-white/50">SL {slPips.toFixed(1)} pips</div>}
          {riskUsd != null && riskPct != null && (
            <div className={`text-xs ${overRisk ? "text-rose-300" : "text-white/50"}`}>
              Risk {fmtUsd(riskUsd)} · {riskPct.toFixed(1)}% of account
            </div>
          )}
          {slWrongSide && <div className="mt-1 text-xs text-rose-300">Stop is on the wrong side of entry for a {v.direction}.</div>}
        </div>

        {zone === "early" && (
          <div className="card border-rose-500/50 bg-rose-500/10 text-sm">
            <div className="font-semibold text-rose-300">⚠ FOMO check</div>
            Your entry is {v.direction === "buy" ? "above" : "below"} your zone. Price hasn&apos;t pulled back yet. This is the
            exact mistake that costs you most. Set a limit at the zone and walk away.
          </div>
        )}

        <div className="card">
          <div className="label">Setup checklist</div>
          <ul className="space-y-1 text-sm">
            {items.map((i) => (
              <li key={i.key} className={i.ok ? "text-emerald-300" : "text-white/50"}>
                {i.ok ? "✓" : "○"} {i.label}
              </li>
            ))}
          </ul>
        </div>

        {failed.length > 0 && (
          <div className="card border-amber-500/30">
            <label className="label text-amber-300">Off-plan: why take it anyway?</label>
            <textarea name="rule_break_reason" required rows={3} className="input" placeholder="Be honest. This gets tagged and compared to your A-setups." />
          </div>
        )}

        {locked && (
          <label className="card flex gap-2 border-rose-500/40 text-sm">
            <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
            <span>I&apos;m past my daily limit and I&apos;m breaking my own rule.</span>
          </label>
        )}

        <SubmitButton className="btn-primary w-full" disabled={!ready || slWrongSide || (locked && !override)}>
          {failed.length ? "Log off-plan trade" : "Log A-setup"}
        </SubmitButton>
      </aside>
    </form>
  );
}

function Check({
  name,
  checked,
  onChange,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: React.ChangeEventHandler<HTMLInputElement>;
  children: React.ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm">
      <input type="checkbox" name={name} checked={checked} onChange={onChange} className="mt-0.5 accent-emerald-400" />
      <span>{children}</span>
    </label>
  );
}
