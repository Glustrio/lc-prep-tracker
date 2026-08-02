// Integration tests: boots the real server on a test port and exercises the
// API surface, including the security controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4517;
const BASE = `http://127.0.0.1:${PORT}`;
let proc;
let dataDir;

test.before(async () => {
  // Fully isolated data dir — tests never touch the user's real data/.
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lcprep-test-'));
  proc = spawn('node', ['server.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir },
    stdio: 'ignore',
  });
  for (let i = 0; i < 40; i++) {
    try { await fetch(`${BASE}/api/state`); return; } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  throw new Error('server did not start');
});

test.after(async () => {
  proc?.kill();
  try { await fs.rm(dataDir, { recursive: true, force: true }); } catch {}
});

const VALID_STATE = JSON.stringify({ version: 1, settings: { startDate: '2026-07-01' }, problems: {}, dayLog: {} });

test('serves the SPA with security headers', async () => {
  const r = await fetch(`${BASE}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.ok(r.headers.get('content-security-policy').includes("default-src 'self'"));
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  const html = await r.text();
  assert.match(html, /LeetCode Prep Tracker/);
});

test('serves static modules', async () => {
  for (const f of ['/app.js', '/scheduler.js', '/problems.js', '/resources.js', '/style.css']) {
    const r = await fetch(`${BASE}${f}`);
    assert.equal(r.status, 200, f);
  }
});

test('blocks path traversal', async () => {
  for (const p of ['/../server.mjs', '/..%2fserver.mjs', '/%2e%2e/server.mjs']) {
    const r = await fetch(`${BASE}${p}`);
    assert.ok([403, 404].includes(r.status), `${p} -> ${r.status}`);
    const body = await r.text();
    assert.ok(!body.includes('zero-dependency local server'), `${p} leaked server source`);
  }
});

test('rejects foreign Host header (DNS rebinding guard)', async () => {
  // fetch() strips custom Host headers, so speak raw HTTP.
  const { default: http } = await import('node:http');
  const status = await new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: PORT, path: '/api/state', method: 'GET',
        setHost: false, headers: { Host: 'evil.example.com' } },
      (res) => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject);
    req.end();
  });
  assert.equal(status, 403);
});

test('rejects cross-site Origin on mutations', async () => {
  const r = await fetch(`${BASE}/api/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example.com' },
    body: VALID_STATE,
  });
  assert.equal(r.status, 403);
});

test('rejects non-JSON content type on mutations', async () => {
  const r = await fetch(`${BASE}/api/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/plain' },
    body: VALID_STATE,
  });
  assert.equal(r.status, 415);
});

test('state roundtrip: PUT then GET', async () => {
  const put = await fetch(`${BASE}/api/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${PORT}` },
    body: VALID_STATE,
  });
  assert.equal(put.status, 200);
  const get = await fetch(`${BASE}/api/state`);
  const j = await get.json();
  assert.equal(j.state.settings.startDate, '2026-07-01');
});

test('rejects malformed state and bad JSON', async () => {
  const bad = await fetch(`${BASE}/api/state`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{"nope":true}',
  });
  assert.equal(bad.status, 400);
  const notJson = await fetch(`${BASE}/api/state`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: 'not json{{{',
  });
  assert.equal(notJson.status, 400);
});

test('rejects oversized state', async () => {
  const huge = JSON.stringify({ settings: {}, problems: { x: 'y'.repeat(2 * 1024 * 1024 + 10) }, dayLog: {} });
  const r = await fetch(`${BASE}/api/state`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: huge,
  });
  assert.equal(r.status, 413);
});

test('sync validates username format', async () => {
  for (const username of ['../../etc', 'a b', 'x'.repeat(50), '', 'user){evil']) {
    const r = await fetch(`${BASE}/api/sync`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    });
    assert.equal(r.status, 400, `username ${JSON.stringify(username)}`);
  }
});

test('unknown API routes 404/405 cleanly', async () => {
  assert.equal((await fetch(`${BASE}/api/nope`)).status, 404);
  assert.equal((await fetch(`${BASE}/`, { method: 'DELETE' })).status, 405);
});

test('rejects localhost Origin without the app port (default-port hole)', async () => {
  for (const origin of ['http://localhost', 'http://127.0.0.1', 'http://localhost:8080']) {
    const r = await fetch(`${BASE}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: VALID_STATE,
    });
    assert.equal(r.status, 403, origin);
  }
});

test('problem-info validates slug format', async () => {
  for (const slug of ['../etc', 'two sum', 'x'.repeat(90), '', 'UPPER', 'a){b']) {
    const r = await fetch(`${BASE}/api/problem-info`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug }),
    });
    assert.equal(r.status, 400, `slug ${JSON.stringify(slug)}`);
  }
});

test('neetcode-sync validates repo format', async () => {
  for (const repo of ['../../etc', 'a b', 'x'.repeat(50) + '/y', '', 'owner', 'owner/', '/repo', 'owner//repo', 'owner/repo;rm']) {
    const r = await fetch(`${BASE}/api/neetcode-sync`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repo }),
    });
    assert.equal(r.status, 400, `repo ${JSON.stringify(repo)}`);
  }
});
