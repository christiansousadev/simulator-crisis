import { KeyboardEvent, ReactNode, useId } from "react";
import { playUiConfirmSound } from "../../utils/sound";

// THE BUILDING'S CONTROLS: selector switch, rocker and fader. Real inputs underneath, so labels,
// keyboard and assistive tech behave as they always did; only what is drawn is ours.

export interface ChoiceOption<T extends string> { id: T; label: ReactNode; detail?: ReactNode; testId?: string; disabled?: boolean }

// one of a few: arrows move and choose, like any radio group
export function Choice<T extends string>({ label, labelledBy, value, options, onPick }: {
  label?: string; labelledBy?: string; value: T; options: ReadonlyArray<ChoiceOption<T>>; onPick: (id: T) => void;
}) {
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const at = Math.max(0, options.findIndex((o) => o.id === value));
    const next = options[(at + step + options.length) % options.length];
    onPick(next.id);
    e.currentTarget.querySelectorAll<HTMLButtonElement>("button")[options.indexOf(next)]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} aria-labelledby={labelledBy} className="m-pick" onKeyDown={move}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} data-testid={o.testId} disabled={o.disabled}
          onClick={() => { playUiConfirmSound(); onPick(o.id); }}>
          {o.label}{o.detail && <small>{o.detail}</small>}
        </button>
      ))}
    </div>
  );
}

export function Rocker({ label, checked, onChange, describedBy }: { label: ReactNode; checked: boolean; onChange: (next: boolean) => void; describedBy?: string }) {
  return (
    <label className="m-rocker">
      <span>{label}</span>
      <input type="checkbox" checked={checked} aria-describedby={describedBy} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden="true" />
    </label>
  );
}

interface FaderProps {
  label: ReactNode; value: number; display: string; min: number; max: number; step: number;
  onChange: (value: number) => void; onSettle?: () => void;
  hint?: string; error?: string; valueText?: string; dimmed?: boolean; testId?: string;
}
export function Fader({ label, value, display, min, max, step, onChange, onSettle, hint, error, valueText, dimmed, testId }: FaderProps) {
  const id = useId();
  const shown = Math.min(max, Math.max(min, value));
  return (
    <div className="m-fader" data-testid={testId} data-dimmed={dimmed || undefined}>
      <div>
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} aria-hidden="true">{display}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={shown} aria-valuetext={valueText}
        style={{ ["--at" as string]: `${((shown - min) / Math.max(1e-6, max - min)) * 100}%` }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(Number.parseFloat(e.target.value))}
        onPointerUp={onSettle}
        onKeyUp={(e) => { if (/^(Arrow|Home|End|Page)/.test(e.key)) onSettle?.(); }} />
      {error ? <p id={`${id}-err`} role="alert">{error}</p> : hint && <p id={`${id}-hint`}>{hint}</p>}
    </div>
  );
}

// a panel on the console, with its name engraved above the controls
export function Bank({ id, title, children, testId, aside }: { id?: string; title: ReactNode; children: ReactNode; testId?: string; aside?: ReactNode }) {
  const fallback = useId();
  const head = `${id ?? fallback}-title`;
  return (
    <section id={id} className="m-bank" aria-labelledby={head} data-testid={testId}>
      <h3 id={head}>{title}{aside && <span>{aside}</span>}</h3>
      {children}
    </section>
  );
}
