// MODULAR CHARACTER APPEARANCE. Every visible trait of a person is derived from a stable key (the
// engineer id, or a fixed key for scripted NPCs) through a small seeded PRNG, so the same person
// looks the same after a re-render, a reconnect or a loaded save. Role biases the wardrobe and the
// posture; explicit colour overrides keep compatibility with callers that already pick colours.

export type CharacterRole = "engineer" | "executive" | "casual" | "manager" | "receptionist" | "visitor" | "technician" | "barista";
export type BodyBuild = "slim" | "average" | "broad" | "heavy";
export type AgeBand = "young" | "adult" | "senior";
export type FaceShape = "round" | "oval" | "square" | "long";
export type HairStyle =
  | "buzz"
  | "short"
  | "sidePart"
  | "quiff"
  | "curly"
  | "afro"
  | "bun"
  | "ponytail"
  | "long"
  | "bob"
  | "bald"
  | "braids"
  | "coily"
  | "topBun"
  | "wavy"
  | "locs";
export type FacialHair = "none" | "stubble" | "beard" | "mustache" | "goatee";
export type Eyewear = "none" | "round" | "rect";
export type TopStyle = "hoodie" | "tee" | "polo" | "shirt" | "blazer" | "jacket" | "sweater" | "cardigan" | "vest";
export type ShoeStyle = "sneakers" | "oxford" | "boots";

export interface CharacterAppearance {
  key: string;
  role: CharacterRole;
  // 0.9 - 1.1 of the 54-unit reference adult
  height: number;
  build: BodyBuild;
  age: AgeBand;
  skin: string;
  skinShade: string;
  faceShape: FaceShape;
  eyeColor: string;
  hairStyle: HairStyle;
  hairColor: string;
  hairShade: string;
  facialHair: FacialHair;
  eyewear: Eyewear;
  eyewearColor: string;
  top: TopStyle;
  topColor: string;
  topShade: string;
  // second garment colour: shirt under a blazer/cardigan, hoodie strings, polo collar
  innerColor: string;
  tieColor: string | null;
  longSleeves: boolean;
  pantsColor: string;
  pantsShade: string;
  shoes: ShoeStyle;
  shoeColor: string;
  soleColor: string;
  headset: boolean;
  badge: boolean;
  lanyardColor: string;
  watch: boolean;
  backpack: boolean;
  backpackColor: string;
  // -1 slouched .. +1 very upright
  posture: number;
  // personal tempo of breathing / gestures / gait (0.9 - 1.12)
  tempo: number;
  // the gesture library this person reaches for most
  habits: readonly IdleHabit[];
  // -1 / +1: side the hair is parted or swept toward (0 = none)
  hairPart: number;
  // 0.7 (fine) .. 1.15 (bold) eyebrows
  browWeight: number;
  // barista / café apron colour
  apronColor: string | null;
  // executive pocket square colour
  pocketSquare: string | null;
}

export type IdleHabit = "look" | "watch" | "phone" | "stretch" | "scratch" | "glasses" | "sip" | "crossArms" | "handsHips" | "shiftWeight";

// ---- seeded randomness -------------------------------------------------------------------------

export function hashKey(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// mulberry32: tiny, fast, good enough for cosmetic choices
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rand: () => number, list: readonly T[]): T {
  return list[Math.floor(rand() * list.length) % list.length];
}

function weighted<T>(rand: () => number, entries: ReadonlyArray<readonly [T, number]>): T {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [value, w] of entries) {
    r -= w;
    if (r <= 0) return value;
  }
  return entries[entries.length - 1][0];
}

