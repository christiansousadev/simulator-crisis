import type { APIRequestContext, APIResponse } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { BACKEND_URL } from "../playwright.config";

// SUPPORT GAME HELPERS FOR BROWSER TESTS. They use only the public HTTP contract (the same routes
// the interface calls), never a debug route.

// Playwright retains response bodies until the whole context is closed. A replay can
// poll thousands of times and each response includes the entire live session.
async function readAndRelease(response: APIResponse) {
  try {
    if (!response.ok()) throw new Error(`${response.status()} ${await response.text()}`);
    return await response.json();
  } finally {
    await response.dispose();
  }
}

export async function state(request: APIRequestContext) {
  return readAndRelease(await request.get(`${BACKEND_URL}/api/session/state`));
}

export async function startMode(
  request: APIRequestContext,
  opts: { modeId?: string; difficulty?: string; seed?: number; playerId?: string; events?: boolean } = {}
) {
  const current = await state(request);
  const response = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: {
      request_id: randomUUID(),
      mode_id: opts.modeId ?? "help_desk",
      difficulty: opts.difficulty ?? "standard",
      player_id: opts.playerId ?? current.player_id ?? "local-player",
      seed: opts.seed ?? 101,
      replace_run_id: current.run_id,
      ...(opts.events ? { options: { events: true } } : {}),
    },
  });
  if (!response.ok()) throw new Error(`start failed ${response.status()} ${await response.text()}`);
  return (await response.json()).state;
}

export async function command(request: APIRequestContext, action: string, payload: Record<string, unknown>) {
  const s = (await state(request)).support;
  return request.post(`${BACKEND_URL}/api/support/commands`, {
    data: { command_id: randomUUID(), run_id: s.run_id, expected_revision: s.revision, action, payload },
  });
}

// the same reasoning a player follows: read the report, ask the matching question, infer the fix
export const QUESTION_FOR_REPORT: Record<string, string> = {
  printer_stopped: "workaround", cannot_sell: "scope", forgot_password: "identity", computer_frozen: "other_device",
  erp_denied: "recent_change", finance_offline: "scope", stores_down: "scope", network_down: "scope",
};
export const CATEGORY_FOR_REPORT: Record<string, string> = {
  printer_stopped: "printing", cannot_sell: "sales", forgot_password: "access", computer_frozen: "workstation",
  erp_denied: "erp", finance_offline: "network", stores_down: "sales", network_down: "network",
};
export const PRIORITY_FOR_REPORT: Record<string, string> = {
  printer_stopped: "P4", forgot_password: "P4", computer_frozen: "P3", erp_denied: "P3", cannot_sell: "P2",
  finance_offline: "P2", stores_down: "P1", network_down: "P1",
};
export const SOLUTION_FOR_ANSWER: Record<string, string> = {
  another_printer_available: "redirect_print_queue", only_sales_station_locked: "recover_terminal_session",
  identity_validated: "access_recovery", only_this_device_slow: "end_stuck_task",
  permission_approved_not_applied: "sync_erp_profile", only_finance_isolated: "sector_contingency",
  all_stores_payments_down: "sales_continuity", no_route_all_areas: "activate_backup_link",
};
const RANK: Record<string, number> = { N1: 1, N2: 2, N3: 3 };
const TIER_OF: Record<string, string> = {
  redirect_print_queue: "N1", recover_terminal_session: "N1", access_recovery: "N1", end_stuck_task: "N1",
  sync_erp_profile: "N2", sector_contingency: "N2", sales_continuity: "N3", activate_backup_link: "N3",
};

