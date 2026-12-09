// Pure calculations, shared by server pages and client forms.

export type Direction = "buy" | "sell";

export type Trade = {
  id: number;
  created_at: string;
  pair: string;
  direction: Direction;
  htf_trend_ok: number;
  impulse_ok: number;
  trend_tf: string | null; // "4H" | "1H" | "15m"
  impulse_type: "continuation" | "reversal" | null;
  corrective_ok: number;
  zone_low: number | null;
  zone_high: number | null;
  fib_level: string | null;
  sr_confluence: number;
  retest_ok: number;
  entry_tf: string | null;
  order_type: "limit" | "market";
  entry_price: number;
  sl_initial: number;
  tp_price: number | null;
  partial_plan: string | null;
  risk_pct: number | null;
  status: "planned" | "open" | "closed" | "missed" | "cancelled";
  rule_break_reason: string | null;
  emotion_before: number | null;
  emotion_tags: string | null;
  chart_before: string | null;
  chart_after: string | null;
  thesis: string | null;
  opened_at: string | null;
  closed_at: string | null;
  mfe_price: number | null;
  price_hit_tp_after: number | null;
  lesson: string | null;
  lots: number | null;
  pip_value: number | null; // USD per pip for 1.00 lot
  risk_usd: number | null; // loss if the initial stop is hit
};

export type Note = { id: number; trade_id: number; at: string; text: string };

export type StopEvent = {
  id: number;
  trade_id: number;
  at: string;
  price: number;
  kind: "be" | "trail" | "away" | "other";
  structure_based: number;
  note: string | null;
};

export type Exit = {
  id: number;
  trade_id: number;
  at: string;
  price: number;
  fraction: number;
  kind: "partial" | "tp" | "sl" | "trail" | "be" | "manual";
  reason: "planned" | "emotional" | null;
  note: string | null;
};

export const dirSign = (d: Direction) => (d === "buy" ? 1 : -1);

export function pipSize(pair: string) {
  const p = pair.toUpperCase();
  if (p.includes("XAU") || p.includes("GOLD")) return 0.1;
  if (p.includes("JPY")) return 0.01;
  return 0.0001;
}

export function pips(pair: string, distance: number) {
  return distance / pipSize(pair);
}

/** R value of a price relative to entry and initial stop. */
export function rAt(
  t: Pick<Trade, "direction" | "entry_price" | "sl_initial">,
  price: number,
) {
  const risk = Math.abs(t.entry_price - t.sl_initial);
  if (!risk) return 0;
  return (dirSign(t.direction) * (price - t.entry_price)) / risk;
}

export function plannedRR(
  t: Pick<Trade, "direction" | "entry_price" | "sl_initial" | "tp_price">,
) {
  return t.tp_price == null ? null : rAt(t, t.tp_price);
}

/**
 * Where the entry sits relative to the planned zone.
 * "early" = the FOMO entry: price had not pulled back into the zone yet
 * (buy above the zone / sell below the zone).
 */
export function zoneStatus(
  t: Pick<Trade, "direction" | "entry_price" | "zone_low" | "zone_high">,
): "in-zone" | "early" | "deep" | "no-zone" {
  if (t.zone_low == null || t.zone_high == null) return "no-zone";
  const lo = Math.min(t.zone_low, t.zone_high);
  const hi = Math.max(t.zone_low, t.zone_high);
  const e = t.entry_price;
  if (e >= lo && e <= hi) return "in-zone";
  if (t.direction === "buy") return e > hi ? "early" : "deep";
  return e < lo ? "early" : "deep";
}

export type ChecklistItem = { key: string; label: string; ok: boolean };

export function checklist(t: Trade): ChecklistItem[] {
  const zs = zoneStatus(t);
  return [
    { key: "htf", label: `Trend agrees (${t.trend_tf ?? "1H/4H"})`, ok: !!t.htf_trend_ok },
    {
      key: "impulse",
      label: t.impulse_type ? `Impulse: ${t.impulse_type}` : "Impulsive move confirmed",
      ok: !!t.impulse_ok,
    },
    { key: "corrective", label: "Corrective pullback", ok: !!t.corrective_ok },
    {
      key: "zone",
      label: "Entry zone = S/R + fib",
      ok: !!t.sr_confluence && !!t.fib_level && t.fib_level !== "none",
    },
    { key: "inzone", label: "Entered INSIDE the zone (no FOMO)", ok: zs === "in-zone" },
    { key: "retest", label: "5m/15m retest confirmed", ok: !!t.retest_ok },
    { key: "tp", label: "SL + TP set (impulse projection)", ok: t.tp_price != null },
  ];
}

