import { useMemo } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { nodeCost, nodesForService } from "../../utils/infraNodes";

// Older saves keep their modules and effects. The inspector lists them without editing the room.
export default function InstalledHardware({ serviceId }: { serviceId: string }) {
  const t = useTranslation();
  const nodes = useGameStore((s) => s.telemetry.infrastructure_nodes);
  const views = useMemo(() => nodesForService(nodes, serviceId), [nodes, serviceId]);
  if (views.length === 0) return null;

  return (
    <div className="border-t border-slate-700/60 pt-2" data-testid="installed-hardware">
      <span className="uppercase tracking-wide text-slate-500" style={{ fontSize: 10 }}>
        {t.uiGaps.nodes.heading}
      </span>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {views.map(({ node, role }) => (
          <li key={node.id} className="rounded-md border border-slate-800 bg-slate-950/50 p-2">
            <p className="text-xs font-semibold text-slate-100">
              {t.hardware.catalog[node.node_type]?.name ?? node.node_type}
            </p>
            <p className="text-[10px] text-slate-400">
              {t.uiGaps.nodes.paid("$" + nodeCost(node.node_type).toLocaleString())}
              {role === "producer" ? " · " + t.uiGaps.nodes.asProducer : ""}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
