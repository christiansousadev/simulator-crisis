import { useId, useState } from "react";
import { screenPolishStrings } from "../../i18n/screenPolishStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { addCompany, companies, selectCompany } from "../../utils/playerId";
import Modal from "../common/Modal";
import Key, { BackKey } from "../menu/Key";

// THE BUILDING DIRECTORY: every company of this browser has its plate in the lobby.
export default function CompanyMenu({ player, onSelect }: { player: string; onSelect: (id: string) => void }) {
  const language = useGameStore((s) => s.language);
  const t = useTranslation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState(false);
  const rows = companies();
  const polish = screenPolishStrings(language);
  const reasonId = useId();
  const [title, hint, label, create, message] = {
    en: ["Local companies", "Each company keeps its own career and saves in this browser. They share one live game.", "Company name", "Create", "That name is taken or this browser is blocking storage. Try another name or allow storage."],
    "pt-BR": ["Empresas locais", "Cada empresa guarda a própria carreira e as próprias partidas neste navegador. Todas dividem uma partida ativa.", "Nome da empresa", "Criar", "Esse nome já existe ou o navegador bloqueia o armazenamento. Tente outro nome ou libere o armazenamento."],
    es: ["Empresas locales", "Cada empresa guarda su propia carrera y sus partidas en este navegador. Todas comparten una partida activa.", "Nombre de la empresa", "Crear", "Ese nombre ya existe o el navegador bloquea el almacenamiento. Prueba otro nombre o permite el almacenamiento."],
  }[language];
  const close = () => setOpen(false);
  const choose = (id: string) => { onSelect(id); close(); };
  return <>
    <button type="button" aria-label={title} data-testid="local-companies" className="m-plate min-w-0"
      onClick={() => { setOpen(true); setName(""); setError(false); }}>
      <span className="truncate">{rows.find((row) => row.id === player)?.name}</span>
    </button>
    <Modal open={open} onClose={close} labelledBy={`${reasonId}-title`} layer="system" size="md" material="board">
      <header>
        <BackKey onClick={close}>{t.common.close}</BackKey>
        <h2 id={`${reasonId}-title`}>{title}</h2>
        <p>{hint}</p>
      </header>
      <ul>
        {rows.map((item) => (
          <li key={item.id}>
            <button className="m-plate" aria-pressed={item.id === player} type="button"
              onClick={() => selectCompany(rows, item.id) ? choose(item.id) : setError(true)}>
              <span className="truncate">{item.name}</span>
            </button>
            <span aria-hidden="true" className="m-led" data-state={item.id === player ? "up" : "off"} />
          </li>
        ))}
      </ul>
      <form onSubmit={(event) => {
        event.preventDefault();
        const created = addCompany(name);
        if (created) choose(created.id);
        else setError(true);
      }}>
        <input maxLength={32} aria-label={label} placeholder={label} value={name} required onChange={(e) => setName(e.target.value)} className="m-field" />
        <Key type="submit" tone="go" disabled={!name.trim()} aria-describedby={!name.trim() ? reasonId : undefined}
          title={!name.trim() ? polish.companyNameRequired : undefined}>{create}</Key>
      </form>
      {!name.trim() && <p id={reasonId} className="sr-only">{polish.companyNameRequired}</p>}
      {error && <p role="alert" className="m-warn">{message}</p>}
    </Modal>
  </>;
}
