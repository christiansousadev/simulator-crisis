import { Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import Modal, { ModalBody, ModalHeader } from "../common/Modal";
import { filterGlossary } from "./glossaryFilter";

const TITLE_ID = "glossary-title";

// SEARCHABLE SRE / DEVOPS / ITIL GLOSSARY: plain definitions with the numbers this simulation uses
export default function GlossaryModal() {
  const t = useTranslation();
  const copy = t.evolution.glossary;
  const open = useGameStore((s) => s.glossaryOpen);
  const close = useGameStore((s) => s.closeGlossary);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const terms = useMemo(() => filterGlossary(copy.terms, query), [copy.terms, query]);

  return (
    <Modal open={open} onClose={close} labelledBy={TITLE_ID} layer="dialog" size="lg" material="paper" initialFocusRef={inputRef}>
      <ModalHeader
        id={TITLE_ID}
        title={copy.title}
        onClose={close}
        closeLabel={t.common.close}
      />
      <div className="shrink-0 px-5 pb-3">
        <label className="flex items-center gap-2 m-search">
          <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden />
          <span className="sr-only">{copy.searchLabel}</span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="min-w-0 flex-1 bg-transparent text-base text-ink-50 placeholder:text-ink-400"
          />
        </label>
      </div>
      <ModalBody className="px-5 py-3">
        {terms.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-400" role="status">
            {copy.noResults}
          </p>
        ) : (
          <dl className="m-terms">
            {terms.map((term) => (
              <div key={term.id}>
                <dt>{term.name}</dt>
                <dd>{term.body}</dd>
              </div>
            ))}
          </dl>
        )}
      </ModalBody>
    </Modal>
  );
}
