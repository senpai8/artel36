import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { dev } from 'astro';

test('Astro dev forwards canonical API paths, body and Origin unchanged', async () => {
  const received = [];
  // Transport fixture only: not PHP, persistence or notification E2E.
  const upstream = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    received.push({ url: req.url, method: req.method, origin: req.headers.origin, body });
    res.writeHead(req.method === 'POST' ? 422 : 200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ fixture: true }));
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  const original = process.env.API_PROXY_TARGET;
  process.env.API_PROXY_TARGET = `http://127.0.0.1:${upstream.address().port}`;
  let app;
  try {
    app = await dev({ root: new URL('../', import.meta.url), server: { host: '127.0.0.1', port: 4321 }, logLevel: 'silent' });
    const origin = 'http://localhost:4321';
    const health = await fetch(`${origin}/api/v1/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { fixture: true });
    const body = JSON.stringify({ name: 'Тест', phone: '1234567890123456', consent: true, consent_version: 'v1' });
    const lead = await fetch(`${origin}/api/v1/leads`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body, redirect: 'manual' });
    assert.equal(lead.status, 422);
    assert.deepEqual(await lead.json(), { fixture: true });
    assert.deepEqual(received, [
      { url: '/api/v1/health', method: 'GET', origin: undefined, body: '' },
      { url: '/api/v1/leads', method: 'POST', origin, body },
    ]);
    await fetch(`${origin}/api/v10/health`);
    assert.equal(received.length, 2);
  } finally {
    await app?.stop();
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
    if (original === undefined) delete process.env.API_PROXY_TARGET;
    else process.env.API_PROXY_TARGET = original;
  }
});
