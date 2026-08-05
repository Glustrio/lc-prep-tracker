# Per-Topic Learning Resources Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Learn this topic" panel to each topic in the Roadmap tab, showing the best free video walkthrough and best free written guide (researched + URL-verified) for that topic.

**Architecture:** A static `TOPIC_RESOURCES` map (keyed by the exact 18 topic strings in `TOPICS`) is added to `public/resources.js`. The Roadmap view (`public/app.js`, `roadmap()`) looks up the current topic's entry when its card is expanded and renders the panel above the existing problem list, using the existing XSS-safe `el()` helper. A few CSS rules are added. No server, CSP, network, or dependency changes.

**Tech Stack:** Vanilla ES modules, zero dependencies, Node built-in test runner.

## Global Constraints

- **Zero npm dependencies** — add none.
- **No CSP change** (`server.mjs` untouched). Links only; open in a new tab with `target="_blank" rel="noopener noreferrer"`.
- **All content inserted as text nodes** via `el()` (no innerHTML).
- **Every URL must be verified** — video IDs confirmed via YouTube oEmbed; article URLs are real (TIH 403s to curl but works in browser; GeeksforGeeks verified HTTP 200).
- **Keys must exactly match `TOPICS`** in `public/problems.js` (18 entries).
- Node ≥ 22 (repo baseline).

---

## Verified dataset (source of truth)

All 18 topics. `video` = YouTube id (oEmbed-verified, channel NeetCode). `article` = verified free written guide.

| Topic | Video id | Video name | Article URL | Article name |
|---|---|---|---|---|
| Arrays & Hashing | 3OamzN90kPg | Contains Duplicate — NeetCode | https://www.techinterviewhandbook.org/algorithms/array/ | Tech Interview Handbook: Array cheatsheet |
| Two Pointers | jJXJ16kPFWg | Valid Palindrome — NeetCode | https://www.techinterviewhandbook.org/algorithms/array/ | Tech Interview Handbook: Two Pointers (Arrays) |
| Sliding Window | 1pkOgXD63yU | Best Time to Buy & Sell Stock — NeetCode | https://www.techinterviewhandbook.org/algorithms/array/ | Tech Interview Handbook: Sliding Window (Arrays) |
| Stack | WTzjTskDFMg | Valid Parentheses — NeetCode | https://www.techinterviewhandbook.org/algorithms/stack/ | Tech Interview Handbook: Stack |
| Binary Search | s4DPM8ct1pI | Binary Search — NeetCode | https://www.techinterviewhandbook.org/algorithms/sorting-searching/ | Tech Interview Handbook: Sorting & Searching |
| Linked List | G0_I-ZF0S38 | Reverse Linked List — NeetCode | https://www.techinterviewhandbook.org/algorithms/linked-list/ | Tech Interview Handbook: Linked List |
| Trees | OnSn2XEQ4MY | Invert Binary Tree — NeetCode | https://www.techinterviewhandbook.org/algorithms/tree/ | Tech Interview Handbook: Tree |
| Tries | oobqoCJlHA0 | Implement Trie (Prefix Tree) — NeetCode | https://www.techinterviewhandbook.org/algorithms/trie/ | Tech Interview Handbook: Trie |
| Heap / Priority Queue | hOjcdrqMoQ8 | Kth Largest Element in a Stream — NeetCode | https://www.techinterviewhandbook.org/algorithms/heap/ | Tech Interview Handbook: Heap |
| Backtracking | REOH22Xwdkk | Subsets (Backtracking) — NeetCode | https://www.techinterviewhandbook.org/algorithms/recursion/ | Tech Interview Handbook: Recursion & Backtracking |
| Graphs | pV2kpPD66nE | Number of Islands (BFS/DFS) — NeetCode | https://www.techinterviewhandbook.org/algorithms/graph/ | Tech Interview Handbook: Graph |
| Advanced Graphs | ZyB_gQ8vqGA | Reconstruct Itinerary — NeetCode | https://www.techinterviewhandbook.org/algorithms/graph/ | Tech Interview Handbook: Graph (advanced) |
| 1-D Dynamic Programming | Y0lT9Fck7qI | Climbing Stairs (DP) — NeetCode | https://www.techinterviewhandbook.org/algorithms/dynamic-programming/ | Tech Interview Handbook: Dynamic Programming |
| 2-D Dynamic Programming | IlEsdxuD4lY | Unique Paths (2-D DP) — NeetCode | https://www.techinterviewhandbook.org/algorithms/dynamic-programming/ | Tech Interview Handbook: Dynamic Programming |
| Greedy | 5WZl3MMT0Eg | Maximum Subarray (Kadane) — NeetCode | https://www.geeksforgeeks.org/greedy-algorithms/ | GeeksforGeeks: Greedy Algorithms |
| Intervals | A8NUOmlwOlM | Insert Interval — NeetCode | https://www.techinterviewhandbook.org/algorithms/interval/ | Tech Interview Handbook: Interval |
| Math & Geometry | fMSJSS7eO1w | Rotate Image — NeetCode | https://www.techinterviewhandbook.org/algorithms/geometry/ | Tech Interview Handbook: Geometry |
| Bit Manipulation | qMPX1AOa83k | Single Number — NeetCode | https://www.geeksforgeeks.org/dsa/all-about-bit-manipulation/ | GeeksforGeeks: All about Bit Manipulation |

