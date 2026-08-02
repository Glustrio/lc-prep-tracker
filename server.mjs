// LeetCode Prep Tracker — zero-dependency local server.
// Serves the SPA, persists progress to ./data/state.json, and proxies a single
// fixed GraphQL query to leetcode.com (public data, no auth, no cookies stored).
//
// Security posture:
//  - Binds to 127.0.0.1 only; rejects requests whose Host isn't localhost
//    (blocks DNS-rebinding).
//  - Mutating endpoints require Content-Type: application/json (forces CORS
//    preflight from browsers) and reject cross-site Origins.
//  - Static file serving is allowlisted to ./public with traversal protection.
//  - The LeetCode proxy sends a fixed query; the only user input is a
//    validated username. No arbitrary URLs, no credentials.
//  - State writes are size-capped, schema-checked, and atomic (tmp + rename),
//    with a rotating .bak of the previous good state.

import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const PORT = Number(process.env.PORT || 4173);
const MAX_STATE_BYTES = 2 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

function securityHeaders(res, type) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (type && type.startsWith('text/html')) {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('Cache-Control', 'no-store');
  }
}

function send(res, code, body, type = 'application/json; charset=utf-8') {
  securityHeaders(res, type);
  res.writeHead(code, { 'Content-Type': type });
  res.end(body);
}

function sendJSON(res, code, obj) {
  send(res, code, JSON.stringify(obj));
}

function hostAllowed(req) {
  try {
    const { hostname } = new URL(`http://${req.headers.host || ''}`);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  } catch {
    return false;
  }
}

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // same-origin fetches and curl omit it
  try {
    const u = new URL(origin);
    // Pin to this app's exact origin — a server on another local port (or the
    // default port) must not be able to mutate state.
    return (u.hostname === 'localhost' || u.hostname === '127.0.0.1') && u.port === String(PORT);
  } catch {
    return false;
  }
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    const onData = (c) => {
      size += c.length;
      if (size > limit) {
        // Stop buffering but keep draining so the 413 can be delivered.
        req.removeListener('data', onData);
        req.resume();
        reject(new Error('payload too large'));
        return;
      }
      chunks.push(c);
    };
    req.on('data', onData);
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// Minimal structural check so a corrupt client can't wedge the store.
function looksLikeState(s) {
  return s && typeof s === 'object' &&
    typeof s.settings === 'object' && s.settings !== null &&
    typeof s.problems === 'object' && s.problems !== null &&
    typeof s.dayLog === 'object' && s.dayLog !== null;
}

async function loadState() {
  try {
    const raw = await fs.readFile(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (looksLikeState(parsed)) return parsed;
  } catch { /* fall through */ }
  return null;
}

async function saveState(json) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = STATE_FILE + '.tmp';
  try {
    await fs.copyFile(STATE_FILE, STATE_FILE + '.bak');
  } catch { /* first save */ }
  await fs.writeFile(tmp, json, 'utf8');
  await fs.rename(tmp, STATE_FILE);
}

const USERNAME_RE = /^[A-Za-z0-9_.-]{1,40}$/;
const LC_QUERY = `query recentAc($username: String!, $limit: Int!) {
  recentAcSubmissionList(username: $username, limit: $limit) { id title titleSlug timestamp }
  matchedUser(username: $username) {
    username
    submitStatsGlobal { acSubmissionNum { difficulty count } }
  }
}`;

const SLUG_RE = /^[a-z0-9-]{1,80}$/;
const LC_QUESTION_QUERY = `query q($slug: String!) {
  question(titleSlug: $slug) {
    questionFrontendId title titleSlug difficulty isPaidOnly topicTags { name }
  }
}`;

// NeetCode has no public sync API, so this reads a user's own public
// "push to GitHub" repo instead (a NeetCode feature). owner/repo is the
// only user input and it's baked into a fixed api.github.com URL template
// after regex validation — no SSRF surface, no credentials.
const GITHUB_REPO_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;

