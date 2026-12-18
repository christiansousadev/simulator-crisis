// Destructive to the two disposable accounts. Only runs on a local HTTPS staging stack.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const origin = "https://localhost:" + Number(process.env.HTTPS_PORT || 29443);
// Verify the local CA via NODE_EXTRA_CA_CERTS and pin just this staging leaf in Chromium.
import { connect } from "node:tls";
import { createHash } from "node:crypto";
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
  assert.equal((await a.api("/saves?player_id=alice"))[0].name, "Recovery drill");
  const restored = await a.api("/saves/1/load", "POST", owner);
  assert(restored.tick > 0 && !restored.is_running && restored.difficulty === "intern");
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