// ---- colour helpers ----------------------------------------------------------------------------

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = parseInt(full.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

// darker, slightly cooler and more saturated: the shadow side of a material
export function shadeOf(hex: string, amount = 0.22): string {
  if (!hex.startsWith("#")) return hex;
  const [r, g, b] = parseHex(hex);
  return toHex([r * (1 - amount) - 4, g * (1 - amount) - 2, b * (1 - amount * 0.7) + 4]);
}

export function lightOf(hex: string, amount = 0.18): string {
  if (!hex.startsWith("#")) return hex;
  const [r, g, b] = parseHex(hex);
  return toHex([r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount * 0.85]);
}

export function mix(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  return toHex([pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t]);
}

// OUTLINE COLOUR OF A MATERIAL: a deep, slightly cool version of its own fill (never flat black), so
// a teal hoodie gets a dark-teal contour and skin a warm brown one (art direction section 5)
export function inkOf(hex: string, depth = 0.5): string {
  if (!hex.startsWith("#")) return "#2a2430";
  return mix(shadeOf(hex, 0.52), "#1d1b26", depth);
}

// ---- palettes ----------------------------------------------------------------------------------

export const SKIN_TONES = ["#f6d7bd", "#eec4a2", "#e2ad84", "#cf9467", "#b8794c", "#9a6038", "#7a4a2b", "#5c3620"] as const;
const HAIR_COLORS = ["#1f1712", "#2e1f17", "#4a2f1d", "#6b4226", "#8a5a2b", "#b07a3c", "#d0a85e", "#a3402a", "#2a2a2e"] as const;
const GREY_HAIR = ["#9b9a98", "#c4c2bd", "#7d7b78"] as const;
const EYE_COLORS = ["#2b1d14", "#3b2a1e", "#4c3a26", "#3a5a6e", "#4f6b3a", "#2c2c2c"] as const;

// garment palettes: muted, harmonious, distinguishable at small size
const CASUAL_TOPS = ["#3f6fb5", "#5b8a72", "#c8674a", "#d4a23c", "#7a5aa6", "#2f7f86", "#a84862", "#557089", "#e0d6c4", "#4a4f5c"] as const;
const SHIRT_COLORS = ["#eef2f6", "#dbe7f3", "#f3e9e1", "#cfe0d8", "#e7e3f0"] as const;
const SUIT_COLORS = ["#2b3445", "#39404d", "#3e3530", "#24344f", "#4a4e57"] as const;
const PANTS = ["#2f3a4a", "#3d4656", "#4b5563", "#6b5a45", "#24303f", "#5a6170", "#7c6f5f"] as const;
const SHOES_COLORS = ["#2b2523", "#3a2c24", "#f1efe9", "#7a4f32", "#30363f"] as const;
const LANYARDS = ["#38bdf8", "#14b8a6", "#f59e0b", "#a78bfa"] as const;
const BACKPACKS = ["#3f6fb5", "#c8674a", "#2f3a4a", "#5b8a72"] as const;

const TOPS_BY_ROLE: Record<CharacterRole, ReadonlyArray<readonly [TopStyle, number]>> = {
  engineer: [["hoodie", 5], ["tee", 4], ["polo", 2], ["sweater", 2], ["jacket", 1], ["shirt", 1], ["cardigan", 1]],
  casual: [["tee", 4], ["sweater", 2], ["polo", 2], ["hoodie", 2], ["jacket", 1], ["cardigan", 1]],
  executive: [["blazer", 6], ["shirt", 2]],
  manager: [["shirt", 4], ["blazer", 2], ["cardigan", 2], ["polo", 1]],
  receptionist: [["cardigan", 3], ["polo", 2], ["shirt", 2], ["blazer", 1]],
  visitor: [["jacket", 4], ["blazer", 2], ["sweater", 2], ["tee", 1]],
  technician: [["vest", 5], ["jacket", 2], ["tee", 1]],
  barista: [["tee", 3], ["shirt", 2], ["polo", 2]],
};

const HI_VIS = ["#f08a24", "#e8c63a", "#a5cf3e"] as const;
const UNDER_VEST = ["#2f3a4a", "#4a4f5c", "#3d4656", "#557089"] as const;

const HAIR_STYLES: ReadonlyArray<readonly [HairStyle, number]> = [
  ["short", 5],
  ["sidePart", 3],
  ["quiff", 2],
  ["buzz", 3],
  ["curly", 3],
  ["afro", 2],
  ["bun", 3],
  ["ponytail", 3],
  ["long", 3],
  ["bob", 3],
  ["braids", 2],
  ["bald", 1],
  ["coily", 2],
  ["topBun", 2],
  ["wavy", 3],
  ["locs", 2],
];

// hair styles that read as "longer" never get a beard roll, so the cast mixes naturally
const LONG_STYLES = new Set<HairStyle>(["bun", "ponytail", "long", "bob", "braids", "wavy", "topBun"]);

const HABITS: readonly IdleHabit[] = ["look", "watch", "phone", "stretch", "scratch", "sip", "crossArms", "handsHips", "shiftWeight"];

export interface AppearanceOverrides {
  topColor?: string;
  hairColor?: string;
  skin?: string;
  glasses?: boolean;
}

// THE SAME KEY ALWAYS PRODUCES THE SAME PERSON
export function characterAppearance(key: string, role: CharacterRole = "casual", overrides: AppearanceOverrides = {}): CharacterAppearance {
  const rand = seededRandom(hashKey(`${key}::look`));
  const age = weighted<AgeBand>(rand, role === "executive" ? [["adult", 3], ["senior", 3], ["young", 1]] : [["young", 5], ["adult", 4], ["senior", 1]]);
  const build = weighted<BodyBuild>(rand, [["slim", 3], ["average", 5], ["broad", 2], ["heavy", 2]]);
  const height = 0.9 + rand() * 0.2;
  const skin = overrides.skin ?? pick(rand, SKIN_TONES);
  const hairStyle = age === "senior" && rand() < 0.35 ? weighted<HairStyle>(rand, [["bald", 2], ["short", 3], ["sidePart", 2], ["buzz", 1]]) : weighted(rand, HAIR_STYLES);
  const baseHair = overrides.hairColor ?? (age === "senior" ? pick(rand, GREY_HAIR) : pick(rand, HAIR_COLORS));
  const facialHair: FacialHair = LONG_STYLES.has(hairStyle)
    ? "none"
    : weighted<FacialHair>(rand, [["none", 6], ["stubble", 2], ["beard", 2], ["mustache", 1], ["goatee", 1]]);
  const wearsGlasses = overrides.glasses ?? rand() < (role === "engineer" ? 0.38 : 0.25);
  const eyewear: Eyewear = wearsGlasses ? (rand() < 0.5 ? "round" : "rect") : "none";
  const top = weighted(rand, TOPS_BY_ROLE[role]);
  const formal = top === "blazer" || top === "shirt";
  const topColor =
    top === "vest"
      ? pick(rand, HI_VIS)
      : overrides.topColor && !formal
      ? overrides.topColor
      : top === "blazer"
        ? pick(rand, SUIT_COLORS)
        : top === "shirt"
          ? pick(rand, SHIRT_COLORS)
          : overrides.topColor ?? pick(rand, CASUAL_TOPS);
  const innerColor =
    top === "blazer" || top === "cardigan" ? pick(rand, SHIRT_COLORS) : top === "hoodie" ? "#f1efe9" : top === "vest" ? pick(rand, UNDER_VEST) : shadeOf(topColor, 0.12);
  const tieColor = top === "blazer" && rand() < 0.6 ? pick(rand, ["#a84862", "#3f6fb5", "#2f7f86", "#d4a23c"]) : null;
  const pantsColor = top === "blazer" && rand() < 0.7 ? shadeOf(topColor, 0.05) : pick(rand, PANTS);
  const shoes: ShoeStyle = formal || role === "executive" ? "oxford" : role === "technician" ? "boots" : rand() < 0.75 ? "sneakers" : "boots";
  const shoeColor = shoes === "sneakers" ? pick(rand, ["#f1efe9", "#30363f", "#c8674a", "#557089"]) : pick(rand, SHOES_COLORS.filter((c) => c !== "#f1efe9"));
  const habits = [...HABITS].sort(() => rand() - 0.5).slice(0, 4);
  if (wearsGlasses) habits.push("glasses");

  return {
    key,
    role,
    height,
    build,
    age,
    skin,
    skinShade: shadeOf(skin, 0.16),
    faceShape: pick(rand, ["round", "oval", "square", "long"] as const),
    eyeColor: pick(rand, EYE_COLORS),
    hairStyle,
    hairColor: baseHair,
    hairShade: shadeOf(baseHair, 0.3),
    facialHair,
    eyewear,
    eyewearColor: pick(rand, ["#2b2523", "#3a5a6e", "#8a5a2b", "#5a6170"]),
    top,
    topColor,
    topShade: shadeOf(topColor, 0.24),
    innerColor,
    tieColor,
    longSleeves: top !== "tee" && top !== "polo" ? true : rand() < 0.15,
    pantsColor,
    pantsShade: shadeOf(pantsColor, 0.22),
    shoes,
    shoeColor,
    soleColor: shoes === "sneakers" ? "#f4f1ea" : "#1d1b26",
    headset: role === "engineer" ? rand() < 0.7 : role === "receptionist",
    badge: role !== "visitor" && rand() < (role === "engineer" || role === "manager" ? 0.9 : 0.5),
    lanyardColor: pick(rand, LANYARDS),
    watch: rand() < 0.55,
    backpack: role === "visitor" ? rand() < 0.6 : role === "engineer" ? rand() < 0.12 : false,
    backpackColor: pick(rand, BACKPACKS),
    posture: role === "executive" ? 0.6 + rand() * 0.4 : age === "senior" ? -0.2 + rand() * 0.4 : -0.4 + rand() * 0.9,
    tempo: 0.9 + rand() * 0.22,
    habits,
    // appended traits draw AFTER every earlier pick, so older traits of a seed never change
    hairPart: hairStyle === "sidePart" ? (rand() < 0.5 ? -1 : 1) : hairStyle === "short" || hairStyle === "bob" || hairStyle === "wavy" ? (rand() < 0.5 ? -0.6 : 0.6) : 0,
    browWeight: 0.7 + rand() * 0.45,
    apronColor: role === "barista" ? pick(rand, ["#3e3530", "#2f3a4a", "#5b8a72", "#8a5a2b"]) : null,
    pocketSquare: top === "blazer" && rand() < 0.5 ? pick(rand, ["#f4f1ea", "#a84862", "#d4a23c", "#3f6fb5"]) : null,
  };
}
