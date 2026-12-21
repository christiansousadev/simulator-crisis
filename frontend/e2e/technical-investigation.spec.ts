/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, test, type APIRequestContext } from "@playwright/test";
import { BACKEND_URL } from "../playwright.config";
import { resetSession, withCleanLocalStorage } from "./helpers";
import { command, startMode, state } from "./supportHelpers";

// M02 Technical investigation (B04 correlation) and the B04 deck of unexpected events, through the
// real interface: link a report, read a source with the analyst, back a hypothesis with a requester
// clue and a technical reading, run the procedure with the N3 and see every linked report recover.

const CATEGORY: Record<string, string> = { session_dropped: "access", payments_slow: "sales", search_hangs: "network" };
const SIGNAL_CAUSE: Record<string, string> = {
  auth_config_changed_before_failures: "auth_config_regression", auth_errors_spike: "auth_config_regression",
  auth_rejects_new_config_tokens: "auth_config_regression", payment_queue_grows_with_traffic: "payment_capacity",
  payment_workers_saturated: "payment_capacity", payment_version_stable_no_change: "payment_capacity",
  no_change_on_search: "search_dependency_slow", gateway_waits_concentrated_on_search: "search_dependency_slow",
  search_timeouts_from_gateway: "search_dependency_slow",
};
const CAUSE_RUNBOOK: Record<string, string> = {
  auth_config_regression: "restore_previous_config", payment_capacity: "scale_replicas", search_dependency_slow: "isolate_search",
};

async function runUntil(request: APIRequestContext, done: (s: any) => boolean, timeout = 30_000) {
  await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
  await request.post(`${BACKEND_URL}/api/session/resume`);
  await expect.poll(async () => done((await state(request)).support), { timeout }).toBe(true);
  await request.post(`${BACKEND_URL}/api/session/pause`);
}

const isLocal = (t: any) => t.answers.some((a: any) => a.answer_id === "works_on_other_station");

test.beforeEach(async ({ request }) => {
  await resetSession(request, { pause: true });
});

test("a shared outage is linked, diagnosed and recovered from the investigation", async ({ page, request }) => {
  test.setTimeout(180_000);
  await startMode(request, { modeId: "technical_investigation", difficulty: "intern", seed: 202 });
  await withCleanLocalStorage(page);
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  const first = (await state(request)).support;
  const wave = first.tickets.filter((t: any) => t.wave === 0);
  expect(wave).toHaveLength(5);
  for (const t of wave) {
    await command(request, "triage_ticket", { ticket_id: t.ticket_id, category_id: CATEGORY[t.report_id], priority: "P2" });
    await command(request, "ask_user", { ticket_id: t.ticket_id, question_id: "other_device" });
  }
  await runUntil(request, (s) => s.tickets.filter((t: any) => t.wave === 0 && t.answers.length > 0).length === 5);
  const answered = (await state(request)).support;
  const shared = answered.tickets.filter((t: any) => t.wave === 0 && !isLocal(t));
  const local = answered.tickets.find((t: any) => t.wave === 0 && isLocal(t));
  expect(shared).toHaveLength(4);
  // link the first shared report from the ticket panel
  await page.getByTestId(`ticket-${shared[0].ticket_id}`).click();
  await expect(page.getByTestId("ticket-investigation")).toContainText("Wave 1");
  await page.getByTestId("link-incident").click();
  await expect(page.getByTestId("ticket-investigation")).toContainText("Linked to INV-01");
  for (const t of shared.slice(1)) await command(request, "link_incident", { ticket_id: t.ticket_id, incident_id: "INV-01" });
  // the analyst reads a source from the panel
  const n2 = answered.agents.find((a: any) => a.tier === "N2");
  await command(request, "assign_ticket", { ticket_id: shared[0].ticket_id, agent_id: n2.agent_id });
  await command(request, "start_work", { ticket_id: shared[0].ticket_id });
  await expect(page.getByTestId("collect-metrics")).toBeVisible();
  await page.getByTestId("collect-metrics").click();
  await runUntil(request, (s) => s.mode_state.observations.length > 0);
  const obs = (await state(request)).support.mode_state.observations[0];
  expect(obs).not.toHaveProperty("cause_id");
  // hypothesis from the Investigations tab: one requester clue + one technical reading
  await page.keyboard.press("Escape");
  await page.getByTestId("support-tab-investigations").click();
  const card = page.getByTestId("investigation-INV-01");
  await expect(card.getByTestId(`observation-${obs.obs_id}`)).toBeVisible();
  await card.getByTestId(`pick-CLUE-${shared[0].ticket_id}-other_device`).check();
  await card.getByTestId(`pick-${obs.obs_id}`).check();
  await card.getByTestId("hypothesis-cause").selectOption(SIGNAL_CAUSE[obs.signal]);
  await card.getByTestId("hypothesis-submit").click();
  await expect(card.getByTestId("hypothesis-status")).toContainText("Backed by the evidence");
  await card.getByTestId("runbook-select").selectOption(CAUSE_RUNBOOK[SIGNAL_CAUSE[obs.signal]]);
  await card.getByTestId("runbook-apply").click();
  await expect(card).toContainText("Procedure running");
  await runUntil(request, (s) => s.mode_state.investigations[0].status === "recovered");
  await expect(card).toContainText("Recovered at");
  const recovered = (await state(request)).support;
  for (const t of shared) {
    expect(["resolved", "closed"]).toContain(recovered.tickets.find((x: any) => x.ticket_id === t.ticket_id).status);
  }
  // the recovered investigation reveals the service it fixed; the local look-alike stays apart
  expect(recovered.mode_state.investigations[0].service).toBeTruthy();
  expect(recovered.tickets.find((x: any) => x.ticket_id === local.ticket_id).status).not.toBe("closed");
  // grouping the local look-alike after the recovery only gets a retest: the requester refuses the
  // shared fix at confirmation and the server drops the link again
  expect((await command(request, "link_incident", { ticket_id: local.ticket_id, incident_id: "INV-01" })).ok()).toBe(true);
  await runUntil(request, (s) => {
    const t = s.tickets.find((x: any) => x.ticket_id === local.ticket_id);
    return t.status !== "resolved" && !t.incident_id;
  });
  expect((await state(request)).support.tickets.find((x: any) => x.ticket_id === local.ticket_id).status).not.toBe("closed");
});

test("an unexpected event warns, waits for a decision and records the choice", async ({ page, request }) => {
  test.setTimeout(120_000);
  await withCleanLocalStorage(page);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-help_desk").click();
  await page.getByTestId("mode-difficulty-standard").click();
  await page.getByTestId("catalog-next").click();
  await page.getByTestId("catalog-events").check();
  await page.getByTestId("catalog-start").click();
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  expect((await state(request)).support.mode_state.events).toEqual([]);
  await runUntil(request, (s) => s.mode_state.events.some((e: any) => e.status === "warned" || e.status === "open"));
  await expect(page.getByTestId("event-banner")).toBeVisible();
  await runUntil(request, (s) => s.mode_state.events.some((e: any) => e.status === "open"));
  const open = (await state(request)).support.mode_state.events.find((e: any) => e.status === "open");
  const choice = open.options[open.options.length - 1];
  await page.getByTestId(`event-option-${choice}`).click();
  await expect(page.getByTestId("event-banner")).toContainText("Chosen:");
  const after = (await state(request)).support.mode_state.events.find((e: any) => e.event_id === open.event_id);
  expect(after).toMatchObject({ status: "resolved", choice, auto: false });
});
