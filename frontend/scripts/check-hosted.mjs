// Destructive to the two disposable accounts. Only runs on a local HTTPS staging stack.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const origin = "https://localhost:" + Number(process.env.HTTPS_PORT || 29443);
// Verify the local CA via NODE_EXTRA_CA_CERTS and pin just this staging leaf in Chromium.
import { connect } from "node:tls";
import { createHash, randomUUID } from "node:crypto";
const pin = await new Promise((resolve, reject) => {
  const socket = connect({ host: "127.0.0.1", port: Number(new URL(origin).port), servername: "localhost" }, () => {
    const key = socket.getPeerX509Certificate().publicKey.export({ type: "spki", format: "der" });
    resolve(createHash("sha256").update(key).digest("base64"));
    socket.end();
  });
  socket.on("error", reject);
});
const browser = await chromium.launch({ args: ["--ignore-certificate-errors-spki-list=" + pin] });
const errors = [];

async function player(name, lang) {
  const page = await browser.newPage({
    locale: lang, viewport: { width: 1600, height: 1000 },
  });
  page.on("pageerror", error => errors.push(error.message));
  const frames = [];
  page.on("websocket", socket => {
    assert(socket.url().startsWith(origin.replace("https:", "wss:") + "/play/"));
    socket.on("framereceived", ({ payload }) => frames.push(JSON.parse(payload.toString())));
  });
  await page.goto(origin);
  await page.locator("#invite").waitFor();
  assert.equal(await page.getByTestId("rack-chassis").count(), 5);
  await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.active));
  assert.equal((await page.request.get(origin + "/api/session/state")).status(), 404);
  if (process.env.UPDATE_SCREENSHOTS === "1") {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: "../docs/screenshots/access" + (lang === "en" ? "" : "-pt") + ".png" });
  }
  await page.locator("#invite").fill(readFileSync(process.env[name.toUpperCase() + "_KEY_FILE"], "utf8").trim());
  await page.locator("button[type=submit]").click();
  await page.getByTestId("sign-out").waitFor();
  const session = await page.request.get(origin + "/auth/session");
  assert.match(session.headers()["cache-control"], /no-store/);
  const { binding, account } = await session.json();
  assert.equal(account, name);
  const base = origin + "/play/" + binding + "/api";
  const api = async (path, method = "GET", data) => {
    const response = await page.request.fetch(base + path, { method, data, headers: { origin } });
    assert(response.ok(), path + " HTTP " + response.status());
    return response.json();
  };
  return { page, frames, api, base };
}

