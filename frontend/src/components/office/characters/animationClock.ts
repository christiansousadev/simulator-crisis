import { GraphicsTier, useGraphicsStore } from "../../../store/useGraphicsStore";

// ONE requestAnimationFrame FOR EVERY ANIMATED CHARACTER IN THE OFFICE.
// Clients register an update callback and the rate they want; the clock hands each one the real
// elapsed time since *its* last update (delta time), so a character throttled to 20 Hz still moves
// at the right speed. The loop stops by itself when nobody is registered or the tab is hidden, and
// it measures frame time for the "auto" graphics tier and for the performance audit.

export type FrameCallback = (dtSec: number, nowMs: number) => void;

interface Client {
  cb: FrameCallback;
  // desired update interval in ms (0 = every frame)
  intervalMs: number;
  last: number;
  // stagger so throttled clients don't all land on the same frame
  phase: number;
}

const clients = new Set<Client>();
let raf = 0;
let lastFrame = 0;
let paused = false;

// ---- frame statistics ------------------------------------------------------------------------
const SAMPLE_SIZE = 240;
const samples = new Float32Array(SAMPLE_SIZE);
let sampleCount = 0;
let sampleIndex = 0;
let updatesThisFrame = 0;
let lastUpdateCost = 0;

export interface FrameStats {
  fps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  clients: number;
  updatesPerFrame: number;
  // ms of JS spent in character updates on the last frame
  updateCostMs: number;
}

export function getFrameStats(): FrameStats {
  const n = Math.min(sampleCount, SAMPLE_SIZE);
  if (n === 0) return { fps: 0, avgFrameMs: 0, p95FrameMs: 0, clients: clients.size, updatesPerFrame: 0, updateCostMs: 0 };
  const arr = Array.from(samples.subarray(0, n)).sort((a, b) => a - b);
  const avg = arr.reduce((a, b) => a + b, 0) / n;
  return {
    fps: 1000 / avg,
    avgFrameMs: avg,
    p95FrameMs: arr[Math.min(n - 1, Math.floor(n * 0.95))],
    clients: clients.size,
    updatesPerFrame: updatesThisFrame,
    updateCostMs: lastUpdateCost,
  };
}

// ---- auto quality governor -------------------------------------------------------------------
const TIERS: GraphicsTier[] = ["low", "medium", "high", "ultra"];
let slowTime = 0;
let fastTime = 0;

function govern(frameMs: number) {
  const { pref, tier, setAutoTier } = useGraphicsStore.getState();
  if (pref !== "auto") return;
  // ignore huge gaps (tab switches, breakpoints)
  if (frameMs > 250) return;
  if (frameMs > 26) {
    slowTime += frameMs;
    fastTime = 0;
  } else if (frameMs < 13) {
    fastTime += frameMs;
    slowTime = Math.max(0, slowTime - frameMs * 0.5);
  } else {
    slowTime = Math.max(0, slowTime - frameMs * 0.25);
  }
  const i = TIERS.indexOf(tier);
  if (slowTime > 2500 && i > 0) {
    setAutoTier(TIERS[i - 1]);
    slowTime = 0;
  } else if (fastTime > 12000 && i < TIERS.length - 2) {
    // auto never climbs into "ultra" by itself: that tier is opt-in
    setAutoTier(TIERS[i + 1]);
    fastTime = 0;
  }
}

function frame(now: number) {
  raf = 0;
  if (paused || clients.size === 0) return;
  const frameMs = lastFrame ? now - lastFrame : 16.7;
  lastFrame = now;
  samples[sampleIndex] = frameMs;
  sampleIndex = (sampleIndex + 1) % SAMPLE_SIZE;
  sampleCount++;
  govern(frameMs);

  const t0 = performance.now();
  updatesThisFrame = 0;
  for (const client of clients) {
    const elapsed = now - client.last;
    if (client.intervalMs > 0 && elapsed + client.phase < client.intervalMs) continue;
    client.phase = 0;
    client.last = now;
    updatesThisFrame++;
    // clamp: a long hitch must not fling a character across the room
    client.cb(Math.min(elapsed, 100) / 1000, now);
  }
  lastUpdateCost = performance.now() - t0;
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
      for (const c of clients) c.last = now;
      schedule();
    }
  });
}

export interface ClockHandle {
  setRate: (hz: number) => void;
  dispose: () => void;
}

// register a per-frame callback. `hz` 0 = every frame.
export function subscribeFrame(cb: FrameCallback, hz = 0): ClockHandle {
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  const client: Client = { cb, intervalMs: hz > 0 ? 1000 / hz : 0, last: now, phase: Math.random() * (hz > 0 ? 1000 / hz : 0) };
  clients.add(client);
  schedule();
  return {
    setRate: (next) => {
      client.intervalMs = next > 0 ? 1000 / next : 0;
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
    client.cb(dtMs / 1000, now);
  }
}

export function __clockClientCount(): number {
  return clients.size;
}

// exposed for the performance audit scripts (read-only snapshot of the frame statistics)
if (typeof window !== "undefined") {
  (window as unknown as { __IZ_FRAME_STATS__?: () => FrameStats }).__IZ_FRAME_STATS__ = getFrameStats;
}
