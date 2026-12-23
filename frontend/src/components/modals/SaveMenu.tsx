import { AlertTriangle, Archive, Check, CheckCircle2, Download, Inbox, Save } from "lucide-react";
import { useId, useState } from "react";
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
import Modal, { ModalBody, ModalHeader } from "../common/Modal";
import Spinner from "../common/Spinner";

const copy = {
  "pt-BR": ["Partidas salvas", "Espaço livre", "Salvar", "Carregar", "Substituir este salvamento?", "Substituir a operação atual? O progresso não salvo será perdido.", "Nome da operação", "Inicie uma operação neste perfil e avance uma hora para salvar.", "Partida salva", "Não foi possível acessar a partida."],
  en: ["Saved games", "Empty slot", "Save", "Load", "Overwrite this save?", "Replace the current operation? Unsaved progress will be lost.", "Operation name", "Start a run with this profile and advance one hour before saving.", "Game saved", "Unable to access this game."],
  es: ["Partidas guardadas", "Espacio libre", "Guardar", "Cargar", "¿Sobrescribir la partida?", "¿Reemplazar la operación actual? Se perderá el progreso sin guardar.", "Nombre de la operación", "Inicia una operación con este perfil y avanza una hora para guardar.", "Partida guardada", "No se pudo acceder a la partida."],
};
const actionClass = "iz-btn iz-btn-secondary";
type Action = { slot: number; load: boolean };

