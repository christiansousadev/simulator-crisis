import { Archive, Check, Download, Save } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import type { SaveSlot } from "../../types/game";
import { getDayNumber } from "../../utils/officeClock";
import { getOrCreatePlayerId } from "../../utils/playerId";
import { scenarioName } from "../../utils/scenarioName";
import { simPause } from "../../utils/simPause";
import { playUiConfirmSound } from "../../utils/sound";
import Modal, { ModalBody, ModalHeader } from "../common/Modal";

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
  const [label, empty, save, load, overwrite, replace, nameLabel, tip, saved, failed] = copy[language];
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<SaveSlot[] | null>(null);
  const retry = language === "pt-BR" ? "Tentar de novo" : language === "es" ? "Reintentar" : "Try again";
  const incompatible = language === "pt-BR" ? "Versão incompatível" : language === "es" ? "Versión incompatible" : "Incompatible save";
  const [pending, setPending] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [player] = useState(getOrCreatePlayerId);
  const canSave = useGameStore((s) => s.telemetry.tick > 0 && s.telemetry.player_id === player
    && !s.telemetry.is_running && s.telemetry.status !== "bankrupted" && s.telemetry.status !== "victory");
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
    } catch { setMessage(failed); }
    finally { setBusy(false); }
  };
  const confirm = async () => {
    if (!pending || busy || !slots) return;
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
      }
      playUiConfirmSound();
      setPending(null);
    } catch { setMessage(failed); }
    finally { setBusy(false); }
  };
  return <>
    <button data-menu-item data-testid="open-saves" type="button" onClick={() => void show()}
      className="group flex items-center gap-3 px-3 py-2.5 text-sm font-extrabold menu-choice rounded-[14px]">
      <span className="menu-icon transition-transform duration-base group-hover:scale-110"><Archive size={16} className="text-ok-300" /></span>{label}
    </button>
    <Modal open={open} onClose={close} title={label} size="lg" layer="system">
      <ModalHeader title={label} closeLabel={t.common.close} onClose={close} />
      <ModalBody className="p-5 space-y-3">
        {!canSave && <p className="text-sm text-ink-300">{tip}</p>}
        {!slots && !busy && <button type="button" className={actionClass} onClick={() => void show()}>{retry}</button>}
        {slots && [1, 2, 3].map((slot) => {
          const item = slots.find((v) => v.slot === slot);
          return <section key={slot} className="iz-card p-4" data-testid={`save-slot-${slot}`}>
            <div className="flex items-center gap-4 flex-wrap">
              <span className="iz-icon-tile iz-icon-tile-lg iz-num text-lg text-info-300">{slot}</span>
              <div className="flex-1 min-w-0">
                <h3 className="iz-title text-[15px] truncate">{item?.name ?? empty}</h3>
                {item?.incompatible && <p className="text-sm text-warn-300">{incompatible}</p>}
                {item && !item.incompatible && <p className="text-ink-300 text-xs leading-relaxed">{scenarioName(t, item.scenario_id)} · {t.difficulty[item.difficulty]} · {t.common.day} {getDayNumber(item.tick)}
                  <br />{new Date(item.saved_at).toLocaleString(language)} · ${Math.round(item.budget).toLocaleString(language)}</p>}
              </div>
              <button type="button" className={actionClass} disabled={!canSave || busy} onClick={() => {
                setName(item?.name ?? scenarioName(t, useGameStore.getState().telemetry.active_scenario?.scenario_id));
                setPending({ slot, load: false });
              }}><Save size={14} />{save}</button>
              {item && <button type="button" className={actionClass} disabled={busy || item.incompatible} onClick={() => setPending({ slot, load: true })}><Download size={14} />{load}</button>}
            </div>
            {pending?.slot === slot && <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); void confirm(); }}>
              <p className="text-sm text-warn-300">{pending.load ? replace : item ? overwrite : nameLabel}</p>
              {!pending.load && <input required maxLength={48} aria-label={nameLabel} value={name} onChange={(e) => setName(e.target.value)}
                className="iz-well px-3 py-2 w-full text-sm text-ink-50" />}
              <button className={actionClass} type="submit" disabled={busy || (!pending.load && !name.trim())} data-testid="confirm-checkpoint">
                <Check size={14} />{pending.load ? load : save}
              </button>
              <button className="iz-btn iz-btn-ghost ml-2" type="button" onClick={() => setPending(null)} disabled={busy}>{t.flow.cancel}</button>
            </form>}
          </section>;
        })}
        <div role="status" className="text-sm text-info-200">{message}</div>
      </ModalBody>
    </Modal>
  </>;
}
