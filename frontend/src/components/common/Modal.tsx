import { HTMLAttributes, ReactNode, RefObject, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { usePresenceFlag } from "../../hooks/usePresence";
import { registerModal } from "../../utils/modalStack";

export type ModalLayer = "dialog" | "system" | "critical" | "tutorial";

const LAYER_Z: Record<ModalLayer, string> = {
  dialog: "z-dialog",
  system: "z-system",
  critical: "z-critical",
  tutorial: "z-tutorial",
};

const SIZE = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
  full: "max-w-6xl",
} as const;

interface ModalProps {
  open: boolean;
  // omit for a modal that must be answered (e.g. a timed CAB decision)
  onClose?: () => void;
  title?: string;
  labelledBy?: string;
  role?: "dialog" | "alertdialog";
  layer?: ModalLayer;
  size?: keyof typeof SIZE;
  backdropClass?: string;
  panelClass?: string;
  closeOnBackdrop?: boolean;
  // non-modal side drawer: no backdrop, the rest of the screen stays clickable, Tab may leave it
  docked?: boolean;
  // a full-screen place instead of a window: no panel, no backdrop, the children lay out the screen
  stage?: boolean;
  // what the window is made of: the standard panel, or a sheet of shift paperwork hung on a clip,
  // a lockout tag, or a board screwed to the wall
  material?: "panel" | "paper" | "tag" | "board";
  testId?: string;
  dataRank?: string;
  dataReduced?: boolean;
  dataOutcome?: string;
  // element to focus when the dialog opens; defaults to the first focusable control
  initialFocusRef?: RefObject<HTMLElement>;
  children: ReactNode;
}

const FOCUSABLE =
  ':is(a[href], button, input, select, textarea, [tabindex]):not(:disabled, [tabindex^="-"], [type="hidden"])';

// SHARED DIALOG SHELL: portal, backdrop, enter AND exit animation, focus trap with restore, and a
// slot in the Escape stack (the top-most dialog closes first). Header, footer and body are up to
// the caller; use <ModalHeader/>, <ModalBody/> and <ModalFooter/> for the standard layout.
export default function Modal({
  open,
  onClose,
  title,
  labelledBy,
  role = "dialog",
  layer = "dialog",
  size = "md",
  backdropClass = "iz-scrim",
  panelClass = "",
  closeOnBackdrop = true,
  docked = false,
  stage = false,
  material = "panel",
  testId,
  dataRank,
  dataReduced,
  dataOutcome,
  initialFocusRef,
  children,
}: ModalProps) {
  const { mounted, closing } = usePresenceFlag(open, stage ? 200 : 160);
  const panelRef = useRef<HTMLDivElement>(null);
  const reactId = useId();
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dismissible = Boolean(onClose);

  // slot in the Escape stack for as long as the dialog is actually open
  useEffect(() => {
    if (!open) return;
    return registerModal(reactId, dismissible ? () => onCloseRef.current?.() : null);
  }, [open, reactId, dismissible]);

  // focus management: remember what had focus, move into the dialog, hand it back on close
  useEffect(() => {
    if (!open) return;
    returnFocusTo.current = document.activeElement as HTMLElement | null;
    const focusInitial = () => {
      const panel = panelRef.current;
      // A dialog can receive keyboard focus before its opening frame runs.
      // Keep the user's current selection if they already navigated within it.
      if (!panel || panel.contains(document.activeElement)) return;
      const target = initialFocusRef?.current
        // a full-screen place opens on its first choice, not on the way out
        ?? (stage ? panel.querySelector<HTMLElement>("[data-preselected], [data-menu-item]:not([disabled])") : null)
        ?? panel.querySelector<HTMLElement>(FOCUSABLE) ?? panel;
      target.focus({ preventScroll: true });
    };
    // A confirmation can open on Enter. Give the safe answer focus before any further key.
    const raf = material === "tag" ? undefined : requestAnimationFrame(focusInitial);
    if (material === "tag") focusInitial();
    return () => {
      if (raf !== undefined) cancelAnimationFrame(raf);
      const el = returnFocusTo.current;
      if (el && document.contains(el)) el.focus({ preventScroll: true });
    };
  }, [open, initialFocusRef, stage, material]);

  if (!mounted) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    // React events from a nested portal also bubble through its parent dialog.
    if (!e.currentTarget.contains(e.target as Node)) return;
    if (e.key === "Escape" && onClose) {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || docked) return;
    const panel = panelRef.current;
    if (!panel) return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) =>
      el.tabIndex >= 0 && !el.closest("[inert]") && el.getClientRects().length > 0 && getComputedStyle(el).visibility === "visible"
    );
    if (items.length === 0) {
      e.preventDefault();
      panel.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (document.activeElement === panel) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className={
        docked
          ? `pointer-events-none fixed inset-y-0 right-0 ${LAYER_Z[layer]} flex w-full max-w-xl items-stretch justify-end p-3 pb-[calc(var(--dock-height,0px)+0.75rem)] pt-20`
          : stage ? `m-stage-scrim fixed inset-0 ${LAYER_Z[layer]}`
          : `fixed inset-0 ${LAYER_Z[layer]} flex items-center justify-center p-4 ${backdropClass} ${
              closing ? "animate-backdrop-out pointer-events-none" : "animate-backdrop-in"
            }`
      }
      data-closing={stage && closing ? "true" : undefined}
      onMouseDown={(e) => {
        if (!docked && !stage && closeOnBackdrop && onClose && e.target === e.currentTarget) onClose();
      }}
      onKeyDown={onKeyDown}
    >
      <div
        ref={panelRef}
        role={role}
        data-testid={testId}
        data-rank={dataRank}
        data-reduced={dataReduced}
        data-outcome={dataOutcome}
        aria-modal={docked ? undefined : "true"}
        aria-label={labelledBy ? undefined : title}
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={stage ? `m-stage ${panelClass}` : `${docked ? "pointer-events-auto h-full" : "max-h-[90vh]"} w-full ${docked ? "" : SIZE[size]} ${material === "paper" ? "m-paper m-clip m-window" : material === "tag" ? "m-lock-window" : material === "board" ? "m-directory" : "iz-dialog"} flex flex-col outline-none ${material === "paper" ? "" : "overflow-hidden"} ${
          closing ? "animate-modal-out" : "animate-modal-in"
        } ${panelClass}`}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}

// STANDARD FIXED HEADER: the title never scrolls away, the body below it does
export function ModalHeader({
  title,
  id,
  icon,
  onClose,
  closeLabel = "Close",
  children,
  className = "",
}: {
  title: string;
  id?: string;
  icon?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`iz-dialog-header flex items-center justify-between gap-3 px-5 py-3.5 shrink-0 ${className}`}>
      <div className="flex items-center gap-2.5 min-w-0">
        {icon}
        <h2 id={id} className="iz-title text-[1.0625rem] leading-tight truncate">
          {title}
        </h2>
        {children}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="iz-icon-btn -mr-1.5 rounded-full text-ink-400"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      )}
    </div>
  );
}

// extra div attributes (id, role="tabpanel", aria-*) pass straight through, so a body can also be
// the panel a tablist controls
export function ModalBody({ children, className = "", ...rest }: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div {...rest} className={`flex-1 min-h-0 overflow-y-auto ${className}`}>
      {children}
    </div>
  );
}

export function ModalFooter({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`iz-dialog-footer flex items-center justify-end gap-2 px-5 py-3 shrink-0 ${className}`}>
      {children}
    </div>
  );
}
