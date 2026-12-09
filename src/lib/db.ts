import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

// Postgres (Neon, provisioned through the Vercel Marketplace).
// DATABASE_URL comes from Vercel env vars; locally from `.env.local` (`vercel env pull`).

let _sql: NeonQueryFunction<false, false> | null = null;
function client() {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set. Run `vercel env pull .env.local --yes`.");
    _sql = neon(url);
  }
  return _sql;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS trades (
    id SERIAL PRIMARY KEY,
    created_at TEXT NOT NULL,
    pair TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('buy','sell')),
    htf_trend_ok INTEGER NOT NULL DEFAULT 0,
    impulse_ok INTEGER NOT NULL DEFAULT 0,
    corrective_ok INTEGER NOT NULL DEFAULT 0,
    zone_low DOUBLE PRECISION,
    zone_high DOUBLE PRECISION,
    fib_level TEXT,
    sr_confluence INTEGER NOT NULL DEFAULT 0,
    retest_ok INTEGER NOT NULL DEFAULT 0,
    entry_tf TEXT,
    order_type TEXT NOT NULL DEFAULT 'limit',
    entry_price DOUBLE PRECISION NOT NULL,
    sl_initial DOUBLE PRECISION NOT NULL,
    tp_price DOUBLE PRECISION,
    partial_plan TEXT,
    risk_pct DOUBLE PRECISION,
    status TEXT NOT NULL DEFAULT 'planned',
    rule_break_reason TEXT,
    emotion_before INTEGER,
    emotion_tags TEXT,
    chart_before TEXT,
    chart_after TEXT,
    thesis TEXT,
    opened_at TEXT,
    closed_at TEXT,
    mfe_price DOUBLE PRECISION,
    price_hit_tp_after INTEGER,
    lesson TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS stop_events (
    id SERIAL PRIMARY KEY,
    trade_id INTEGER NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
    at TEXT NOT NULL,
    price DOUBLE PRECISION NOT NULL,
    kind TEXT NOT NULL,
    structure_based INTEGER NOT NULL DEFAULT 1,
    note TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS exits (
    id SERIAL PRIMARY KEY,
    trade_id INTEGER NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
    at TEXT NOT NULL,
    price DOUBLE PRECISION NOT NULL,
    fraction DOUBLE PRECISION NOT NULL,
    kind TEXT NOT NULL,
    note TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS stop_events_trade_idx ON stop_events(trade_id)`,
  `CREATE INDEX IF NOT EXISTS exits_trade_idx ON exits(trade_id)`,
  // v2: why you exited: 'planned' (TP, trailed stop, structure) or 'emotional' (fear, impatience)
  `ALTER TABLE exits ADD COLUMN IF NOT EXISTS reason TEXT`,
  // v3: position size in money, and a running notes timeline per trade
  `ALTER TABLE trades ADD COLUMN IF NOT EXISTS lots DOUBLE PRECISION`,
  `ALTER TABLE trades ADD COLUMN IF NOT EXISTS pip_value DOUBLE PRECISION`,
  `ALTER TABLE trades ADD COLUMN IF NOT EXISTS risk_usd DOUBLE PRECISION`,
  `CREATE TABLE IF NOT EXISTS trade_notes (
    id SERIAL PRIMARY KEY,
    trade_id INTEGER NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
    at TEXT NOT NULL,
    text TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS trade_notes_trade_idx ON trade_notes(trade_id)`,
  // v4: which timeframe confirmed the trend, and continuation vs reversal impulse
  `ALTER TABLE trades ADD COLUMN IF NOT EXISTS trend_tf TEXT`,
  `ALTER TABLE trades ADD COLUMN IF NOT EXISTS impulse_type TEXT`,
  `CREATE TABLE IF NOT EXISTS weekly_reviews (week TEXT PRIMARY KEY, text TEXT NOT NULL, updated_at TEXT NOT NULL)`,
];

let ready: Promise<void> | null = null;
function ensureSchema() {
  ready ??= (async () => {
    for (const stmt of SCHEMA) await client().query(stmt);
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

/** Run a parameterised query ($1, $2, …) and return rows. */
export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchema();
  return (await client().query(text, params)) as T[];
}

export type Settings = {
  balance: number;
  risk_pct: number;
  daily_max_loss_pct: number;
  max_trades_per_day: number;
};

export const DEFAULT_SETTINGS: Settings = {
  balance: 1000,
  risk_pct: 1,
  daily_max_loss_pct: 3,
  max_trades_per_day: 3,
};

export async function getSettings(): Promise<Settings> {
  const rows = await q<{ key: string; value: string }>("SELECT key, value FROM settings");
  const s: Settings = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (r.key in s) (s as Record<string, number>)[r.key] = Number(r.value);
  }
  return s;
}

export async function saveSettings(s: Partial<Settings>) {
  for (const [k, v] of Object.entries(s)) {
    if (v !== undefined && Number.isFinite(v))
      await q(
        "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
        [k, String(v)],
      );
  }
}