export default function SaveMenu() {
  const t = useTranslation();
  const language = useGameStore((s) => s.language);
  const [label, empty, save, load, overwrite, replace, nameLabel, defaultTip, saved, failed] = copy[language];
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<SaveSlot[] | null>(null);
  const retry = language === "pt-BR" ? "Tentar de novo" : language === "es" ? "Reintentar" : "Try again";
  const incompatible = language === "pt-BR" ? "Versão incompatível" : language === "es" ? "Versión incompatible" : "Incompatible save";
  const [pending, setPending] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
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
  const close = () => { if (!busy) setOpen(false); };
  const show = async () => {
    setOpen(true);
    setSlots(null);
    setPending(null);
    setMessage("");
    setBusy(true);
    try {
      await simPause.settled();
      setSlots(await api.saves());
    } catch { setMessage(failed); setMessageOk(false); }
    finally { setBusy(false); }
  };
  const confirm = async () => {
    if (!pending || busy || !slots || dailyActive || (!pending.load && !canSave)) return;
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
  return <>
    <button data-menu-item data-testid="open-saves" type="button" onClick={() => void show()}
      className="group flex items-center gap-3 px-3 py-2.5 text-sm font-extrabold menu-choice rounded-[14px]">
      <span className="menu-icon transition-transform duration-base group-hover:scale-110"><Archive size={16} className="text-ok-300" /></span>{label}
    </button>
    <Modal open={open} onClose={close} title={label} size="lg" layer="system">
      <ModalHeader title={label} closeLabel={t.common.close} onClose={close}
        icon={<span className="iz-icon-tile text-ok-300" aria-hidden><Archive className="h-4 w-4" /></span>} />
      <ModalBody className="p-5 space-y-3" aria-busy={busy}>
        {!canSave && <p id={tipId} className="iz-reason !text-xs"><AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />{tip}</p>}
        {!slots && busy && <div className="space-y-3" data-testid="saves-loading">
          <Spinner size="sm" label={polish.savesLoading} />
          {[1, 2, 3].map((n) => <div key={n} aria-hidden className="iz-skeleton h-[4.75rem]" />)}
        </div>}
        {!slots && !busy && <button type="button" className={actionClass} onClick={() => void show()}>{retry}</button>}
        {slots && [1, 2, 3].map((slot) => {
          const item = slots.find((v) => v.slot === slot);
          return <section key={slot} className={`${item ? "iz-card" : "iz-card-empty"} p-4 transition-colors duration-base ${pending?.slot === slot ? "!border-brand-400/60" : ""}`} data-testid={`save-slot-${slot}`}>
            <div className="flex items-center gap-4 flex-wrap">
              <span className={`iz-icon-tile iz-icon-tile-lg iz-num text-lg ${item ? "text-info-300" : "text-ink-400"}`}>{slot}</span>
              <div className="flex-1 min-w-0">
                <h3 className={`iz-title text-[15px] truncate ${item ? "" : "!text-ink-200"}`}>{item?.name ?? empty}</h3>
                {!item && <p className="flex items-center gap-1.5 text-xs text-ink-400"><Inbox className="h-3.5 w-3.5" aria-hidden />{polish.emptySlotHint}</p>}
                {item?.incompatible && <p className="text-sm text-warn-300" title={polish.incompatibleReason}>{incompatible}</p>}
                {item && !item.incompatible && item.game_mode === "support" && (
                  <p className="text-ink-300 text-xs leading-relaxed" data-testid={`slot-support-${slot}`}>
                    {t.support.modes[item.mode_id ?? ""]?.title ?? item.mode_id} · {t.support.difficulty[item.difficulty].name} · {t.support.hud.shift(item.shift_index ?? 1)} · {formatClock(item.clock_minute ?? 480)}
                    <br />{new Date(item.saved_at).toLocaleString(language)}
                    {item.pending_objectives?.length ? ` · ${t.support.hud.objectives}: ${item.pending_objectives.length}` : ""}
                  </p>
                )}
                {item && !item.incompatible && item.game_mode !== "support" && <p className="text-ink-300 text-xs leading-relaxed">{scenarioName(t, item.scenario_id)} · {t.difficulty[item.difficulty]} · {t.common.day} {getDayNumber(item.tick)}
                  <br />{new Date(item.saved_at).toLocaleString(language)} · ${Math.round(item.budget ?? 0).toLocaleString(language)}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" className={actionClass} disabled={!canSave || busy}
                  title={!canSave ? tip : undefined} aria-describedby={!canSave ? tipId : undefined} onClick={() => {
                  const live = useGameStore.getState().telemetry;
                  setName(item?.name ?? (live.support ? t.support.modes[live.support.mode_id]?.title ?? live.support.mode_id : scenarioName(t, live.active_scenario?.scenario_id)));
                  setPending({ slot, load: false });
                }}><Save size={14} aria-hidden />{save}</button>
                {item && <button type="button" className={actionClass} disabled={busy || item.incompatible || dailyActive}
                  title={dailyActive ? tip : item.incompatible ? polish.incompatibleReason : undefined}
                  onClick={() => setPending({ slot, load: true })}><Download size={14} aria-hidden />{load}</button>}
              </div>
            </div>
            {pending?.slot === slot && !dailyActive && (pending.load || canSave) && <form className="mt-3 space-y-3 animate-slide-down-in" onSubmit={(e) => { e.preventDefault(); void confirm(); }}>
              <p className="flex items-center gap-1.5 text-sm text-warn-300"><AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />{pending.load ? replace : item ? overwrite : nameLabel}</p>
              {!pending.load && <input required maxLength={48} aria-label={nameLabel} value={name} onChange={(e) => setName(e.target.value)}
                className="iz-well px-3 py-2 w-full text-sm text-ink-50" />}
              <div className="flex flex-wrap items-center gap-2">
                <button className={`iz-btn ${pending.load || item ? "iz-btn-secondary" : "iz-btn-primary"}`} type="submit" disabled={busy || (!pending.load && !name.trim())}
                  aria-busy={busy} data-testid="confirm-checkpoint">
                  {busy ? <Spinner size="sm" /> : <Check size={14} aria-hidden />}{pending.load ? load : save}
                </button>
                <button className="iz-btn iz-btn-ghost" type="button" onClick={() => setPending(null)} disabled={busy}>{t.flow.cancel}</button>
              </div>
            </form>}
          </section>;
        })}
        <div role="status" className="min-h-[1.75rem]">
          {message && <span key={message + String(messageOk)} className={`iz-feedback ${messageOk ? "text-ok-300" : "text-crit-300"}`}>
            {messageOk ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <AlertTriangle className="h-3.5 w-3.5" aria-hidden />}
            {message}
          </span>}
        </div>
      </ModalBody>
    </Modal>
  </>;
}
