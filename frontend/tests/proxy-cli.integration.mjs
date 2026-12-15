import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createServer as createTcpServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

function requestedPort(name) {
  const value = process.env[name] ?? '0';
  if (!/^\d+$/.test(value) || Number(value) > 65535) {
    throw new Error(`${name} must be an integer from 0 to 65535 (0 selects a free port)`);
  }
  return Number(value);
}
async function listen(server, port) {
  await new Promise((resolve, reject) => {
    const onError = error => reject(error);
    server.once('error', onError);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', onError);
      resolve();
    });
  });
  return server.address().port;
}

// Real Astro CLI, synthetic upstream. This does NOT verify PHP or database writes.
test('Astro CLI proxies canonical paths and Origin on isolated loopback ports', { timeout: 45000 }, async (t) => {
  const astroRequested = requestedPort('ARTEL_PROXY_ASTRO_PORT');
  const upstreamRequested = requestedPort('ARTEL_PROXY_UPSTREAM_PORT');
  const marker = randomUUID();
  let origin;
  const requests = [];
  const upstream = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({ path: req.url, origin: req.headers.origin, body });
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/v1/health') {
      res.end(JSON.stringify({ status: 'ok', fixture: marker }));
      return;
    }
    if (req.headers.origin !== origin) { res.writeHead(403); res.end('{}'); return; }
    res.writeHead(201);
    res.end(JSON.stringify({ status: 'accepted', id: 'transport-fixture-only' }));
  });
  const probe = createTcpServer();
  let child;
  let stopped;
  let startupError;
  let logs = '';
  t.after(async () => {
    if (child && child.exitCode === null && child.signalCode === null) child.kill();
    if (stopped) await stopped;
    if (probe.listening) await new Promise(resolve => probe.close(resolve));
    upstream.closeAllConnections();
    if (upstream.listening) await new Promise(resolve => upstream.close(resolve));
  });
  const upstreamPort = await listen(upstream, upstreamRequested);
  // CLI needs a numeric port: reserve an OS-selected port, then release just before spawn.
  // A race is still possible; unique upstream readiness below fails closed rather than
  // accepting another application or posting test data to it. No foreign process is killed.
  const astroPort = await listen(probe, astroRequested);
  origin = `http://localhost:${astroPort}`;
  await new Promise(resolve => probe.close(resolve));
  child = spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'dev', '--ignore-lock', '--host', '127.0.0.1', '--port', String(astroPort)], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { ...process.env, API_PROXY_TARGET: `http://127.0.0.1:${upstreamPort}`, ASTRO_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  stopped = new Promise(resolve => child.once('close', resolve));
  child.on('error', error => { startupError = error; });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { logs = (logs + chunk).slice(-6000); });
  const start = performance.now();
  let ready = false;
  while (performance.now() - start < 30000) {
    if (startupError) throw startupError;
    if (child.exitCode !== null) throw new Error(`Astro exited: ${logs}`);
    try {
      const response = await fetch(`${origin}/api/v1/health`, { signal: AbortSignal.timeout(1000) });
      if (response.status === 200 && (await response.json()).fixture === marker) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, `Own Astro API did not become ready on ${origin}: ${logs}`);
  assert.equal((await fetch(origin)).status, 200);
  const body = JSON.stringify({ name: 'Тест', phone: '+79990000000', consent: true, consent_version: 'v1' });
  const response = await fetch(`${origin}/api/v1/leads`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body, redirect: 'manual' });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).id, 'transport-fixture-only');
  assert.deepEqual(requests.at(-1), { path: '/api/v1/leads', origin, body });
  const denied = await fetch(`${origin}/api/v1/leads`, { method: 'POST', headers: { Origin: 'https://origin-not-allowed.invalid', 'Content-Type': 'application/json' }, body });
  assert.equal(denied.status, 403);
  console.log(`Astro CLI ${origin} -> 127.0.0.1:${upstreamPort}: GET health 200; POST leads 201; foreign Origin 403. Synthetic upstream; no PHP/DB claim.`);
});