/** A trade with any exit taken out of fear or impatience rather than the plan. */
export function hasEmotionalExit(exits: Exit[]) {
  return exits.some((e) => e.reason === "emotional");
}

export function isOnPlan(t: Trade) {
  return checklist(t).every((c) => c.ok);
}

export function filledFraction(exits: Exit[]) {
  return exits.reduce((s, e) => s + e.fraction, 0);
}

export function realizedR(t: Trade, exits: Exit[]) {
  return exits.reduce((s, e) => s + e.fraction * rAt(t, e.price), 0);
}

export function currentStop(t: Trade, stops: StopEvent[]) {
  return stops.length ? stops[stops.length - 1].price : t.sl_initial;
}

/** The final exit kind, used to bucket outcomes. */
export function exitType(exits: Exit[]): Exit["kind"] | null {
  const last = exits.filter((e) => e.kind !== "partial").at(-1);
  return last?.kind ?? (exits.length ? "partial" : null);
}

export function mfeR(t: Trade) {
  return t.mfe_price == null ? null : rAt(t, t.mfe_price);
}

export const fmtR = (r: number | null | undefined, digits = 2) =>
  r == null || !Number.isFinite(r) ? "–" : `${r >= 0 ? "+" : ""}${r.toFixed(digits)}R`;

export const fmtPct = (n: number | null | undefined, digits = 0) =>
  n == null || !Number.isFinite(n) ? "–" : `${(n * 100).toFixed(digits)}%`;

/** Prices at broker precision: 5 digits FX, 3 for JPY pairs, 2 for gold. */
export function fmtPrice(pair: string, v: number | null | undefined) {
  if (v == null) return "–";
  const p = pair.toUpperCase();
  const d = p.includes("XAU") || p.includes("GOLD") ? 2 : p.includes("JPY") ? 3 : 5;
  return v.toFixed(d);
}

/** Dollar result of a closed trade: R × money at risk. */
export function pnlUsd(t: Pick<Trade, "risk_usd">, r: number) {
  return t.risk_usd == null ? null : r * t.risk_usd;
}

export const fmtUsd = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n) ? "–" : `${n < 0 ? "−" : ""}$${Math.abs(n).toFixed(2)}`;

/** Default USD pip value for 1.00 lot when the quote currency is USD (EURUSD, GBPUSD, AUDUSD…). */
export function defaultPipValue(pair: string) {
  const p = pair.toUpperCase().replace(/[^A-Z]/g, "");
  if (p.length === 6 && p.endsWith("USD")) return 10;
  return null;
}

export const MIN_LOT = 0.01;
export const LOT_STEP = 0.01;

/** Risk maths for a planned position. */
export function positionRisk(opts: {
  slPips: number | null;
  pipValue: number | null;
  lots: number | null;
  balance: number;
  targetRiskPct: number;
}) {
  const { slPips, pipValue, lots, balance, targetRiskPct } = opts;
  if (!slPips || !pipValue || slPips <= 0 || pipValue <= 0) return null;
  const perLot = slPips * pipValue; // $ lost at SL with 1.00 lot
  const riskUsd = lots ? perLot * lots : null;
  const riskPct = riskUsd != null && balance > 0 ? (riskUsd / balance) * 100 : null;
  const idealLots = (balance * targetRiskPct) / 100 / perLot;
  const suggestedLots = Math.floor(idealLots / LOT_STEP + 1e-9) * LOT_STEP;
  const minLotRiskPct = balance > 0 ? ((perLot * MIN_LOT) / balance) * 100 : null;
  return { riskUsd, riskPct, suggestedLots, minLotRiskPct, tooSmall: suggestedLots < MIN_LOT };
}

/** Convert a datetime-local value ("2026-12-09T14:30") in the user's timezone to an ISO string. */
export function localInputToIso(local: string, tz: string) {
  const guess = new Date(local.length === 16 ? `${local}:00Z` : `${local}Z`);
  if (Number.isNaN(guess.getTime())) return null;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(guess)
      .map((p) => [p.type, p.value]),
  );
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return new Date(guess.getTime() - (wall - guess.getTime())).toISOString();
}
