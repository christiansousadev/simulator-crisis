import { memo } from "react";
import type { SupportDifficulty } from "../../../types/support";
import { SceneCanvas, Dim, Pool } from "./kit";
import { AcademySet, CareerSet, ClassicSet, CrisisSet, DailySet, FieldSet, HelpDeskSet, InvestigationSet, IspSet, ManagementSet, NightSet, PromotionSet, ResultSet, ServicesSet, SurvivalSet, TimeAttackSet, type SetProps } from "./sets";

// ONE SCENE PER GAME. Only the scene on show is mounted; the catalog swaps it, it never stacks them.
const SETS: Record<string, (p: SetProps) => JSX.Element> = {
  help_desk: HelpDeskSet,
  technical_investigation: InvestigationSet,
  field_support: FieldSet,
  night_shift: NightSet,
  it_management: ManagementSet,
  isp_support: IspSet,
  managed_services: ServicesSet,
  crisis_room: CrisisSet,
  time_attack: TimeAttackSet,
  survival: SurvivalSet,
  career: CareerSet,
  result: ResultSet,
  promotion: PromotionSet,
  daily: DailySet,
  classic: ClassicSet,
  academy_triage: (p) => <AcademySet {...p} lesson="triage" />,
  academy_diagnosis: (p) => <AcademySet {...p} lesson="evidence" />,
  academy_visit: (p) => <AcademySet {...p} lesson="field" />,
};
export const SCENE_IDS = Object.keys(SETS);

function ModeScene({ modeId, level, label, view, shift, className, ...props }: SetProps & { modeId: string; level?: SupportDifficulty; label?: string; view?: readonly [number, number, number, number]; shift?: number; className?: string }) {
  const Set = SETS[modeId] ?? HelpDeskSet;
  return (
    <SceneCanvas label={label} view={view} shift={shift} className={className}>
      <Set level={level} {...props} />
      {/* the level changes the light of the same room: a warm lamp for learning, a red corner for chaos */}
      {level === "intern" && <Pool x={1.6} y={2.2} z={0.6} rx={330} ry={230} strength={0.26} />}
      {level === "chaos" && <><Dim color="#200d18" amount={0.24} /><Pool x={5.6} y={0.6} z={1.2} rx={230} ry={170} tone="red" strength={0.5} className="ms-alarm" /></>}
    </SceneCanvas>
  );
}
export default memo(ModeScene);
