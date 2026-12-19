import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import worker, { handleRequest } from './index.mjs';
globalThis.crypto ||= webcrypto;
const origin = 'https://saras-caller-directory-test-20261218.leosinrx.workers.dev';
const validBody = { code: 'abcd-1234-efgh', message: { t: 'on', id: 'svabc123', name: 'Teste', visibility: 'private' } };
const originalFetch = globalThis.fetch;
function request(body, headers = {}, method = 'POST') {
  return new Request(origin + '/v1/publish', {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: method === 'POST' ? JSON.stringify(body) : undefined
  });
}
test('permite a origem do GitHub Pages de produção', async () => {
  const productionRequest = new Request(origin + '/v1/publish', {
    method: 'OPTIONS',
    headers: { Origin: 'https://lesxs.github.io' }
  });
  const response = await handleRequest(productionRequest);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://lesxs.github.io');
});
test('serve somente os arquivos públicos permitidos na prévia', async () => {
  let requestedUrl = '';
  globalThis.fetch = async url => {
    requestedUrl = String(url);
    return new Response('<!doctype html>', { status: 200 });
  };
  try {
    const response = await handleRequest(new Request(origin + '/'));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8');
    assert.match(requestedUrl, /raw\.githubusercontent\.com\/Lesxs\/project-saras-caller\/41ce9059ee9373bcd3d4da04185772f98d9e634e\/index\.html$/);
  } finally { globalThis.fetch = originalFetch; }
});
test('não transforma caminhos arbitrários em proxy aberto', async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response('unexpected'); };
  try {
    const response = await handleRequest(new Request(origin + '/private.txt'));
    assert.equal(response.status, 404);
    assert.equal(called, false);
  } finally { globalThis.fetch = originalFetch; }
});
test('exporta handler padrão e nomeado', () => {
  assert.equal(typeof worker.fetch, 'function');
  assert.equal(typeof handleRequest, 'function');
});
test('responde ao preflight CORS da origem de teste', async () => {
  const response = await handleRequest(request(null, {}, 'OPTIONS'));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
});
test('bloqueia origem externa não autorizada', async () => {
  const response = await handleRequest(request(validBody, { Origin: 'https://evil.example' }));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).errorCode, 'origin_not_allowed');
});
test('rejeita código de grupo inválido antes de publicar', async () => {
  const response = await handleRequest(request({ ...validBody, code: 'bad' }));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).errorCode, 'invalid_group_code');
});
test('publica no endpoint JSON correto do ntfy e não encaminha Origin', async () => {
  let captured;
  globalThis.fetch = async (url, init) => { captured = { url, init }; return new Response('', { status: 200 }); };
  try {
    const response = await handleRequest(request(validBody));
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.ok, true);
    assert.equal(captured.url, 'https://ntfy.sh/');
    assert.equal(captured.init.headers['Content-Type'], 'application/json');
    assert.equal('Origin' in captured.init.headers, false);
    const sent = JSON.parse(captured.init.body);
    assert.match(sent.topic, /^tp[a-f0-9]{40}$/);
    assert.deepEqual(JSON.parse(sent.message), validBody.message);
  } finally { globalThis.fetch = originalFetch; }
});
test('repassa rate limit e Retry-After do ntfy', async () => {
  globalThis.fetch = async () => new Response('', { status: 429, headers: { 'Retry-After': '30' } });
  try {
    const response = await handleRequest(request(validBody));
    const result = await response.json();
    assert.equal(response.status, 429);
    assert.equal(result.upstreamStatus, 429);
    assert.equal(result.retryAfterMs, 30000);
    assert.equal(response.headers.get('Retry-After'), '30');
  } finally { globalThis.fetch = originalFetch; }
});
test('converte falha de rede upstream em 502', async () => {
  globalThis.fetch = async () => { throw new TypeError('network down'); };
  try {
    const response = await handleRequest(request(validBody));
    assert.equal(response.status, 502);
    assert.equal((await response.json()).errorCode, 'ntfy_upstream_unreachable');
  } finally { globalThis.fetch = originalFetch; }
});

test('limita rajadas por grupo sem publicar acima do teto', async () => {
  let publishes = 0;
  globalThis.fetch = async () => { publishes++; return new Response('', { status: 200 }); };
  try {
    for (let i = 0; i < 20; i++) {
      const r = await handleRequest(request(
        { code: 'newgroup-9876', message: { t: 'on', id: 'svabc123', name: 'Teste', visibility: 'private' } },
        { 'CF-Connecting-IP': '198.51.100.77' }
      ));
      assert.equal(r.status, 200);
    }
    const blocked = await handleRequest(request(
      { code: 'newgroup-9876', message: { t: 'on', id: 'svabc123', name: 'Teste', visibility: 'private' } },
      { 'CF-Connecting-IP': '198.51.100.77' }
    ));
    assert.equal(blocked.status, 429);
    assert.equal((await blocked.json()).errorCode, 'worker_rate_limited');
    assert.equal(blocked.headers.get('Retry-After'), '60');
    assert.equal(publishes, 20);
  } finally { globalThis.fetch = originalFetch; }
});


test('aceita código personalizado compatível com setGroup do cliente', async () => {
  let published = false;
  globalThis.fetch = async (url, init) => {
    published = true;
    const sent = JSON.parse(init.body);
    assert.match(sent.topic, /^tp[a-f0-9]{40}$/);
    return new Response('', { status: 200 });
  };
  try {
    const custom = { code: 'Meu grupo! 2026', message: { t: 'on', id: 'svabc123', name: 'Teste', visibility: 'private' } };
    const response = await handleRequest(request(custom, { 'CF-Connecting-IP': '198.51.100.91' }));
    assert.equal(response.status, 200);
    assert.equal(published, true);
  } finally { globalThis.fetch = originalFetch; }
});

test('rejeita códigos com caracteres de controle e códigos excessivamente longos', async () => {
  let published = false;
  globalThis.fetch = async () => { published = true; return new Response('', { status: 200 }); };
  try {
    const invalid = [
      { code: 'grupo\ninvalido', message: validBody.message },
      { code: 'x'.repeat(129), message: validBody.message }
    ];
    for (const body of invalid) {
      const response = await handleRequest(request(body));
      assert.equal(response.status, 400);
      assert.equal((await response.json()).errorCode, 'invalid_group_code');
    }
    assert.equal(published, false);
  } finally { globalThis.fetch = originalFetch; }
});
