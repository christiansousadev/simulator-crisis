import { GraphicsTier, TIER_BUDGETS, useGraphicsStore } from "../../../store/useGraphicsStore";

// ONE requestAnimationFrame FOR EVERY ANIMATED CHARACTER IN THE OFFICE.
// Clients register an update callback and the rate they want; the clock hands each one the real
// elapsed time since *its* last update (delta time), so a character throttled to 20 Hz still moves
// at the right speed. The loop stops by itself when nobody is registered or the tab is hidden, and
// it measures frame time for the "auto" graphics tier and for the performance audit.

export type FrameCallback = (dtSec: number, nowMs: number) => void;
/** called on the frames where a throttled client's full update is skipped (cheap root slide) */
export type InterpCallback = (nowMs: number) => void;
export type ClockScope = "office" | "menu";

interface Client {
  cb: FrameCallback;
  interp?: InterpCallback;
  // desired update interval in ms (0 = every frame)
  intervalMs: number;
  // time of the last real update (dt is measured from here)
  last: number;
  // when the next update is DUE. Advanced by exactly one interval per update (a residual
  // accumulator), so a 45 Hz client on a 60 Hz display fires on 3 frames out of 4 (45 Hz) instead of
  // every other frame (30 Hz), which is what "elapsed >= interval, then last = now" used to produce.
  next: number;
  // updates in the current one-second rate window
  count: number;
  // budget priority: 1 = moving (walkers, runners), 0 = still (see MOVING_BONUS_MS)
  priority: number;
  // menu scenes keep running while an opaque menu covers the office
  scope: ClockScope;
}

// a frame may land this much before the due time and still count (vsync jitter): without it a
// 60 Hz client on a 60 Hz display skips every frame that arrives at 16.5 ms instead of 16.7 ms
const DUE_TOLERANCE_MS = 2;
// a gap longer than this is a hitch (GC, tab switch, breakpoint): that time is owed to nobody
const HITCH_MS = 250;
// largest dt handed to a client: a long hitch must not fling a character across the room
const MAX_DT_MS = 100;
// how much earlier a moving character counts as due when the per-frame budget is short
const MOVING_BONUS_MS = 40;

const clients = new Set<Client>();
const due: Client[] = [];
// test / benchmark override of the tier's per-frame update budget (null = follow the tier)
let updateBudget: number | null = null;
let deferred = 0;
export function setUpdateBudget(n: number | null): void {
  updateBudget = n;
}
let raf = 0;
let lastFrame = 0;
let paused = false;
// an opaque full-screen menu hides the office: its clients wait, menu scenes go on
let officeCovered = false;

// ---- frame statistics ------------------------------------------------------------------------
const SAMPLE_SIZE = 240;
const samples = new Float32Array(SAMPLE_SIZE);
let sampleCount = 0;
let sampleIndex = 0;
let updatesThisFrame = 0;
let lastUpdateCost = 0;
let costAvg = 0;
let rateWindowStart = 0;
let lastRates: number[] = [];
let hitches = 0;

export interface FrameStats {
  fps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  p99FrameMs: number;
  medianFrameMs: number;
  minFps: number;
  clients: number;
  updatesPerFrame: number;
  // ms of JS spent in character updates on the last frame / smoothed
  updateCostMs: number;
  avgUpdateCostMs: number;
  // measured updates per second per character over the last full second (mean / min / max)
  characterHz: number;
  characterHzMin: number;
  characterHzMax: number;
  hitches: number;
  // frames on which the per-frame update budget deferred someone
  deferredFrames: number;
}

export function getFrameStats(): FrameStats {
  const n = Math.min(sampleCount, SAMPLE_SIZE);
  const rates = lastRates;
  const meanRate = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : 0;
  const base = {
    clients: clients.size,
    updatesPerFrame: updatesThisFrame,
    updateCostMs: lastUpdateCost,
    avgUpdateCostMs: costAvg,
    characterHz: meanRate,
    characterHzMin: rates.length ? Math.min(...rates) : 0,
    characterHzMax: rates.length ? Math.max(...rates) : 0,
    hitches,
    deferredFrames: deferred,
  };
  if (n === 0) return { fps: 0, avgFrameMs: 0, p95FrameMs: 0, p99FrameMs: 0, medianFrameMs: 0, minFps: 0, ...base };
  const arr = Array.from(samples.subarray(0, n)).sort((a, b) => a - b);
  const avg = arr.reduce((a, b) => a + b, 0) / n;
  return {
    fps: 1000 / avg,
    avgFrameMs: avg,
    p95FrameMs: arr[Math.min(n - 1, Math.floor(n * 0.95))],
    p99FrameMs: arr[Math.min(n - 1, Math.floor(n * 0.99))],
    medianFrameMs: (arr[Math.floor((n - 1) / 2)] + arr[Math.floor(n / 2)]) / 2,
    minFps: 1000 / arr[n - 1],
    ...base,
  };
}

