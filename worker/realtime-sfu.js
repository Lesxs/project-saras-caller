/**
 * S.A.R.A.S Caller — Cloudflare Realtime SFU gateway (foundation).
 *
 * This Worker is deliberately fail-closed. It does not activate SFU unless
 * the operator explicitly enables it AND supplies a fresh, conservative
 * monthly egress estimate. That estimate is an application guard, not a
 * Cloudflare billing meter or guaranteed hard spending cap.
 *
 * App Secret and gateway token must be Worker secrets, never browser values.
 */
const API = "https://rtc.live.cloudflare.com/v1";
const MAX_ESTIMATE_AGE_MS = 6 * 60 * 60 * 1000;
const DEFAULT_BUDGET_GB = 800;
const ACK = "I_ACCEPT_ESTIMATE_NOT_HARD_BILLING_CAP";

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra }
  });
}

function cors(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
    "access-control-allow-headers": "authorization,content-type",
    "access-control-max-age": "600",
    "vary": "Origin"
  };
}

function authorized(request, env) {
  const expected = env.SARAS_GATEWAY_TOKEN;
  const supplied = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  return !!expected && supplied.length === expected.length &&
    supplied.split("").reduce((n, c, i) => n | (c.charCodeAt(0) ^ expected.charCodeAt(i)), 0) === 0;
}

function gate(env) {
  if (env.SFU_ENABLED !== "true") return { ok: false, code: "SFU_DISABLED", reason: "O fallback SFU está desativado." };
  if (!env.REALTIME_SFU_APP_ID || !env.REALTIME_SFU_APP_SECRET) return { ok: false, code: "APP_NOT_CONFIGURED", reason: "O aplicativo Realtime SFU ainda não foi configurado." };
  if (env.SFU_BUDGET_ACK !== ACK) return { ok: false, code: "BUDGET_ACK_REQUIRED", reason: "A trava de orçamento não foi confirmada." };
  const estimate = Number(env.SFU_MONTHLY_EGRESS_ESTIMATE_GB);
  const updatedAt = Date.parse(env.SFU_ESTIMATE_UPDATED_AT || "");
  const budget = Number(env.SFU_BUDGET_LIMIT_GB || DEFAULT_BUDGET_GB);
  if (!Number.isFinite(estimate) || estimate < 0 || !Number.isFinite(updatedAt) ||
      Date.now() - updatedAt > MAX_ESTIMATE_AGE_MS || updatedAt > Date.now() + 60_000) {
    return { ok: false, code: "USAGE_UNKNOWN_OR_STALE", reason: "Estimativa de consumo ausente ou desatualizada; fallback bloqueado." };
  }
  if (!Number.isFinite(budget) || budget <= 0 || budget > DEFAULT_BUDGET_GB || estimate >= budget) {
    return { ok: false, code: "BUDGET_GUARD", reason: "O limite interno de segurança foi atingido ou está inválido." };
  }
  return { ok: true, estimateGb: estimate, budgetGb: budget, remainingEstimateGb: Math.max(0, budget - estimate) };
}

async function sfuFetch(env, path, method = "POST", body) {
  const response = await fetch(API + "/apps/" + encodeURIComponent(env.REALTIME_SFU_APP_ID) + path, {
    method,
    headers: {
      "authorization": "Bearer " + env.REALTIME_SFU_APP_SECRET,
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) return json({ ok: false, code: "SFU_API_ERROR", status: response.status, error: payload }, response.status);
  return json({ ok: true, ...payload });
}

export default {
  async fetch(request, env) {
    const headers = cors(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: "saras-realtime-gateway" }, 200, headers);
    }
    if (url.pathname === "/api/sfu/status" && request.method === "GET") {
      const g = gate(env);
      return json({
        ok: true,
        enabled: g.ok,
        code: g.code || "READY",
        reason: g.reason || "Fallback habilitado pela configuração do operador.",
        budget: g.ok ? { estimateGb: g.estimateGb, limitGb: g.budgetGb, remainingEstimateGb: g.remainingEstimateGb } : null,
        billingNote: "Estimativa interna; não é medidor oficial nem limite rígido de cobrança da Cloudflare."
      }, 200, headers);
    }
    if (!url.pathname.startsWith("/api/sfu/")) return json({ ok: false, error: "Not found" }, 404, headers);
    if (!authorized(request, env)) return json({ ok: false, code: "UNAUTHORIZED" }, 401, headers);

    const g = gate(env);
    if (!g.ok) return json({ ok: false, code: g.code, reason: g.reason, fallback: "blocked" }, 503, headers);

    if (url.pathname === "/api/sfu/session/new" && request.method === "POST") {
      // Cloudflare's create-session endpoint requires no request body.
      const result = await sfuFetch(env, "/sessions/new", "POST");
      return new Response(result.body, { status: result.status, headers: { ...Object.fromEntries(result.headers), ...headers } });
    }

    const match = url.pathname.match(/^\/api\/sfu\/session\/([A-Za-z0-9_-]+)\/(tracks\/new|renegotiate|tracks\/close)$/);
    if (!match) return json({ ok: false, error: "Unsupported SFU operation" }, 404, headers);
    const [, sessionId, operation] = match;
    const method = operation === "renegotiate" ? "PUT" : "POST";
    if (request.method !== method) return json({ ok: false, error: "Method not allowed" }, 405, headers);
    let body;
    try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid JSON" }, 400, headers); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ ok: false, error: "Invalid payload" }, 400, headers);
    const result = await sfuFetch(env, "/sessions/" + encodeURIComponent(sessionId) + "/" + operation, method, body);
    return new Response(result.body, { status: result.status, headers: { ...Object.fromEntries(result.headers), ...headers } });
  }
};