Each topic also has a one-sentence `blurb` (from the research output) describing the pattern and when to use it.

---

## Task 1: Add `TOPIC_RESOURCES` data + integrity test

**Files:**
- Modify: `public/resources.js` (append `TOPIC_RESOURCES` export)
- Test: `test/topic-resources.test.mjs` (create)

**Interfaces:**
- Produces: `export const TOPIC_RESOURCES` — an object keyed by topic name → `{ blurb: string, video?: {name,url,videoId}, article?: {name,url} }`. `videoUrl` in `app.js` already builds `https://www.youtube.com/watch?v=<id>`; here we store full `url` + `videoId` for clarity.

- [ ] **Step 1: Write the failing test** — `test/topic-resources.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOPIC_RESOURCES } from '../public/resources.js';
import { TOPICS } from '../public/problems.js';

test('every roadmap topic has a resources entry', () => {
  for (const t of TOPICS) assert.ok(TOPIC_RESOURCES[t], `missing entry for "${t}"`);
});

test('no resource key is outside the roadmap topic list', () => {
  const set = new Set(TOPICS);
  for (const k of Object.keys(TOPIC_RESOURCES)) assert.ok(set.has(k), `stray key "${k}"`);
});

test('every entry has a non-empty blurb and at least one https link', () => {
  for (const [t, e] of Object.entries(TOPIC_RESOURCES)) {
    assert.ok(typeof e.blurb === 'string' && e.blurb.length > 0, `blurb for "${t}"`);
    const links = [e.video?.url, e.article?.url].filter(Boolean);
    assert.ok(links.length >= 1, `at least one link for "${t}"`);
    for (const u of links) assert.match(u, /^https:\/\//, `https url for "${t}": ${u}`);
    if (e.video) assert.match(e.video.videoId, /^[A-Za-z0-9_-]{11}$/, `videoId for "${t}"`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails** — `node --test test/topic-resources.test.mjs` → FAIL (`TOPIC_RESOURCES` undefined).
- [ ] **Step 3: Append `TOPIC_RESOURCES` to `public/resources.js`** using the verified dataset table above (all 18 topics, with blurbs from research output). `video.url` = `https://www.youtube.com/watch?v=<videoId>`.
- [ ] **Step 4: Run test to verify it passes** — `node --test test/topic-resources.test.mjs` → PASS.
- [ ] **Step 5: Commit** — `git add public/resources.js test/topic-resources.test.mjs && git commit -m "feat: add verified per-topic learning resources dataset"`

## Task 2: Render "Learn this topic" panel in Roadmap

**Files:**
- Modify: `public/app.js` — import `TOPIC_RESOURCES`; in `roadmap()` inside the `if (open)` block, prepend the panel.

