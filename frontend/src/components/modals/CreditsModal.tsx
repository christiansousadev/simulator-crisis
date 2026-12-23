import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { FRONTEND_VERSION } from "../../utils/appInfo";
import ModeScene from "../menu/scenes/ModeScene";
import Stage from "../menu/Stage";
import Wordmark from "../menu/Wordmark";

const TECH = ["FastAPI", "React", "TypeScript", "Zustand", "Tailwind CSS", "SVG", "Web Audio API"];

// CREDITS: the sign, the team after hours, and the text readable from the first second (the old roll
// opened on an empty window and made the player wait for it).
export default function CreditsModal() {
  const t = useTranslation();
  const open = useGameStore((s) => s.creditsOpen);
  const close = useGameStore((s) => s.closeCredits);
  return (
    <Stage
      open={open}
      onClose={close}
      title={t.titleScreen.credits}
      layer="system"
      className="m-credits"
      back={{ label: t.common.close, onClick: close }}
      heading={<><Wordmark as="p" /><p className="m-sign-sub">{t.flow.productLine}</p></>}
      wall={
        <div className="m-brief">
          <p>{t.credits.body}</p>
          <dl>
            <div><dt>{t.flow.creditsPractice}</dt>{t.flow.creditsPracticeLines.map((line) => <dd key={line}>{line}</dd>)}</div>
            <div><dt>{t.flow.creditsTech}</dt><dd>{TECH.join(", ")}</dd></div>
            <div><dt>{t.flow.creditsThanks}</dt><dd>{t.flow.creditsThanksLine}</dd></div>
          </dl>
        </div>
      }
      foot={<span>v{FRONTEND_VERSION}</span>}
      view={<ModeScene modeId="promotion" />}
    />
  );
}