export function resetFrameStats(): void {
  sampleCount = 0;
  sampleIndex = 0;
  hitches = 0;
  deferred = 0;
  lastRates = [];
}

// ---- auto quality governor -------------------------------------------------------------------
const TIERS: GraphicsTier[] = ["low", "medium", "high", "ultra"];
// hysteresis of the "auto" tier: step DOWN after 2.5 s of slow frames (> 26 ms), step UP only after
// 12 s of comfortably fast frames (< 13 ms); never change again within MIN_DWELL_MS of the last
// change, and never climb back into a tier that had to be dropped in the last BLOCK_CLIMB_MS — that
// is what stops the auto tier from flip-flopping between two levels on a machine sitting at the edge.
const SLOW_MS = 26;
// "fast" = keeping up with a 60 Hz display (16.7 ms + jitter). The old 13 ms threshold could never be
// met on a 60 Hz screen, so once the tier dropped (e.g. during the office load) it never came back.
const FAST_MS = 18;
// frames right after the office opens (asset decode, first layout, React mount) are not representative
const GRACE_MS = 4000;
const DOWN_AFTER_MS = 2500;
const UP_AFTER_MS = 12000;
const MIN_DWELL_MS = 8000;
const BLOCK_CLIMB_MS = 90000;
let slowTime = 0;
let fastTime = 0;
let lastChangeAt = -Infinity;
let clockStartedAt = -Infinity;
const droppedAt: Partial<Record<GraphicsTier, number>> = {};

export function govern(frameMs: number, now: number = typeof performance !== "undefined" ? performance.now() : 0) {
  const { pref, tier, setAutoTier } = useGraphicsStore.getState();
  if (pref !== "auto") return;
  // ignore huge gaps (tab switches, breakpoints)
  if (frameMs > 250) return;
  if (now - clockStartedAt < GRACE_MS) return;
  if (frameMs > SLOW_MS) {
    slowTime += frameMs;
    fastTime = 0;
  } else if (frameMs < FAST_MS) {
    fastTime += frameMs;
    slowTime = Math.max(0, slowTime - frameMs * 0.5);
  } else {
    slowTime = Math.max(0, slowTime - frameMs * 0.25);
  }
  if (now - lastChangeAt < MIN_DWELL_MS) return;
  const i = TIERS.indexOf(tier);
  if (slowTime > DOWN_AFTER_MS && i > 0) {
    droppedAt[tier] = now;
    setAutoTier(TIERS[i - 1]);
    lastChangeAt = now;
    slowTime = 0;
    fastTime = 0;
  } else if (fastTime > UP_AFTER_MS && i < TIERS.length - 2) {
    // auto never climbs into "ultra" by itself: that tier is opt-in
    const next = TIERS[i + 1];
    const dropped = droppedAt[next];
    if (dropped !== undefined && now - dropped < BLOCK_CLIMB_MS) return;
    setAutoTier(next);
    lastChangeAt = now;
    fastTime = 0;
  }
}

export function __resetGovernorForTests(): void {
  slowTime = 0;
  fastTime = 0;
  lastChangeAt = -Infinity;
  clockStartedAt = -Infinity;
  for (const k of Object.keys(droppedAt)) delete droppedAt[k as GraphicsTier];
}

/**
 * One clock tick. Driven by rAF in the app and exported for tests: it decides which clients are
 * due, hands each the real time since its own last update, and lets skipped clients interpolate.
 */
export function tickClock(now: number): void {
  const frameMs = lastFrame ? now - lastFrame : 16.7;
  lastFrame = now;
  if (frameMs > HITCH_MS) {
    // recovering from a stall: forget the debt instead of bursting to catch up
    hitches++;
    for (const c of clients) {
      c.last = Math.max(c.last, now - MAX_DT_MS);
      c.next = now;
    }
  } else {
    samples[sampleIndex] = frameMs;
    sampleIndex = (sampleIndex + 1) % SAMPLE_SIZE;
    sampleCount++;
  }
  govern(frameMs, now);

  const t0 = performance.now();
  updatesThisFrame = 0;
  // per-frame update budget: the clients that are due run latest-due first; the rest wait one frame
  // (they slide their root meanwhile) and are the latest-due on the next one, so it stays fair
  const budget = updateBudget ?? TIER_BUDGETS[useGraphicsStore.getState().tier].updatesPerFrame;
  due.length = 0;
  for (const client of clients) {
    if (officeCovered && client.scope === "office") continue;
    if (client.intervalMs > 0 && now < client.next - DUE_TOLERANCE_MS) client.interp?.(now);
    else due.push(client);
  }
  if (due.length > budget) {
    // most overdue first; a moving person gets a 40 ms head start (a gait shows judder long before a
    // seated typist does), so walkers win unless someone still has been waiting much longer
    const urgency = (c: Client) => now - (c.intervalMs > 0 ? c.next : c.last) + c.priority * MOVING_BONUS_MS;
    due.sort((a, b) => urgency(b) - urgency(a));
    for (let i = budget; i < due.length; i++) due[i].interp?.(now);
    due.length = budget;
    deferred += 1;
  }
  for (const client of due) {
    const elapsed = now - client.last;
    client.last = now;
    if (client.intervalMs > 0) {
      client.next += client.intervalMs;
      // more than a whole interval behind (rate above the display rate, or a slow frame): resync
      if (client.next <= now - DUE_TOLERANCE_MS) client.next = now + client.intervalMs;
    }
    client.count++;
    updatesThisFrame++;
    client.cb(Math.min(Math.max(elapsed, 0), MAX_DT_MS) / 1000, now);
  }
  lastUpdateCost = performance.now() - t0;
  costAvg += (lastUpdateCost - costAvg) * 0.05;

  if (!rateWindowStart) rateWindowStart = now;
  if (now - rateWindowStart >= 1000) {
    const span = (now - rateWindowStart) / 1000;
    lastRates = [...clients].map((c) => c.count / span);
    for (const c of clients) c.count = 0;
    rateWindowStart = now;
  }
}

