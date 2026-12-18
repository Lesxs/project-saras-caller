import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import worker, { handleRequest } from './index.mjs';
globalThis.crypto ||= webcrypto;
const origin = 'https://saras-caller-directory.leosinrx.workers.dev';
const validBody = { code: 'abcd-1234-efgh', message: { t: 'on', id: 'svabc123', name: 'Teste', visibility: 'private' } };
const originalFetch = globalThis.fetch;
function request(body, headers = {}, method = 'POST') {
  return new Request(origin + '/v1/publish', {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: method === 'POST' ? JSON.stringify(body) : undefined
  });
}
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
