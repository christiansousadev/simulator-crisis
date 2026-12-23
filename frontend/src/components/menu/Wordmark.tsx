// THE SIGN IN RECEPTION. "Incident" and "Zero" are cut letters screwed to the wall; the last letter is
// the leaf of a "days without incidents" counter, which is also the game's symbol. On the title it
// turns from 1 to 0 once, when the shift is about to begin; everywhere else it simply reads zero.
export default function Wordmark({ flip = false, as: Tag = "h1", className = "" }: { flip?: boolean; as?: "h1" | "p"; className?: string }) {
  return (
    <Tag className={`m-sign ${className}`} aria-label="IncidentZero">
      <span className="m-sign-line" aria-hidden="true">Incident</span>
      <span className="m-sign-line" aria-hidden="true">Zer<FlapZero flip={flip} /></span>
    </Tag>
  );
}

export function FlapZero({ flip = false }: { flip?: boolean }) {
  return (
    <span className="m-flap" data-flip={flip}>
      <i className="top"><b>0</b></i>
      <i className="low"><b>{flip ? <span className="motion-only">1</span> : "0"}</b></i>
      <i className="turn-low"><b>0</b></i>
      <i className="turn-top"><b>1</b></i>
    </span>
  );
}
