#!/usr/bin/env node
// REPRODUCIBLE OFFICE BENCHMARK (Phase 17 of the living-office evolution).
//
//   npm run bench                         # every scenario, 2 runs, real GPU, production bundle
//   npm run bench -- --scenarios staff-8,night --runs 3 --renderer swiftshader
//   npm run bench -- --scenarios title,catalog --runs 10 --tier low --warmup 8 --sample 8
//   npm run bench -- --url http://127.0.0.1:5173 --api http://127.0.0.1:8000   # existing servers
//
// It starts its OWN disposable servers (backend/e2e_server.py on a temp SQLite database, and a
// production build of the frontend in a temp folder served by `vite preview`) on exclusive ports,
// so it never touches a player's database or dist/. Each scenario stages the company through the
// public API (custom scenario, hires, upgrades, chaos injections, speed), opens the office in a
// fresh page, warms up, then samples:
//   * frame times from a rAF loop in the page (avg / min FPS, median, p95, p99)
//   * the shared animation clock (window.__IZ_FRAME_STATS__): per-character update rate and JS cost
//   * Chrome's own counters through CDP (Performance.getMetrics): script, style-recalc and layout
//     time per second — style recalc is where lighting variable changes show up
//   * JS heap, scene SVG node count, people on screen, load times (title ready, office ready)
//   * the WebGL renderer string, so GPU and software (SwiftShader) results are never mixed up
// Results: JSON + a Markdown table in audits/reports/visual-polish-and-living-office/bench/.

import { spawn } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "@playwright/test";
import { median, medianSorted } from "./median.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FRONTEND = resolve(HERE, "../..");
const BACKEND = resolve(FRONTEND, "../backend");
const OUT_DIR = resolve(FRONTEND, "../audits/reports/visual-polish-and-living-office/bench");

// ---- scenarios ----------------------------------------------------------------------------------
// hires: engineers hired through the API (99 = until the company cannot hire more)
// running: simulation clock running (false = paused office, the "idle" case of the previous audit)
// freeze: "characters" suspends every character update (cost of the animation system by difference);
//         "scene" also pauses traffic and CSS loops (the static cost of the scene itself)
const BASE = { hires: 8, running: true, speed: 1, zoom: "operational", hour: null, rain: null, chaos: false, upgrades: false, freeze: null };
export const SCENARIOS = {
  "title": { ...BASE, hires: 0, running: false, menu: "title" },
  "catalog": { ...BASE, hires: 0, running: false, menu: "catalog" },
  "initial": { ...BASE, hires: 0 },
  "idle-staff-4": { ...BASE, hires: 4, running: false },
  "staff-4": { ...BASE, hires: 4 },
  "staff-8": { ...BASE },
  "staff-max": { ...BASE, hires: 99 },
  "incidents": { ...BASE, chaos: true },
  "upgrades": { ...BASE, upgrades: true },
  "day": { ...BASE, hour: 11 },
  "night": { ...BASE, hour: 22.5 },
  "rain": { ...BASE, hour: 15, rain: 1 },
  "zoom-strategic": { ...BASE, zoom: "strategic" },
  "zoom-operational": { ...BASE, zoom: "operational" },
  "zoom-detailed": { ...BASE, zoom: "detailed" },
  "speed-1x": { ...BASE, speed: 1 },
  "speed-2x": { ...BASE, speed: 2 },
  "speed-5x": { ...BASE, speed: 5 },
  "staff-8-frozen-characters": { ...BASE, freeze: "characters" },
  "staff-8-static-scene": { ...BASE, freeze: "scene" },
  // support games (B03): the help desk on chaos, two agents on calls/fixes, the classic roster empty
  "support-desk": { ...BASE, hires: 0, support: "chaos" },
  "support-desk-5x": { ...BASE, hires: 0, support: "chaos", speed: 5 },
};

