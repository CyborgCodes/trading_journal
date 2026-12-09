# Trading Journal

A local trade journal built around the Ants Analysis 8-step price-action method
(trend → impulse → corrective pullback → zone → SL → TP → limit order → trail),
with a focus on **patience** (no FOMO early entries) and **stop management**.

## Live

**https://trading-diary.vercel.app**: hosted on Vercel (team `cyborgcodes-projects`, project
`trading-diary`), data in Neon Postgres (`trading-diary-db`, added via the Vercel Marketplace).

Login is a single password from the `APP_PASSWORD` env var on Vercel. Changing it logs every
device out. Production refuses all access until it's set.

On your phone: open the URL → log in once → Share → *Add to Home Screen*.

## Run locally

```bash
npx vercel@latest env pull .env.local --yes   # DATABASE_URL etc.
npm install
npm run dev                                   # http://localhost:3000
```

Locally there's no login unless you set `APP_PASSWORD`. Note: local dev uses the **same
database** as production, so anything you log locally shows up live.

## Deploy

```bash
npx vercel@latest deploy --prod
```

## Workflow

1. **Before the order:** `+ New setup`. Tick the checklist, enter the zone and levels.
   Entering outside your zone flags the trade as a *FOMO early entry*; any failed
   step requires a written reason and tags it *off-plan*.
2. **Limit waiting:** mark it filled, or *missed* (price never came, so you didn't chase).
3. **Live:** log each stop move (BE / trail / moved away, structure-based or not)
   and each exit (partials supported).
4. **After:** add the best price reached (MFE), whether TP was hit after you exited,
   a TradingView snapshot link and one lesson.

## Roadmap ideas
- Import closed trades from MT5 (account history export) to avoid manual entry
- Screenshot uploads, weekly review page, CSV export
