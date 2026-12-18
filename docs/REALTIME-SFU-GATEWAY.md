# Cloudflare Realtime SFU gateway — foundation

This gateway is a backend-only foundation for the S.A.R.A.S Caller hybrid transport.

## Safety state

- SFU is disabled by default.
- Missing App ID/secret, missing gateway token, missing/stale usage estimate, missing operator acknowledgement, or an estimate at/above the internal threshold blocks SFU requests.
- The default internal threshold is 800 GB/month.
- **800 GB is not a Cloudflare billing cap.** It is a conservative application guard based on a manually supplied estimate. Cloudflare's official billing measurement remains authoritative.
- Do not add a payment method or enable paid usage for this project.
- Never put `REALTIME_SFU_APP_SECRET` or `SARAS_GATEWAY_TOKEN` in browser code, HTML, localStorage, or public repository files.

## Current limitations

This is not yet the complete hybrid integration. The existing app uses PeerJS and ntfy for room discovery/control. Before exposing these endpoints to browsers, implement server-issued, short-lived room capabilities tied to the existing group admission flow, authorization for publisher/subscriber session ownership, session cleanup, and server-side usage accounting. Do not put the gateway token in the client.

The Worker currently supports the official Cloudflare Realtime session creation, track creation, renegotiation, and track close API routes for trusted backend callers only. It intentionally does not expose a browser-ready credential flow yet.

## Local configuration (only after security review)

1. Create an SFU app in Cloudflare Realtime > Serverless SFU.
2. Store App ID as Worker variable `REALTIME_SFU_APP_ID`.
3. Store App Secret with `wrangler secret put REALTIME_SFU_APP_SECRET`.
4. Store a strong random `SARAS_GATEWAY_TOKEN` with `wrangler secret put SARAS_GATEWAY_TOKEN`.
5. Set `SFU_MONTHLY_EGRESS_ESTIMATE_GB` and `SFU_ESTIMATE_UPDATED_AT` (ISO-8601 timestamp) from a reviewed usage-estimation process. The estimate must be refreshed within six hours or the gate closes.
6. Only after separate explicit approval and review, set `SFU_BUDGET_ACK` to `I_ACCEPT_ESTIMATE_NOT_HARD_BILLING_CAP` and `SFU_ENABLED=true`.

Do not complete steps 5–6 automatically. Do not deploy or enable billing as part of this change.

## API

- `GET /health`: health check.
- `GET /api/sfu/status`: safe status without revealing secrets.
- Trusted backend only: `POST /api/sfu/session/new`.
- Trusted backend only: `POST /api/sfu/session/:id/tracks/new`.
- Trusted backend only: `PUT /api/sfu/session/:id/renegotiate`.
- Trusted backend only: `POST /api/sfu/session/:id/tracks/close`.

All SFU operations are blocked unless the fail-closed gate passes.
