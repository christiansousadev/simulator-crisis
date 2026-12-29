import { ReactNode, RefObject, useRef } from "react";
import Modal from "../common/Modal";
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
  const initial = keepRef ?? safe;
  const tag = (
    <div className="m-lock" data-testid={testId}>
      <div className="m-lock-copy">
        <h3 id={titleId}>{title}</h3>
        <div className="m-lock-body">{body}</div>
        {children}
      </div>
      <div className="m-lock-keys">
        <Key ref={initial} tone="paper" onClick={keep.onClick} data-testid={keep.testId}>{keep.label}</Key>
        <Key tone="stop" onClick={go.onClick} disabled={go.disabled} data-testid={go.testId}>{go.label}</Key>
      </div>
    </div>
  );
  // A tag belongs to the viewport. The illustration and the briefing can each clip their children.
  return bare ? tag : (
    <Modal open role="alertdialog" material="tag" layer="critical" labelledBy={titleId}
      initialFocusRef={initial} onClose={keep.onClick} closeOnBackdrop={false}>
      {tag}
    </Modal>
  );
}
