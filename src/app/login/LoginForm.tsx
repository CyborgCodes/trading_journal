"use client";

import { useActionState } from "react";
import { login } from "./actions";

export function LoginForm() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="card space-y-3">
      {/* Your timezone, so "today" and times match your phone (the server runs in UTC). */}
      <input type="hidden" name="tz" ref={(el) => { if (el) el.value = Intl.DateTimeFormat().resolvedOptions().timeZone; }} />
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus className="input" />
      </div>
      {error && <p className="text-sm text-rose-300">{error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Checking…" : "Open diary"}</button>
    </form>
  );
}