async function githubJSON(url) {
  const resp = await fetch(url, {
    headers: {
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'leetcode-prep-tracker (local personal app)',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!resp.ok) {
    const err = new Error(resp.status === 404 ? 'repo not found or private' : `GitHub responded ${resp.status}`);
    err.status = resp.status;
    throw err;
  }
  return resp.json();
}

// NeetCode's GitHub sync lays out solutions as <topic>/<neetcode-slug>/submission-N.ext.
// We only need the neetcode-slug (second path segment) of every such folder; matching
// it against our LeetCode-slug-based problem list happens client-side, exact-match only.
async function neetcodeGithubFolders(repo) {
  const repoInfo = await githubJSON(`https://api.github.com/repos/${repo}`);
  const branch = repoInfo.default_branch || 'main';
  const tree = await githubJSON(`https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  const folders = new Set();
  for (const entry of tree.tree || []) {
    if (entry.type !== 'tree') continue;
    const parts = entry.path.split('/');
    if (parts.length === 2) folders.add(parts[1]);
  }
  return [...folders];
}

async function leetcodeGraphQL(query, variables) {
  const resp = await fetch('https://leetcode.com/graphql/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Referer': 'https://leetcode.com',
      'User-Agent': 'leetcode-prep-tracker (local personal app)',
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(15000),
  });
  if (!resp.ok) throw new Error(`LeetCode responded ${resp.status}`);
  const data = await resp.json();
  if (data.errors) {
    const msg = data.errors[0]?.message || 'unknown error';
    throw new Error(`LeetCode error: ${msg}`);
  }
  return data.data;
}

function leetcodeSync(username) {
  return leetcodeGraphQL(LC_QUERY, { username, limit: 20 });
}

async function serveStatic(req, res, urlPath) {
  let rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  rel = decodeURIComponent(rel);
  const abs = path.resolve(PUBLIC_DIR, rel);
  if (abs !== PUBLIC_DIR && !abs.startsWith(PUBLIC_DIR + path.sep)) {
    return send(res, 403, JSON.stringify({ error: 'forbidden' }));
  }
  try {
    const data = await fs.readFile(abs);
    const type = MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream';
    send(res, 200, data, type);
  } catch {
    send(res, 404, JSON.stringify({ error: 'not found' }));
  }
}

const server = http.createServer(async (req, res) => {
  try {
    if (!hostAllowed(req)) return sendJSON(res, 403, { error: 'bad host' });

    const url = new URL(req.url, `http://localhost:${PORT}`);
    const p = url.pathname;

    if (req.method === 'GET' && p === '/api/state') {
      const state = await loadState();
      return sendJSON(res, 200, { state });
    }

    if (req.method !== 'GET' && p.startsWith('/api/')) {
      if (!originAllowed(req)) return sendJSON(res, 403, { error: 'bad origin' });
      const ct = (req.headers['content-type'] || '').split(';')[0].trim();
      if (ct !== 'application/json') return sendJSON(res, 415, { error: 'expected application/json' });
    }

    if (req.method === 'PUT' && p === '/api/state') {
      let body;
      try {
        body = await readBody(req, MAX_STATE_BYTES);
      } catch {
        return sendJSON(res, 413, { error: 'state too large' });
      }
      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch {
        return sendJSON(res, 400, { error: 'invalid JSON' });
      }
      if (!looksLikeState(parsed)) return sendJSON(res, 400, { error: 'malformed state' });
      await saveState(JSON.stringify(parsed));
      return sendJSON(res, 200, { ok: true });
    }

    if (req.method === 'POST' && p === '/api/sync') {
      let parsed;
      try {
        parsed = JSON.parse(await readBody(req, 4096));
      } catch {
        return sendJSON(res, 400, { error: 'invalid JSON' });
      }
      const username = String(parsed.username || '');
      if (!USERNAME_RE.test(username)) return sendJSON(res, 400, { error: 'invalid username' });
      try {
        const data = await leetcodeSync(username);
        return sendJSON(res, 200, { data });
      } catch (e) {
        return sendJSON(res, 502, { error: e.message });
      }
    }

    if (req.method === 'POST' && p === '/api/problem-info') {
      let parsed;
      try {
        parsed = JSON.parse(await readBody(req, 4096));
      } catch {
        return sendJSON(res, 400, { error: 'invalid JSON' });
      }
      const slug = String(parsed.slug || '');
      if (!SLUG_RE.test(slug)) return sendJSON(res, 400, { error: 'invalid slug' });
      try {
        const data = await leetcodeGraphQL(LC_QUESTION_QUERY, { slug });
        if (!data.question) return sendJSON(res, 404, { error: 'problem not found on LeetCode' });
        return sendJSON(res, 200, { question: data.question });
      } catch (e) {
        return sendJSON(res, 502, { error: e.message });
      }
    }

    if (req.method === 'POST' && p === '/api/neetcode-sync') {
      let parsed;
      try {
        parsed = JSON.parse(await readBody(req, 4096));
      } catch {
        return sendJSON(res, 400, { error: 'invalid JSON' });
      }
      const repo = String(parsed.repo || '');
      if (!GITHUB_REPO_RE.test(repo)) return sendJSON(res, 400, { error: 'invalid repo — use owner/repo' });
      try {
        const folders = await neetcodeGithubFolders(repo);
        return sendJSON(res, 200, { folders });
      } catch (e) {
        return sendJSON(res, e.status === 404 ? 404 : 502, { error: e.message });
      }
    }

    if (req.method === 'GET') return serveStatic(req, res, p);
    return sendJSON(res, 405, { error: 'method not allowed' });
  } catch (e) {
    return sendJSON(res, 500, { error: 'internal error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`LeetCode Prep Tracker running at http://localhost:${PORT}`);
  console.log('Local-only: the server listens on 127.0.0.1 and is not reachable from your network.');
});
