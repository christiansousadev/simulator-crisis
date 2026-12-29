import { FormEvent, useState } from "react";
import { accessText } from "../services/access";
import { useGameStore } from "../store/useGameStore";
import Key from "./menu/Key";
import "./menu/menu.css";
import Wordmark from "./menu/Wordmark";
import IsometricOffice from "./office/IsometricOffice";
import { RACK_ORDER } from "./office/ServerRoom";

// The sign-in backdrop uses the fixed rack layout without a live subscription.
// Signing in reloads the page and the real server snapshot replaces the backdrop.
export function prepareBackdrop() {
  useGameStore.setState(({ telemetry }) => ({
    telemetry: {
      ...telemetry,
      services: RACK_ORDER.map((id, i) => ({
        id, name: id, session_id: "cover", status: "healthy", tier: i < 3 ? "critical" : "standard",
        latency_ms: 32, error_rate: 0, dependencies: [],
      })),
    },
  }));
}

// THE FRONT DOOR of a hosted game: the same reception wall as the title, with the access reader on it.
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
    <div className="m-title">
      <div className="m-wall">
        <main className="m-wall-body">
          <Wordmark />
          <p className="m-sign-sub">{t.hint}</p>
          <form onSubmit={enter} className="m-reader">
            <label htmlFor="invite"><span className="m-led" data-state={error ? "down" : busy ? "wait" : "up"} aria-hidden="true" />{t.label}</label>
            <input className="m-field" type="password" required autoComplete="current-password" id="invite" name="invite" maxLength={64} aria-describedby="access-error" />
            <Key type="submit" tone="go" size="lg" disabled={busy}>{t.enter}</Key>
            <div role="alert" id="access-error" className="m-warn">{error}</div>
          </form>
        </main>
      </div>
    </div>
  </>;
}
