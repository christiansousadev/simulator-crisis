import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import {
  GlassCoffeeTable,
  GroundShadow,
  LobbyArmchair,
  LogoPartitionWall,
  OfficePlant,
  ReceptionDesk,
  ReceptionMonitor,
  Rug,
  SecurityTurnstile,
  WaterCooler,
} from "./OfficeProps";
import { ChairSeat } from "./EngineerDesk";
import { ContractVisit } from "./ContractScene";
import { IsoCylinder } from "./IsoBox";
import { project } from "./isoMath";
import { COUNTER_TOP_Z, SEAT_Z, SOFA_SEAT_Z } from "./officeGeometry";
import OfficeWorker from "./OfficeWorker";
import { useRosterStage } from "./rosterStage";
import { supportReceptionVisitors } from "./supportEvents";

// how long the receptionist beams after a new hire checks in
const GREETING_MS = 2600;

interface ReceptionLobbyProps {
  originX: number;
  originY: number;
}

function WaitingVisitor({ originX, originY, slot }: ReceptionLobbyProps & { slot: number }) {
  const t = useTranslation();
  const support = useGameStore((s) => s.telemetry.support?.mode_id === "help_desk" ? s.telemetry.support : null);
  const visitor = supportReceptionVisitors(support).find((person) => person.seat === slot);
  if (!visitor) return null;
  const title = t.support.deck.card[visitor.code].title;
  return (
    <OfficeWorker
      x={originX + 2.81} y={originY + 0.61 + slot} z={SOFA_SEAT_Z + 0.02}
      seedKey={visitor.key} actor="support-visitor" role="visitor" seated
      heading={slot === 0 ? "sw" : "ne"} activity={slot === 0 ? "wait" : "listen"}
      name={visitor.name ?? title} workerStatusText={title} badge={visitor.code === "new_hires"}
      lookAt={{ x: originX + 0.78, y: originY - 0.1 }}
    />
  );
}

// CORPORATE ENTRANCE LOBBY: RECEPTION COUNTER, SECURITY TURNSTILES AND A VISITOR WAITING LOUNGE
export default function ReceptionLobby({ originX, originY }: ReceptionLobbyProps) {
  const t = useTranslation();
  const isMarbleDesk = useGameStore((s) => s.telemetry.unlocked_cosmetics?.includes("marble_reception_desk") ?? false);
  // she only perks up (with the star badge) when a new hire actually reaches her desk
  const checkIns = useRosterStage((s) => s.checkIns);
  const [greeting, setGreeting] = useState(false);
  const seenCheckIns = useRef(checkIns);
  useEffect(() => {
    if (checkIns === seenCheckIns.current) return;
    seenCheckIns.current = checkIns;
    setGreeting(true);
    const timer = setTimeout(() => setGreeting(false), GREETING_MS);
    return () => clearTimeout(timer);
  }, [checkIns]);
  const orchid = project(originX + 1.25, originY + 0.42, COUNTER_TOP_Z + 0.12);

  return (
    <g>
      <GroundShadow x={originX + 1.0} y={originY + 0.6} rx={30} ry={14} />

      {/* security checkpoint guarding the approach from the main corridor */}
      <SecurityTurnstile x={originX - 1.8} y={originY + 0.35} />

      {/* logo feature wall anchors the counter and screens the back office beyond it */}
      <LogoPartitionWall x={originX + 0.1} y={originY - 0.38} />
      <OfficePlant x={originX + 1.25} y={originY - 0.45} kind="snake" />

      {/* the receptionist sits in a chair behind the counter, facing the visitors */}
      <ChairSeat cx={originX + 0.78} cy={originY - 0.1} ergonomic tone="#3f7f7a" facing="+y" />
      <OfficeWorker
        x={originX + 0.78}
        y={originY - 0.1}
        z={SEAT_Z}
        shirtColor="#be185d"
        hairColor="#3f2e25"
        role="casual"
        seated
        mood={greeting ? "happy" : "idle"}
        name={t.officeLife.receptionist}
        badge
      />
      <ReceptionMonitor x={originX + 0.52} y={originY + 0.04} z={0.42} />
      <ReceptionDesk x={originX} y={originY} isMarble={isMarbleDesk} />
      {/* a bowl of visitor badges and a little orchid on the ledge */}
      <IsoCylinder x={originX + 0.3} y={originY + 0.42} z={COUNTER_TOP_Z} r={0.05} h={0.03} color="#e9e2d6" />
      <IsoCylinder x={originX + 1.25} y={originY + 0.42} z={COUNTER_TOP_Z} r={0.035} h={0.06} color="#f6f1e7" gloss={false} />
      <ellipse cx={orchid.x} cy={orchid.y} rx={3.2} ry={2} fill="#e9a6d0" />

      <WaterCooler x={originX + 1.9} y={originY + 0.6} />
      <OfficePlant x={originX - 0.6} y={originY + 1.5} />
      <OfficePlant x={originX + 2.3} y={originY + 1.9} />

      {/* visitor waiting lounge: two facing armchairs around a low table with magazines */}
      <Rug x={originX + 2.45} y={originY + 0.3} w={1.15} d={1.65} field="#d8cdb9" border="#b8a68c" />
      <LobbyArmchair x={originX + 2.6} y={originY + 0.4} facing="+y" />
      <WaitingVisitor originX={originX} originY={originY} slot={0} />
      <GlassCoffeeTable x={originX + 2.95} y={originY + 0.85} />
      <LobbyArmchair x={originX + 2.6} y={originY + 1.4} facing="-y" />
      <WaitingVisitor originX={originX} originY={originY} slot={1} />
      <ContractVisit originX={originX} originY={originY} />
    </g>
  );
}
