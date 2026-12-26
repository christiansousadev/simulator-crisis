import { useId, useLayoutEffect, useRef, useState } from "react";
import { screenPolishStrings } from "../../i18n/screenPolishStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import type { SaveSlot } from "../../types/game";
import { getDayNumber } from "../../utils/officeClock";
import { getOrCreatePlayerId } from "../../utils/playerId";
import { scenarioName } from "../../utils/scenarioName";
import { formatClock } from "../support/supportFormat";
import { simPause } from "../../utils/simPause";
import { playUiConfirmSound } from "../../utils/sound";
import { CableOption } from "../menu/CableNav";
import Key from "../menu/Key";
import ModeScene from "../menu/scenes/ModeScene";
import Stage from "../menu/Stage";

const copy = {
  "pt-BR": ["Partidas salvas", "Espaço livre", "Salvar", "Carregar", "Substituir este salvamento?", "Substituir a operação atual? O progresso não salvo será perdido.", "Nome da operação", "Inicie uma operação neste perfil e avance uma hora para salvar.", "Partida salva", "Não foi possível acessar a partida."],
  en: ["Saved games", "Empty slot", "Save", "Load", "Overwrite this save?", "Replace the current operation? Unsaved progress will be lost.", "Operation name", "Start a run with this profile and advance one hour before saving.", "Game saved", "Unable to access this game."],
  es: ["Partidas guardadas", "Espacio libre", "Guardar", "Cargar", "¿Sobrescribir la partida?", "¿Reemplazar la operación actual? Se perderá el progreso sin guardar.", "Nombre de la operación", "Inicia una operación con este perfil y avanza una hora para guardar.", "Partida guardada", "No se pudo acceder a la partida."],
};
type Action = { slot: number; load: boolean };

