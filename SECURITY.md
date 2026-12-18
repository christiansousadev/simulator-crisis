# Security Policy

Reviewed on 18 December 2026.

## Invite-only hosting

Use [compose.hosted.yml](./compose.hosted.yml) by itself. Only Caddy exposes ports. The hosted entrypoint requires an exact HTTPS origin and provisioned accounts. Each account gets its own engine, random state, database and report directory. A client-provided profile ID is scoped inside that account.

The operator generates random 256-bit access keys and stores their SHA-256 digests. Keys are reusable bearer secrets. Use the [rotation and recovery procedure](./docs/HOSPEDAGEM.md) if one leaks. One server-side login per account lasts up to eight hours. A Secure, HttpOnly, SameSite=Strict host cookie selects the login. An additional per-login path segment binds old tabs to their original session. Writes and WebSocket upgrades require the configured origin. Logout, expiry and replacement invalidate the login and disconnect telemetry.

This profile targets a small invited group on a single worker. Use a separate browser profile on shared devices. Restrict proxy logs, backups and access to the Docker host. Provisioning, capacity tests, monitoring and encrypted off-host backups are operator responsibilities. The external AI provider is disabled in this deployment.

## Local launchers and default Compose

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

## Reporting a vulnerability

If you find something not already covered above — something that would matter even for a local
demo (e.g., a path traversal in report/interview file handling, a SQL injection, a way to corrupt
another session's data) — please open a
[GitHub issue](https://github.com/christiansousadev/simulator-crisis/issues/new) or, if you'd
rather not disclose it publicly first, reach out to the maintainer directly. There's no bug
bounty here — this is a solo portfolio project — but real findings are genuinely welcome and will
be credited.