// benchmark switch: suspend every character update (measures what the animation system costs)
let suspended = false;
export function setClockSuspended(value: boolean): void {
  suspended = value;
  if (!value) {
    lastFrame = 0;
    const now = typeof performance !== "undefined" ? performance.now() : 0;
    for (const c of clients) {
      c.last = now;
      c.next = now;
    }
    schedule();
  }
}

// people who sat out a covered stretch owe nothing for it when they come back
export function setOfficeCovered(value: boolean): void {
  if (officeCovered === value) return;
  officeCovered = value;
  if (value) return;
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  for (const c of clients) {
    if (c.scope !== "office") continue;
    c.last = now;
    c.next = now;
  }
}

function frame(now: number) {
  raf = 0;
  if (paused || suspended || clients.size === 0) return;
  tickClock(now);
  schedule();
}

function schedule() {
  if (raf || paused || clients.size === 0) return;
  if (typeof requestAnimationFrame === "undefined") return;
  raf = requestAnimationFrame(frame);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    paused = document.hidden;
    if (!paused) {
      // resume without a giant delta
      const now = performance.now();
      lastFrame = 0;
      rateWindowStart = 0;
      clockStartedAt = now;
      for (const c of clients) {
        c.last = now;
        c.next = now;
        c.count = 0;
      }
      schedule();
    }
  });
}

export interface ClockHandle {
  setRate: (hz: number) => void;
  setPriority: (p: number) => void;
  dispose: () => void;
}

// register a per-frame callback. `hz` 0 = every frame. `interp` runs on the skipped frames.
export function subscribeFrame(cb: FrameCallback, hz = 0, interp?: InterpCallback, scope: ClockScope = "office"): ClockHandle {
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  const interval = hz > 0 ? 1000 / hz : 0;
  // stagger so throttled clients don't all land on the same frame
  const client: Client = { cb, interp, intervalMs: interval, last: now, next: now + Math.random() * interval, count: 0, priority: 0, scope };
  if (clients.size === 0) clockStartedAt = now;
  clients.add(client);
  schedule();
  return {
    setRate: (hzNext) => {
      const nextInterval = hzNext > 0 ? 1000 / hzNext : 0;
      if (nextInterval === client.intervalMs) return;
      client.intervalMs = nextInterval;
      client.next = client.last + nextInterval;
    },
    setPriority: (p) => {
      client.priority = p;
    },
    dispose: () => {
      clients.delete(client);
      if (clients.size === 0 && raf && typeof cancelAnimationFrame !== "undefined") {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
  };
}

// test hook: drive the clock manually (vitest has no real rAF timing)
export function __stepClockForTests(dtMs: number): void {
  const now = performance.now();
  for (const client of [...clients]) {
    client.last = now;
    client.next = now + client.intervalMs;
    client.cb(dtMs / 1000, now);
  }
}

export function __clockClientCount(): number {
  return clients.size;
}

// test hook: forget all clients and timing state
export function __resetClockForTests(): void {
  officeCovered = false;
  clients.clear();
  lastFrame = 0;
  rateWindowStart = 0;
  resetFrameStats();
}

// exposed for the performance audit scripts (read-only snapshot of the frame statistics)
if (typeof window !== "undefined") {
  (window as unknown as { __IZ_FRAME_STATS__?: () => FrameStats }).__IZ_FRAME_STATS__ = getFrameStats;
  (window as unknown as { __IZ_CLOCK__?: { suspend: (v: boolean) => void } }).__IZ_CLOCK__ = { suspend: setClockSuspended };
}
