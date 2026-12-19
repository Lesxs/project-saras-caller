const SITE_OWNER = 'Lesxs';
const SITE_REPO = 'project-saras-caller';
const SITE_REF = '41ce9059ee9373bcd3d4da04185772f98d9e634e';
const SITE_BASE = 'https://raw.githubusercontent.com/' + SITE_OWNER + '/' + SITE_REPO + '/' + SITE_REF;
const NTFY_PUBLISH_URL = 'https://ntfy.sh/';
const WORKER_ORIGIN = 'https://saras-caller-directory-test-20261218.leosinrx.workers.dev';
const ALLOWED_ORIGINS = new Set([
  'https://lesxs.github.io',
  WORKER_ORIGIN,
  'http://localhost:8787',
  'http://127.0.0.1:8787'
]);
const STATIC_FILES = new Set([
  '/index.html', '/manifest.webmanifest', '/sw.js',
  '/banner.jpg', '/icon-192.png', '/icon-512.png',
  '/icon-maskable-192.png', '/icon-maskable-512.png'
]);
const RATE_WINDOW_MS = 60000;
const rateCounters = new Map();
function consumeRateLimit(key, limit) {
  const now = Date.now();
  let entry = rateCounters.get(key);
  if (!entry || now - entry.startedAt >= RATE_WINDOW_MS) entry = { startedAt: now, count: 0 };
  entry.count++;
  rateCounters.set(key, entry);
  if (rateCounters.size > 5000) {
    for (const [storedKey, stored] of rateCounters) {
      if (now - stored.startedAt > RATE_WINDOW_MS * 2) rateCounters.delete(storedKey);
    }
    while (rateCounters.size > 5000) rateCounters.delete(rateCounters.keys().next().value);
  }
  return entry.count <= limit;
}
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png'
};

function corsHeaders(origin) {
  if (!ALLOWED_ORIGINS.has(origin || '')) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}
function json(data, status, origin, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(origin),
      ...extra
    }
  });
}
function parseRetryAfter(value) {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds > 0) return Math.round(seconds * 1000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
}
function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
}
async function publish(request) {
  const origin = request.headers.get('Origin') || '';
  if (!ALLOWED_ORIGINS.has(origin)) return json({ ok: false, errorCode: 'origin_not_allowed' }, 403, origin);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (request.method !== 'POST') return json({ ok: false, errorCode: 'method_not_allowed' }, 405, origin);
  if (!(request.headers.get('Content-Type') || '').toLowerCase().includes('application/json')) {
    return json({ ok: false, errorCode: 'content_type_required' }, 415, origin);
  }
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return json({ ok: false, errorCode: 'payload_too_large' }, 413, origin);
    body = JSON.parse(raw);
  } catch (error) {
    return json({ ok: false, errorCode: 'invalid_json' }, 400, origin);
  }
  const code = String(body && body.code || '').trim().toLowerCase();
  const message = body && body.message;
  // O cliente aceita códigos personalizados; valide o mesmo contrato sem restringir
  // a alfabeto ASCII. Bloqueie controles e limite o tamanho para manter o payload seguro.
  if (code.length < 8 || code.length > 128 || /[\\u0000-\\u001F\\u007F]/.test(code)) {
    return json({ ok: false, errorCode: 'invalid_group_code' }, 400, origin);
  }
  if (!message || typeof message !== 'object' || !['on', 'off'].includes(message.t)) {
    return json({ ok: false, errorCode: 'invalid_message_type' }, 400, origin);
  }
  const id = String(message.id || '');
  if (!/^[a-zA-Z0-9_-]{6,80}$/.test(id)) return json({ ok: false, errorCode: 'invalid_peer_id' }, 400, origin);
  const cleanMessage = { t: message.t, id };
  if (message.t === 'on') {
    cleanMessage.name = String(message.name || 'Streamer').trim().slice(0, 20) || 'Streamer';
    cleanMessage.visibility = message.visibility === 'public' ? 'public' : 'private';
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tp:' + code));
  const topic = 'tp' + toHex(digest).slice(0, 40);
  const ipKey = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!consumeRateLimit('ip:' + ipKey, 60) || !consumeRateLimit('topic:' + topic, 20)) {
    return json({ ok: false, errorCode: 'worker_rate_limited', retryAfterMs: RATE_WINDOW_MS }, 429, origin, { 'Retry-After': '60' });
  }
  try {
    // ntfy.sh bloqueia publicação direta de páginas externas; esta chamada é server-side.
    // A API JSON exige POST na raiz com topic e message no corpo.
    const upstream = await fetch(NTFY_PUBLISH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, message: JSON.stringify(cleanMessage) })
    });
    const retryAfter = upstream.headers.get('Retry-After');
    const retryAfterMs = parseRetryAfter(retryAfter);
    const ok = upstream.ok;
    return json({
      ok,
      upstreamStatus: upstream.status,
      retryAfterMs,
      errorCode: ok ? null : upstream.status === 429 ? 'ntfy_rate_limited' : 'ntfy_rejected'
    }, ok ? 200 : upstream.status, origin, retryAfter ? { 'Retry-After': retryAfter } : {});
  } catch (error) {
    return json({ ok: false, errorCode: 'ntfy_upstream_unreachable' }, 502, origin);
  }
}
async function serveTestSite(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405 });
  const url = new URL(request.url);
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  if (!STATIC_FILES.has(path)) return new Response('Not Found', { status: 404 });
  const ext = path.slice(path.lastIndexOf('.'));
  const upstream = await fetch(SITE_BASE + path);
  if (!upstream.ok) return new Response('Test asset unavailable', { status: upstream.status });
  const headers = new Headers(upstream.headers);
  headers.set('Content-Type', MIME[ext] || 'application/octet-stream');
  headers.set('Cache-Control', path === '/index.html' || path === '/sw.js' ? 'no-store' : 'public, max-age=3600');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(request.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers });
}
export async function handleRequest(request) {
  const url = new URL(request.url);
  if (url.pathname === '/health') return json({ ok: true, service: 'saras-caller-directory-test-20261218', siteRef: SITE_REF }, 200, request.headers.get('Origin') || '');
  if (url.pathname === '/v1/publish') return publish(request);
  return serveTestSite(request);
}
export default { fetch: handleRequest };