// ---- args ---------------------------------------------------------------------------------------
function parseArgs(argv) {
  const opts = { scenarios: Object.keys(SCENARIOS), runs: 2, warmup: 25, sample: 8, renderer: "gpu", tier: "auto", width: 1600, height: 1000, url: null, api: null, label: "", profile: false };
  for (let i = 0; i < argv.length; i++) {
    const [k, v] = argv[i].startsWith("--") && argv[i].includes("=") ? argv[i].split("=") : [argv[i], argv[i + 1]];
    const take = () => { if (!argv[i].includes("=")) i++; return v; };
    switch (k) {
      case "--scenarios": opts.scenarios = take().split(","); break;
      case "--runs": opts.runs = Number(take()); break;
      case "--warmup": opts.warmup = Number(take()); break;
      case "--sample": opts.sample = Number(take()); break;
      case "--renderer": opts.renderer = take(); break;
      case "--tier": opts.tier = take(); break;
      case "--size": { const [w, h] = take().split("x").map(Number); opts.width = w; opts.height = h; break; }
      case "--url": opts.url = take(); break;
      case "--api": opts.api = take(); break;
      case "--label": opts.label = take(); break;
      // CPU profile of the sample window (unminified build so function names are readable)
      case "--profile": opts.profile = true; break;
      case "--help": console.log("see the header of scripts/bench/run-bench.mjs"); process.exit(0);
      default: throw new Error(`unknown option ${k}`);
    }
  }
  for (const s of opts.scenarios) if (!SCENARIOS[s]) throw new Error(`unknown scenario ${s} (known: ${Object.keys(SCENARIOS).join(", ")})`);
  return opts;
}

