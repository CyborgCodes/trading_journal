// Pure calculations, shared by server pages and client forms.

export type Direction = "buy" | "sell";

export type Trade = {
  id: number;
  created_at: string;
  pair: string;
  direction: Direction;
  htf_trend_ok: number;
  impulse_ok: number;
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
};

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
    { key: "htf", label: "1H/4H trend agrees", ok: !!t.htf_trend_ok },
    { key: "impulse", label: "Impulsive break of structure", ok: !!t.impulse_ok },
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
