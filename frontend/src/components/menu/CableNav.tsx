import { ButtonHTMLAttributes, KeyboardEvent, ReactNode, Ref, useCallback, useLayoutEffect, useRef } from "react";
import { playPlugSound, playUiConfirmSound } from "../../utils/sound";
import { handleMenuKeys } from "../flow/menuNav";

// SELECTION BY PATCH CABLE. Every option has a network port; the yellow cable runs down the wall and
// is always plugged into the current one, whose link LED lights up. Pointer, touch and keyboard all
// move the same cable: hovering focuses the option, so there is never a second highlight.
export default function CableNav({ label, children, onCurrent, className = "", testId, hover = true }: {
  label: string;
  children: ReactNode;
  /** the option the cable is plugged into (its data-key) */
  onCurrent?: (key: string) => void;
  className?: string;
  testId?: string;
  /** false: only a click or the keyboard moves the cable (when moving it changes a choice) */
  hover?: boolean;
}) {
  const nav = useRef<HTMLElement>(null);
  const run = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLElement | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>();
  const report = useRef(onCurrent);
  report.current = onCurrent;

  const place = useCallback((el: HTMLElement | null) => {
    const root = nav.current;
    const cable = run.current;
    if (!root || !cable || !el) return;
    const a = root.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    cable.style.transform = `translateY(${Math.round(b.top - a.top + b.height / 2)}px)`;
  }, []);

  const plug = useCallback((el: HTMLElement | null, quiet = false) => {
    if (!el || el === current.current) return;
    if (current.current) delete current.current.dataset.current;
    current.current = el;
    el.dataset.current = "true";
    place(el);
    if (!quiet) playPlugSound();
    const cable = run.current;
    if (cable) {
      cable.dataset.moving = "true";
      clearTimeout(settle.current);
      settle.current = setTimeout(() => { cable.dataset.moving = "false"; }, 110);
    }
    if (el.dataset.key) report.current?.(el.dataset.key);
  }, [place]);

  const itemOf = (target: EventTarget) => (target as HTMLElement).closest<HTMLElement>("[data-menu-item]");

  // the cable starts plugged into the preselected option and follows layout changes
  useLayoutEffect(() => {
    const root = nav.current;
    if (!root) return;
    const live = current.current && root.contains(current.current) ? current.current : null;
    if (!live) {
      current.current = null;
      plug(root.querySelector<HTMLElement>("[data-menu-item][data-preselected]") ?? root.querySelector<HTMLElement>("[data-menu-item]"), true);
    } else {
      live.dataset.current = "true";
      place(live);
    }
  });
  useLayoutEffect(() => {
    const root = nav.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place(current.current));
    ro.observe(root);
    return () => { ro.disconnect(); clearTimeout(settle.current); };
  }, [place]);

  return (
    <nav
      ref={nav}
      aria-label={label}
      data-testid={testId}
      className={`m-cable ${className}`}
      onKeyDown={(e: KeyboardEvent<HTMLElement>) => { handleMenuKeys(e, nav.current); }}
      onFocus={(e) => plug(itemOf(e.target))}
      // moving, not merely lying there: a screen that opens under a resting mouse keeps its first choice
      onPointerMove={(e) => {
        if (!hover || e.pointerType !== "mouse") return;
        const el = itemOf(e.target);
        if (el && el !== document.activeElement && !el.hasAttribute("disabled")) el.focus({ preventScroll: true });
      }}
    >
      <div ref={run} className="m-cable-run" aria-hidden="true">
        <svg width="62" height="1500" viewBox="0 0 62 1500">
          <g className="m-cable-plug">
            <path d="M10 -20V1457Q10 1485 32 1485" fill="none" stroke="#9c6b0c" strokeWidth="9" />
            <path d="M10 -20V1457Q10 1485 32 1485" fill="none" stroke="#ffc845" strokeWidth="6.5" />
            <path d="M8.6 -20V1457Q8.6 1483 32 1483.4" fill="none" stroke="#ffe08e" strokeWidth="1.4" />
            <path d="M30 1478h8v14h-8z" fill="#2c3a38" />
            <path d="M37 1475h14v20H37z" fill="#e8eee9" stroke="#5b6d68" strokeWidth="1" />
            <path d="M39.5 1475v-3h8v3" fill="#c5d0ca" stroke="#5b6d68" strokeWidth="1" />
            <path d="M46 1479h5M46 1482h5M46 1485h5M46 1488h5M46 1491h5" stroke="#d2a13a" strokeWidth="1.2" />
          </g>
        </svg>
      </div>
      {children}
    </nav>
  );
}

function Port() {
  return (
    <svg className="m-port" viewBox="0 0 34 28" aria-hidden="true">
      <path d="M1 1h32v26H1z" fill="#dfe5da" stroke="#0f302d" strokeOpacity=".55" />
      <path d="M1.5 26.5h31V2" fill="none" stroke="#9eab9f" strokeWidth="1" />
      <path d="M6 7h5V4h12v3h5v15H6z" fill="#101a19" />
      <path d="M10 18.5v3M13 18.5v3M16 18.5v3M19 18.5v3M22 18.5v3" stroke="#c79a3c" strokeWidth="1.3" />
      <circle className="led" cx="29.6" cy="3.9" r="1.9" />
    </svg>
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
      <Port />
      <span className="m-opt-text">{label}{detail && <small>{detail}</small>}</span>
    </button>
  );
}
