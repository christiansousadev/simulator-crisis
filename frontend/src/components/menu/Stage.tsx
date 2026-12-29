import { ReactNode, RefObject, startTransition, useEffect, useState } from "react";
import Modal from "../common/Modal";
import { useCoversOffice } from "../../store/useSceneCover";
import { BackKey } from "./Key";
import "./menu.css";

// how long the screen takes to close over the office (m-fade-in)
const COVER_MS = 170;

// A FULL-SCREEN PLACE. The reception wall stays exactly where it is on the title; only what is mounted
// on it and the view at its right change, so going from screen to screen never feels like windows
// opening. `view` is the live scene, `board` the ledge under it.
export default function Stage({ open, onClose, labelledBy, title, initialFocusRef, back, heading, wall, foot, view, sheet, board, testId, dataRank, dataReduced, dataOutcome, className = "", wide = false, through = false, layer }: {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  title?: string;
  initialFocusRef?: RefObject<HTMLElement>;
  back?: { label: string; onClick: () => void; testId?: string };
  heading: ReactNode;
  wall: ReactNode;
  foot?: ReactNode;
  view?: ReactNode;
  /** paperwork hanging in front of the scene */
  sheet?: ReactNode;
  board?: ReactNode;
  testId?: string;
  dataRank?: string;
  dataReduced?: boolean;
  dataOutcome?: string;
  className?: string;
  wide?: boolean;
  /** the running game stays in sight behind the wall (pause) */
  through?: boolean;
  layer?: "dialog" | "system" | "critical" | "tutorial";
}) {
  useCoversOffice(open && !through, COVER_MS);
  // the wall and its list are painted first and take input at once. The scene is a thousand shapes: it
  // is built once the office behind has gone dark, so the two are never drawn in the same frame
  const [lit, setLit] = useState(false);
  useEffect(() => {
    if (!open) { setLit(false); return; }
    const timer = setTimeout(() => startTransition(() => setLit(true)), COVER_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return (
    <Modal open={open} onClose={onClose} labelledBy={labelledBy} title={title} initialFocusRef={initialFocusRef} stage layer={layer} testId={testId} dataRank={dataRank} dataReduced={dataReduced} dataOutcome={dataOutcome} panelClass={`${className} ${sheet ? "m-has-sheet" : ""} ${through ? "m-through" : ""}`}>
      <div className="m-wall" data-wide={wide || undefined}>
        <header className="m-stage-head">
          {back && <BackKey onClick={back.onClick} data-testid={back.testId}>{back.label}</BackKey>}
          {heading}
        </header>
        <div className="m-stage-list">{wall}</div>
        {foot && <footer className="m-skirt">{foot}</footer>}
      </div>
      <div className="m-view">
        {view && <div className="m-view-scene">{(lit || !open) && view}</div>}
        {sheet}
        {board && <div className="m-board">{board}</div>}
      </div>
    </Modal>
  );
}