try {
  const a = await player("alice", "pt-BR");
  const b = await player("bob", "en");
  const owner = { player_id: "alice" };
  let frozen;
  if (!process.argv.includes("--restored")) {
    await a.api("/session/reset", "POST", { ...owner, difficulty: "intern" });
    await b.api("/session/reset", "POST", { player_id: "bob", difficulty: "chaos" });
    await b.api("/session/pause", "POST");
    frozen = await b.api("/session/state");
    assert.equal(frozen.is_running, false);
    await a.api("/session/start", "POST");
    for (let i = 0; i < 50 && !(await a.api("/session/state")).tick; i++) await a.page.waitForTimeout(200);
    await a.api("/session/pause", "POST");
    await a.api("/saves/1", "PUT", { ...owner, name: "Recovery drill" });
    const { incident } = await a.api("/tutorial/incident", "POST");
    await a.api("/audits/postmortem/" + incident.id);
    assert.equal((await b.page.request.get(b.base + "/audits/postmortem/" + incident.id)).status(), 404);
    assert(a.frames.some(f => f.tick > 0 && f.difficulty === "intern"));
    assert(b.frames.some(f => f.difficulty === "chaos"));
    const aliceRun = (await a.api("/session/state")).run_id;
    assert(aliceRun && frozen.run_id && aliceRun !== frozen.run_id);
    assert(!b.frames.some(f => f.run_id === aliceRun));
    assert(!a.frames.some(f => f.run_id === frozen.run_id));
  }
  assert.equal((await b.page.request.get(a.base + "/session/state")).status(), 401);
  assert.deepEqual(await b.api("/saves?player_id=alice"), []);
  assert.equal((await b.api("/session/state")).difficulty, "chaos");
  assert((await a.api("/saves?player_id=alice")).some((slot) => slot.name === "Recovery drill"));
  if (!frozen) {
    // The recovery drill deliberately leaves an official attempt in progress.
    // Confirm the restored server still refuses to rewind it, then abandon it explicitly.
    const active = (await a.api("/session/state")).support;
    assert.equal(active.variant, "daily_challenge");
    assert.equal(active.daily_kind, "official");
    const blocked = await a.page.request.post(a.base + "/saves/1/load", { data: owner, headers: { origin } });
    assert.equal(blocked.status(), 409);
    assert.equal((await blocked.json()).detail.code, "daily_no_slots");
    assert.equal((await a.api("/session/state")).run_id, active.run_id);
    const abandoned = await a.api("/support/commands", "POST", {
      command_id: randomUUID(), run_id: active.run_id, expected_revision: active.revision,
      action: "abandon_run", payload: { confirm: true },
    });
    assert.equal(abandoned.support.result.outcome, "abandoned");
    const history = (await a.api("/support/daily?player_id=alice")).history;
    assert(history.some((row) => row.run_id === active.run_id && row.status === "abandoned"));
    assert.deepEqual((await b.api("/support/daily?player_id=alice")).history, []);
    console.log("Restored daily protection and account-specific history passed");
  }
  const restored = await a.api("/saves/1/load", "POST", owner);
  assert(restored.tick > 0 && !restored.is_running && restored.difficulty === "intern");
  if (frozen) {
    // Same local profile ID in two different authenticated worlds.
    const { modes } = await a.api("/modes?player_id=alice");
    let previous = restored.run_id;
    const games = ["field_support", "technical_investigation", "night_shift", "crisis_room", "time_attack",
      "survival", "it_management", "managed_services", "isp_support", "help_desk"];
    for (const mode_id of games) {
      assert(modes.some((entry) => entry.mode_id === mode_id), mode_id);
      const result = await a.api("/modes/start", "POST", {
        ...owner, mode_id, difficulty: "standard", replace_run_id: previous, request_id: randomUUID(),
      });
      assert.equal(result.state.support.mode_id, mode_id);
      assert.equal(result.state.is_running, false);
      assert.equal(result.state.support.tick, 0);
      previous = result.run_id;
    }
    const desk = (await a.api("/session/state")).support;
    const update = {
      run_id: desk.run_id, command_id: randomUUID(), expected_revision: desk.revision,
      action: "publish_update", payload: { ticket_id: "T-001", template_id: "acknowledge" },
    };
    const sent = await a.api("/support/commands", "POST", update);
    assert.equal(sent.support.tickets[0].first_response_tick, 0);
    assert.deepEqual((await a.api("/support/commands", "POST", update)).receipt, sent.receipt);
    await a.api("/session/speed", "POST", { multiplier: 5 });
    for (let i = 0; i < 70 && !(await a.api("/session/state")).support.tick; i++) await a.page.waitForTimeout(100);
    await a.api("/session/pause", "POST");
    await a.api("/saves/2", "PUT", { ...owner, name: "Desk drill" });
    const loaded = await a.api("/saves/2/load", "POST", owner);
    assert(loaded.support.tick > 0 && !loaded.is_running);
    assert.equal(loaded.support.tickets[0].first_response_tick, 0);
    assert.equal((await a.api("/support/career/begin", "POST", owner)).started, true);
    assert.equal((await b.api("/support/career?player_id=alice")).started, false);
    assert.deepEqual(await b.api("/saves?player_id=alice"), []);
    assert.equal((await b.api("/session/state")).run_id, frozen.run_id);
    assert(a.frames.some((f) => f.support?.run_id === desk.run_id));
    assert(!b.frames.some((f) => f.support?.run_id === desk.run_id));
    const { edition } = await a.api("/support/daily?player_id=alice");
    const daily = await a.api("/modes/start", "POST", {
      ...owner, request_id: randomUUID(), variant: "daily_challenge", challenge_id: edition.challenge_id,
      mode_id: edition.mode_id, difficulty: edition.difficulty, replace_run_id: loaded.run_id,
    });
    assert.equal(daily.daily_kind, "official");
    assert.equal((await a.api("/support/daily?player_id=alice")).official_available, false);
    assert.equal((await b.api("/support/daily?player_id=alice")).official_available, true);
    console.log("10 hosted games, idempotent command, support save, daily and career isolation passed");
  } else {
    const loaded = await a.api("/saves/2/load", "POST", owner);
    assert.equal(loaded.support.mode_id, "help_desk");
    assert(loaded.support.tick > 0 && !loaded.is_running);
    assert.equal(loaded.support.tickets[0].first_response_tick, 0);
    assert.equal((await a.api("/support/career?player_id=alice")).started, true);
    assert.equal((await b.api("/support/career?player_id=alice")).started, false);
    console.log("Restored classic and support saves and separate careers passed");
  }
  await a.page.getByTestId("sign-out").click();
  await a.page.locator("#invite").waitFor();
  assert.equal((await a.page.request.get(a.base + "/session/state")).status(), 401);
  const after = await b.api("/session/state");
  assert(!after.is_running && after.difficulty === "chaos");
  if (frozen) assert.equal(after.tick, frozen.tick);
  await b.page.getByTestId("title-primary").click();
  await b.page.getByTestId("title-screen").waitFor({ state: "detached" });
  await b.page.getByTestId("office-scene-svg").waitFor();
  assert.equal(await b.page.getByTestId("rack-chassis").count(), 5);
  assert.deepEqual(errors, []);
  console.log("HTTPS login, WSS, isolated games, checkpoint and logout passed", a.frames.length, b.frames.length);
} finally {
  await browser.close();
}
