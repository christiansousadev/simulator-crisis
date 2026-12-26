import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import AmbientPerson from "./behaviour/AmbientPerson";
import { mountBand } from "./behaviour/officeLife";
import PathfindingEmployee from "./PathfindingEmployee";
import type { WalkerBand } from "./rosterPlan";
import { useRosterStage } from "./rosterStage";

interface RosterWalkersProps {
  band: WalkerBand;
  onSelect?: (serviceId: string) => void;
}

// ONE PAINTER LAYER OF THE LIVING OFFICE. The scene paints back to front, so a walking sprite is
// rendered by whichever layer sits just behind its current spot (rosterStage hands it over between
// hops). Hired engineers and the ambient cast share the layers; each kind has its own sprite.
export default function RosterWalkers({ band, onSelect }: RosterWalkersProps) {
  // the behaviour system only sends people to spots in bands somebody actually paints
  useEffect(() => mountBand(band), [band]);
  // SVG paints the last sibling on top. Sort a copy so a nearer person covers the farther one.
  const views = useRosterStage(useShallow((s) =>
    s.walkers.filter((w) => w.band === band).sort((a, b) => a.x + a.y - (b.x + b.y))
  ));
  if (views.length === 0) return null;
  return (
    <g data-walker-band={band}>
      {views.map((view) =>
        view.kind === "ambient" ? (
          <AmbientPerson key={view.id} view={view} />
        ) : (
          <PathfindingEmployee key={view.id} view={view} onSelect={onSelect} />
        )
      )}
    </g>
  );
}
