# Security Policy

IncidentZero is a portfolio/demo project — a single-operator crisis simulation game, not
production infrastructure. It intentionally documents its own security posture in detail rather
than glossing over it; the authoritative source is
[`audits/docs/01_SYSTEM_ARCHITECTURE_AND_DATA_FLOW.md`, § 5](./audits/docs/01_SYSTEM_ARCHITECTURE_AND_DATA_FLOW.md#5-security--isolation-boundaries).

_Reviewed on December 12, 2026. This review covers the local application and test configuration._

## Deployment boundaries

- The application is designed for a single operator on a trusted host. REST and WebSocket endpoints have no authentication. Keep the API private.
- The launchers and Compose ports bind locally. Browser requests and WebSockets accept localhost and loopback origins. `CORS_ORIGINS` extends that list with comma-separated origins. Origin checks do not identify the caller. Clients outside a browser can call the API directly.
- A single engine serves all connected clients. The WebSocket observes the operation and cannot change its owner. Starting or resetting a game associates the browser's local ID. The ID scopes career records and three checkpoint slots. Anyone with API access can issue commands and supply IDs.
- The interview route has an in-process limiter. Keep the optional provider key out of shared installations.
- **Optional AI Auditor (LLM) integration.** Disabled until `LLM_API_KEY` is set (the interview
  route is answered by the offline rules auditor meanwhile). When enabled, the incident dossier and the player's messages are
  sent to whatever endpoint `LLM_API_BASE_URL` names, with the key as a Bearer token; there is no
  allow-list for that URL and no authentication in front of the route, so anyone who can reach
  the API can spend the configured key (bounded only by the in-process 10 calls / 60 s per-IP
  limiter and a 2,000-character message limit). A local OpenAI-compatible server that needs no
  authentication still requires a non-empty placeholder key to be switched on. Model output is
  treated as untrusted: the verdict is enum-checked and any money it proposes is re-clamped by the
  backend (`formulas.eligible_audit_adjustment`) and applied at most once. Interview transcripts
  and verdict caches are stored as plain JSON files under `audits/interviews/`; post-mortems under
  `audits/reports/`. Keep the key in the process environment, never in a committed file (see
  `.env.example`).
- **Client-supplied `player_id`** scopes career/leaderboard records with no ownership proof
  beyond format/length validation — sufficient to stop garbage input, not identity spoofing on
  the global Hall of Fame. See `frontend/src/utils/playerId.ts`.

If you're deploying this beyond local/demo use, address the items above first — isolating operators and authenticating every state-changing request are the two with the most impact.

## Reporting a vulnerability

If you find something not already covered above — something that would matter even for a local
demo (e.g., a path traversal in report/interview file handling, a SQL injection, a way to corrupt
another session's data) — please open a
[GitHub issue](https://github.com/christiansousadev/simulator-crisis/issues/new) or, if you'd
rather not disclose it publicly first, reach out to the maintainer directly. There's no bug
bounty here — this is a solo portfolio project — but real findings are genuinely welcome and will
be credited.
