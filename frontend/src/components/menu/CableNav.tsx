import { ButtonHTMLAttributes, KeyboardEvent, ReactNode, Ref, useCallback, useLayoutEffect, useRef } from "react";
import { playPlugSound, playUiConfirmSound } from "../../utils/sound";
import MenuGlyph from "./MenuGlyph";
import { handleMenuKeys } from "../flow/menuNav";

// Pointer and keyboard share a single current action. On shortcut menus the
// panel can indicate its visible section once focus leaves the list.
export default function CableNav({ label, children, onCurrent, className = "", testId, hover = true, activeKey }: {
  label: string;
  children: ReactNode;
  activeKey?: string;
  onCurrent?: (key: string) => void;
  className?: string;
  testId?: string;
  /** Use false when navigation changes the choice itself. */
  hover?: boolean;
}) {
  const nav = useRef<HTMLElement>(null);
  const current = useRef<HTMLElement | null>(null);
  const report = useRef(onCurrent);
  report.current = onCurrent;

  const plug = useCallback((el: HTMLElement | null, quiet = false) => {
    if (!el || el === current.current) return;
    if (current.current) delete current.current.dataset.current;
    current.current = el;
    el.dataset.current = "true";
    if (!quiet) playPlugSound();
    if (el.dataset.key) report.current?.(el.dataset.key);
  }, []);

  const itemOf = (target: EventTarget) => (target as HTMLElement).closest<HTMLElement>("[data-menu-item]");

  const sync = () => {
    const root = nav.current;
    if (!root) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>("[data-menu-item]"));
    const live = current.current && root.contains(current.current) ? current.current : null;
    const section = activeKey && !root.contains(document.activeElement)
      ? items.find((el) => el.dataset.key === activeKey)
      : undefined;
    plug(section ?? live ?? items.find((el) => el.hasAttribute("data-preselected")) ?? items[0], true);
  };
  useLayoutEffect(sync);

  return (
    <nav
      ref={nav}
      aria-label={label}
      data-testid={testId}
      data-manual={!hover || undefined}
      className={`m-cable ${className}`}
      onKeyDown={(e: KeyboardEvent<HTMLElement>) => { handleMenuKeys(e, nav.current); }}
      onFocus={(e) => plug(itemOf(e.target))}
      onBlur={activeKey ? () => queueMicrotask(sync) : undefined}
      // moving, not merely lying there: a screen that opens under a resting mouse keeps its first choice
      onPointerMove={(e) => {
        if (!hover || e.pointerType !== "mouse") return;
        const el = itemOf(e.target);
        if (el && el !== document.activeElement && !el.hasAttribute("disabled")) el.focus({ preventScroll: true });
      }}
    >
      {children}
    </nav>
  );
}

interface CableOptionProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: ReactNode;
  detail?: ReactNode;
  itemKey?: string;
  primary?: boolean;
  minor?: boolean;
  preselected?: boolean;
  testId?: string;
  innerRef?: Ref<HTMLButtonElement>;
  silent?: boolean;
}

export function CableOption({ label, detail, itemKey, primary, minor, preselected, testId, innerRef, silent, onClick, className = "", ...rest }: CableOptionProps) {
  return (
    <button
      {...rest}
      ref={innerRef}
      type="button"
      data-menu-item
      data-key={itemKey}
      data-testid={testId}
      data-primary={primary || undefined}
      data-minor={minor || undefined}
      data-preselected={preselected || undefined}
      className={`m-opt ${className}`}
      onClick={(e) => {
        if (!silent) playUiConfirmSound();
        onClick?.(e);
      }}
    >
      <MenuGlyph name={itemKey ?? ""} />
      <span className="m-opt-text">{label}{detail && <small>{detail}</small>}</span>
    </button>
  );
}
