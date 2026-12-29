import { requestLocateActor } from "../office/characters/actorRegistry";

// the office actor of a support agent has the agent id (see office/supportRoster.ts)
export function focusSupportAgent(agentId: string): void {
  requestLocateActor(agentId);
}