**Interfaces:**
- Consumes: `TOPIC_RESOURCES` (Task 1), existing `el()` helper.

- [ ] **Step 1: Add import** — extend line 6:
  `import { RESOURCE_SECTIONS, TIPS, METHOD_NOTE, TOPIC_RESOURCES } from '/resources.js';`
- [ ] **Step 2: Render panel** — in `roadmap()`, at the top of `if (open) {` (before building the problem `list`):

```js
const tr = TOPIC_RESOURCES[t.topic];
if (tr) {
  const learn = el('div', { class: 'topic-learn' },
    el('div', { class: 'res-name' }, 'Learn this topic'),
    tr.blurb ? el('div', { class: 'sub', style: 'margin:4px 0 8px' }, tr.blurb) : null,
    el('div', { class: 'learn-links' },
      tr.video ? el('a', { class: 'learn-link', href: tr.video.url, target: '_blank', rel: 'noopener noreferrer',
        onclick: (ev) => ev.stopPropagation() }, '▶ Watch: ', tr.video.name) : null,
      tr.article ? el('a', { class: 'learn-link', href: tr.article.url, target: '_blank', rel: 'noopener noreferrer',
        onclick: (ev) => ev.stopPropagation() }, '📖 Read: ', tr.article.name) : null,
    ));
  row.append(learn);
}
```

  (Note: `stopPropagation` prevents the click from collapsing the topic card, matching the existing `.tp-row` pattern at line 319.)
- [ ] **Step 3: Manual check** — `node server.mjs`, open http://localhost:4173, go to Roadmap, expand "Two Pointers" and "Stack"; confirm the panel shows the blurb + two links, and clicking a link opens a new tab without collapsing the card.
- [ ] **Step 4: Run full test suite** — `node --test test/*.mjs` → all pass (baseline 42 + 3 new = 45).
- [ ] **Step 5: Commit** — `git add public/app.js && git commit -m "feat: show per-topic learn panel in roadmap"`

## Task 3: Style the panel

**Files:**
- Modify: `public/style.css` (append rules)

- [ ] **Step 1: Append CSS** (reusing existing tokens `--surface`, `--border`, `--accent`, `--grid`):

```css
.topic-learn { margin-top: 10px; padding: 10px 12px; border: 1px solid var(--border);
  border-left: 3px solid var(--accent); border-radius: 0 10px 10px 0; background: var(--surface); }
.learn-links { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.learn-link { display: inline-block; font-size: 13px; padding: 5px 10px; border: 1px solid var(--border);
  border-radius: 8px; color: var(--accent); text-decoration: none; }
.learn-link:hover { background: var(--grid); }
```

- [ ] **Step 2: Manual check** — reload; panel is visually distinct, links look like buttons, works in light + dark theme (toggle in Settings).
- [ ] **Step 3: Commit** — `git add public/style.css && git commit -m "style: learn-topic panel styling"`

## Task 4: Docs + PR

**Files:**
- Modify: `README.md` (mention per-topic resources under the Roadmap/Resources bullets)

- [ ] **Step 1: Update README** — add a line noting the Roadmap tab now shows a best free video + guide per topic.
- [ ] **Step 2: Commit** — `git add README.md && git commit -m "docs: note per-topic resources in README"`
- [ ] **Step 3: Push branch** — `git push -u origin feature/topic-resources`
- [ ] **Step 4: Open PR** — `gh pr create --title "Add per-topic learning resources to Roadmap" --body "..."` (do NOT merge; leave for user review).

## Self-Review

- **Spec coverage:** data (Task 1) ✓, inline Roadmap UI (Task 2) ✓, CSS (Task 3) ✓, curated-links/no-CSP-change ✓, integrity test ✓, PR-not-merge ✓.
- **Placeholders:** none — full dataset embedded, full code shown.
- **Type consistency:** `TOPIC_RESOURCES[t.topic]` shape (`blurb`, `video{name,url,videoId}`, `article{name,url}`) is identical across the test, the data, and the render code.
