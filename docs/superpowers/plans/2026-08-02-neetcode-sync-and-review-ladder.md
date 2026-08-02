# NeetCode Sync + Configurable Review Ladder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the fixed 5-step review ladder with a customizable 3-step ladder and a 3-outcome review UI (Didn't solve it myself / Struggled / Solved it myself), and add a NeetCode sync that reads a user's public "push to GitHub" repo, matching problems by exact folder-name.

**Architecture:** Two independent-but-coupled changes to the existing zero-dependency Node app. `public/scheduler.js` (pure functions, unit-tested) gets a customizable `reviewSteps` setting and simplified 3-outcome `recordReview`. `server.mjs` gets one new proxy endpoint (`/api/neetcode-sync`) that talks to GitHub's public REST API, following the exact pattern already used for the LeetCode GraphQL proxy. `public/app.js` gets UI changes: a 3-button review card, two new Settings cards (review ladder, NeetCode sync), and updated attempt-history labels.

**Tech Stack:** Vanilla JS (ES modules), Node's built-in `http` and `fetch`, Node's built-in test runner (`node --test`). No new dependencies — this app is intentionally zero-npm-dependency.

## Global Constraints

- Zero npm dependencies. Do not add any package.json dependency.
- All dynamic DOM content must be inserted as text nodes via the existing `el()` helper — never `innerHTML` (CSP: `script-src 'self'`, no inline).
- Any new server-side external call must use a fixed URL template with the only user input going through a strict regex validator first (matches the existing `SLUG_RE`/`USERNAME_RE` pattern) — no SSRF surface.
- `sanitizeState()` must never throw and must fall back to safe defaults for any malformed field (existing contract — see `test/scheduler.test.mjs`'s `'sanitizeState survives hostile/corrupt backups'` test).
- Existing scheduled `nextReview` dates must not be retroactively rescheduled when the ladder shape changes — only future rating calls use the new step values.
- All existing tests in `test/scheduler.test.mjs` and `test/server.test.mjs` must stay green except the two tests this plan explicitly rewrites.
- Never write to `/Users/gordon/Leetcode/data/state.json` directly, and never run the app against the default port (4173) during testing — `test/server.test.mjs` already isolates itself via `DATA_DIR` + a dedicated test port (4517); keep using that pattern for any manual verification too (use a different port/DATA_DIR, never the live one).

---

### Task 1: Customizable review ladder in `scheduler.js`

**Files:**
- Modify: `public/scheduler.js` (constant, `defaultState`, `sanitizeState`, `recordSolve`, `recordReview`, `recordSyncedSolve`, `restaggerOverdueSynced`)
- Test: `test/scheduler.test.mjs`

**Interfaces:**
- Produces: `reviewSteps(state)` — new exported function, returns the active 3-length day-count array for a state (`state.settings.reviewSteps` if valid, else the default `REVIEW_STEPS`).
- Produces: `REVIEW_STEPS` — same export name as today, value changes from `[3, 7, 14, 30, 60]` to `[3, 7, 30]`. Used as both the ladder-length source of truth and the default.
- Produces: `recordSyncedSolve(state, id, dateISO, today = todayISO(), source = 'leetcode')` — new 5th optional parameter; attempt records gain a `source: 'leetcode' | 'neetcode'` field.
- Consumes: nothing new from other tasks (this task is self-contained; Task 2 and Task 3 depend on it).

- [ ] **Step 1: Update the two ladder-behavior tests to describe the new 3-step, 3-outcome semantics**

In `test/scheduler.test.mjs`, replace the test at (currently) line 76 —

```js
test('review ladder: good climbs 3→7→14→30→60 and masters at top', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.GOOD, 10);
  let d = '2026-07-04';
  S.recordReview(s, 'a1', d, S.RATINGS.GOOD); // step 0->1, +7
  assert.equal(s.problems.a1.nextReview, S.addDays(d, 7));
  d = s.problems.a1.nextReview;
  S.recordReview(s, 'a1', d, S.RATINGS.GOOD); // ->2, +14
  assert.equal(s.problems.a1.nextReview, S.addDays(d, 14));
  d = s.problems.a1.nextReview;
  S.recordReview(s, 'a1', d, S.RATINGS.GOOD); // ->3, +30
  d = s.problems.a1.nextReview;
  S.recordReview(s, 'a1', d, S.RATINGS.GOOD); // ->4 (top), +60, mastered
  assert.equal(s.problems.a1.status, 'mastered');
  assert.equal(s.problems.a1.nextReview, S.addDays(d, 60));
});
```

— with:

```js
test('review ladder: solved-it-myself climbs 3→7→30 and masters at top', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.GOOD, 10); // step 0, +3 -> 07-04
  let d = '2026-07-04';
  S.recordReview(s, 'a1', d, S.RATINGS.GOOD); // step 0->1, +7
  assert.equal(s.problems.a1.nextReview, S.addDays(d, 7));
  assert.equal(s.problems.a1.status, 'solved');
  d = s.problems.a1.nextReview;
  S.recordReview(s, 'a1', d, S.RATINGS.GOOD); // step 1->2 (top), +30, mastered
  assert.equal(s.problems.a1.status, 'mastered');
  assert.equal(s.problems.a1.nextReview, S.addDays(d, 30));
});
```

And replace the test at (currently) line 93 —

```js
test('review ratings: again resets, hard repeats sooner, easy jumps two', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.GOOD, 10);
  S.recordReview(s, 'a1', '2026-07-04', S.RATINGS.GOOD); // step 1
  S.recordReview(s, 'a1', '2026-07-11', S.RATINGS.AGAIN); // reset
  assert.equal(s.problems.a1.step, 0);
  assert.equal(s.problems.a1.nextReview, '2026-07-13'); // +2
  S.recordReview(s, 'a1', '2026-07-13', S.RATINGS.EASY); // jump 2 -> step 2, +14
  assert.equal(s.problems.a1.step, 2);
  assert.equal(s.problems.a1.nextReview, S.addDays('2026-07-13', 14));
  const s2 = freshState();
  S.recordSolve(s2, 'a1', '2026-07-01', S.RATINGS.GOOD, 10);
  S.recordReview(s2, 'a1', '2026-07-04', S.RATINGS.HARD); // stay step 0, +max(2, .6*3)=2
  assert.equal(s2.problems.a1.step, 0);
  assert.equal(s2.problems.a1.nextReview, '2026-07-06');
});
```

— with:

```js
test('review ratings: didn\'t-solve-it resets to step 0, struggled repeats the same tier, solved-it advances', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.GOOD, 10); // step 0, next 07-04
  S.recordReview(s, 'a1', '2026-07-04', S.RATINGS.GOOD); // step 0->1, +7 -> 07-11
  S.recordReview(s, 'a1', '2026-07-11', S.RATINGS.AGAIN); // didn't solve it -> reset to step 0, +3
  assert.equal(s.problems.a1.step, 0);
  assert.equal(s.problems.a1.nextReview, '2026-07-14');
  S.recordReview(s, 'a1', '2026-07-14', S.RATINGS.HARD); // struggled at step 0 -> stay step 0, +3 (same tier)
  assert.equal(s.problems.a1.step, 0);
  assert.equal(s.problems.a1.nextReview, '2026-07-17');
  S.recordReview(s, 'a1', '2026-07-17', S.RATINGS.GOOD); // solved it -> advance step 0->1, +7
  assert.equal(s.problems.a1.step, 1);
  assert.equal(s.problems.a1.nextReview, S.addDays('2026-07-17', 7));

  const s2 = freshState();
  S.recordSolve(s2, 'a1', '2026-07-01', S.RATINGS.GOOD, 10);
  S.recordReview(s2, 'a1', '2026-07-04', S.RATINGS.GOOD); // step 1, next 07-11
  S.recordReview(s2, 'a1', '2026-07-11', S.RATINGS.HARD); // struggled at step 1 -> stay step 1, same-tier +7
  assert.equal(s2.problems.a1.step, 1);
  assert.equal(s2.problems.a1.nextReview, '2026-07-18');
});
```

Then append these three new tests at the end of the file (after the last test, `'sanitizeState accepts the widened plan ranges and rejects out-of-range'`):

```js
test('reviewSteps setting customizes the ladder', () => {
  const s = freshState();
  s.settings.reviewSteps = [1, 4, 10];
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.GOOD, 10);
  assert.equal(s.problems.a1.nextReview, '2026-07-02'); // +1
  S.recordReview(s, 'a1', '2026-07-02', S.RATINGS.GOOD); // step 0->1, +4
  assert.equal(s.problems.a1.nextReview, '2026-07-06');
  S.recordReview(s, 'a1', '2026-07-06', S.RATINGS.GOOD); // step 1->2 (top), +10, mastered
  assert.equal(s.problems.a1.status, 'mastered');
  assert.equal(s.problems.a1.nextReview, '2026-07-16');
});

test('sanitizeState validates reviewSteps and neetcodeRepo', () => {
  // Valid custom ladder passes through
  let st = S.sanitizeState({ settings: { reviewSteps: [2, 5, 20] }, problems: {}, dayLog: {} });
  assert.deepEqual(st.settings.reviewSteps, [2, 5, 20]);
  // Wrong length, non-ascending, non-integer, and out-of-range all fall back to the default
  for (const bad of [[3, 7], [7, 3, 30], [3, 7, 500], [3, 'x', 30], null, 'nope']) {
    st = S.sanitizeState({ settings: { reviewSteps: bad }, problems: {}, dayLog: {} });
    assert.deepEqual(st.settings.reviewSteps, [3, 7, 30]);
  }
  // neetcodeRepo: valid owner/repo passes, garbage falls back to ''
  st = S.sanitizeState({ settings: { neetcodeRepo: 'gordonyu81306/neetcode-submissions-abc123' }, problems: {}, dayLog: {} });
  assert.equal(st.settings.neetcodeRepo, 'gordonyu81306/neetcode-submissions-abc123');
  for (const bad of ['../../etc', 'no-slash', 'a/b/c', '']) {
    st = S.sanitizeState({ settings: { neetcodeRepo: bad }, problems: {}, dayLog: {} });
    assert.equal(st.settings.neetcodeRepo, '');
  }
  // lastNeetcodeSync passes through strings, drops garbage
  st = S.sanitizeState({ settings: {}, problems: {}, dayLog: {}, lastNeetcodeSync: '2026-08-01T00:00:00.000Z' });
  assert.equal(st.lastNeetcodeSync, '2026-08-01T00:00:00.000Z');
  st = S.sanitizeState({ settings: {}, problems: {}, dayLog: {}, lastNeetcodeSync: {} });
  assert.equal(st.lastNeetcodeSync, null);
});

test('recordSyncedSolve tags source (leetcode default, neetcode explicit)', () => {
  const s = freshState();
  S.recordSyncedSolve(s, 'a1', '2026-07-10', '2026-07-10');
  assert.equal(s.problems.a1.attempts[0].source, 'leetcode');
  S.recordSyncedSolve(s, 'a2', '2026-07-10', '2026-07-10', 'neetcode');
  assert.equal(s.problems.a2.attempts[0].source, 'neetcode');
  // sanitizeState round-trips the source tag
  const round = S.sanitizeState(JSON.parse(JSON.stringify(s)));
  assert.equal(round.problems.a2.attempts[0].source, 'neetcode');
});
```

- [ ] **Step 2: Run the tests to verify the two rewritten ones fail**

Run: `cd /Users/gordon/Leetcode && node --test test/scheduler.test.mjs`
Expected: FAIL — the two rewritten tests fail (old `REVIEW_STEPS` is still `[3,7,14,30,60]` and `recordReview` still has the old 4-branch logic), and the three new tests fail (`reviewSteps` setting is ignored, `neetcodeRepo`/`lastNeetcodeSync`/`source` aren't recognized by `sanitizeState`/`recordSyncedSolve` yet).

- [ ] **Step 3: Change the `REVIEW_STEPS` constant**

In `public/scheduler.js`, replace:

```js
export const REVIEW_STEPS = [3, 7, 14, 30, 60]; // days until next blind review, by step
```

with:

```js
export const REVIEW_STEPS = [3, 7, 30]; // days until next blind review, by step; also the default for settings.reviewSteps
```

- [ ] **Step 4: Add the `reviewSteps(state)` helper**

In `public/scheduler.js`, immediately after the `RATINGS` export (before the date helpers section), add:

```js
// Active ladder for a state: settings.reviewSteps if valid, else the default.
export function reviewSteps(state) {
  const r = state.settings?.reviewSteps;
  return Array.isArray(r) && r.length === REVIEW_STEPS.length && r.every(Number.isInteger) ? r : REVIEW_STEPS;
}
```

- [ ] **Step 5: Add `reviewSteps` and `neetcodeRepo` to `defaultState()`**

In `public/scheduler.js`, in `defaultState()`, change:

```js
    settings: {
      startDate: todayISO(),
      newPerDay: 3,        // 2 or 3
      reviewEvery: 3,      // "every 3rd day" cadence
      listMode: 'core',    // 'core' (NeetCode 150) or 'all'
      username: '',
      theme: 'auto',
    },
```

to:

```js
    settings: {
      startDate: todayISO(),
      newPerDay: 3,        // 2 or 3
      reviewEvery: 3,      // "every 3rd day" cadence
      listMode: 'core',    // 'core' (NeetCode 150) or 'all'
      username: '',
      theme: 'auto',
      reviewSteps: REVIEW_STEPS.slice(),   // [first, second, mastery] days — customizable
      neetcodeRepo: '',    // "owner/repo" for NeetCode's GitHub-sync feature
    },
```

and change:

```js
    custom: [],            // user-added problems: { id, num, title, slug, topic, difficulty, core:false, custom:true }
    lastSync: null,
  };
}
```

to:

```js
    custom: [],            // user-added problems: { id, num, title, slug, topic, difficulty, core:false, custom:true }
    lastSync: null,
    lastNeetcodeSync: null,
  };
}
```

- [ ] **Step 6: Validate `reviewSteps` and `neetcodeRepo` in `sanitizeState()`**

In `public/scheduler.js`, in `sanitizeState()`, immediately after the existing line:

```js
  d.settings.theme = ['light', 'dark'].includes(s.theme) ? s.theme : 'auto';
```

add:

```js
  d.settings.reviewSteps = Array.isArray(s.reviewSteps) && s.reviewSteps.length === REVIEW_STEPS.length &&
    s.reviewSteps.every((v, i) => Number.isInteger(v) && v >= 1 && v <= 180 && (i === 0 || v > s.reviewSteps[i - 1]))
    ? s.reviewSteps.slice() : REVIEW_STEPS.slice();
  const GITHUB_REPO_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
  d.settings.neetcodeRepo = typeof s.neetcodeRepo === 'string' && GITHUB_REPO_RE.test(s.neetcodeRepo) ? s.neetcodeRepo : '';
```

Then find the existing line near the end of `sanitizeState()`:

```js
  d.lastSync = typeof raw.lastSync === 'string' ? raw.lastSync : null;
  return d;
}
```

and change it to:

```js
  d.lastSync = typeof raw.lastSync === 'string' ? raw.lastSync : null;
  d.lastNeetcodeSync = typeof raw.lastNeetcodeSync === 'string' ? raw.lastNeetcodeSync : null;
  return d;
}
```

- [ ] **Step 7: Pass through the `source` field on synced attempts in `sanitizeState()`**

In `public/scheduler.js`, in `sanitizeState()`, find:

```js
      attempts: Array.isArray(e.attempts)
        ? e.attempts
          .filter(a => a && typeof a === 'object' && DATE_RE.test(a.date || ''))
          .map(a => ({
            date: a.date,
            rating: [0, 1, 2, 3].includes(a.rating) ? a.rating : RATINGS.GOOD,
            blind: !!a.blind,
            minutes: Number.isFinite(a.minutes) ? a.minutes : null,
            ...(a.synced ? { synced: true } : {}),
          }))
        : [],
```

and change it to:

```js
      attempts: Array.isArray(e.attempts)
        ? e.attempts
          .filter(a => a && typeof a === 'object' && DATE_RE.test(a.date || ''))
          .map(a => ({
            date: a.date,
            rating: [0, 1, 2, 3].includes(a.rating) ? a.rating : RATINGS.GOOD,
            blind: !!a.blind,
            minutes: Number.isFinite(a.minutes) ? a.minutes : null,
            ...(a.synced ? { synced: true, source: a.source === 'neetcode' ? 'neetcode' : 'leetcode' } : {}),
          }))
        : [],
```

- [ ] **Step 8: Use `reviewSteps(state)` in `recordSolve`, `recordReview`, `recordSyncedSolve`, `restaggerOverdueSynced`**

In `public/scheduler.js`, replace `recordSolve`:

```js
// Record a first (non-review) solve of a new problem.
export function recordSolve(state, id, dateISO, rating, minutes) {
  const e = problemEntry(state, id);
  e.attempts.push({ date: dateISO, rating, blind: false, minutes: minutes ?? null });
  e.status = 'solved';
  e.lastSolved = dateISO;
  // Struggled/failed first attempts come back sooner; trivial ones start higher.
  e.step = rating === RATINGS.EASY ? 1 : 0;
  const first = rating <= RATINGS.HARD ? 2 : REVIEW_STEPS[e.step];
  e.nextReview = addDays(dateISO, first);
  const log = state.dayLog[dateISO] || (state.dayLog[dateISO] = { assigned: [], doneNew: [], doneReviews: [] });
  if (!log.doneNew.includes(id)) log.doneNew.push(id);
  return e;
}
```

with:

```js
// Record a first (non-review) solve of a new problem.
export function recordSolve(state, id, dateISO, rating, minutes) {
  const steps = reviewSteps(state);
  const e = problemEntry(state, id);
  e.attempts.push({ date: dateISO, rating, blind: false, minutes: minutes ?? null });
  e.status = 'solved';
  e.lastSolved = dateISO;
  // Struggled/failed first attempts come back sooner; trivial ones start higher.
  e.step = rating === RATINGS.EASY ? 1 : 0;
  const first = rating <= RATINGS.HARD ? 2 : steps[e.step];
  e.nextReview = addDays(dateISO, first);
  const log = state.dayLog[dateISO] || (state.dayLog[dateISO] = { assigned: [], doneNew: [], doneReviews: [] });
  if (!log.doneNew.includes(id)) log.doneNew.push(id);
  return e;
}
```

Replace `recordReview`:

```js
// Record a blind review attempt; advances or resets the interval ladder.
export function recordReview(state, id, dateISO, rating, minutes) {
  const e = problemEntry(state, id);
  e.step = Math.min(REVIEW_STEPS.length - 1, Math.max(0, Number.isInteger(e.step) ? e.step : 0));
  e.attempts.push({ date: dateISO, rating, blind: true, minutes: minutes ?? null });
  e.lastSolved = dateISO;
  if (rating === RATINGS.AGAIN) {
    e.step = 0;
    e.status = 'solved';
    e.nextReview = addDays(dateISO, 2);
  } else if (rating === RATINGS.HARD) {
    // stay on the same step, slightly shorter gap
    e.nextReview = addDays(dateISO, Math.max(2, Math.round(REVIEW_STEPS[e.step] * 0.6)));
  } else {
    const jump = rating === RATINGS.EASY ? 2 : 1;
    e.step = Math.min(REVIEW_STEPS.length - 1, e.step + jump);
    e.nextReview = addDays(dateISO, REVIEW_STEPS[e.step]);
    if (e.step >= REVIEW_STEPS.length - 1) e.status = 'mastered';
  }
  const log = state.dayLog[dateISO] || (state.dayLog[dateISO] = { assigned: [], doneNew: [], doneReviews: [] });
  if (!log.doneReviews.includes(id)) log.doneReviews.push(id);
  return e;
}
```

with:

```js
// Record a blind review attempt: three outcomes on a 3-step ladder.
//  - AGAIN ("didn't solve it myself"): reset to step 0, next review at the first tier.
//  - HARD ("struggled"): stay at the current step, review again at that same tier.
//  - anything else ("solved it myself"): advance one step; reaching the top masters it.
export function recordReview(state, id, dateISO, rating, minutes) {
  const steps = reviewSteps(state);
  const e = problemEntry(state, id);
  e.step = Math.min(steps.length - 1, Math.max(0, Number.isInteger(e.step) ? e.step : 0));
  e.attempts.push({ date: dateISO, rating, blind: true, minutes: minutes ?? null });
  e.lastSolved = dateISO;
  if (rating === RATINGS.AGAIN) {
    e.step = 0;
    e.status = 'solved';
    e.nextReview = addDays(dateISO, steps[0]);
  } else if (rating === RATINGS.HARD) {
    e.nextReview = addDays(dateISO, steps[e.step]);
  } else {
    e.step = Math.min(steps.length - 1, e.step + 1);
    e.nextReview = addDays(dateISO, steps[e.step]);
    if (e.step >= steps.length - 1) e.status = 'mastered';
  }
  const log = state.dayLog[dateISO] || (state.dayLog[dateISO] = { assigned: [], doneNew: [], doneReviews: [] });
  if (!log.doneReviews.includes(id)) log.doneReviews.push(id);
  return e;
}
```

Replace `recordSyncedSolve`:

```js
export function recordSyncedSolve(state, id, dateISO, today = todayISO()) {
  const e = problemEntry(state, id);
  if (e.status !== 'unseen') return e;
  e.attempts.push({ date: dateISO, rating: RATINGS.GOOD, blind: false, minutes: null, synced: true });
  e.status = 'solved';
  e.lastSolved = dateISO;
  e.step = 0;
  e.nextReview = addDays(dateISO > today ? dateISO : today, REVIEW_STEPS[0]);
  return e;
}
```

with:

```js
export function recordSyncedSolve(state, id, dateISO, today = todayISO(), source = 'leetcode') {
  const steps = reviewSteps(state);
  const e = problemEntry(state, id);
  if (e.status !== 'unseen') return e;
  e.attempts.push({ date: dateISO, rating: RATINGS.GOOD, blind: false, minutes: null, synced: true, source });
  e.status = 'solved';
  e.lastSolved = dateISO;
  e.step = 0;
  e.nextReview = addDays(dateISO > today ? dateISO : today, steps[0]);
  return e;
}
```

In `restaggerOverdueSynced`, replace:

```js
      e.nextReview = addDays(today, REVIEW_STEPS[0] + Math.floor(i / 3));
```

with:

```js
      e.nextReview = addDays(today, reviewSteps(state)[0] + Math.floor(i / 3));
```

- [ ] **Step 9: Run the tests to verify everything passes**

Run: `cd /Users/gordon/Leetcode && node --test test/scheduler.test.mjs`
Expected: `pass 25`, `fail 0` (22 existing tests, 2 of which are rewritten in place — same count — plus 3 new tests appended = 25 total).

- [ ] **Step 10: Commit**

```bash
cd /Users/gordon/Leetcode
git add public/scheduler.js test/scheduler.test.mjs
git commit -m "$(cat <<'EOF'
Make the review ladder customizable (3 steps) with 3-outcome reviews

Replaces the fixed 5-step ladder (3/7/14/30/60) with a settings-driven
3-step ladder (default 3/7/30). Blind reviews now have three outcomes:
didn't solve it myself (reset to step 0), struggled (stay at the same
step), solved it myself (advance). Also tags synced attempts with their
source (leetcode/neetcode) ahead of the NeetCode sync feature.

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: `/api/neetcode-sync` endpoint in `server.mjs`

**Files:**
- Modify: `server.mjs`
- Test: `test/server.test.mjs`

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces: `POST /api/neetcode-sync` — body `{ repo: string }` (must match `owner/repo`), returns `200 { folders: string[] }` on success, `400 { error }` for a malformed repo string, `404 { error }` if the repo doesn't exist/isn't public, `502 { error }` for other GitHub API failures. Task 3's client code calls this endpoint and reads `folders`.

- [ ] **Step 1: Write the failing format-validation test**

In `test/server.test.mjs`, add this test after `'problem-info validates slug format'` (the last test in the file):

```js
test('neetcode-sync validates repo format', async () => {
  for (const repo of ['../../etc', 'a b', 'x'.repeat(50) + '/y', '', 'owner', 'owner/', '/repo', 'owner//repo', 'owner/repo;rm']) {
    const r = await fetch(`${BASE}/api/neetcode-sync`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repo }),
    });
    assert.equal(r.status, 400, `repo ${JSON.stringify(repo)}`);
  }
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd /Users/gordon/Leetcode && node --test test/server.test.mjs`
Expected: FAIL on `neetcode-sync validates repo format` — the route doesn't exist yet, so the server responds `404` (unknown route) instead of `400`.

- [ ] **Step 3: Add the GitHub repo regex, fetch helpers, and endpoint**

In `server.mjs`, immediately after the existing block:

```js
const SLUG_RE = /^[a-z0-9-]{1,80}$/;
const LC_QUESTION_QUERY = `query q($slug: String!) {
  question(titleSlug: $slug) {
    questionFrontendId title titleSlug difficulty isPaidOnly topicTags { name }
  }
}`;
```

add:

```js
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
```

Then in the request handler, immediately after the existing `/api/problem-info` block:

```js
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
```

add:

```js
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
```

- [ ] **Step 4: Run the test to verify it passes, and the full suite stays green**

Run: `cd /Users/gordon/Leetcode && node --test test/*.mjs`
Expected: all tests pass, including `neetcode-sync validates repo format`.

- [ ] **Step 5: Commit**

```bash
cd /Users/gordon/Leetcode
git add server.mjs test/server.test.mjs
git commit -m "$(cat <<'EOF'
Add /api/neetcode-sync: read a user's NeetCode GitHub-sync repo

NeetCode has no public API for a user's solved-problem list, but it does
have a "push to GitHub" feature. This proxies GitHub's public REST API
(no auth) to list the problem-folder names in a validated owner/repo,
following the same fixed-query/validated-input pattern as the existing
LeetCode GraphQL proxy. Matching folder names to problems happens
client-side (exact slug match only — see the design spec for why).

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: UI — 3-outcome review card, review-ladder settings, NeetCode sync card

**Files:**
- Modify: `public/app.js`

**Interfaces:**
- Consumes: `S.RATINGS`, `S.recordReview(state, id, dateISO, rating, minutes)`, `S.recordSolve(...)` (unchanged signatures from Task 1), `S.recordSyncedSolve(state, id, dateISO, today, source)` (Task 1's new 5th param), `POST /api/neetcode-sync` (Task 2).
- Produces: no new exports — this is leaf UI code consumed only by the DOM.

- [ ] **Step 1: Add the 3-outcome review labels next to the existing `RATING_LABELS`**

In `public/app.js`, immediately after:

```js
const RATING_LABELS = ['Failed', 'Struggled', 'Solved', 'Easy'];
const RATING_HINTS = [
  'Couldn’t solve — looked at the solution',
  'Solved, but slow or with hints',
  'Solved it properly',
  'Instant — no hesitation',
];
```

add:

```js
// Blind reviews only ever produce these three outcomes (see scheduler.js recordReview).
const REVIEW_OUTCOMES = [
  { rating: S.RATINGS.AGAIN, label: 'Didn’t solve it myself', hint: 'Needed the solution or notes — resets to the first review step' },
  { rating: S.RATINGS.HARD, label: 'Struggled', hint: 'Solved it, but shaky — you’ll see this one again at the same interval' },
  { rating: S.RATINGS.GOOD, label: 'Solved it myself', hint: 'Clean solve — advances to the next interval' },
];

function attemptRatingLabel(a) {
  if (!a.blind) return RATING_LABELS[a.rating] ?? 'Solved';
  const outcome = REVIEW_OUTCOMES.find(o => o.rating === a.rating);
  return outcome ? outcome.label : 'Solved it myself'; // defensive: old EASY-rated reviews read as a clean solve
}
```

- [ ] **Step 2: Switch the review card's reveal-note copy and rating row to the 3-outcome set**

In `public/app.js`, in `problemCard`, replace:

```js
  if (review) {
    const revealBtn = el('button', { class: 'btn', onclick: () => {
      hidden.replaceChildren(helpBits, el('div', { class: 'reveal-note' }, 'Revealed — if you needed it, rate yourself “Failed” or “Struggled”.'));
    } }, 'Reveal solution & notes');
    hidden.append(el('span', { class: 'reveal-note' }, 'Blind review — solve it before peeking. '), revealBtn);
  } else {
    hidden.append(helpBits);
  }
  body.append(hidden);

  const ratingRow = el('div', { class: 'rating-row' },
    el('span', { class: 'small muted' }, review ? 'Rate your blind attempt: ' : 'How did it go? '),
    RATING_LABELS.map((label, r) =>
      el('button', { class: 'btn', title: RATING_HINTS[r], onclick: () => {
        const dNow = S.todayISO(); // fresh — the render date may be stale after midnight
        const t = timers[p.id];
        const secs = t ? timerSeconds(t) : 0;
        const mins = secs > 0 ? Math.max(1, Math.round(secs / 60)) : null;
        if (t?.iv) clearInterval(t.iv);
        delete timers[p.id];
        if (review) S.recordReview(state, p.id, dNow, r, mins);
        else S.recordSolve(state, p.id, dNow, r, mins);
        save();
        render();
        const ent = state.problems[p.id];
        toast(`${p.title}: next blind review ${fmtDate(ent.nextReview)}`);
        if (!ent.gotcha) openDetail(p, true);
      } }, label)));
  card.append(ratingRow);
  return card;
```

with:

```js
  if (review) {
    const revealBtn = el('button', { class: 'btn', onclick: () => {
      hidden.replaceChildren(helpBits, el('div', { class: 'reveal-note' }, 'Revealed — if you needed it, rate yourself honestly: “Didn’t solve it myself.”'));
    } }, 'Reveal solution & notes');
    hidden.append(el('span', { class: 'reveal-note' }, 'Blind review — solve it before peeking. '), revealBtn);
  } else {
    hidden.append(helpBits);
  }
  body.append(hidden);

  const outcomes = review ? REVIEW_OUTCOMES : RATING_LABELS.map((label, r) => ({ rating: r, label, hint: RATING_HINTS[r] }));
  const ratingRow = el('div', { class: 'rating-row' },
    el('span', { class: 'small muted' }, review ? 'Rate your blind attempt: ' : 'How did it go? '),
    outcomes.map(({ rating, label, hint }) =>
      el('button', { class: 'btn', title: hint, onclick: () => {
        const dNow = S.todayISO(); // fresh — the render date may be stale after midnight
        const t = timers[p.id];
        const secs = t ? timerSeconds(t) : 0;
        const mins = secs > 0 ? Math.max(1, Math.round(secs / 60)) : null;
        if (t?.iv) clearInterval(t.iv);
        delete timers[p.id];
        if (review) S.recordReview(state, p.id, dNow, rating, mins);
        else S.recordSolve(state, p.id, dNow, rating, mins);
        save();
        render();
        const ent = state.problems[p.id];
        toast(`${p.title}: next blind review ${fmtDate(ent.nextReview)}`);
        if (!ent.gotcha) openDetail(p, true);
      } }, label)));
  card.append(ratingRow);
  return card;
```

- [ ] **Step 3: Update attempt-history rendering to use the new labels and show sync source**

In `public/app.js`, in `openDetail`, replace:

```js
      e.attempts.slice().reverse().map(a =>
        el('div', { class: 'attempt-row' },
          el('span', { style: 'min-width:80px' }, fmtDate(a.date)),
          el('span', {}, a.blind ? '🕶 blind review' : (a.synced ? '⇄ synced' : 'first solve')),
          el('span', {}, RATING_LABELS[a.rating]),
          a.minutes ? el('span', { class: 'muted' }, `${a.minutes} min`) : null)),
```

with:

```js
      e.attempts.slice().reverse().map(a =>
        el('div', { class: 'attempt-row' },
          el('span', { style: 'min-width:80px' }, fmtDate(a.date)),
          el('span', {}, a.blind ? '🕶 blind review' : (a.synced ? `⇄ synced (${a.source === 'neetcode' ? 'NeetCode' : 'LeetCode'})` : 'first solve')),
          el('span', {}, attemptRatingLabel(a)),
          a.minutes ? el('span', { class: 'muted' }, `${a.minutes} min`) : null)),
```

- [ ] **Step 4: Add the review-ladder fields and NeetCode sync card to Settings**

In `public/app.js`, in `settings()`, the existing LeetCode `syncCard` is built and appended, then `planCard` is built and appended:

```js
  syncCard.append(el('div', { style: 'margin-top:10px' }, userInput, syncBtn), syncStatus);
  root.append(syncCard);

  const planCard = el('div', { class: 'card', style: 'margin-top:14px' },
```

Insert a new NeetCode sync card between those two lines, so it reads:

```js
  syncCard.append(el('div', { style: 'margin-top:10px' }, userInput, syncBtn), syncStatus);
  root.append(syncCard);

  const neetcodeCard = el('div', { class: 'card', style: 'margin-top:14px' },
    el('h3', { style: 'margin-top:0' }, 'NeetCode sync (via GitHub)'),
    el('div', { class: 'sub' },
      'NeetCode has no public sync API, so this reads your NeetCode “push to GitHub” repo instead — public repo, no login. ' +
      'Matching is exact folder-name only: NeetCode uses its own internal names for many problems, so not everything will ' +
      'auto-match. Mark the rest solved by hand.'));
  const repoInput = el('input', { type: 'text', placeholder: 'owner/repo', value: s.neetcodeRepo, style: 'margin-right:8px',
    oninput: (e) => { s.neetcodeRepo = e.target.value.trim(); save(); } });
  const ncStatus = el('div', { class: 'sync-status muted' },
    state.lastNeetcodeSync ? `Last synced ${new Date(state.lastNeetcodeSync).toLocaleString()}` : 'Never synced.');
  const ncBtn = el('button', { class: 'btn primary', onclick: async () => {
    if (!s.neetcodeRepo) return toast('Enter your NeetCode GitHub repo first, as owner/repo');
    ncBtn.disabled = true; ncStatus.textContent = 'Syncing…';
    try {
      const r = await fetch('/api/neetcode-sync', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo: s.neetcodeRepo }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'sync failed');
      const folders = j.folders || [];
      let marked = 0;
      for (const slug of folders) {
        const p = bySlug.get(slug);
        if (p && (!state.problems[p.id] || state.problems[p.id].status === 'unseen')) {
          S.recordSyncedSolve(state, p.id, S.todayISO(), S.todayISO(), 'neetcode');
          marked++;
        }
      }
      state.lastNeetcodeSync = new Date().toISOString();
      save();
      ncStatus.textContent = `Found ${folders.length} folder${folders.length === 1 ? '' : 's'} in your NeetCode repo — ` +
        `${marked} matched and marked solved (exact folder-name match only).`;
      toast(marked ? `⇄ Marked ${marked} problem${marked === 1 ? '' : 's'} from NeetCode` : '⇄ Sync complete — nothing new matched');
    } catch (err) {
      ncStatus.textContent = `Sync failed: ${err.message}`;
    } finally {
      ncBtn.disabled = false;
    }
  } }, 'Sync now');
  neetcodeCard.append(el('div', { style: 'margin-top:10px' }, repoInput, ncBtn), ncStatus);
  root.append(neetcodeCard);

  const planCard = el('div', { class: 'card', style: 'margin-top:14px' },
```

Then, still inside `settings()`, the `planCard` is currently appended and closed here:

```js
      el('label', { class: 'field' }, el('span', {}, 'Start date (day 1)'),
        el('input', { type: 'date', value: s.startDate, max: S.todayISO(), onchange: (e) => {
          const v = e.target.value;
          if (!v) return;
          if (v > S.todayISO()) { toast('Start date can’t be in the future'); render(); return; }
          s.startDate = v; save(); render();
        } })),
    ));
  root.append(planCard);

  const dataCard = el('div', { class: 'card', style: 'margin-top:14px' },
```

Insert a new review-ladder card between the `root.append(planCard);` line and the `dataCard` declaration, so it reads:

```js
      el('label', { class: 'field' }, el('span', {}, 'Start date (day 1)'),
        el('input', { type: 'date', value: s.startDate, max: S.todayISO(), onchange: (e) => {
          const v = e.target.value;
          if (!v) return;
          if (v > S.todayISO()) { toast('Start date can’t be in the future'); render(); return; }
          s.startDate = v; save(); render();
        } })),
    ));
  root.append(planCard);

  const ladderCard = el('div', { class: 'card', style: 'margin-top:14px' },
    el('h3', { style: 'margin-top:0' }, 'Review ladder'),
    el('div', { class: 'sub' }, 'Days until your next blind review after each successful pass. Each step must be greater than the one before it.'),
    el('div', { class: 'settings-grid' },
      reviewStepField('First review (after solving)', 0),
      reviewStepField('Second review', 1),
      reviewStepField('Mastery review', 2),
    ));
  root.append(ladderCard);

  const dataCard = el('div', { class: 'card', style: 'margin-top:14px' },
```

- [ ] **Step 5: Add the `reviewStepField` helper next to `selectField`**

In `public/app.js`, at the end of `settings()`, find:

```js
  function selectField(label, cur, opts, onSet) {
    return el('label', { class: 'field' }, el('span', {}, label),
      el('select', { onchange: (e) => { onSet(e.target.value); save(); render(); } },
        opts.map(([v, l]) => el('option', { value: v, selected: String(cur) === String(v) }, l))));
  }
}
```

and change it to:

```js
  function selectField(label, cur, opts, onSet) {
    return el('label', { class: 'field' }, el('span', {}, label),
      el('select', { onchange: (e) => { onSet(e.target.value); save(); render(); } },
        opts.map(([v, l]) => el('option', { value: v, selected: String(cur) === String(v) }, l))));
  }

  function reviewStepField(label, i) {
    return el('label', { class: 'field' }, el('span', {}, label),
      el('input', { type: 'number', min: 1, max: 180, value: s.reviewSteps[i], onchange: (e) => {
        const v = Number(e.target.value);
        if (!Number.isInteger(v) || v < 1 || v > 180) { toast('Enter a whole number of days, 1–180'); render(); return; }
        const steps = s.reviewSteps.slice();
        steps[i] = v;
        for (let k = 1; k < steps.length; k++) {
          if (steps[k] <= steps[k - 1]) { toast('Each step must be greater than the one before it'); render(); return; }
        }
        s.reviewSteps = steps;
        save(); render();
      } }));
  }
}
```

- [ ] **Step 6: Syntax-check the file and run the full test suite**

Run: `cd /Users/gordon/Leetcode && node --check public/app.js && node --test test/*.mjs`
Expected: `node --check` prints nothing (valid syntax) and all tests in `test/*.mjs` pass. (`app.js` has no dedicated unit tests — it's leaf UI code — so this step's real coverage is: the module parses, and nothing in `scheduler.js`/`server.mjs` regressed.)

- [ ] **Step 7: Manual smoke test on an isolated port**

Run the app on a throwaway port/data dir — **never the live 4173 port or the real `data/` directory**:

```bash
cd /Users/gordon/Leetcode
DATA_DIR=$(mktemp -d) PORT=4599 node server.mjs &
sleep 1
curl -s http://127.0.0.1:4599/api/state
kill %1
```

Expected: the `curl` returns `{"state":null}` (fresh temp dir, no crash on boot). Optionally open `http://127.0.0.1:4599` in a browser to visually confirm: the Today tab's review cards show 3 buttons when it's a review day, Settings shows both new cards ("NeetCode sync (via GitHub)" and "Review ladder" with three number inputs pre-filled 3/7/30).

- [ ] **Step 8: Commit**

```bash
cd /Users/gordon/Leetcode
git add public/app.js
git commit -m "$(cat <<'EOF'
UI: 3-outcome review buttons, review-ladder settings, NeetCode sync card

Blind review cards now show Didn't solve it myself / Struggled / Solved
it myself instead of the old 4-button Failed/Struggled/Solved/Easy set
(first-time solves of new problems keep the original 4 buttons — this
only changes reviews). Settings gains a Review ladder card (customize
the 3/7/30 day steps) and a NeetCode sync card (paste your GitHub-sync
repo, matches by exact folder name).

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: Documentation and final verification

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: nothing (pure documentation).
- Produces: nothing consumed by other tasks — this is the last task.

- [ ] **Step 1: Update the feature list**

In `README.md`, replace:

```markdown
- **Blind reviews on a spaced-repetition ladder** (3 → 7 → 14 → 30 → 60 days).
  Every 3rd day is a Review Day. Review cards hide your notes and the solution
  link until you reveal them — you re-solve from scratch and rate yourself
  (Failed / Struggled / Solved / Easy). Ratings drive the schedule; clearing the
  top rung marks a problem **Mastered**.
```

with:

```markdown
- **Blind reviews on a customizable spaced-repetition ladder** (default
  3 → 7 → 30 days, editable in Settings). Every 3rd day is a Review Day
  (also customizable). Review cards hide your notes and the solution link
  until you reveal them — you re-solve from scratch and rate yourself:
  **Didn't solve it myself** (resets to the first step), **Struggled**
  (re-reviews at the same step), or **Solved it myself** (advances).
  Clearing the top rung marks a problem **Mastered**.
```

And replace:

```markdown
- **LeetCode sync**: enter your username in Settings and it pulls your 20 most
  recent accepted submissions from LeetCode's public GraphQL API and marks
  matching roadmap problems solved. Username only — no login, no cookies.
```

with:

```markdown
- **LeetCode sync**: enter your username in Settings and it pulls your 20 most
  recent accepted submissions from LeetCode's public GraphQL API and marks
  matching roadmap problems solved. Username only — no login, no cookies.
- **NeetCode sync**: paste the `owner/repo` of your NeetCode "push to GitHub"
  repo (a NeetCode account feature) and it matches solved problems by exact
  folder name via GitHub's public API — no login, no tokens. NeetCode has no
  public progress API, so this only catches problems whose NeetCode-internal
  slug happens to match LeetCode's slug (roughly 60% in practice); the rest
  can be marked solved by hand.
```

- [ ] **Step 2: Update the security design section**

In `README.md`, replace:

```markdown
- The LeetCode proxy sends one fixed query; the only client input is a
  regex-validated username. No arbitrary URLs are ever fetched.
```

with:

```markdown
- The LeetCode proxy sends one fixed query; the only client input is a
  regex-validated username. The NeetCode/GitHub proxy is the same pattern:
  a fixed `api.github.com` URL template with a regex-validated `owner/repo`.
  No arbitrary URLs are ever fetched.
```

- [ ] **Step 3: Run the full test suite one last time**

Run: `cd /Users/gordon/Leetcode && node --test test/*.mjs`
Expected: all tests pass (25 scheduler tests from Task 1 + 1 new server test from Task 2 + all previously-existing server tests).

- [ ] **Step 4: Commit**

```bash
cd /Users/gordon/Leetcode
git add README.md
git commit -m "$(cat <<'EOF'
docs: document the configurable review ladder and NeetCode sync

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>
EOF
)"
```

## Spec Coverage Check

- Configurable 3-step ladder (3/7/30 default, customizable) → Task 1 (`scheduler.js`) + Task 3 (Settings UI).
- 3-outcome reviews (didn't solve it myself / struggled / solved it myself) with the specific advance/stay/reset semantics → Task 1 (`recordReview`) + Task 3 (review card buttons).
- First-solve rating unchanged → Task 3 Step 2 explicitly keeps `RATING_LABELS`'s 4 buttons for `review: false`.
- No retroactive rescheduling of existing `nextReview` dates → satisfied by construction: no task touches stored `nextReview` values, only future `recordReview`/`recordSolve` calls read the new `reviewSteps`.
- NeetCode GitHub sync, exact-slug-only, no login → Task 2 (`server.mjs` endpoint) + Task 3 (Settings card + client-side matching).
- `source` tagging on synced attempts → Task 1 (`recordSyncedSolve`, `sanitizeState`) + Task 3 (history display).
- Test coverage for the ladder, ratings, `sanitizeState` validation, and `/api/neetcode-sync` format validation → Task 1 Step 1 and Task 2 Step 1.
- README updates → Task 4.
