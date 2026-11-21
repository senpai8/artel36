import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createServer as createTcpServer } from 'node:net';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

// Real Astro CLI, synthetic upstream. This does NOT verify PHP or database writes.
test('Astro CLI localhost:4324 proxies to 127.0.0.1:18082 without a helper', { timeout: 45000 }, async () => {
  const origin = 'http://localhost:4324';
  // Fail explicitly instead of accidentally verifying another server on this port.
  const portProbe = createTcpServer();
  await new Promise((resolve, reject) => {
    portProbe.once('error', reject);
    portProbe.listen(4324, '127.0.0.1', resolve);
  });
  await new Promise(resolve => portProbe.close(resolve));
  const requests = [];
  const upstream = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({ path: req.url, origin: req.headers.origin, body });
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/v1/health') { res.end(JSON.stringify({ status: 'ok', fixture: true })); return; }
    if (req.headers.origin !== origin) { res.writeHead(403); res.end('{}'); return; }
    res.writeHead(201);
    res.end(JSON.stringify({ status: 'accepted', id: 'transport-fixture-only' }));
  });
  await new Promise((resolve, reject) => {
    upstream.once('error', reject);
    upstream.listen(18082, '127.0.0.1', resolve);
  });
  let child;
  let stopped;
  let logs = '';
  try {
    child = spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'dev', '--ignore-lock', '--host', '127.0.0.1', '--port', '4324'], {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      env: { ...process.env, API_PROXY_TARGET: 'http://127.0.0.1:18082', ASTRO_TELEMETRY_DISABLED: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    stopped = once(child, 'exit');
    for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { logs = (logs + chunk).slice(-6000); });
    const start = performance.now();
    let ready = false;
    while (performance.now() - start < 30000) {
      if (child.exitCode !== null) throw new Error(`Astro exited: ${logs}`);
      try {
        const response = await fetch(`${origin}/api/v1/health`, { signal: AbortSignal.timeout(1000) });
        if (response.status === 200 && (await response.json()).fixture === true) { ready = true; break; }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, `Astro API did not become ready: ${logs}`);
    assert.equal((await fetch(origin)).status, 200);
    const body = JSON.stringify({ name: 'Тест', phone: '+79990000000', consent: true, consent_version: 'v1' });
    const response = await fetch(`${origin}/api/v1/leads`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body, redirect: 'manual' });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).id, 'transport-fixture-only');
    assert.deepEqual(requests.at(-1), { path: '/api/v1/leads', origin, body });
    const denied = await fetch(`${origin}/api/v1/leads`, { method: 'POST', headers: { Origin: 'http://localhost:9999', 'Content-Type': 'application/json' }, body });
    assert.equal(denied.status, 403);
    console.log('Astro CLI transport: GET health 200; POST leads 201; foreign Origin 403. Synthetic upstream; no PHP/DB claim.');
  } finally {
    if (child && child.exitCode === null) child.kill();
    if (stopped) await stopped;
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
  }
});
