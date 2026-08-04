# Editable Attempt History Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a user fix a misclicked rating — edit any attempt's rating or delete it outright — from a problem's History list, with the schedule (step/status/next review) always recalculated from what's actually left in the history.

**Architecture:** One new pure function in `public/scheduler.js` (`recalcFromAttempts`) is the single source of truth for deriving schedule state from a history array; `editAttempt` and `deleteAttempt` are thin wrappers around it. `public/app.js`'s `openDetail` gets an editable `<select>` and a Delete button per history row, both of which mutate state then re-render the modal in place.

**Tech Stack:** Same as the rest of the app — vanilla JS, Node's built-in test runner. No new dependencies.

## Global Constraints

- Zero npm dependencies (existing project constraint — do not add any).
- All dynamic DOM content via the existing `el()` helper, text nodes only (CSP: no inline script/style).
- Editing/deleting an attempt from a day other than today must NOT touch `dayLog` for that day (spec: "Edits/deletes of attempts from earlier days leave `dayLog` untouched").
- `recalcFromAttempts` must be the only place that derives `status`/`step`/`nextReview` from a problem's attempt history — `editAttempt`/`deleteAttempt` must not duplicate that logic.
- Existing tests in `test/scheduler.test.mjs` and `test/server.test.mjs` must stay green.

---

### Task 1: `recalcFromAttempts`, `editAttempt`, `deleteAttempt` in `scheduler.js`

**Files:**
- Modify: `public/scheduler.js`
- Test: `test/scheduler.test.mjs`

**Interfaces:**
- Produces: `recalcFromAttempts(state, id)` — replays `state.problems[id].attempts` from scratch, returns the (mutated) problem entry.
- Produces: `editAttempt(state, id, index, rating)` — sets `attempts[index].rating`, recalculates, returns the entry.
- Produces: `deleteAttempt(state, id, index, today = todayISO())` — removes `attempts[index]`, cleans `dayLog[today]` if the removed attempt's date was today, recalculates, returns the entry.
- Consumes: `reviewSteps(state)`, `problemEntry(state, id)`, `addDays`, `todayISO`, `RATINGS` (all already exported by `scheduler.js`).

- [ ] **Step 1: Write the failing tests**

In `test/scheduler.test.mjs`, add these three tests after the last test in the file (`'recordSyncedSolve tags source (leetcode default, neetcode explicit)'`):

```js
test('editAttempt corrects a misclicked rating and recalculates the schedule', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.GOOD, 10); // step 0, next 07-04
  S.recordReview(s, 'a1', '2026-07-04', S.RATINGS.GOOD); // misclick: meant Struggled, step 0->1, next 07-11
  S.editAttempt(s, 'a1', 1, S.RATINGS.HARD); // fix: struggled -> stays step 0, same-tier +3
  assert.equal(s.problems.a1.step, 0);
  assert.equal(s.problems.a1.nextReview, '2026-07-07');
  assert.equal(s.problems.a1.attempts[1].rating, S.RATINGS.HARD);
});

test('deleteAttempt on a problem\'s only attempt reverts it to unseen and clears today\'s dayLog', () => {
  const s = freshState();
  S.recordSolve(s, 'a2', '2026-07-01', S.RATINGS.GOOD, 10);
  assert.deepEqual(s.dayLog['2026-07-01'].doneNew, ['a2']);
  S.deleteAttempt(s, 'a2', 0, '2026-07-01');
  assert.equal(s.problems.a2.status, 'unseen');
  assert.equal(s.problems.a2.step, 0);
  assert.equal(s.problems.a2.nextReview, null);
  assert.equal(s.problems.a2.attempts.length, 0);
  assert.deepEqual(s.dayLog['2026-07-01'].doneNew, []);
});

test('deleteAttempt recalculates from remaining history and only touches today\'s dayLog', () => {
  const s = freshState();
  S.recordSolve(s, 'a3', '2026-07-01', S.RATINGS.GOOD, 10); // step 0, next 07-04
  S.recordReview(s, 'a3', '2026-07-04', S.RATINGS.GOOD); // step 1, next 07-11
  S.recordReview(s, 'a3', '2026-07-11', S.RATINGS.GOOD); // step 2 (top), next +30, mastered
  assert.equal(s.problems.a3.status, 'mastered');
  // Delete the middle review (index 1); today is far from any attempt date.
  S.deleteAttempt(s, 'a3', 1, '2026-07-20');
  assert.equal(s.problems.a3.attempts.length, 2);
  assert.equal(s.problems.a3.step, 1); // recalculated from solve + the one remaining review
  assert.equal(s.problems.a3.status, 'solved'); // no longer mastered
  assert.equal(s.problems.a3.nextReview, '2026-07-18'); // 07-11 + reviewSteps[1]=7
  // The deleted attempt's own day (07-11) is untouched — only "today" (07-20) would be cleaned.
  assert.deepEqual(s.dayLog['2026-07-11'].doneReviews, ['a3']);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd /Users/gordon/Leetcode && node --test test/scheduler.test.mjs`
