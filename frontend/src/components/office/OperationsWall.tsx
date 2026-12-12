import { memo } from "react";
import type { Service } from "../../types/game";
import IsoBox from "./IsoBox";
import IsoFaceDecal from "./IsoFaceDecal";
import { useLightScope } from "./lightingBus";

const STATUS_COLOR = { healthy: "#63ece1", degraded: "#ffc455", down: "#fa7773" } as const;

// Use a common time axis for all five tiles on the wall. Each bar corresponds to a real sample.
function Trace({ samples, color }: { samples: number[]; color: string }) {
  const values = samples.slice(-10);
  const peak = Math.max(150, ...values);
  return (
    <g fill={color}>
      {values.map((value, i) => {
        const height = Math.max(1, (value * 13) / peak);
        return <rect key={i} x={3 + 3 * (10 - values.length + i)} y={27 - height} width={2} height={height} rx=".5" />;
      })}
    </g>
  );
}

interface Props {
  upgrades: string[];
  services: Service[];
  history: Record<string, number[]>;
}

const OperationsWall = memo(function OperationsWall({ upgrades, services, history }: Props) {
  const scope = useLightScope();
  const tracing = upgrades.includes("apm_tracing");
  const predictive = upgrades.includes("predictive_anomaly_detection");
  const cicd = upgrades.includes("automated_cicd");
  const mirrored = upgrades.includes("multi_az_clusters");

  return (
    <g pointerEvents="none" ref={scope}>
      <IsoBox x={10.6} y={-0.4} z={1.12} w={6.4} d={0.1} h={1.17} color="#11253b" stroke="#547182" highlightTop />
      <IsoFaceDecal x={10.6} y={-0.3} z={2.29} axis="x">
        <g shapeRendering="geometricPrecision">
          <rect x="3" y="3" width="199" height="59" rx="3" fill="#091d2d" />
          <rect x="3" y="3" width="199" height="59" rx="3" fill="#1788a0" style={{ opacity: "calc(.06 + .18 * var(--night))" }} />
          <path d="M11 18l5 -10h3l-2 5h4l-6 8 1 -5z" fill="#ffcc6c" />
          <text x="26" y="18" fontFamily="monospace" fontSize="11" fontWeight="bold" letterSpacing="1.5" fill="#d4f5fb">INCIDENT ZERO</text>
          <path d="M118 15h13l3 -5 4 10 3 -7 2 2h8" fill="none" stroke="#6de7ed" strokeWidth="1.6" />
          {tracing && <text x="159" y="18" fill="#72ffff" fontFamily="monospace" fontSize="9" data-upgrade="apm_tracing">APM</text>}
          {predictive && (
            <g transform="translate(189 14)" data-upgrade="predictive_anomaly_detection">
              <circle r="8" stroke="#6fcba3" fill="none" />
              <circle r="3" fill="#7beaa4" />
              <path className="radar-sweep" d="M0 0V-8A8 8 0 0 0 -8 0Z" fill="#8ff5b3" opacity=".7" />
            </g>
          )}
          {services.slice(0, 5).map((service, i) => (
            <g key={service.id} transform={`translate(${8 + i * 38} 24)`}>
              <rect width="36" height="33" fill="#123245" rx="2" />
              <circle cx="5" cy="6" r="2" fill={STATUS_COLOR[service.status]} />
              <text x="10" y="9" fontFamily="monospace" fontSize="6" fill="#ddf9ff">{Math.round(service.latency_ms)}ms</text>
              {tracing
                ? <Trace samples={history[service.id] ?? []} color={STATUS_COLOR[service.status]} />
                : <path d="M4 17H30M4 21H19M4 25H25" stroke="#4f8292" strokeWidth="1.5" />}
              <rect x="2" y="30" width="32" height="1.4" fill={STATUS_COLOR[service.status]} />
            </g>
          ))}
        </g>
      </IsoFaceDecal>

      {cicd && (
        <g data-upgrade="automated_cicd" className="hardware-install">
          <IsoBox x={17.15} y={-0.4} z={1.12} w={2.7} d={0.1} h={1.17} color="#182e41" highlightTop />
          <IsoFaceDecal x={17.15} y={-0.3} z={2.29} axis="x">
            <rect x="3" y="3" width="80" height="59" rx="3" fill="#062736" />
            <text x="10" y="19" fontFamily="monospace" fontWeight="bold" fontSize="10" fill="#ffda91">CI/CD</text>
            <path d="M13 40H29L40 31H60L73 40M29 40L40 49H60L73 40" stroke="#399b99" strokeWidth="2" fill="none" />
            <path className="pipeline-flow" d="M13 40H29L40 31H60L73 40" stroke="#85fff4" strokeWidth="2" strokeDasharray="5 70" fill="none" />
            <path d="M10 40h6 M37 31h6 M37 49h6 M57 31h6 M57 49h6 M70 40h6" strokeWidth="6" stroke="#65e3ba" />
          </IsoFaceDecal>
        </g>
      )}

      {mirrored && (
        <g data-upgrade="multi_az_clusters" className="hardware-install">
          {[0, 1].map((n) => (
            <g key={n}>
              <IsoBox x={5.6 + n} y={-0.32} z={0.03} w={0.9} d={0.52} h={1.6} color="#243b50" highlightTop />
              <IsoFaceDecal x={5.6 + n} y={0.2} z={1.63} axis="x">
                <rect x="2" y="3" width="24" height="84" rx="2" fill="#102339" />
                <text x="4" y="13" fill="#8cffff" fontFamily="monospace" fontSize="8">AZ·{n + 1}</text>
                {Array.from({ length: 7 }, (_, j) => (
                  <g key={j} transform={`translate(4 ${18 + j * 10})`}>
                    <rect width="20" height="7" rx="1" fill="#355564" />
                    <path d="M2 3h9" stroke="#0e263a" strokeWidth="2" />
                    <circle cx="16" cy="3" r="1.4" fill="#76fbe5" />
                  </g>
                ))}
              </IsoFaceDecal>
            </g>
          ))}
        </g>
      )}
    </g>
  );
});

export default OperationsWall;
