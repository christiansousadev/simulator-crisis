import { ReactNode, RefObject, useEffect, useRef } from "react";
import Key from "./Key";

// A DESTRUCTIVE STEP IS LOCKED OUT. The striped tag that technicians hang on a breaker before touching
// it: what will be lost in plain words, the safe answer focused, the destructive one in red.
export default function LockoutTag({ title, titleId, body, keep, go, testId, children, bare = false, keepRef }: {
  title: string;
  titleId: string;
  body: ReactNode;
  keep: { label: string; onClick: () => void; testId?: string };
  go: { label: string; onClick: () => void; testId?: string; disabled?: boolean };
  testId?: string;
  children?: ReactNode;
  /** already inside a Modal, which owns the backdrop, the dialog role and the focus */
  bare?: boolean;
  keepRef?: RefObject<HTMLButtonElement>;
}) {
  const safe = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!bare) safe.current?.focus({ preventScroll: true }); }, [bare]);
  const tag = (
      <div role={bare ? undefined : "alertdialog"} aria-labelledby={bare ? undefined : titleId} className="m-lock" data-testid={testId}>
        <h3 id={titleId}>{title}</h3>
        <div className="m-lock-body">{body}</div>
        {children}
        <div className="m-lock-keys">
          <Key ref={keepRef ?? safe} tone="paper" onClick={keep.onClick} data-testid={keep.testId}>{keep.label}</Key>
          <Key tone="stop" onClick={go.onClick} disabled={go.disabled} data-testid={go.testId}>{go.label}</Key>
        </div>
      </div>
  );
  return bare ? tag : <div className="m-lock-scrim">{tag}</div>;
}
