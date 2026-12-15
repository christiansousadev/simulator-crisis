import { memo, useCallback } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { EmissiveContent, FloorLightUnderlay, InteriorNightGlow, OfficeSheet } from "./AmbientLight";
import { ExteriorGlow, ExteriorGlowDefs, ExteriorPark, ExteriorParked, ExteriorSheet, ExteriorSidewalks, RainGround, SunShadows } from "./ExteriorGrounds";
import { useSceneAmbience } from "./lightingBus";
import { StreetLamps, StreetVehicles, StreetWalkers, useStreetLife, type StreetController } from "./streetLayer";
import { VehicleDefs } from "./vehicles";
import { WorldLayer } from "./worldLayer";

// THE SCENE'S LIGHT AND STREET LAYERS, stacked around the two office svgs:
//
//   office-scene-background   static: ground, floor, walls, parked cars          (no lighting variable)
//   <SceneUnderlay/>          floor-light: daylight shafts, incident floor pools  (sparse, reads vars)
//   office-scene-svg          the interior, people, near-plaza furniture
//   <SceneOverlays/>          wet:     rain on the ground (rain days only; sparse, reads vars)
//                             street:  traffic, pedestrians, parked cars, far sidewalks, park (NO
//                               lighting variable; the shared traffic loop moves single transforms)
//                             shade-exterior / shade-office / tint: FLAT sheets whose OPACITY is the
//                               only thing that changes (compositor-only, no raster); the tint's colour
//                               is quantized and changes a few times a day
//                             glow:    street lamps, office spill, lamp / desk / server pools, glazing
//                               reflections, monitors, rack LEDs, incident lights, vehicle lamps
//                               (sparse, reads vars) -- above the shade, so it cuts through the dark
//
// Every layer is its own <svg> (own compositor layer) following the office camera (worldLayer.tsx).

export const SceneUnderlay = memo(function SceneUnderlay() {
  return (
    <WorldLayer name="floor-light" scope>
      <FloorLightUnderlay />
    </WorldLayer>
  );
});

function StreetContent({ ctl, version }: { ctl: StreetController | null; version: number }) {
  return (
    <>
      <VehicleDefs />
      <SunShadows casters="street" />
      <ExteriorParked />
      {ctl && <StreetVehicles ctl={ctl} version={version} />}
      <ExteriorSidewalks />
      {ctl && <StreetWalkers ctl={ctl} version={version} park={false} />}
      <ExteriorPark />
      {ctl && <StreetWalkers ctl={ctl} version={version} park />}
    </>
  );
}

const NIGHT_EXTERIOR = "#0c1428";
const NIGHT_OFFICE = "#0a1226";

const ShadeExterior = memo(function ShadeExterior() {
  return (
    <WorldLayer name="shade-exterior" above light="shadeExterior">
      <ExteriorSheet id="izs-night" color={NIGHT_EXTERIOR} />
    </WorldLayer>
  );
});

const ShadeOffice = memo(function ShadeOffice() {
  return (
    <WorldLayer name="shade-office" above light="shadeOffice">
      <OfficeSheet color={NIGHT_OFFICE} />
    </WorldLayer>
  );
});

const Tint = memo(function Tint() {
  return (
    <WorldLayer name="tint" above light="tint">
      <ExteriorSheet id="izs-tint" color="var(--tint)" />
      <OfficeSheet color="var(--tint)" />
    </WorldLayer>
  );
});

export const SceneOverlays = memo(function SceneOverlays() {
  const reduced = useReducedMotion();
  const { traffic, rainDay } = useSceneAmbience();
  const { ctl, version } = useStreetLife(traffic && !reduced);
  const probe = useCallback((el: SVGGElement | null) => ctl?.setProbe(el), [ctl]);
  return (
    <>
      {/* wet ground under the traffic: its own sparse layer, mounted on rain days only */}
      {rainDay && (
        <WorldLayer name="wet" above scope>
          <RainGround ripples={!reduced} />
        </WorldLayer>
      )}
      <WorldLayer name="street" above>
        <g ref={probe} data-testid="street-layer" pointerEvents="none">
          <StreetContent ctl={ctl} version={version} />
        </g>
      </WorldLayer>
      <ShadeExterior />
      <ShadeOffice />
      <Tint />
      <WorldLayer name="glow" above scope>
        <ExteriorGlowDefs />
        <VehicleDefs />
        <InteriorNightGlow />
        <ExteriorGlow rain={rainDay} />
        <EmissiveContent />
        {ctl && <StreetLamps ctl={ctl} version={version} />}
      </WorldLayer>
    </>
  );
});
