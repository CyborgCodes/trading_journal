import { Suspense } from "react";
import { connection } from "next/server";
import { getSettings } from "@/lib/db";
import { updateSettings } from "@/lib/actions";
import { logout } from "@/app/login/actions";

export default function Page(props: PageProps<"/settings">) {
  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">Risk rules</h1>
      <Suspense fallback={<p className="text-white/40">Loading…</p>}>
        <Form searchParams={props.searchParams} />
      </Suspense>
      <form action={logout}>
        <button className="btn-ghost w-full">Log out of this device</button>
      </form>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const s = await getSettings();
  const saved = (await searchParams).saved;
  return (
    <form action={updateSettings} className="card grid gap-4 sm:grid-cols-2">
      {saved && <p className="text-sm text-emerald-300 sm:col-span-2">✓ Saved</p>}
      <Field name="balance" label="Starting balance ($)" value={s.balance} hint="What the account had when you started journaling. Results are added automatically." />
      <Field name="risk_pct" label="Risk per trade (%)" value={s.risk_pct} hint="Fixed. 0.5–1% while you build discipline." />
      <Field name="daily_max_loss_pct" label="Daily max loss (%)" value={s.daily_max_loss_pct} hint="Hit it, and the app tells you to stop." />
      <Field name="max_trades_per_day" label="Max trades per day" value={s.max_trades_per_day} hint="Fewer trades = more waiting for the zone." />
      <p className="text-xs text-white/50 sm:col-span-2">
        A daily <em>profit target</em> (like +2–3%/day) tends to create pressure to force trades, which feeds FOMO. Control
        what you can: fixed risk per trade, a max daily loss, and a max number of trades. Let the setups decide the profit.
      </p>
      <button className="btn-primary sm:col-span-2">Save rules</button>
    </form>
  );
}

function Field({ name, label, value, hint }: { name: string; label: string; value: number; hint?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} inputMode="decimal" className="input" defaultValue={value} />
      {hint && <p className="mt-1 text-xs text-white/40">{hint}</p>}
    </div>
  );
}