// one round of decisions on the current state; `skip` leaves some tickets alone (to stage scenes)
export async function playRound(request: APIRequestContext, skip: (ticket: any) => boolean = () => false) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const s = (await state(request)).support;
  if (!s || s.phase === "finished") return;
  for (const id of s.queue_order) {
    const t = s.tickets.find((x: any) => x.ticket_id === id); // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!t || skip(t)) continue;
    if (t.status === "new") await command(request, "triage_ticket", { ticket_id: id, category_id: CATEGORY_FOR_REPORT[t.report_id], priority: PRIORITY_FOR_REPORT[t.report_id] });
    if ((t.status === "new" || t.status === "triaged") && t.asked.length === 0 && !t.pending_question) {
      await command(request, "ask_user", { ticket_id: id, question_id: QUESTION_FOR_REPORT[t.report_id] });
    }
  }
  const fresh = (await state(request)).support;
  for (const id of fresh.queue_order) {
    const t = fresh.tickets.find((x: any) => x.ticket_id === id); // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!t || skip(t) || t.status !== "triaged") continue;
    const answer = t.answers.map((a: any) => SOLUTION_FOR_ANSWER[a.answer_id]).find(Boolean); // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!answer) continue;
    const need = Math.max(RANK[TIER_OF[answer]], RANK[t.min_tier]);
    const live = (await state(request)).support;
    const agent = live.agents
      .filter((a: any) => !a.busy_reason && RANK[a.tier] >= need) // eslint-disable-line @typescript-eslint/no-explicit-any
      .sort((a: any, b: any) => RANK[a.tier] - RANK[b.tier])[0]; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!agent) continue;
    if ((await command(request, "assign_ticket", { ticket_id: id, agent_id: agent.agent_id })).ok()) {
      await command(request, "start_work", { ticket_id: id });
      await command(request, "apply_solution", { ticket_id: id, solution_id: answer });
    }
  }
}

// REPLAY A RECORDED GAME (same seed + same decisions at the same ticks reproduce it, B01). The clock
// runs at 5x and is paused exactly on each decision tick through the public routes; nothing is
// skipped: overshooting a decision tick fails the test instead of silently diverging.
export interface RecordedDecision {
  tick: number;
  action: string;
  payload: Record<string, unknown>;
}

async function waitTick(request: APIRequestContext, target: number) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const s = (await state(request)).support;
    if (s.tick >= target || s.phase === "finished") return s.tick;
    await new Promise((r) => setTimeout(r, Math.min(250, (target - s.tick) * 50)));
  }
  throw new Error(`tick ${target} not reached`);
}

// the recorded decisions of the current tick (the game stays paused)
export async function applyDecisions(
  request: APIRequestContext,
  decisions: RecordedDecision[],
  tick: number,
  skip?: (d: RecordedDecision) => boolean
) {
  const batch = decisions.filter((x) => x.tick === tick && !(skip?.(x) ?? false));
  if (!batch.length) return;
  let live = (await state(request)).support;
  for (const d of batch) {
    if (live.tick !== tick) throw new Error(`decision expected at ${tick}, got ${live.tick}`);
    const res = await request.post(`${BACKEND_URL}/api/support/commands`, {
      data: { command_id: randomUUID(), run_id: live.run_id, expected_revision: live.revision, action: d.action, payload: d.payload },
    });
    try {
      live = (await readAndRelease(res)).support;
    } catch (error) {
      throw new Error(`replay ${d.action} at ${tick}: ${error}`);
    }
  }
}

export async function replayUntil(
  request: APIRequestContext,
  decisions: RecordedDecision[],
  until: number,
  opts: { skip?: (d: RecordedDecision) => boolean; playerId?: string } = {}
) {
  const owner = opts.playerId ? `player_id=${encodeURIComponent(opts.playerId)}&` : "";
  // Speed changes resume the simulation. A slow response at 5x can consume tick zero
  // before the first triage. Apply that batch while paused and arm the stop first.
  await readAndRelease(await request.post(`${BACKEND_URL}/api/session/pause`));
  const used = decisions.filter((d) => !(opts.skip?.(d) ?? false));
  const initial = await state(request);
  let tick = initial.support.tick;
  let accelerate = initial.tick_rate_seconds !== 0.2;
  while (tick < until) {
    await applyDecisions(request, used, tick);
    // run freely up to the next tick that has a decision (or the target) and stop exactly there
    const next = Math.min(until, ...used.filter((d) => d.tick > tick).map((d) => d.tick));
    // the test server stops by itself exactly on the next decision tick (pause_at), so a fast clock
    // never overshoots it
    await readAndRelease(await request.post(`${BACKEND_URL}/api/session/start?${owner}pause_at=${next}`));
    if (accelerate) {
      await readAndRelease(await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } }));
      accelerate = false;
    }
    const reached = await waitTick(request, next);
    await readAndRelease(await request.post(`${BACKEND_URL}/api/session/pause`));
    const live = (await state(request)).support;
    // a game may end before the target (M09 ends early when everything is closed)
    if (live.phase === "finished") return;
    const after = live.tick;
    if (reached !== next || after !== next) throw new Error(`replay overshot tick ${next} (at ${after})`);
    tick = after;
  }
}
