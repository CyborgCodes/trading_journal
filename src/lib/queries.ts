import "server-only";
import { cookies } from "next/headers";
import { getSettings, q } from "./db";
import {
  type Exit,
  type StopEvent,
  type Trade,
  exitType,
  hasEmotionalExit,
  isOnPlan,
  mfeR,
  realizedR,
  zoneStatus,
} from "./calc";

export type FullTrade = Trade & {
  stops: StopEvent[];
  exits: Exit[];
  r: number;
  onPlan: boolean;
  zone: ReturnType<typeof zoneStatus>;
};

function hydrate(t: Trade, stops: StopEvent[], exits: Exit[]): FullTrade {
  return { ...t, stops, exits, r: realizedR(t, exits), onPlan: isOnPlan(t), zone: zoneStatus(t) };
}

function groupBy<T extends { trade_id: number }>(rows: T[]) {
  const m = new Map<number, T[]>();
  for (const r of rows) {
    const list = m.get(r.trade_id) ?? [];
    list.push(r);
    m.set(r.trade_id, list);
  }
  return m;
}

export async function getTrade(id: number): Promise<FullTrade | null> {
  if (!Number.isInteger(id)) return null;
  const [t] = await q<Trade>("SELECT * FROM trades WHERE id = $1", [id]);
  if (!t) return null;
  const [stops, exits] = await Promise.all([
    q<StopEvent>("SELECT * FROM stop_events WHERE trade_id = $1 ORDER BY at, id", [id]),
    q<Exit>("SELECT * FROM exits WHERE trade_id = $1 ORDER BY at, id", [id]),
  ]);
  return hydrate(t, stops, exits);
}

export async function listTrades(): Promise<FullTrade[]> {
  const [rows, stops, exits] = await Promise.all([
    q<Trade>("SELECT * FROM trades ORDER BY created_at DESC, id DESC"),
    q<StopEvent>("SELECT * FROM stop_events ORDER BY at, id"),
    q<Exit>("SELECT * FROM exits ORDER BY at, id"),
  ]);
  const s = groupBy(stops);
  const e = groupBy(exits);
  return rows.map((t) => hydrate(t, s.get(t.id) ?? [], e.get(t.id) ?? []));
}

/** The user's timezone (saved from the browser at login); servers run in UTC. */
export async function getTz() {
  const tz = (await cookies()).get("td_tz")?.value;
  try {
    if (tz) {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return tz;
    }
  } catch {}
  return "UTC";
}

const dayIn = (iso: string, tz: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: tz });

/** Today's guard-rails: trades taken and % lost, against the user's limits. */
export async function todayGuard() {
  const [s, trades, tz] = await Promise.all([getSettings(), listTrades(), getTz()]);
  const today = dayIn(new Date().toISOString(), tz);
  const taken = trades.filter((t) => t.opened_at && dayIn(t.opened_at, tz) === today);
  const closedToday = trades.filter((t) => t.closed_at && dayIn(t.closed_at, tz) === today);
  const pnlPct = closedToday.reduce((sum, t) => sum + t.r * (t.risk_pct ?? s.risk_pct), 0);
  const lossHit = pnlPct <= -s.daily_max_loss_pct;
  const countHit = taken.length >= s.max_trades_per_day;
  return { settings: s, takenCount: taken.length, pnlPct, lossHit, countHit, locked: lossHit || countHit };
}

type Bucket = { n: number; wins: number; totalR: number };
const bucket = (): Bucket => ({ n: 0, wins: 0, totalR: 0 });
const add = (b: Bucket, r: number) => {
  b.n++;
  b.totalR += r;
  if (r > 0.05) b.wins++;
};

export async function getStats() {
  const [all, tz] = await Promise.all([listTrades(), getTz()]);
  const closed = all
    .filter((t) => t.status === "closed")
    .sort((a, b) => (a.closed_at ?? "").localeCompare(b.closed_at ?? ""));

  const overall = bucket();
  const onPlan = bucket();
  const offPlan = bucket();
  const inZone = bucket();
  const early = bucket();
  const byExit: Record<string, Bucket> = {};
  const byFib: Record<string, Bucket> = {};
  const withPartial = bucket();
  const noPartial = bucket();
  const plannedExit = bucket();
  const emotionalExit = bucket();
  let leftOnTable = 0; // R the market offered but emotional exits gave up
  let leftN = 0;

  let capSum = 0;
  let capN = 0;
  let trailedOutThenTp = 0;
  let trailedOrBeOut = 0;
  let premature = 0; // BE/trail moves not based on structure
  let movedAway = 0;
  const equity: { label: string; r: number }[] = [];
  let running = 0;

  for (const t of closed) {
    add(overall, t.r);
    add(t.onPlan ? onPlan : offPlan, t.r);
    if (t.zone === "in-zone") add(inZone, t.r);
    if (t.zone === "early") add(early, t.r);
    const et = exitType(t.exits) ?? "manual";
    add((byExit[et] ??= bucket()), t.r);
    add((byFib[t.fib_level || "none"] ??= bucket()), t.r);
    add(t.exits.some((e) => e.kind === "partial") ? withPartial : noPartial, t.r);

    const emotional = hasEmotionalExit(t.exits);
    add(emotional ? emotionalExit : plannedExit, t.r);

    const m = mfeR(t);
    if (m != null && m > 0.1) {
      capSum += Math.max(t.r, 0) / m;
      capN++;
      if (emotional) {
        leftOnTable += Math.max(0, m - t.r);
        leftN++;
      }
    }
    if (et === "trail" || et === "be") {
      trailedOrBeOut++;
      if (t.price_hit_tp_after) trailedOutThenTp++;
    }
    premature += t.stops.filter((s) => (s.kind === "be" || s.kind === "trail") && !s.structure_based).length;
    movedAway += t.stops.filter((s) => s.kind === "away").length;

    running += t.r;
    equity.push({ label: `#${t.id}`, r: running });
  }

  // Weekly discipline: % of trades taken that followed every rule (weeks start Monday, user's timezone).
  const weeks = new Map<string, { n: number; onPlan: number; r: number }>();
  for (const t of all.filter((t) => t.opened_at)) {
    const d = new Date(dayIn(t.opened_at!, tz) + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const key = d.toISOString().slice(0, 10);
    const w = weeks.get(key) ?? { n: 0, onPlan: 0, r: 0 };
    w.n++;
    if (t.onPlan) w.onPlan++;
    if (t.status === "closed") w.r += t.r;
    weeks.set(key, w);
  }

  return {
    overall,
    onPlan,
    offPlan,
    inZone,
    early,
    byExit,
    byFib,
    withPartial,
    noPartial,
    plannedExit,
    emotionalExit,
    leftOnTableAvg: leftN ? leftOnTable / leftN : null,
    captureRatio: capN ? capSum / capN : null,
    trailedOutThenTp,
    trailedOrBeOut,
    premature,
    movedAway,
    equity,
    weeks: [...weeks.entries()].sort((a, b) => b[0].localeCompare(a[0])),
    patience: {
      missed: all.filter((t) => t.status === "missed").length,
      cancelled: all.filter((t) => t.status === "cancelled").length,
    },
  };
}

export type Stats = Awaited<ReturnType<typeof getStats>>;
export type { Bucket };
