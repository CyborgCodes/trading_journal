import { Suspense } from "react";
import { connection } from "next/server";
import { getAccount, lastPipValues, todayGuard } from "@/lib/queries";
import { GuardBanner } from "@/components/ui";
import { TradeForm } from "./TradeForm";

export default function Page() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">New setup</h1>
        <p className="text-sm text-white/50">
          Fill this in <em>before</em> placing the order. If you can&apos;t tick the boxes, the trade isn&apos;t there yet.
        </p>
      </div>
      <Suspense fallback={<p className="text-white/40">Loading…</p>}>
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
      <GuardBanner guard={guard} />
      <TradeForm
        targetRiskPct={guard.settings.risk_pct}
        balance={acct.balance}
        pipValues={lastPipValues(acct.trades)}
        locked={guard.locked}
      />
    </>
  );
}