Expected: FAIL — `S.editAttempt` and `S.deleteAttempt` are not functions yet.

- [ ] **Step 3: Implement `recalcFromAttempts`, `editAttempt`, `deleteAttempt`**

In `public/scheduler.js`, add this after `recordSyncedSolve` and before `restaggerOverdueSynced`:

```js
// Recompute status/step/nextReview by replaying a problem's attempts from
// scratch, in order. This is the single source of truth for deriving
// schedule state from history — editAttempt/deleteAttempt are thin
// wrappers around it, so the schedule can never drift from what the
// history actually says.
export function recalcFromAttempts(state, id) {
  const steps = reviewSteps(state);
  const e = problemEntry(state, id);
  if (!e.attempts.length) {
    e.status = 'unseen';
    e.step = 0;
    e.nextReview = null;
    e.lastSolved = null;
    return e;
  }
  let step = 0;
  let status = 'solved';
  let nextReview = null;
  for (const a of e.attempts) {
    if (!a.blind) {
      step = a.rating === RATINGS.EASY ? 1 : 0;
      const first = a.rating <= RATINGS.HARD ? 2 : steps[step];
      nextReview = addDays(a.date, first);
      status = 'solved';
    } else if (a.rating === RATINGS.AGAIN) {
      step = 0;
      status = 'solved';
      nextReview = addDays(a.date, steps[0]);
    } else if (a.rating === RATINGS.HARD) {
      nextReview = addDays(a.date, steps[step]);
    } else {
      step = Math.min(steps.length - 1, step + 1);
      nextReview = addDays(a.date, steps[step]);
      status = step >= steps.length - 1 ? 'mastered' : 'solved';
    }
  }
  e.step = step;
  e.status = status;
  e.nextReview = nextReview;
  e.lastSolved = e.attempts[e.attempts.length - 1].date;
  return e;
}

// Edit an attempt's rating in place (fixes a misclick), then recalculate.
export function editAttempt(state, id, index, rating) {
  const e = problemEntry(state, id);
  if (!e.attempts[index]) return e;
  e.attempts[index] = { ...e.attempts[index], rating };
  return recalcFromAttempts(state, id);
}

// Delete an attempt, then recalculate. If it was logged today, also drop
// it from today's day-log so the "done today" UI and quota count stay
// accurate. Attempts from earlier days leave dayLog untouched.
export function deleteAttempt(state, id, index, today = todayISO()) {
  const e = problemEntry(state, id);
  const removed = e.attempts[index];
  if (!removed) return e;
  e.attempts.splice(index, 1);
  if (removed.date === today) {
    const log = state.dayLog[today];
    if (log) {
      const bucket = removed.blind ? 'doneReviews' : 'doneNew';
      log[bucket] = log[bucket].filter(x => x !== id);
    }
  }
  return recalcFromAttempts(state, id);
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd /Users/gordon/Leetcode && node --test test/scheduler.test.mjs`
Expected: `pass 28`, `fail 0` (25 existing + 3 new).

- [ ] **Step 5: Commit**

