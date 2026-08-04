# Editable attempt history

Date: 2026-08-04
Status: Approved

## Problem

Rating buttons (first-solve and review) are one-shot: a misclick — e.g.
hitting "Solved it myself" instead of "Struggled" — permanently pushes an
attempt and reschedules the problem, with no way to fix it. Gordon wants to
edit or delete any entry in a problem's attempt history and have the
schedule reflect the correction.

## Design

### `recalcFromAttempts(state, id)` — new, `public/scheduler.js`

Recomputes `status`/`step`/`nextReview`/`lastSolved` from scratch by
replaying `state.problems[id].attempts` in order, using the exact same
per-attempt transition rules already in `recordSolve`/`recordReview`
(non-blind attempt → first-solve rules; blind attempt → AGAIN resets,
HARD stays, else advances). Empty attempts array → problem reverts fully
to `unseen`/`step 0`/`nextReview null`. This is the only place schedule
state is derived from history, so both functions below are thin wrappers
around it and can never drift from what the history actually says.

### `editAttempt(state, id, index, rating)` — new

Replaces `attempts[index].rating`, then calls `recalcFromAttempts`.

### `deleteAttempt(state, id, index, today = todayISO())` — new

Removes `attempts[index]`, then calls `recalcFromAttempts`. If the removed
attempt's `date === today`, also removes `id` from today's `dayLog` bucket
(`doneReviews` if it was blind, `doneNew` otherwise) so the "done today"
UI and quota count stay correct. Edits/deletes of attempts from earlier
days leave `dayLog` untouched — not retroactively rewriting historical
daily-quota bookkeeping is an intentional scope limit, not an oversight.

### UI — `public/app.js`, `openDetail`'s History section

Each attempt row gains:
- A `<select>` pre-filled with the attempt's current rating (options are
  `REVIEW_OUTCOMES` for blind attempts, the existing 4-option set for
  non-blind ones). `onchange` calls `editAttempt`, saves, and re-renders
  the modal in place.
- A **Delete** button, `confirm()`-gated (matches the existing "Remove
  problem" pattern elsewhere in the modal), that calls `deleteAttempt`,
  saves, and re-renders the modal in place.

Row index passed to `editAttempt`/`deleteAttempt` is the index into the
live (un-reversed) `attempts` array — the display list is reversed
(newest first) but must carry the original index through, not the
display position.

### Testing

New `scheduler.test.mjs` cases: editing a rating recalculates correctly;
deleting the only attempt reverts a problem to `unseen`; deleting a
middle attempt out of three recalculates the ladder from the two that
remain; deleting today's attempt clears it from `dayLog`; deleting a
back-dated attempt leaves `dayLog` alone.

## Out of scope

- Editing/reverting `dayLog` for non-today entries.
- Undo for notes/gotcha text edits (unrelated to rating history).
- A generic multi-level undo stack — this is direct history editing, not
  an undo command.
