# NeetCode sync + configurable review ladder

Date: 2026-08-02
Status: Approved

## Problem

Two requests from Gordon:

1. Sync solved-problem status from NeetCode as well as LeetCode.
2. Rework the spaced-repetition review ladder to be explicit and customizable:
   first solve → review in 3 days (customizable) → if solved again, 7 days →
   then 30 days. Add an explicit "I didn't actually solve it on my own" option
   for a review; choosing it resets the ladder back to the first step (3 days).
   Mid-conversation addition: keep "Struggled" as a third review outcome
   alongside solved/didn't-solve.

## Research findings that shaped the design

- **NeetCode has no public API** for a user's solved-problem list (unlike
  LeetCode's public GraphQL). A true login-free auto-sync isn't possible the
  same way LeetCode sync works.
- NeetCode does have a **"push to GitHub" feature**: if a user connects
  GitHub, their submissions get committed to a repo they own, one folder per
  problem (`<topic>/<neetcode-slug>/submission-N.<ext>`).
- Verified against a real public example repo
  (`begalievn/neetcode-submissions`): NeetCode's internal slugs frequently
  **do not match LeetCode's slugs** (`anagram-groups` vs `group-anagrams`,
  `buy-and-sell-crypto` vs `best-time-to-buy-and-sell-stock`, etc.), and there
  is no public mapping table anywhere (checked NeetCode's own roadmap source
  JSON — it only carries the LeetCode slug). Exact-slug matching against that
  repo's 139 problem folders hit our 420-entry problem list on **80 (58%)**.
  Fuzzy title-matching could close some of the gap but risks silently
  matching the *wrong* problem (e.g. NeetCode's own "Two Integer Sum" intro
  exercise vs. LeetCode's "Two Sum").
- Decision (confirmed with Gordon): build the GitHub-repo sync, but match by
  **exact slug only**. Incomplete-but-correct beats complete-but-sometimes-wrong.

## Design

### 1. Configurable review ladder

- `scheduler.js` exports a new default `DEFAULT_REVIEW_STEPS = [3, 7, 30]`
  (replacing the fixed `REVIEW_STEPS = [3, 7, 14, 30, 60]`).
- New setting: `state.settings.reviewSteps` — an array of exactly 3 positive
  integers, strictly ascending. `sanitizeState()` validates this (integers,
  1–180 range, ascending order); falls back to the default on any violation.
- A `reviewSteps(state)` helper returns `state.settings.reviewSteps`,
  guaranteed valid shape after sanitization. All scheduling functions
  (`recordSolve`, `recordReview`, `recordSyncedSolve`,
  `restaggerOverdueSynced`) read from this helper instead of the old
  constant.
- **No retroactive rescheduling.** Existing `nextReview` dates already on the
  calendar are left untouched when the ladder changes; only the *next* rating
  a user gives uses the new step values. The existing `step` clamp in
  `sanitizeState` (`Math.min(steps.length - 1, ...)`) naturally migrates old
  5-step-ladder progress onto the new 3-step ladder: anyone who was on the
  old 14/30/60-day tiers lands on the new top (30-day/mastery) tier, which is
  consistent with where they already were (deep into spaced repetition).

### 2. Review ratings: three outcomes, not four

- Blind-review cards (`problemCard` with `review: true`) show three buttons
  instead of the current four:
  - **Didn't solve it myself** (`RATINGS.AGAIN`) — `step` resets to 0,
    `nextReview = today + reviewSteps[0]`. Status stays `solved` (not wiped
    back to `unseen`).
  - **Struggled** (`RATINGS.HARD`) — `step` unchanged, `nextReview = today +
    reviewSteps[step]` (re-reviews at the *same* tier rather than advancing
    or resetting).
  - **Solved it myself** (`RATINGS.GOOD`) — `step` advances by 1 (capped at
    the last index), `nextReview = today + reviewSteps[step]`. Reaching the
    last step sets `status = 'mastered'`.
  - `RATINGS.EASY` is no longer produced by the review UI, but `recordReview`
    still treats it as an "advance" outcome defensively (old saved data may
    contain it in history).
- First-solve cards (`review: false`, i.e. new roadmap/custom problems) are
  **unchanged**: still 4 buttons (Failed/Struggled/Solved/Easy), still using
  `RATING_LABELS`/`RATING_HINTS` as today. This isn't part of the review
  ladder rework — the user asked to keep it as-is.
- `recordReview`'s branching collapses to: `AGAIN` → reset,
  `HARD` → stay, everything else → advance. This is a smaller diff from the
  current implementation than it looks — the old code already had
  AGAIN/HARD/advance branches; the "advance" branch just stops special-casing
  EASY as a double-jump, and AGAIN's reset now goes to `reviewSteps[0]`
  instead of a hardcoded 2 days.

### 3. Settings UI additions

In the existing "Study plan" card, add a "Review ladder" sub-section with
three number inputs (min 1, max 180): "First review", "Second review",
"Mastery review". On save, `sanitizeState`-equivalent validation runs
client-side too (reject/clamp non-ascending values with a toast, mirroring
the existing start-date validation pattern) before the value is persisted.

### 4. NeetCode GitHub sync

**Server** — new endpoint `POST /api/neetcode-sync`, body `{ repo: "owner/repo" }`:
- Validate `repo` against a strict GitHub owner/repo charset regex (rejects
  anything that isn't `[A-Za-z0-9-]{1,39}/[A-Za-z0-9._-]{1,100}`). This is the
  only user input and it's baked into a fixed `https://api.github.com/...`
  URL template — no SSRF surface, same pattern as the existing
  slug-validated `/api/problem-info`.
- `GET https://api.github.com/repos/{repo}` to resolve the default branch
  (404 → friendly "repo not found or private" error).
- `GET https://api.github.com/repos/{repo}/git/trees/{default_branch}?recursive=1`
  with `Accept: application/vnd.github+json` and a `User-Agent` header
  (GitHub requires one), 15s timeout — same shape as the existing
  `leetcodeGraphQL` helper.
- Extract every tree entry of `type: "tree"` whose path has exactly two
  segments (`<topic>/<problem-folder>`) — that second segment is the
  candidate slug. Return the deduped list of slugs to the client as
  `{ folders: string[] }`. No matching happens server-side (server has no
  problem dataset); this mirrors how `/api/sync` already hands raw LeetCode
  submission data to the client for matching.

**Client** — new "NeetCode sync" card in Settings, same shape as the existing
LeetCode sync card:
- Text input for `owner/repo`, "Sync now" button, status line.
- On click: POST to `/api/neetcode-sync`, then for each returned folder slug,
  look it up in `bySlug`; if found and the problem is still `unseen`, call
  `recordSyncedSolve(state, id, todayISO(), todayISO(), 'neetcode')`.
- Toast + status line report both numbers honestly: "Found N folders in your
  NeetCode repo — M matched and marked solved (exact slug match only; NeetCode
  uses different internal names for some problems, so not everything will
  auto-match)."
- Settings copy states the caveat up front, not just in the result toast.

### 5. Data model changes

- `defaultState().settings` gains `reviewSteps: [3, 7, 30]` and
  `neetcodeRepo: ''`.
- `defaultState()` gains `lastNeetcodeSync: null` (sibling to `lastSync`).
- `sanitizeState()` validates both new settings fields (falls back to
  defaults on anything malformed) and passes through `lastNeetcodeSync`
  (string or null, same pattern as `lastSync`).
- `recordSyncedSolve(state, id, dateISO, today, source = 'leetcode')` gains
  an optional 5th parameter; the attempt record gets `source: 'leetcode' |
  'neetcode'`. Existing call sites (LeetCode sync) are unaffected since the
  parameter defaults to `'leetcode'`. Problem history display
  (`RATING_LABELS`/attempt rendering) shows `⇄ synced (NeetCode)` vs
  `⇄ synced` accordingly.

### 6. Testing

- `test/scheduler.test.mjs`: update existing ladder/rating tests for the new
  3-step default and 3-outcome `recordReview` (replacing the old
  AGAIN/HARD/GOOD/EASY 4-branch assertions). Add tests for: customizable
  `reviewSteps` via settings, `sanitizeState` validation/fallback for
  `reviewSteps` and `neetcodeRepo`, the "Struggled stays at same tier"
  behavior, and `recordSyncedSolve`'s `source` tagging.
- `test/server.test.mjs`: add format-validation tests for
  `/api/neetcode-sync` (bad `owner/repo` shapes → 400), following the same
  no-live-network-call pattern already used for `/api/sync` and
  `/api/problem-info`'s validation tests.

## Out of scope

- Fuzzy/manual slug-mapping for the other 42% of NeetCode problems.
- Any NeetCode integration that requires the user to log in or share
  cookies/tokens.
- Changing the unrelated "new problems per day" / "review day cadence"
  settings (already covered by a prior change).
