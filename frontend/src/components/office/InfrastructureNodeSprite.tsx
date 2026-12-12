import type { CSSProperties } from "react";
import { memo, useEffect, useMemo, useState } from "react";
import { useGameStore } from "../../store/useGameStore";
import { InfrastructureNode, Service } from "../../types/game";
import IsoBox from "./IsoBox";
import { NODE_COLORS } from "./buildGhost";
import { rackGridPosition } from "./ServerRoom";
import IsoFaceDecal from "./IsoFaceDecal";
import { project } from "./isoMath";
import "./officeLife.css";

interface InfrastructureNodeSpriteProps {
  node: InfrastructureNode;
  services: Service[];
  serverRoomOriginX: number;
  serverRoomOriginY: number;
}

const DROP_RING_MS = 1050;
const BADGE = { redis_cache: "R", kafka_queue: "K", db_read_replica: "DB", nginx_lb: "LB" } as const;

// PLACED BUILD-MODE HARDWARE MODULE PLUS AN ANIMATED DATA-PULSE CABLE BACK TO ITS TARGET RACK. a module
// placed while build mode is open drops in from above and lands with a ring; one that was already
// there when the office loaded just appears.
function InfrastructureNodeSprite({ node, services, serverRoomOriginX, serverRoomOriginY }: InfrastructureNodeSpriteProps) {
  const config = useMemo(() => {
    try {
      return JSON.parse(node.config_json) as { target_service_id: string; producer_service_id: string | null };
    } catch {
      return null;
    }
  }, [node.config_json]);

  // build mode is only ever on while the player is placing nodes, so it marks a fresh placement
  const [fresh] = useState(() => useGameStore.getState().buildModeActive);
  const [ringShown, setRingShown] = useState(fresh);
  useEffect(() => {
    if (!ringShown) return;
    const timer = setTimeout(() => setRingShown(false), DROP_RING_MS);
    return () => clearTimeout(timer);
  }, [ringShown]);

  if (!config) return null;
  const target = rackGridPosition(config.target_service_id, services, serverRoomOriginX, serverRoomOriginY);
  if (!target) return null;
  const producer = config.producer_service_id
    ? rackGridPosition(config.producer_service_id, services, serverRoomOriginX, serverRoomOriginY)
    : null;
  const { grid_x: x, grid_y: y } = node;
  const color = NODE_COLORS[node.node_type] ?? "#64748b";
  const landing = project(x + 0.24, y + 0.2, 0.02);

  return (
    <g pointerEvents="none" data-module={node.node_type}>
      {[target, producer].map((rack, i) => {
        if (!rack) return null;
        const port = project(rack.x + 0.28, rack.y + 0.55, 0.13);
        const cable = `M${landing.x} ${landing.y} C${landing.x + 14} ${landing.y - 6} ${port.x - 15} ${port.y + 17} ${port.x} ${port.y}`;
        return (
          <g key={i}>
            <path d={cable} stroke="#10263b" strokeWidth="3.3" fill="none" />
            <path d={cable} stroke={color} strokeWidth="1.25" fill="none" opacity=".7" />
            <path d={cable} stroke="#d1fdff" strokeWidth="1.4" fill="none" strokeDasharray="5 70"
              className="pipeline-flow motion-only" style={{ animationDirection: i ? "reverse" : "normal" }} />
            <circle cx={port.x} cy={port.y} r="2.2" fill={color} stroke="#163048" />
          </g>
        );
      })}
      <ellipse cx={landing.x} cy={landing.y + 2} rx="18" ry="8" fill="#06172b" opacity=".45" />
      {ringShown && (
        <ellipse
          cx={landing.x}
          cy={landing.y}
          rx={20}
          ry={10}
          fill="none"
          stroke={color}
          strokeWidth={1.4}
          className="ol-ripple motion-only"
          style={{ "--ol-ripple-delay": "0.35s", "--ol-ripple-dur": "0.6s", transformBox: "fill-box", transformOrigin: "center" } as CSSProperties}
        />
      )}
      <g className={fresh ? "ol-drop-in hardware-install" : undefined}>
        <IsoBox x={x} y={y} z={0.02} w={0.48} d={0.4} h={0.32} color="#28495b" stroke="#0c2038" />
        <IsoBox x={x} y={y} z={0.34} w={0.48} d={0.4} h={0.06} color={color} highlightTop />
        <IsoFaceDecal x={x} y={y + 0.4} z={0.34} axis="x">
          <rect x="1" y="2" width="13" height="11" rx="1.5" fill="#091c30" />
          <text x="7.5" y="10" textAnchor="middle" fontFamily="monospace" fontSize="7" fontWeight="bold" fill={color}>{BADGE[node.node_type]}</text>
          <path d="M2 15h4m2 0h4" stroke={color} strokeWidth="1.6" />
        </IsoFaceDecal>
        <IsoFaceDecal x={x + 0.48} y={y + 0.4} z={0.34} axis="y">
          <path d="M2 3h9M2 6h9M2 9h9M2 12h9" stroke="#0b1e31" strokeWidth="1.6" />
          <circle cx="9" cy="15" r="1.2" fill="#9afdc5" />
        </IsoFaceDecal>
      </g>
    </g>
  );
}

export default memo(InfrastructureNodeSprite);
