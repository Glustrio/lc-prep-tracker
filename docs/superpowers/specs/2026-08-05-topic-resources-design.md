# Per-Topic Learning Resources — Design

**Date:** 2026-08-05
**Status:** Approved (brainstorming)

## Problem

The Roadmap tab lists the 18 NeetCode topics (Arrays & Hashing → … → Bit
Manipulation) and, when a topic is expanded, its problems. But there is nowhere
in the roadmap to *learn* a topic — a user who doesn't yet understand "Two
Pointers" or "Stack" has to leave the app to find a good explainer. The global
Resources tab is not topic-specific.

## Goal

For each of the 18 roadmap topics, surface the single best **free video
walkthrough** and best **free written guide**, inline in the Roadmap tab, so a
learner can watch/read before attempting that topic's problems.

## Non-goals

- No embedded/inline video players. The app's defining feature (per README) is a
  strict CSP (`default-src 'self'`, no `frame-src`) and "nothing leaves your
  machine" while browsing. Embedding YouTube would require relaxing the CSP and
  adding third-party origins. **Decision: curated links only**, opened in a new
  tab — identical to how the app already links to NeetCode videos (`app.js:433`).
- No new npm dependencies. The app is zero-dependency; this stays true.
- No changes to `server.mjs` or the CSP.

## Approach

### Data (`public/resources.js`)

Add a `TOPIC_RESOURCES` object keyed by the exact topic strings in `TOPICS`
(defined in `public/problems.js`). Every one of the 18 topics has an entry.

```js
export const TOPIC_RESOURCES = {
  "Two Pointers": {
    blurb:   "One line: what the pattern is and when to reach for it.",
    video:   { name: "NeetCode — Two Pointers", url: "https://www.youtube.com/watch?v=…" },
    article: { name: "Tech Interview Handbook — Two Pointers", url: "https://www.techinterviewhandbook.org/…" },
  },
  // … all 18 topics
};
```

- `blurb` — one plain-text sentence (rendered as a text node).
- `video` / `article` — `{ name, url }`. Both free. `url` must be an
  `https://` link that has been verified to resolve.
- A topic entry may omit `video` or `article` only if no strong free resource
  exists; the UI renders whichever are present.

### Research + verification (the emphasis of the request)

Before writing the data, run a research pass over all 18 topics that:
1. Finds the strongest **free** video and **free** article per topic, preferring
   well-established sources (NeetCode, Tech Interview Handbook, and reputable
   topic-specific deep-dives).
2. **Independently verifies every URL resolves** (HTTP 200) and the source is
   reputable — no guessed or hallucinated links. Any URL that fails is replaced
   or dropped.

### UI (`public/app.js`, `roadmap()` ~line 295)

When a topic card is expanded, render a **"Learn this topic"** panel *above* the
existing problem list:
- the `blurb` line,
- a **▶ Watch** link (if `video` present),
- a **📖 Read** link (if `article` present).

Both links: `target="_blank" rel="noopener noreferrer"`. Built with the existing
`el()` helper, so all text is inserted as text nodes (XSS-safe, CSP-safe). If a
topic has no `TOPIC_RESOURCES` entry, the panel is skipped — the roadmap still
works exactly as before.

### Styling (`public/style.css`)

A few rules for the `.topic-learn` panel, reusing existing `.sub` / `.res-name`
tokens. No layout risk to other views.

## Data flow

`TOPIC_RESOURCES` (static, imported in `app.js`) → looked up by `t.topic` inside
the existing roadmap render loop → rendered inline. No server, network, or state
involvement. Purely additive to the client bundle.

## Error handling / edge cases

- Missing topic entry → panel skipped (no crash).
- Missing `video` or `article` within an entry → that link omitted.
- Links are inert until clicked; nothing is fetched while browsing (preserves the
  local/private model).

## Testing

- `node --test test/*.mjs` stays green (baseline 42 passing). This is a
  client-render + static-data change; no server/scheduler logic changes.
- Add a lightweight data-integrity check (in an existing or new test file) that
  every key in `TOPIC_RESOURCES` is a member of `TOPICS`, and every present
  `url` is a well-formed `https://` string.
- Manual smoke test: `node server.mjs`, expand several topics, confirm the panel
  renders and links open.

## Delivery

Feature branch `feature/topic-resources` → push → open PR against `main` for
review. Not merged to the default branch without the user's approval.
