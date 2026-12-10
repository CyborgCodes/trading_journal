import { Suspense } from "react";
import { connection } from "next/server";
import { getAccount, lastPipValues, todayGuard } from "@/lib/queries";
import { GuardBanner, PageHeader } from "@/components/ui";
import { TradeForm } from "./TradeForm";

export default function Page() {
  return (
    <div>
      <PageHeader icon="✍️" title="New trade" sub="Fill this in before you place the order." />
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <Body />
      </Suspense>
    </div>
  );
}

async function Body() {
  await connection();
  const [guard, acct] = await Promise.all([todayGuard(), getAccount()]);
  return (
    <>
      {guard.locked && <div className="mb-6"><GuardBanner guard={guard} /></div>}
      <TradeForm
        targetRiskPct={guard.settings.risk_pct}
        balance={acct.balance}
        pipValues={lastPipValues(acct.trades)}
        locked={guard.locked}
      />
    </>
  );
}
