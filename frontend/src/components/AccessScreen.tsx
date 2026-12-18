import { KeyRound, Play } from "lucide-react";
import { FormEvent, useState } from "react";
import { accessText } from "../services/access";
import IsometricOffice from "./office/IsometricOffice";

export default function AccessScreen() {
  const t = accessText();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const key = String(new FormData(event.currentTarget).get("invite")).trim();
    setBusy(true);
    setError("");
    try {
      const result = await fetch("/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }),
      });
      if (result.ok) return location.reload();
      setError(result.status === 429 ? t.wait : result.status >= 500 ? t.offline : t.invalid);
    } catch {
      setError(t.offline);
    }
    setBusy(false);
  }

  return <>
    <div ref={el => { if (el) el.inert = true; }} className="title-stage fixed inset-0 flex flex-col" aria-hidden="true"><IsometricOffice /></div>
    <main className="game-cover fixed inset-0 flex flex-col overflow-y-auto">
      <div className="cover-main">
        <h1>Incident<span>Zero</span></h1>
        <p>{t.hint}</p>
        <form onSubmit={enter} className="mt-8 max-w-sm text-white">
          <label htmlFor="invite" className="flex gap-2 items-center text-sm font-semibold">
            <KeyRound size={16} aria-hidden="true" className="text-brand-300" />{t.label}
          </label>
          <input className="w-full mt-2 mb-3 bg-ink-950/90 border border-ink-500 rounded-xl px-4 py-3 focus:outline-brand-300"
            type="password" required autoComplete="current-password" id="invite" name="invite" maxLength={64}
            aria-describedby="access-error" />
          <button type="submit" className="menu-launch rounded-xl w-full p-4 flex items-center gap-3 font-bold disabled:opacity-60"
            disabled={busy}><Play size={18} fill="currentColor" aria-hidden="true" />{t.enter}</button>
          <div role="alert" id="access-error" className="mt-3 min-h-6 text-brand-200">{error}</div>
        </form>
      </div>
    </main>
  </>;
}