// SAVED GAMES are the three drive bays of the reception server: pull one out and the shift it holds
// lights up at the right. Only the bay being looked at renders its scene.
export default function SaveMenu() {
  const t = useTranslation();
  const language = useGameStore((s) => s.language);
  const [label, empty, save, load, overwrite, replace, nameLabel, defaultTip, saved, failed] = copy[language];
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<SaveSlot[] | null>(null);
  const retry = language === "pt-BR" ? "Tentar de novo" : language === "es" ? "Reintentar" : "Try again";
  const incompatible = language === "pt-BR" ? "Versão incompatível" : language === "es" ? "Versión incompatible" : "Incompatible save";
  const [pending, setPending] = useState<Action | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const listRequest = useRef(0);
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState(1);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  // the outcome tone of the last message, so success and failure read differently
  const [messageOk, setMessageOk] = useState(true);
  const polish = screenPolishStrings(language);
  const tipId = useId();
  const dailyActive = useGameStore((s) => s.telemetry.support?.variant === "daily_challenge" && s.telemetry.support.phase !== "finished");
  const tip = dailyActive ? t.support.errors.daily_no_slots : defaultTip;
  const player = getOrCreatePlayerId();
  const canSave = useGameStore((s) => s.telemetry.tick > 0 && s.telemetry.player_id === player
    && !s.telemetry.is_running && s.telemetry.status !== "bankrupted" && s.telemetry.status !== "victory"
    && s.telemetry.support?.variant !== "daily_challenge" && s.telemetry.support?.phase !== "finished");
  // Keep destructive actions opt-in, including after a failed request. Restore focus
  // after React re-enables the originating button on cancel or a successful save.
  useLayoutEffect(() => {
    if (!open || busy) return;
    if (pending) {
      if (pending.load || slots?.some((slot) => slot.slot === pending.slot)) cancelRef.current?.focus();
      else nameRef.current?.focus();
    } else if (trigger.current) {
      const origin = trigger.current;
      trigger.current = null;
      if (origin.disabled) origin.closest('[role="dialog"]')?.querySelector<HTMLButtonElement>("button:enabled")?.focus();
      else origin.focus();
    }
  }, [open, pending, slots, busy]);

  const ask = (button: HTMLButtonElement, action: Action) => {
    trigger.current = button;
    setMessage("");
    setPending(action);
  };
  const close = () => {
    if (pending) {
      if (!busy) { setPending(null); setMessage(""); }
      return;
    }
    // Listing slots can be abandoned even if the server hasn't answered yet.
    listRequest.current++;
    setOpen(false);
  };
  const show = async () => {
    const request = ++listRequest.current;
    trigger.current = null;
    setOpen(true);
    setSlots(null);
    setPending(null);
    setMessage("");
    setBusy(true);
    try {
      await simPause.settled();
      if (request !== listRequest.current) return;
      const rows = await api.saves();
      if (request === listRequest.current) setSlots(rows);
    } catch {
      if (request === listRequest.current) { setMessage(failed); setMessageOk(false); }
    } finally { if (request === listRequest.current) setBusy(false); }
  };
  const confirm = async () => {
    if (!pending || busy || !slots || dailyActive || (!pending.load && (!canSave || !name.trim()))) return;
    setBusy(true);
    setMessage("");
    try {
      if (pending.load) {
        const state = await api.load(pending.slot);
        const game = useGameStore.getState();
        game.setTelemetry(state);
        simPause.rebase({ running: false });
        game.closePauseMenu();
        if (game.titleScreenVisible) game.hideTitleScreen();
        setOpen(false);
      } else {
        const next = await api.save(pending.slot, name.trim());
        setSlots((prev) => [...(prev ?? []).filter((s) => s.slot !== next.slot), next]);
        setMessage(saved);
        setMessageOk(true);
      }
      playUiConfirmSound();
      setPending(null);
    } catch { setMessage(failed); setMessageOk(false); }
    finally { setBusy(false); }
  };
  const slotOf = (n: number) => slots?.find((v) => v.slot === n);
  const current = useGameStore((s) => s.telemetry.support?.mode_id ?? "classic");
  const looking = slotOf(look);
  const scene = looking && !looking.incompatible ? (looking.game_mode === "support" ? looking.mode_id ?? "classic" : "classic") : current;
  const when = (item: SaveSlot) => new Date(item.saved_at).toLocaleString(language, { dateStyle: "medium", timeStyle: "short" });
  return <>
    <CableOption itemKey="saves" testId="open-saves" label={label} onClick={() => void show()} />
    <Stage
      open={open}
      onClose={close}
      labelledBy={`${tipId}-title`}
      layer="system"
      wide
      className="m-saves"
      back={{ label: pending ? t.support.catalog.back : t.common.close, onClick: close }}
      heading={<h2 id={`${tipId}-title`} className="m-stage-title">{label}</h2>}
      wall={<div aria-busy={busy}>
        {!canSave && <p id={tipId} className="m-note">{tip}</p>}
        {!slots && busy && <div data-testid="saves-loading">
          <p role="status" className="m-note">{polish.savesLoading}</p>
          <div className="m-rack">{[1, 2, 3].map((n) => <div key={n} aria-hidden className="m-bay" data-state="wait"><span className="m-bay-face"><b className="m-bay-no">{n}</b></span></div>)}</div>
        </div>}
        {!slots && !busy && <Key onClick={() => void show()}>{retry}</Key>}
        {slots && <div className="m-rack">{[1, 2, 3].map((slot) => {
          const item = slotOf(slot);
          const asking = pending?.slot === slot;
          return <section key={slot} className="m-bay" data-state={item ? (item.incompatible ? "bad" : "full") : "empty"} data-looking={look === slot || undefined}
            data-testid={`save-slot-${slot}`} onPointerEnter={() => setLook(slot)} onFocus={() => setLook(slot)}>
            <div className="m-bay-face">
              <b className="m-bay-no" aria-hidden="true">{slot}</b>
              <div className="m-bay-label">
                <h3>{item?.name ?? empty}</h3>
                {!item && <p>{polish.emptySlotHint}</p>}
                {item?.incompatible && <p title={polish.incompatibleReason}>{incompatible}</p>}
                {item && !item.incompatible && item.game_mode === "support" && (
                  <p data-testid={`slot-support-${slot}`}>
                    {t.support.modes[item.mode_id ?? ""]?.title ?? item.mode_id}, {t.support.difficulty[item.difficulty].name.toLowerCase()}
                    <br />{t.support.hud.shift(item.shift_index ?? 1)}, {formatClock(item.clock_minute ?? 480)}
                    {item.pending_objectives?.length ? `, ${t.support.hud.objectives.toLowerCase()}: ${item.pending_objectives.length}` : ""}
                    <br /><time dateTime={item.saved_at}>{when(item)}</time>
                  </p>
                )}
                {item && !item.incompatible && item.game_mode !== "support" && <p>
                  {scenarioName(t, item.scenario_id)}, {t.difficulty[item.difficulty].toLowerCase()}
                  <br />{t.common.day} {getDayNumber(item.tick)}, ${Math.round(item.budget ?? 0).toLocaleString(language)}
                  <br /><time dateTime={item.saved_at}>{when(item)}</time></p>}
              </div>
              <div className="m-bay-keys">
                <Key size="sm" disabled={!canSave || busy || !!pending}
                  title={!canSave ? tip : undefined} aria-describedby={!canSave ? tipId : undefined} onClick={(event) => {
                  const live = useGameStore.getState().telemetry;
                  setName(item?.name ?? (live.support ? t.support.modes[live.support.mode_id]?.title ?? live.support.mode_id : scenarioName(t, live.active_scenario?.scenario_id)));
                  ask(event.currentTarget, { slot, load: false });
                }}>{save}</Key>
                {item && <Key size="sm" tone="go" disabled={busy || !!pending || item.incompatible || dailyActive}
                  title={dailyActive ? tip : item.incompatible ? polish.incompatibleReason : undefined}
                  onClick={(event) => ask(event.currentTarget, { slot, load: true })}>{load}</Key>}
              </div>
            </div>
            {asking && <form className="m-bay-ask" data-risk={pending.load || item ? true : undefined} aria-labelledby={`${tipId}-question`}
              onSubmit={(event) => {
                event.preventDefault();
                // Enter in the name field may create a new save, never overwrite one.
                if (item || pending.load) cancelRef.current?.focus();
                else void confirm();
              }}>
              <p id={`${tipId}-question`}>{pending.load ? replace : item ? overwrite : nameLabel}</p>
              {!pending.load && <input ref={nameRef} required disabled={busy} maxLength={48} aria-label={nameLabel} value={name} onChange={(e) => setName(e.target.value)} className="m-field" />}
              <div>
                <Key ref={cancelRef} size="sm" tone="paper" aria-describedby={`${tipId}-question`} onClick={close} disabled={busy}>{t.flow.cancel}</Key>
                <Key size="sm" tone={pending.load || item ? "stop" : "go"} type={pending.load || item ? "button" : "submit"}
                  onClick={pending.load || item ? () => void confirm() : undefined} disabled={busy || dailyActive || (!pending.load && (!canSave || !name.trim()))}
                  aria-busy={busy} data-testid="confirm-checkpoint">{pending.load ? load : save}</Key>
              </div>
            </form>}
          </section>;
        })}</div>}
        <div role="status" className="m-note" data-tone={messageOk ? "ok" : "bad"}>{message}</div>
      </div>}
      view={<>
        <ModeScene modeId={scene} />
        {!looking && <div className="m-dark" />}
      </>}
    />
  </>;
}
