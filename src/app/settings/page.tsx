import { Suspense } from "react";
import { connection } from "next/server";
import { getSettings } from "@/lib/db";
import { updateSettings } from "@/lib/actions";
import { logout } from "@/app/login/actions";
import { PageHeader, Toggle } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function Page(props: PageProps<"/settings">) {
  return (
    <div className="max-w-xl">
      <PageHeader icon="📏" title="Rules" sub="Set them once. The app holds you to them." />
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <Form searchParams={props.searchParams} />
      </Suspense>
      <div className="mt-10 space-y-4 border-t border-line pt-4">
        <div className="flex items-center justify-between">
          <span className="text-sm">Appearance</span>
          <ThemeToggle />
        </div>
        <form action={logout}>
          <button className="btn-danger -ml-3">Log out</button>
        </form>
      </div>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const s = await getSettings();
  const saved = (await searchParams).saved;
  return (
    <form action={updateSettings} className="space-y-1">
      {saved && <p className="mb-2 text-sm text-good">✓ Saved</p>}
      <Field name="balance" label="Starting balance ($)" value={s.balance} />
      <Field name="risk_pct" label="Risk per trade (%)" value={s.risk_pct} />
      <Field name="daily_max_loss_pct" label="Daily max loss (%)" value={s.daily_max_loss_pct} />
      <Field name="max_trades_per_day" label="Max trades per day" value={s.max_trades_per_day} />
      <div className="pt-3">
        <Toggle title="Why no daily profit target?">
          <p className="text-sm text-ink-soft">
            A daily target pushes you to force trades, which feeds FOMO. Control the risk; let the setups bring the profit.
          </p>
        </Toggle>
      </div>
      <div className="pt-3"><button className="btn-primary">Save rules</button></div>
    </form>
  );
}

function Field({ name, label, value }: { name: string; label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-2">
      <label className="text-sm text-ink-soft" htmlFor={name}>{label}</label>
      <input id={name} name={name} inputMode="decimal" className="input w-28 text-right tabular-nums" defaultValue={value} />
    </div>
  );
}
