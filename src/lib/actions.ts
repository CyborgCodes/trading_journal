"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, saveSettings } from "./db";
import { getAccount, getTrade, getTz } from "./queries";
import { filledFraction, localInputToIso, pips } from "./calc";
import { SESSION_COOKIE, isValidSession } from "./session";

// Server actions are reachable by direct POST, so each one checks the session itself.
async function requireAuth() {
  if (!(await isValidSession((await cookies()).get(SESSION_COOKIE)?.value))) throw new Error("Unauthorized");
}

const num = (f: FormData, k: string) => {
  const v = f.get(k);
  if (v == null || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const str = (f: FormData, k: string) => {
  const v = f.get(k);
  const s = v == null ? "" : String(v).trim();
  return s === "" ? null : s;
};
const bool = (f: FormData, k: string) => (f.get(k) ? 1 : 0);
const now = () => new Date().toISOString();
/** A datetime-local field, read in the user's timezone; empty means "now". Future times are clamped. */
const isoFrom = async (f: FormData, k: string) => {
  const v = str(f, k);
  if (!v) return now();
  const iso = localInputToIso(v, await getTz());
  if (!iso) return now();
  return iso > now() ? now() : iso;
};

function done(id?: number) {
  revalidatePath("/", "layout");
  if (id) redirect(`/trades/${id}`);
}

export async function createTrade(f: FormData) {
  await requireAuth();
  const entry = num(f, "entry_price");
  const sl = num(f, "sl_initial");
  const pair = str(f, "pair")?.toUpperCase();
  const direction = str(f, "direction");
  if (!pair || entry == null || sl == null || entry === sl) throw new Error("Pair, entry and stop loss are required");
  if (direction !== "buy" && direction !== "sell") throw new Error("Direction must be buy or sell");

  const filled = str(f, "status") === "open";
  const it = str(f, "impulse_type");
  const impulseType = it === "continuation" || it === "reversal" ? it : null;
  const when = await isoFrom(f, "opened_at");

  // Money at risk: MT5's "loss at SL" if given, else SL pips × pip value × lots.
  const lots = num(f, "lots");
  const pipValue = num(f, "pip_value");
  const slPips = pips(pair, Math.abs(entry - sl));
  const riskUsd = num(f, "risk_usd") ?? (lots && pipValue ? slPips * pipValue * lots : null);
  const acct = await getAccount(); // % of the CURRENT balance, not the starting one
  const riskPct = riskUsd != null && acct.balance > 0 ? (riskUsd / acct.balance) * 100 : acct.settings.risk_pct;

  const [row] = await q<{ id: number }>(
    `INSERT INTO trades (
      created_at, pair, direction, htf_trend_ok, impulse_ok, corrective_ok,
      zone_low, zone_high, fib_level, sr_confluence, retest_ok, entry_tf, order_type,
      entry_price, sl_initial, tp_price, partial_plan, risk_pct, status,
      rule_break_reason, emotion_before, emotion_tags, chart_before, thesis, opened_at,
      lots, pip_value, risk_usd, trend_tf, impulse_type
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30)
    RETURNING id`,
    [
      when,
      pair,
      direction,
      bool(f, "htf_trend_ok"),
      impulseType ? 1 : 0,
      bool(f, "corrective_ok"),
      num(f, "zone_low"),
      num(f, "zone_high"),
      str(f, "fib_level"),
      bool(f, "sr_confluence"),
      bool(f, "retest_ok"),
      str(f, "entry_tf"),
      str(f, "order_type") === "market" ? "market" : "limit",
      entry,
      sl,
      num(f, "tp_price"),
      str(f, "partial_plan"),
      Math.round(riskPct * 100) / 100,
      filled ? "open" : "planned",
      str(f, "rule_break_reason"),
      num(f, "emotion_before"),
      f.getAll("emotion_tags").map(String).join(",") || null,
      str(f, "chart_before"),
      str(f, "thesis"),
      filled ? when : null,
      lots,
      pipValue,
      riskUsd,
      ["4H", "1H", "15m"].includes(str(f, "trend_tf") ?? "") ? str(f, "trend_tf") : null,
      impulseType,
    ],
  );
  done(row.id);
}

export async function setStatus(f: FormData) {
  await requireAuth();
  const id = num(f, "id")!;
  const status = str(f, "status");
  if (!["open", "missed", "cancelled"].includes(status ?? "")) return;
  await q(
    "UPDATE trades SET status = $1, opened_at = CASE WHEN $1 = 'open' THEN $2 ELSE opened_at END WHERE id = $3",
    [status, now(), id],
  );
  done(id);
}

export async function addStopEvent(f: FormData) {
  await requireAuth();
  const id = num(f, "trade_id")!;
  const price = num(f, "price");
  const kind = str(f, "kind") ?? "trail";
  if (price == null) throw new Error("Stop price required");
  await q(
    "INSERT INTO stop_events (trade_id, at, price, kind, structure_based, note) VALUES ($1,$2,$3,$4,$5,$6)",
    [id, await isoFrom(f, "at"), price, kind, bool(f, "structure_based"), str(f, "note")],
  );
  done(id);
}

export async function addExit(f: FormData) {
  await requireAuth();
  const id = num(f, "trade_id")!;
  const t = await getTrade(id);
  if (!t) throw new Error("Trade not found");
  const price = num(f, "price");
  const kind = str(f, "kind") ?? "manual";
  const remaining = Math.max(0, 1 - filledFraction(t.exits));
  let fraction = kind === "partial" ? (num(f, "percent") ?? 50) / 100 : remaining;
  fraction = Math.min(fraction, remaining);
  if (price == null || fraction <= 0) throw new Error("Exit price required");

  const at = await isoFrom(f, "at");
  const reason = str(f, "reason") === "emotional" ? "emotional" : "planned";
  await q("INSERT INTO exits (trade_id, at, price, fraction, kind, reason, note) VALUES ($1,$2,$3,$4,$5,$6,$7)", [
    id,
    at,
    price,
    fraction,
    kind,
    reason,
    str(f, "note"),
  ]);
  if (remaining - fraction <= 1e-9) {
    await q("UPDATE trades SET status = 'closed', closed_at = $1 WHERE id = $2", [at, id]);
  }
  done(id);
}

export async function saveReview(f: FormData) {
  await requireAuth();
  const id = num(f, "id")!;
  await q(
    "UPDATE trades SET mfe_price = $1, price_hit_tp_after = $2, chart_after = $3, lesson = $4 WHERE id = $5",
    [
      num(f, "mfe_price"),
      str(f, "price_hit_tp_after") == null ? null : Number(f.get("price_hit_tp_after")),
      str(f, "chart_after"),
      str(f, "lesson"),
      id,
    ],
  );
  done(id);
}

export async function deleteRow(f: FormData) {
  await requireAuth();
  const id = num(f, "trade_id")!;
  const table = str(f, "table");
  const rowId = num(f, "row_id");
  if (rowId && table === "stop_events") {
    await q("DELETE FROM stop_events WHERE id = $1 AND trade_id = $2", [rowId, id]);
  } else if (rowId && table === "exits") {
    await q("DELETE FROM exits WHERE id = $1 AND trade_id = $2", [rowId, id]);
    await q("UPDATE trades SET status = 'open', closed_at = NULL WHERE id = $1 AND status = 'closed'", [id]);
  }
  done(id);
}

export async function addNote(f: FormData) {
  await requireAuth();
  const id = num(f, "trade_id")!;
  const text = str(f, "text");
  if (!text) return;
  await q("INSERT INTO trade_notes (trade_id, at, text) VALUES ($1,$2,$3)", [id, now(), text.slice(0, 2000)]);
  done(id);
}

export async function deleteNote(f: FormData) {
  await requireAuth();
  const id = num(f, "trade_id")!;
  await q("DELETE FROM trade_notes WHERE id = $1 AND trade_id = $2", [num(f, "note_id"), id]);
  done(id);
}

export async function deleteTrade(f: FormData) {
  await requireAuth();
  await q("DELETE FROM trades WHERE id = $1", [num(f, "id")]);
  revalidatePath("/", "layout");
  redirect("/trades");
}

export async function updateSettings(f: FormData) {
  await requireAuth();
  await saveSettings({
    balance: num(f, "balance") ?? undefined,
    risk_pct: num(f, "risk_pct") ?? undefined,
    daily_max_loss_pct: num(f, "daily_max_loss_pct") ?? undefined,
    max_trades_per_day: num(f, "max_trades_per_day") ?? undefined,
  });
  revalidatePath("/", "layout");
  redirect("/settings?saved=1");
}

export async function saveWeeklyReview(f: FormData) {
  await requireAuth();
  const week = str(f, "week");
  if (!week || !/^\d{4}-\d{2}-\d{2}$/.test(week)) throw new Error("Bad week");
  await q(
    "INSERT INTO weekly_reviews (week, text, updated_at) VALUES ($1,$2,$3) ON CONFLICT (week) DO UPDATE SET text = EXCLUDED.text, updated_at = EXCLUDED.updated_at",
    [week, (str(f, "text") ?? "").slice(0, 10000), now()],
  );
  revalidatePath("/review");
  redirect(`/review?w=${week}&saved=1`);
}
