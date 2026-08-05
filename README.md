# LC Prep — LeetCode Prep Tracker

A local, free, zero-dependency web app that runs the NeetCode roadmap as a daily
study plan with spaced-repetition blind reviews.

## Quick start

```sh
node server.mjs
```

Then open **http://localhost:4173**. That's it — no npm install, no accounts, no cost.

Keep it running in a terminal tab, or start it on demand; your progress lives in
`data/state.json` either way.

## What it does

- **2–3 new problems per day** (configurable), strictly in NeetCode roadmap order:
  Arrays & Hashing → Two Pointers → Sliding Window → Stack → … → Bit Manipulation.
  Uses the NeetCode 150 by default; switch to all 420 NeetCode problems in Settings.
- **Blind reviews on a customizable spaced-repetition ladder** (default
  3 → 7 → 30 days, editable in Settings). Every 3rd day is a Review Day
  (also customizable). Review cards hide your notes and the solution link
  until you reveal them — you re-solve from scratch and rate yourself:
  **Didn't solve it myself** (resets to the first step), **Struggled**
  (re-reviews at the same step), or **Solved it myself** (advances).
  Clearing the top rung marks a problem **Mastered**.
- **Per-problem timer, notes, and a one-line "gotcha"** field (the pattern/trick
  you'll actually remember).
- **LeetCode sync**: enter your username in Settings and it pulls your 20 most
  recent accepted submissions from LeetCode's public GraphQL API and marks
  matching roadmap problems solved. Username only — no login, no cookies.
- **NeetCode sync**: paste the `owner/repo` of your NeetCode "push to GitHub"
  repo (a NeetCode account feature) and it matches solved problems by exact
  folder name via GitHub's public API — no login, no tokens. NeetCode has no
  public progress API, so this only catches problems whose NeetCode-internal
  slug happens to match LeetCode's slug (roughly 60% in practice); the rest
  can be marked solved by hand.
- **Direct links** to each problem on LeetCode and its free NeetCode video solution.
- **Learn each topic from the Roadmap**: expand any topic (Two Pointers, Stack, …)
  to see a one-line explanation plus the best free video walkthrough (NeetCode) and
  written guide (Tech Interview Handbook / GeeksforGeeks) for that pattern. Links
  only — nothing is fetched until you click, so the strict CSP stays intact.
- **Stats**: streak, progress by topic/difficulty, 14-day review forecast.
- **Resources tab**: curated free interview-prep resources (system design,
  behavioral, mocks) plus distilled community advice.
- **Add any LeetCode problem**: paste a problem URL or slug in the Problems tab —
  it's fetched from LeetCode and joins your review system (without disturbing
  the roadmap order; find it under Today → "Added by you").
- **Activity heatmap** (GitHub-style) and a **downloadable progress card** PNG
  to share with study buddies — both on the Stats tab.
- **Export/import** JSON backups from Settings.

## Where your data lives

`data/state.json` (with a `.bak` of the previous save). Nothing leaves your
machine except the sync request to `leetcode.com` when you press Sync.

## Tests

```sh
node --test test/*.mjs
```

Covers the scheduling engine (assignment order, review ladder, streaks,
forecasts) and the server's API + security behavior.

## Security design

- Server binds to **127.0.0.1 only** and rejects requests with a non-localhost
  `Host` header (DNS-rebinding guard).
- Mutating endpoints require `Content-Type: application/json` and reject
  cross-site `Origin`s.
- Strict Content-Security-Policy (`default-src 'self'`, no inline script/style,
  no eval); all user text is rendered as text nodes, never HTML.
- Static serving is confined to `public/` with path-traversal protection.
- The LeetCode proxy sends one fixed query; the only client input is a
  regex-validated username. The NeetCode/GitHub proxy is the same pattern:
  a fixed `api.github.com` URL template with a regex-validated `owner/repo`.
  No arbitrary URLs are ever fetched.
- State writes are size-capped, structure-checked, and atomic (tmp + rename)
  with a rotating backup.
- Zero npm dependencies — nothing to supply-chain-attack, nothing to update.

## Files

| Path | What it is |
|---|---|
| `server.mjs` | Zero-dependency Node server (static + state + LeetCode proxy) |
| `public/app.js` | The UI (vanilla JS SPA) |
| `public/scheduler.js` | Scheduling engine (pure functions, unit-tested) |
| `public/problems.js` | NeetCode roadmap dataset (420 problems, 18 topics) |
| `public/resources.js` | Curated resources + community tips |
| `test/` | Scheduler unit tests + server integration/security tests |
| `data/` | Your progress (gitignored) |