```bash
cd /Users/gordon/Leetcode
git add public/scheduler.js test/scheduler.test.mjs
git commit -m "$(cat <<'EOF'
Add recalcFromAttempts/editAttempt/deleteAttempt for fixing misclicks

recalcFromAttempts replays a problem's attempt history from scratch to
derive status/step/nextReview, so editing or deleting any past attempt
(not just the latest) always leaves the schedule consistent with what's
actually in the history. deleteAttempt also cleans today's dayLog entry
when the removed attempt was logged today, so the "done today" UI and
quota count don't lie; attempts from earlier days are left alone.

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Editable History UI in `openDetail`

**Files:**
- Modify: `public/app.js:423-473` (the `openDetail` function)

**Interfaces:**
- Consumes: `S.editAttempt(state, id, index, rating)`, `S.deleteAttempt(state, id, index, today)` (Task 1), `REVIEW_OUTCOMES` and `RATING_LABELS` (already defined near the top of `app.js`).
- Produces: nothing new consumed elsewhere — this is leaf UI code.

- [ ] **Step 1: Guard `modal.showModal()` against being called while already open**

`openDetail` will now call itself again (to refresh the modal in place after an edit/delete) while the dialog is still open. `HTMLDialogElement.showModal()` throws `InvalidStateError` if called on an already-open `<dialog>`, so this guard is required before Step 2 will work.

In `public/app.js`, in `openDetail`, replace:

```js
  modal.showModal();
  if (promptGotcha) gotchaInput.focus();
}
```

with:

```js
  if (!modal.open) modal.showModal();
  if (promptGotcha) gotchaInput.focus();
}
```

- [ ] **Step 2: Make each History row editable**

In `public/app.js`, in `openDetail`, replace:

```js
      e.attempts.slice().reverse().map(a =>
        el('div', { class: 'attempt-row' },
          el('span', { style: 'min-width:80px' }, fmtDate(a.date)),
          el('span', {}, a.blind ? '🕶 blind review' : (a.synced ? `⇄ synced (${a.source === 'neetcode' ? 'NeetCode' : 'LeetCode'})` : 'first solve')),
          el('span', {}, attemptRatingLabel(a)),
          a.minutes ? el('span', { class: 'muted' }, `${a.minutes} min`) : null)),
```

with:

```js
      e.attempts.map((a, i) => ({ a, i })).reverse().map(({ a, i }) =>
        el('div', { class: 'attempt-row' },
          el('span', { style: 'min-width:80px' }, fmtDate(a.date)),
          el('span', {}, a.blind ? '🕶 blind review' : (a.synced ? `⇄ synced (${a.source === 'neetcode' ? 'NeetCode' : 'LeetCode'})` : 'first solve')),
          el('select', { onchange: (ev) => {
            S.editAttempt(state, p.id, i, Number(ev.target.value));
            save(); render(); openDetail(p);
          } }, (a.blind ? REVIEW_OUTCOMES : RATING_LABELS.map((label, r) => ({ rating: r, label })))
            .map(o => el('option', { value: o.rating, selected: o.rating === a.rating }, o.label))),
          a.minutes ? el('span', { class: 'muted' }, `${a.minutes} min`) : null,
          el('button', { class: 'btn ghost', onclick: () => {
            if (!confirm('Delete this attempt? The schedule will be recalculated from what remains.')) return;
            S.deleteAttempt(state, p.id, i, S.todayISO());
            save(); render(); openDetail(p);
          } }, 'Delete'))),
```

- [ ] **Step 3: Syntax-check and run the full test suite**

Run: `cd /Users/gordon/Leetcode && node --check public/app.js && node --test test/*.mjs`
Expected: `node --check` prints nothing; all tests pass (28 scheduler + existing server tests).

- [ ] **Step 4: Manual smoke test on an isolated port**

**Never the live 4173 port or the real `data/` directory:**

```bash
cd /Users/gordon/Leetcode
DATA_DIR=$(mktemp -d) PORT=4599 node server.mjs &
sleep 1
curl -s http://127.0.0.1:4599/api/state
kill %1
```

Expected: `{"state":null}`, no crash on boot. Optionally open `http://127.0.0.1:4599` in a browser, mark a problem solved, open its detail modal, and confirm the History row shows a rating dropdown and a Delete button, and that changing the dropdown updates "next blind review" immediately without closing the modal.

- [ ] **Step 5: Commit**

```bash
cd /Users/gordon/Leetcode
git add public/app.js
git commit -m "$(cat <<'EOF'
UI: make attempt history editable (fix misclicked ratings)

Each row in a problem's History list now has a rating dropdown (change
it to correct a misclick) and a Delete button (confirm-gated), both
recalculating the schedule via editAttempt/deleteAttempt and refreshing
the modal in place. Also guards modal.showModal() against being called
while already open, since the refresh-in-place now does exactly that.

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>
EOF
)"
```

## Spec Coverage Check

- `recalcFromAttempts` as single source of truth for derived schedule state → Task 1.
- `editAttempt` (change a rating, recalculate) → Task 1 + Task 2 (dropdown).
- `deleteAttempt` (remove an entry, recalculate, clean today's dayLog only) → Task 1 (including the "leave earlier days alone" test) + Task 2 (Delete button).
- Modal refreshes in place after either action → Task 2 Steps 1–2 (the `showModal()` re-entrancy guard plus the `openDetail(p)` re-call).
- Full-revert-to-unseen when the only attempt is deleted → covered by Task 1's second new test.
