import type { MouseEvent } from "react";
import { memo } from "react";
import { useGameStore } from "../../store/useGameStore";
import { Service } from "../../types/game";
import { getHourOfDay } from "../../utils/officeClock";
import EngineerDesk, { ChairBackrest, ChairSeat, DeskAssembly, DeskChairBack, DeskPedestal, deskSeed } from "./EngineerDesk";
import HuddleSpace from "./HuddleSpace";
import { BeanBag, Credenza, FABRIC, GroundShadow, OfficePlant } from "./OfficeProps";
import IsoBox from "./IsoBox";
import RosterDirector from "./RosterDirector";
import RosterWalkers from "./RosterWalkers";
import { DESK_ORDER, DESK_SLOTS, RESERVE_SLOTS, SEAT_OFFSET } from "./officeGeometry";
import { isLampHour } from "./officeLifeUtils";
import { useRosterStage } from "./rosterStage";
import { reserveSeatNodeId } from "./waypointGraph";

interface EngineeringFloorProps {
  originX: number;
  originY: number;
  services: Service[];
  selectedServiceId: string | null;
  onSelect: (serviceId: string) => void;
  onHoverService: (serviceId: string, evt: MouseEvent) => void;
  onLeaveService: () => void;
}

// a reserve desk: where an engineer without a service desk sits (an unassigned hire, or a second
// engineer on a service). it is bare until somebody takes it, its screens light once they sit down
const ReserveDesk = memo(function ReserveDesk({ x, y, index }: { x: number; y: number; index: number }) {
  const occupied = useRosterStage((s) => s.walkers.some((w) => w.seated && w.nodeId === reserveSeatNodeId(index)));
  const lampOn = useGameStore((s) => isLampHour(getHourOfDay(s.telemetry.tick)));
  const ergonomic = useGameStore((s) => s.telemetry.purchased_upgrades.includes("ergonomic_chairs"));
  return (
    <g data-reserve-desk={index}>
      <GroundShadow x={x + 0.55} y={y + 0.5} rx={24} ry={11} />
      <DeskAssembly
        x={x}
        y={y}
        seed={deskSeed(`reserve-${index}`)}
        screen={occupied ? "#38bdf8" : null}
        screensaver={false}
        finish="laminate"
        clutter={occupied ? 2 : 0}
        lampOn={lampOn && occupied}
        monitorSeed={index * 5}
      />
      <ChairSeat cx={x + SEAT_OFFSET.x} cy={y + SEAT_OFFSET.y} ergonomic={ergonomic} />
    </g>
  );
});

// second pass for a reserve desk: chair back and pedestal, drawn after the band its seat is in
const ReserveChairBack = memo(function ReserveChairBack({ x, y, index }: { x: number; y: number; index: number }) {
  const ergonomic = useGameStore((s) => s.telemetry.purchased_upgrades.includes("ergonomic_chairs"));
  return (
    <g pointerEvents="none">
      <ChairBackrest cx={x + SEAT_OFFSET.x} cy={y + SEAT_OFFSET.y} ergonomic={ergonomic} />
      <DeskPedestal x={x} y={y} seed={deskSeed(`reserve-${index}`)} finish="laminate" />
    </g>
  );
});

// BAY DRESSING THAT GROWS WITH THE TEAM: a storage credenza under the operations wall and planters
// by the pods from day one; more greenery and a bean-bag corner once the team grows.
const BayDecor = memo(function BayDecor({ originX, originY }: { originX: number; originY: number }) {
  const team = useGameStore((s) => Math.min(8, s.telemetry.engineers.length));
  return (
    <g pointerEvents="none">
      <Credenza x={originX + 0.9} y={originY - 0.92} len={2.6} />
      <Credenza x={originX + 4.3} y={originY - 0.92} len={1.6} body="#d8d1c5" />
      {/* planter trough closing the end of the pod */}
      <IsoBox x={originX + 7.4} y={originY + 2.65} w={0.28} d={0.55} h={0.3} color="#8a5a3c" chamfer />
      <OfficePlant x={originX + 7.39} y={originY + 2.55} z={0.12} kind="snake" small />
      <OfficePlant x={originX + 7.39} y={originY + 2.85} z={0.12} kind="fiddle" small />
      {team >= 3 && <OfficePlant x={originX + 8.1} y={originY + 2.7} kind="fiddle" />}
      {team >= 5 && (
        <>
          <BeanBag x={originX + 8.9} y={originY + 4.1} color={FABRIC.mustard} />
          <BeanBag x={originX + 9.5} y={originY + 4.45} color={FABRIC.teal} />
        </>
      )}
      {team >= 7 && <OfficePlant x={originX + 10.2} y={originY + 3.7} kind="palm" />}
    </g>
  );
});

// OPEN-SPACE ENGINEERING BAY: ONE DESK PER SERVICE PLUS RESERVE DESKS, AND THE ROSTER THAT WALKS BETWEEN THEM.
// painted back to front, one band per desk row:
//   desks + chair seats  ->  the roster band holding that row's seats  ->  chair backs of that row
// so a seated engineer sits *in* the chair (seat under the body, back and near armrest in front).
// The huddle space sits between the first row's band and the pods.
function EngineeringFloor({ originX, originY, services, onSelect, selectedServiceId, onHoverService, onLeaveService }: EngineeringFloorProps) {
  const byId = new Map(services.map((s) => [s.id, s]));
  const orderedIds = [
    ...DESK_ORDER.filter((id) => byId.has(id)),
    ...services.map((s) => s.id).filter((id) => !(DESK_ORDER as readonly string[]).includes(id)),
  ];

  const desks = orderedIds.map((id, i) => ({ service: byId.get(id), slot: DESK_SLOTS[i], row: i < 3 ? 1 : 2 }));
  const renderDesk = (entry: (typeof desks)[number]) => {
    if (!entry.service || !entry.slot) return null;
    return (
      <EngineerDesk
        key={entry.service.id}
        service={entry.service}
        x={originX + entry.slot.x}
        y={originY + entry.slot.y}
        selected={selectedServiceId === entry.service.id}
        onSelect={onSelect}
        onHover={onHoverService}
        onLeave={onLeaveService}
      />
    );
  };
  const renderBack = (entry: (typeof desks)[number]) => {
    if (!entry.service || !entry.slot) return null;
    return <DeskChairBack key={entry.service.id} serviceId={entry.service.id} x={originX + entry.slot.x} y={originY + entry.slot.y} />;
  };

  return (
    <g>
      <RosterDirector />
      <BayDecor originX={originX} originY={originY} />
      {desks.filter((d) => d.row === 1).map(renderDesk)}
      <RosterWalkers band="w0" onSelect={onSelect} />
      {desks.filter((d) => d.row === 1).map(renderBack)}
      <HuddleSpace />
      {desks.filter((d) => d.row === 2).map(renderDesk)}
      <RosterWalkers band="w1" onSelect={onSelect} />
      {desks.filter((d) => d.row === 2).map(renderBack)}
      {RESERVE_SLOTS.map((slot, i) => (
        <ReserveDesk key={i} x={originX + slot.x} y={originY + slot.y} index={i} />
      ))}
      <RosterWalkers band="w2" onSelect={onSelect} />
      {RESERVE_SLOTS.map((slot, i) => (
        <ReserveChairBack key={i} x={originX + slot.x} y={originY + slot.y} index={i} />
      ))}
    </g>
  );
}

export default memo(EngineeringFloor);
