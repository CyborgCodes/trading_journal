import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getTz, listTrades } from "@/lib/queries";
import { PageHeader } from "@/components/ui";
import { TradeRows } from "@/components/TradeRows";

export default function Page() {
  return (
    <div>
      <PageHeader icon="🗂️" title="Trades" right={<Link href="/trades/new" className="btn-primary">+ New</Link>} />
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <List />
      </Suspense>
    </div>
  );
}

async function List() {
  await connection();
  const [trades, tz] = await Promise.all([listTrades(), getTz()]);
  if (!trades.length)
    return (
      <p className="text-sm text-ink-muted">
        No trades yet. <Link href="/trades/new" className="underline">Log your first setup →</Link>
      </p>
    );
  return <TradeRows trades={trades} tz={tz} />;
}