// ---- disposable servers ---------------------------------------------------------------------------
const children = [];
function start(cmd, args, opts) {
  const child = spawn(cmd, args, { ...opts, stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" && !cmd.endsWith(".exe") });
  children.push(child);
  child.stderr.on("data", (d) => process.env.BENCH_VERBOSE && process.stderr.write(d));
  child.stdout.on("data", (d) => process.env.BENCH_VERBOSE && process.stdout.write(d));
  return child;
}
async function waitFor(url, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try { if ((await fetch(url)).ok) return; } catch { /* not yet */ }
    await sleep(400);
  }
  throw new Error(`timed out waiting for ${url}`);
}
function cleanup() {
  for (const c of children) {
    try {
      if (process.platform === "win32") spawn("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
      else c.kill("SIGTERM");
    } catch { /* gone */ }
  }
}
process.on("exit", cleanup);
process.on("SIGINT", () => { cleanup(); process.exit(130); });

async function startServers(opts) {
  const apiPort = 28400 + Math.floor(Math.random() * 400);
  const webPort = 25400 + Math.floor(Math.random() * 400);
  const python = process.platform === "win32" ? join(BACKEND, ".venv", "Scripts", "python.exe") : "python";
  start(python, ["e2e_server.py", String(apiPort)], { cwd: BACKEND, env: { ...process.env, PYTHONPATH: BACKEND } });
  const api = `http://127.0.0.1:${apiPort}`;
  // a production bundle with this API compiled in, built into a temp folder (never dist/)
  const outDir = await mkdtemp(join(tmpdir(), "incidentzero-bench-"));
  const script = `
    import { build, preview } from "vite";
    const config = { logLevel: "error", build: { outDir: ${JSON.stringify(outDir)}, emptyOutDir: false, minify: ${opts.profile ? "false" : "true"} }, preview: { port: ${webPort}, host: "127.0.0.1", strictPort: true } };
    await build(config);
    await preview(config);`;
  start(process.execPath, ["--input-type=module", "-e", script], {
    cwd: FRONTEND,
    env: { ...process.env, VITE_API_URL: api, VITE_WS_URL: `ws://127.0.0.1:${apiPort}/ws/telemetry` },
  });
  await waitFor(`${api}/api/health`, 60_000);
  await waitFor(`http://127.0.0.1:${webPort}/`, 240_000);
  return { url: `http://127.0.0.1:${webPort}`, api };
}

// ---- staging through the public API ---------------------------------------------------------------
async function post(api, path, body) {
  const r = await fetch(`${api}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return r.ok ? r.json().catch(() => ({})) : { success: false, status: r.status };
}
async function stageSupport(api, sc) {
  const read = async () => (await fetch(`${api}/api/session/state`)).json();
  const st = await read();
  const checked = async (path, body) => {
    const result = await post(api, path, body);
    if (result.success === false) throw new Error(`Staging ${body.action ?? path} failed (${result.status})`);
    return result;
  };
  await checked("/api/modes/start", {
    request_id: crypto.randomUUID(), mode_id: "help_desk", difficulty: sc.support, seed: 101,
    player_id: st.player_id ?? "local-player", replace_run_id: st.run_id,
  });
  const cmd = async (action, payload) => {
    const s = (await read()).support;
    return checked("/api/support/commands", { command_id: crypto.randomUUID(), run_id: s.run_id, expected_revision: s.revision, action, payload });
  };
  await cmd("triage_ticket", { ticket_id: "T-001", category_id: "printing", priority: "P4" });
  await cmd("triage_ticket", { ticket_id: "T-002", category_id: "sales", priority: "P2" });
  await cmd("assign_ticket", { ticket_id: "T-001", agent_id: "A-01" });
  await cmd("assign_ticket", { ticket_id: "T-002", agent_id: "A-02" });
  await cmd("start_work", { ticket_id: "T-002" });
  await cmd("apply_solution", { ticket_id: "T-002", solution_id: "reinstall_pos_app" });
  // Leave the desk paused until the browser has connected. Loading the page
  // used to consume a variable part of the shift before the sample could start.
  return { hired: (await read()).support.agents.length, bought: 0 };
}

async function stage(api, sc) {
  if (sc.support) return stageSupport(api, sc);
  const services = ["srv-auth", "srv-payment", "srv-api-gw", "srv-search", "srv-notify"];
  await post(api, "/api/scenarios/custom/load?difficulty=intern", {
    duration_ticks: 100000,
    hazard_multiplier: sc.chaos ? 4 : 0,
    budget_floor: 0,
    starting_budget: 2_000_000,
    chaos_injections: sc.chaos ? services.map((service_id, i) => ({ at_tick: 2 + i, service_id })) : [],
  });
  const competencies = ["auth", "payments", "gateway", "db"];
  let hired = 0;
  for (let i = 0; i < sc.hires && i < 40; i++) {
    const r = await post(api, "/api/staff/hire", { core_competency: competencies[i % 4] });
    if (r && r.success === false) break;
    hired++;
  }
  let bought = 0;
  if (sc.upgrades) {
    const catalog = await (await fetch(`${api}/api/upgrades/catalog`)).json();
    const ids = (Array.isArray(catalog) ? catalog : catalog.upgrades ?? []).map((u) => u.id ?? u.upgrade_id).filter(Boolean);
    // several passes: prerequisites unlock later tiers
    for (let pass = 0; pass < 4; pass++) for (const id of ids) { const r = await post(api, `/api/upgrades/${id}/purchase`); if (r && r.success !== false) bought++; }
  }
  await post(api, "/api/session/speed", { multiplier: sc.speed });
  if (sc.running) await post(api, "/api/session/start");
  else for (let i = 0; i < 4; i++) await post(api, "/api/session/pause");
  return { hired, bought };
}

// ---- one measured run -------------------------------------------------------------------------------
async function measure(context, target, name, sc, opts) {
  await context.addInitScript(({ tier }) => {
    localStorage.setItem("incidentzero.language", "en");
    localStorage.setItem("incidentzero.onboarding_seen", "true");
    localStorage.setItem("incidentzero.graphics_quality", tier);
  }, { tier: opts.tier });
  const page = await context.newPage();
  const staged = await stage(target.api, sc);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");

  const t0 = Date.now();
  await page.goto(target.url);
  await page.getByTestId("title-primary").waitFor({ state: "visible", timeout: 60_000 });
  const titleReadyMs = Date.now() - t0;
  const t1 = Date.now();
  let officeReadyMs = null;
  let catalogReadyMs = null;
  if (sc.menu === "catalog") {
    await page.getByTestId("new-game").click();
    // Require both the server's list and the scene, which mounts after the office fades out.
    await page.getByTestId("mode-help_desk").waitFor({ state: "visible" });
    await page.getByTestId("mode-catalog").locator(".ms-canvas").waitFor({ state: "visible" });
    catalogReadyMs = Date.now() - t1;
  } else if (!sc.menu) {
    await page.getByTestId("title-primary").click();
    await page.getByTestId("office-scene-svg").waitFor({ state: "visible", timeout: 60_000 });
    await page.getByTestId("title-screen").waitFor({ state: "detached", timeout: 30_000 });
    officeReadyMs = Date.now() - t1;
  }
  if (sc.support) {
    await page.getByTestId("support-begin").click({ timeout: 10_000 });
    const speed = await post(target.api, "/api/session/speed", { multiplier: sc.speed });
    if (speed.multiplier !== sc.speed) throw new Error("Could not set support speed");
    await page.getByTestId("support-briefing").waitFor({ state: "hidden" });
  }

  // presentation-only overrides: lighting phase / rain and the camera framing
  const lightingApplied = await page.evaluate(({ hour, rain }) => {
    const hook = window.__IZ_LIGHTING__;
    if (!hook || (hour === null && rain === null)) return hour === null && rain === null ? "default" : "unavailable";
    hook.set({ ...(hour !== null ? { hour } : {}), ...(rain !== null ? { rain } : {}) });
    return "override";
  }, { hour: sc.hour, rain: sc.rain });
  if (!sc.menu) await page.getByTestId(`camera-level-${sc.zoom}`).click().catch(() => undefined);

  await sleep(opts.warmup * 1000);
  if (sc.freeze) {
    await page.evaluate((mode) => {
      window.__IZ_CLOCK__?.suspend(true);
      if (mode === "scene") document.querySelector('[data-tour="office-canvas"]')?.classList.add("office-paused");
    }, sc.freeze);
    await sleep(1000);
  }
  if (opts.profile) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 250 });
    await cdp.send("Profiler.start");
  }
  const before = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const probeStart = await page.evaluate(() => (window.__IZ_ACTORS__ ? window.__IZ_ACTORS__().map((a) => ({ id: a.id, u: a.updates, s: a.state })) : null));
  const { sample, deferredFrames } = await page.evaluate((ms) => new Promise((done) => {
    const initial = window.__IZ_FRAME_STATS__?.().deferredFrames;
    const times = [];
    let prev = performance.now();
    const start = prev;
    const step = (now) => {
      times.push(now - prev);
      prev = now;
      if (now - start < ms) requestAnimationFrame(step);
      else {
        const final = window.__IZ_FRAME_STATS__?.().deferredFrames;
        // Exclude warm-up and distinguish a missing or reset counter from zero.
        const deferredFrames = Number.isFinite(initial) && final >= initial ? final - initial : null;
        done({ sample: times, deferredFrames });
      }
    };
    requestAnimationFrame(step);
  }), opts.sample * 1000);
  const after = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  let hotspots = null;
  if (opts.profile) {
    const { profile } = await cdp.send("Profiler.stop");
    // self time per function (sampling), top 30
    const dt = new Map();
    const deltas = profile.timeDeltas ?? [];
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    (profile.samples ?? []).forEach((id, i) => {
      const n = byId.get(id);
      const f = n.callFrame;
      const key = `${f.functionName || "(anon)"} @ ${(f.url || "").split("/").pop()}:${f.lineNumber + 1}`;
      dt.set(key, (dt.get(key) ?? 0) + (deltas[i] ?? 0) / 1000);
    });
    const total = [...dt.values()].reduce((a, b) => a + b, 0);
    hotspots = [...dt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, ms]) => ({ fn: k, ms: Math.round(ms), pct: Math.round((ms / total) * 1000) / 10 }));
  }
  const probeEnd = await page.evaluate(() => (window.__IZ_ACTORS__ ? window.__IZ_ACTORS__().map((a) => ({ id: a.id, u: a.updates, s: a.state })) : null));
  // update rate of the people who were walking or running at both ends of the sample
  let walkerHz = null;
  if (probeStart && probeEnd) {
    const moving = (s) => s === "walk" || s === "run";
    const end = new Map(probeEnd.map((a) => [a.id, a]));
    const rates = probeStart.filter((a) => moving(a.s) && end.has(a.id) && moving(end.get(a.id).s)).map((a) => (end.get(a.id).u - a.u) / opts.sample);
    walkerHz = rates.length ? rates.reduce((x, y) => x + y, 0) / rates.length : null;
  }
  const scene = await page.evaluate(() => {
    const stats = window.__IZ_FRAME_STATS__?.() ?? null;
    const svgNodes = document.querySelectorAll('[data-tour="office-canvas"] svg *, .ms-canvas *').length;
    const vw = innerWidth;
    const vh = innerHeight;
    const people = [...document.querySelectorAll(".cf-person")];
    const visible = people.filter((p) => {
      if (p.closest(".office-covered")) return false;
      const r = p.getBoundingClientRect();
      return r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh && r.width > 0;
    }).length;
    const cam = window.__IZ_CAMERA__?.() ?? null;
    const heap = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null;
    let renderer = "unknown";
    try {
      const gl = document.createElement("canvas").getContext("webgl");
      const info = gl && gl.getExtension("WEBGL_debug_renderer_info");
      renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl ? gl.getParameter(gl.RENDERER) : "no webgl";
    } catch { /* keep unknown */ }
    return { stats, svgNodes, people: people.length, visible, level: cam?.level ?? null, heap, renderer, tier: document.querySelector("[data-gfx-tier]")?.getAttribute("data-gfx-tier") ?? null };
  });
  if (sc.support) {
    const { support } = await (await fetch(`${target.api}/api/session/state`)).json();
    if (support?.mode_id !== "help_desk" || !support.tick || support.phase === "finished") {
      throw new Error("Support shift inactive during sample. Shorten --warmup or --sample for 5x.");
    }
    staged.endTick = support.tick;
  }

  const sorted = [...sample].sort((a, b) => a - b);
  const n = sorted.length;
  const total = sample.reduce((a, b) => a + b, 0);
  const secs = (after.Timestamp - before.Timestamp) || opts.sample;
  const perSec = (k) => Math.round(((after[k] - before[k]) * 1000 / secs) * 10) / 10;
  const r1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);
  return {
    scenario: name,
    staged,
    lighting: lightingApplied,
    fpsAvg: r1((n * 1000) / total),
    fpsMin: r1(1000 / sorted[n - 1]),
    frameMedianMs: r1(medianSorted(sorted)),
    frameP95Ms: r1(sorted[Math.min(n - 1, Math.floor(n * 0.95))]),
    frameP99Ms: r1(sorted[Math.min(n - 1, Math.floor(n * 0.99))]),
    frames: n,
    deferredFrames,
    titleReadyMs,
    officeReadyMs,
    catalogReadyMs,
    heapMB: r1(scene.heap),
    svgNodes: scene.svgNodes,
    people: scene.people,
    peopleVisible: scene.visible,
    characterHz: r1(scene.stats?.characterHz),
    characterHzMin: r1(scene.stats?.characterHzMin),
    walkerHz: r1(walkerHz),
    animCostMs: r1(scene.stats?.avgUpdateCostMs),
    scriptMsPerS: perSec("ScriptDuration"),
    styleMsPerS: perSec("RecalcStyleDuration"),
    layoutMsPerS: perSec("LayoutDuration"),
    taskMsPerS: perSec("TaskDuration"),
    zoom: scene.level,
    tier: scene.tier,
    renderer: scene.renderer,
    hotspots,
  };
}

// ---- main ---------------------------------------------------------------------------------------------
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const target = opts.url && opts.api ? { url: opts.url, api: opts.api } : await startServers(opts);
  const args = opts.renderer === "swiftshader"
    ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu"]
    : ["--use-angle=default", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"];
  const browser = await chromium.launch({ headless: true, args });
  const results = [];
  for (const name of opts.scenarios) {
    for (let run = 1; run <= opts.runs; run++) {
      process.stdout.write(`${name} #${run} ... `);
      const context = await browser.newContext({ viewport: { width: opts.width, height: opts.height } });
      try {
        const r = await measure(context, target, name, SCENARIOS[name], opts);
        results.push({ ...r, run });
        console.log(`${r.fpsAvg} fps avg, p95 ${r.frameP95Ms} ms, ${r.svgNodes} svg nodes, ${r.peopleVisible}/${r.people} people, ${r.characterHz} Hz/char`);
      } catch (err) {
        console.log(`FAILED: ${err.message}`);
        results.push({ scenario: name, run, error: String(err.message) });
      } finally {
        await context.close();
      }
    }
  }
  await browser.close();

  const keys = ["fpsAvg", "fpsMin", "frameMedianMs", "frameP95Ms", "frameP99Ms", "heapMB", "svgNodes", "peopleVisible", "characterHz", "walkerHz", "animCostMs", "deferredFrames", "scriptMsPerS", "styleMsPerS", "layoutMsPerS", "titleReadyMs", "officeReadyMs"];
  if (opts.scenarios.includes("catalog")) keys.push("catalogReadyMs");
  const summary = opts.scenarios.map((name) => {
    const rows = results.filter((r) => r.scenario === name && !r.error);
    const out = { scenario: name, runs: rows.length };
    for (const k of keys) out[k] = median(rows.map((r) => r[k]));
    out.renderer = rows[0]?.renderer ?? null;
    out.tier = rows[0]?.tier ?? null;
    out.lighting = rows[0]?.lighting ?? null;
    return out;
  });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const label = opts.label ? `-${opts.label}` : "";
  await mkdir(OUT_DIR, { recursive: true });
  const file = join(OUT_DIR, `bench-${opts.renderer}-${opts.tier}${label}-${stamp}`);
  await writeFile(`${file}.json`, JSON.stringify({ opts, results, summary }, null, 2));
  const header = `| scenario | FPS avg | FPS min | median ms | p95 ms | p99 ms | heap MB | SVG nodes | people on screen | char Hz | walker Hz | anim ms | deferred frames | script ms/s | style ms/s | layout ms/s | title ms | office ms |${keys.includes("catalogReadyMs") ? " catalog ms |" : ""} tier |`;
  const sep = `|${" --- |".repeat(keys.length + 2)}`;
  const lines = summary.map((s) => `| ${s.scenario} | ${keys.map((k) => s[k] ?? "–").join(" | ")} | ${s.tier ?? "–"} |`);
  const md = [`# Benchmark — ${opts.renderer}, tier ${opts.tier}, ${opts.width}×${opts.height}, ${opts.runs} runs (median), warm-up ${opts.warmup}s, sample ${opts.sample}s`, "", `Renderer: \`${summary[0]?.renderer}\``, "", header, sep, ...lines, ""].join("\n");
  await writeFile(`${file}.md`, md);
  console.log(`\n${md}\nwritten ${file}.json / .md`);
  cleanup();
  process.exit(results.some((r) => r.error) ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  cleanup();
  process.exit(1);
});
