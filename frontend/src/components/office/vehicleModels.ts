// VEHICLE MODELS: pure data shared by the art (vehicles.tsx) and the traffic simulation (streetTraffic.ts).
// Original, generic designs (no real makes, badges or liveries). Sizes follow the world scale contract
// (ART_DIRECTION.md §4): 1 tile ≈ 1.3 m along the ground, 1 z ≈ 1.78 m up.
//
// A body is a SIDE PROFILE in (u, z) -- u along the car from the rear (0) to the nose (L), z up from the
// road -- with a rounding radius per vertex, extruded over the width W. Each profile edge carries a
// material: painted body, glass, or the underside (never drawn).

export type VehicleModel = "hatchback" | "sedan" | "suv" | "van" | "utility" | "bus" | "motorcycle";

export type EdgeMaterial = "body" | "glass" | "bottom";

export interface ProfileVertex {
  u: number;
  z: number;
  // corner rounding radius (tiles)
  r: number;
  // material of the edge from this vertex to the next one
  m: EdgeMaterial;
}

export interface WheelSpec {
  u: number;
  // radius along the ground (tiles) and up (z)
  ru: number;
  rz: number;
}

export interface VehicleSpec {
  model: VehicleModel;
  L: number;
  W: number;
  // roof height (z), used by the "never over the office floor" rule and the light placement
  H: number;
  profile: ProfileVertex[];
  // side glazing, as rounded polygons in (u, z)
  windows: Array<Array<[number, number]>>;
  // B / C pillars across the side glazing (u)
  pillars: number[];
  wheels: WheelSpec[];
  // lamp heights on the end faces (z range) and the beltline (z)
  headZ: [number, number];
  tailZ: [number, number];
  belt: number;
  // side mirror position (u), or none
  mirror?: number;
  // cruising speed range (tiles / s)
  speed: [number, number];
}

const v = (u: number, z: number, r: number, m: EdgeMaterial = "body"): ProfileVertex => ({ u, z, r, m });

const WHEEL = (u: number, scale = 1): WheelSpec => ({ u, ru: 0.26 * scale, rz: 0.19 * scale });

