import { Building2, ChevronDown, Check } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { addCompany, companies, selectCompany } from "../../utils/playerId";
import Modal, { ModalBody, ModalHeader } from "../common/Modal";

export default function CompanyMenu({ player, onSelect }: { player: string; onSelect: (id: string) => void }) {
  const language = useGameStore((s) => s.language);
  const t = useTranslation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState(false);
  const rows = companies();
  const [title, hint, label, create, message] = {
    en: ["Local companies", "Each company has its own career and saves in this browser. All companies share one live operation.", "Company name", "Create", "Enter a unique name and enable local storage."],
    "pt-BR": ["Empresas locais", "Cada empresa tem carreira e partidas salvas próprias neste navegador. Todas compartilham uma operação ativa.", "Nome da empresa", "Criar", "Use um nome diferente e habilite o armazenamento local."],
    es: ["Empresas locales", "Cada empresa tiene una carrera y partidas guardadas en este navegador. Todas comparten una operación activa.", "Nombre de la empresa", "Crear", "Usa un nombre diferente y activa el almacenamiento local."],
  }[language];
  const choose = (id: string) => { onSelect(id); setOpen(false); };
  return <>
    <button type="button" aria-label={title} data-testid="local-companies" className="menu-choice flex items-center px-4 py-3 text-sm gap-2 rounded-full"
      onClick={() => { setOpen(true); setName(""); setError(false); }}>
      <Building2 size={16} className="text-cyan-300" />
      <span className="hidden sm:block max-w-[18vw] truncate">{rows.find((row) => row.id === player)?.name}</span>
      <ChevronDown size={14} />
    </button>
    <Modal open={open} onClose={() => setOpen(false)} title={title} layer="system" size="md">
      <ModalHeader title={title} closeLabel={t.common.close} onClose={() => setOpen(false)} />
      <ModalBody className="p-5 space-y-3">
        <p className="text-sm text-slate-300">{hint}</p>
        {rows.map((item) => <button key={item.id} className="chapter" aria-pressed={item.id === player} type="button"
          onClick={() => selectCompany(rows, item.id) ? choose(item.id) : setError(true)}>
          <Building2 size={16} />{item.name}{item.id === player && <Check size={16} className="ml-auto" />}
        </button>)}
        <form className="flex gap-2" onSubmit={(event) => {
          event.preventDefault();
          const created = addCompany(name);
          if (created) choose(created.id);
          else setError(true);
        }}>
          <input maxLength={32} aria-label={label} placeholder={label} value={name} required onChange={(e) => setName(e.target.value)}
            className="min-w-0 flex-1 border border-slate-600 bg-slate-950 rounded-lg px-3 text-sm" />
          <button type="submit" disabled={!name.trim()} className="rounded-lg font-bold px-4 py-3 text-sm bg-cyan-300 text-slate-950 disabled:opacity-50">{create}</button>
        </form>
        {error && <p role="alert" className="text-sm text-amber-300">{message}</p>}
      </ModalBody>
    </Modal>
  </>;
}