export const VEHICLE_SPECS: Record<Exclude<VehicleModel, "motorcycle">, VehicleSpec> = {
  hatchback: {
    model: "hatchback",
    L: 3.0,
    W: 1.3,
    H: 0.78,
    profile: [
      v(0.05, 0.11, 0.05),
      v(0, 0.38, 0.1),
      v(0.05, 0.5, 0.06, "glass"),
      v(0.16, 0.75, 0.16),
      v(1.72, 0.78, 0.28, "glass"),
      v(2.3, 0.5, 0.12),
      v(2.9, 0.42, 0.2),
      v(3.0, 0.22, 0.08),
      v(2.94, 0.11, 0.05, "bottom"),
    ],
    windows: [[[0.24, 0.52], [0.3, 0.71], [1.68, 0.74], [2.2, 0.52]]],
    pillars: [1.22],
    wheels: [WHEEL(0.56), WHEEL(2.36)],
    headZ: [0.3, 0.39],
    tailZ: [0.38, 0.5],
    belt: 0.5,
    mirror: 2.28,
    speed: [2.6, 3.3],
  },
  sedan: {
    model: "sedan",
    L: 3.5,
    W: 1.36,
    H: 0.8,
    profile: [
      v(0.05, 0.11, 0.05),
      v(0, 0.4, 0.1),
      v(0.07, 0.49, 0.08),
      v(0.62, 0.53, 0.1, "glass"),
      v(1.08, 0.78, 0.2),
      v(2.06, 0.8, 0.26, "glass"),
      v(2.66, 0.52, 0.12),
      v(3.4, 0.44, 0.2),
      v(3.5, 0.23, 0.08),
      v(3.44, 0.11, 0.05, "bottom"),
    ],
    windows: [[[0.78, 0.55], [1.12, 0.75], [2.02, 0.77], [2.56, 0.55]]],
    pillars: [1.62],
    wheels: [WHEEL(0.68), WHEEL(2.86)],
    headZ: [0.3, 0.4],
    tailZ: [0.38, 0.48],
    belt: 0.53,
    mirror: 2.62,
    speed: [2.8, 3.5],
  },
  suv: {
    model: "suv",
    L: 3.6,
    W: 1.45,
    H: 0.98,
    profile: [
      v(0.05, 0.14, 0.06),
      v(0, 0.52, 0.12),
      v(0.05, 0.64, 0.06, "glass"),
      v(0.16, 0.96, 0.16),
      v(2.42, 0.98, 0.26, "glass"),
      v(2.86, 0.64, 0.12),
      v(3.5, 0.57, 0.2),
      v(3.6, 0.3, 0.1),
      v(3.54, 0.14, 0.06, "bottom"),
    ],
    windows: [[[0.24, 0.66], [0.28, 0.92], [2.36, 0.94], [2.74, 0.66]]],
    pillars: [1.0, 1.72],
    wheels: [WHEEL(0.72, 1.12), WHEEL(2.9, 1.12)],
    headZ: [0.4, 0.5],
    tailZ: [0.52, 0.64],
    belt: 0.64,
    mirror: 2.82,
    speed: [2.6, 3.2],
  },
  van: {
    model: "van",
    L: 3.9,
    W: 1.5,
    H: 1.1,
    profile: [
      v(0.04, 0.12, 0.06),
      v(0, 0.52, 0.08),
      v(0.02, 1.07, 0.16),
      v(2.98, 1.1, 0.3, "glass"),
      v(3.44, 0.64, 0.12),
      v(3.84, 0.52, 0.18),
      v(3.9, 0.26, 0.08),
      v(3.84, 0.12, 0.05, "bottom"),
    ],
    windows: [[[0.3, 0.68], [0.3, 0.98], [2.86, 1.0], [3.3, 0.68]]],
    pillars: [1.2, 2.2],
    wheels: [WHEEL(0.7, 1.08), WHEEL(3.1, 1.08)],
    headZ: [0.34, 0.45],
    tailZ: [0.5, 0.72],
    belt: 0.68,
    mirror: 3.42,
    speed: [2.4, 3.0],
  },
  utility: {
    model: "utility",
    L: 4.2,
    W: 1.55,
    H: 1.18,
    profile: [
      v(0.04, 0.12, 0.06),
      v(0, 0.56, 0.08),
      v(0.02, 1.14, 0.12),
      v(3.24, 1.16, 0.3, "glass"),
      v(3.72, 0.66, 0.12),
      v(4.14, 0.54, 0.18),
      v(4.2, 0.27, 0.08),
      v(4.14, 0.12, 0.05, "bottom"),
    ],
    windows: [[[3.16, 0.7], [3.2, 1.04], [3.58, 0.7]]],
    pillars: [],
    wheels: [WHEEL(0.78, 1.1), WHEEL(3.36, 1.1)],
    headZ: [0.36, 0.46],
    tailZ: [0.52, 0.76],
    belt: 0.7,
    mirror: 3.7,
    speed: [2.3, 2.8],
  },
  bus: {
    model: "bus",
    L: 8.4,
    W: 1.85,
    H: 1.66,
    profile: [
      v(0.04, 0.14, 0.08),
      v(0, 1.6, 0.24),
      v(8.12, 1.64, 0.3, "glass"),
      v(8.38, 0.92, 0.08),
      v(8.4, 0.28, 0.08),
      v(8.34, 0.14, 0.06, "bottom"),
    ],
    windows: [[[0.4, 0.9], [0.4, 1.42], [7.96, 1.44], [7.96, 0.9]]],
    pillars: [1.5, 2.6, 3.7, 4.8, 5.9, 7.0],
    wheels: [WHEEL(1.4, 1.3), WHEEL(6.9, 1.3)],
    headZ: [0.34, 0.46],
    tailZ: [0.4, 0.62],
    belt: 0.88,
    speed: [2.0, 2.4],
  },
};

export const MOTORCYCLE = { L: 1.6, W: 0.55, H: 0.92, speed: [3.0, 3.8] as [number, number] };

export function vehicleLength(model: VehicleModel): number {
  return model === "motorcycle" ? MOTORCYCLE.L : VEHICLE_SPECS[model].L;
}

export function vehicleWidth(model: VehicleModel): number {
  return model === "motorcycle" ? MOTORCYCLE.W : VEHICLE_SPECS[model].W;
}

export function vehicleHeight(model: VehicleModel): number {
  return model === "motorcycle" ? MOTORCYCLE.H : VEHICLE_SPECS[model].H;
}

export function vehicleSpeedRange(model: VehicleModel): [number, number] {
  return model === "motorcycle" ? MOTORCYCLE.speed : VEHICLE_SPECS[model].speed;
}

// muted paint palette, in step with the art direction's warm materials
export const PAINTS = ["#c8674a", "#d4a23c", "#3f7f7a", "#2f3a4a", "#e9e2d6", "#b8c0c8", "#5b7f9a", "#8a5a6a", "#7d8b4c", "#a8453c", "#f1eee8", "#55606c"];

// how often each model turns up in passing traffic
export const MODEL_WEIGHTS: Array<[VehicleModel, number]> = [
  ["hatchback", 0.22],
  ["sedan", 0.24],
  ["suv", 0.17],
  ["van", 0.1],
  ["utility", 0.08],
  ["motorcycle", 0.11],
  ["bus", 0.08],
];
