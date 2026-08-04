import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../public/scheduler.js';

const PROBLEMS = [
  { id: 'a1', title: 'A1', slug: 'a1', topic: 'Arrays', difficulty: 'Easy', core: true },
  { id: 'a2', title: 'A2', slug: 'a2', topic: 'Arrays', difficulty: 'Easy', core: true },
  { id: 'a3', title: 'A3', slug: 'a3', topic: 'Arrays', difficulty: 'Medium', core: true },
  { id: 'a4', title: 'A4', slug: 'a4', topic: 'Arrays', difficulty: 'Medium', core: false },
  { id: 'b1', title: 'B1', slug: 'b1', topic: 'Two Pointers', difficulty: 'Easy', core: true },
  { id: 'b2', title: 'B2', slug: 'b2', topic: 'Two Pointers', difficulty: 'Hard', core: true },
];

function freshState(startDate = '2026-07-01') {
  const s = S.defaultState();
  s.settings.startDate = startDate;
  return s;
}

test('date helpers roundtrip and cross month boundaries', () => {
  assert.equal(S.addDays('2026-07-30', 3), '2026-08-02');
  assert.equal(S.addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(S.daysBetween('2026-07-01', '2026-07-12'), 11);
});

test('day number and every-3rd-day review cadence', () => {
  const s = freshState('2026-07-01');
  assert.equal(S.dayNumber(s, '2026-07-01'), 1);
  assert.equal(S.isReviewDay(s, '2026-07-01'), false);
  assert.equal(S.isReviewDay(s, '2026-07-03'), true);  // day 3
  assert.equal(S.isReviewDay(s, '2026-07-06'), true);  // day 6
  assert.equal(S.isReviewDay(s, '2026-07-05'), false);
});

test('assigns newPerDay problems in roadmap order, stable within the day', () => {
  const s = freshState();
  const log = S.assignToday(s, PROBLEMS, '2026-07-01');
  assert.deepEqual(log.assigned, ['a1', 'a2', 'a3']);
  // Re-running the same day doesn't change the assignment
  const log2 = S.assignToday(s, PROBLEMS, '2026-07-01');
  assert.deepEqual(log2.assigned, ['a1', 'a2', 'a3']);
});

test('core list mode excludes non-150 problems; all mode includes them', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', 2, 10);
  S.recordSolve(s, 'a2', '2026-07-01', 2, 10);
  S.recordSolve(s, 'a3', '2026-07-01', 2, 10);
  const log = S.assignToday(s, PROBLEMS, '2026-07-02');
  assert.deepEqual(log.assigned, ['b1', 'b2']); // skips a4 (not core)
  s.settings.listMode = 'all';
  const s2 = freshState();
  s2.settings.listMode = 'all';
  const logAll = S.assignToday(s2, PROBLEMS, '2026-07-01');
  assert.deepEqual(logAll.assigned, ['a1', 'a2', 'a3']);
});

test('solved problems drop out of next day assignment; next topic reached in order', () => {
  const s = freshState();
  s.settings.newPerDay = 2;
  S.assignToday(s, PROBLEMS, '2026-07-01');
  S.recordSolve(s, 'a1', '2026-07-01', 2, 15);
  S.recordSolve(s, 'a2', '2026-07-01', 1, 25);
  const day2 = S.assignToday(s, PROBLEMS, '2026-07-02');
  assert.deepEqual(day2.assigned, ['a3', 'b1']);
});

test('first solve schedules review: good=3d, struggled=2d', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.GOOD, 10);
  assert.equal(s.problems.a1.nextReview, '2026-07-04');
  S.recordSolve(s, 'a2', '2026-07-01', S.RATINGS.HARD, 30);
  assert.equal(s.problems.a2.nextReview, '2026-07-03');
});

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

test('dueReviews returns overdue first and only due items', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.GOOD, 10); // due 07-04
  S.recordSolve(s, 'a2', '2026-07-02', S.RATINGS.GOOD, 10); // due 07-05
  S.recordSolve(s, 'a3', '2026-07-05', S.RATINGS.GOOD, 10); // due 07-08
  const due = S.dueReviews(s, PROBLEMS, '2026-07-05');
  assert.deepEqual(due.map(x => x.id), ['a1', 'a2']);
  assert.equal(due[0].overdueDays, 1);
});

test('synced solves mark unseen problems but never downgrade existing progress', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.EASY, 5);
  const before = JSON.stringify(s.problems.a1);
  S.recordSyncedSolve(s, 'a1', '2026-07-10', '2026-07-10');
  assert.equal(JSON.stringify(s.problems.a1), before); // unchanged
  S.recordSyncedSolve(s, 'b1', '2026-07-10', '2026-07-10');
  assert.equal(s.problems.b1.status, 'solved');
  assert.equal(s.problems.b1.nextReview, '2026-07-13');
  // A months-old submission schedules from today, not from January.
  S.recordSyncedSolve(s, 'b2', '2026-01-05', '2026-07-10');
  assert.equal(s.problems.b2.nextReview, '2026-07-13');
});

test('restaggerOverdueSynced spreads long-overdue synced reviews ~3/day', () => {
  const s = freshState();
  for (const [id, date] of [['a1', '2026-01-10'], ['a2', '2026-02-01'], ['a3', '2026-03-01'], ['b1', '2026-04-01']]) {
    const e = S.problemEntry(s, id);
    e.status = 'solved';
    e.attempts.push({ date, rating: 2, blind: false, minutes: null, synced: true });
    e.nextReview = S.addDays(date, 3);
  }
  // A recently-due one and a genuinely reviewed one must be left alone.
  S.recordSolve(s, 'a4', '2026-07-05', 2, 10); // due 07-08, only 5d overdue
  const fixed = S.restaggerOverdueSynced(s, '2026-07-13');
  assert.equal(fixed, 4);
  assert.deepEqual(
    ['a1', 'a2', 'a3', 'b1'].map(id => s.problems[id].nextReview),
    ['2026-07-16', '2026-07-16', '2026-07-16', '2026-07-17']);
  assert.equal(s.problems.a4.nextReview, '2026-07-08');
  assert.equal(S.restaggerOverdueSynced(s, '2026-07-13'), 0); // idempotent
});

test('streak counts consecutive active days; today pending does not break it', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', 2, 5);
  S.recordSolve(s, 'a2', '2026-07-02', 2, 5);
  S.recordSolve(s, 'a3', '2026-07-03', 2, 5);
  assert.equal(S.streak(s, '2026-07-03'), 3);
  assert.equal(S.streak(s, '2026-07-04'), 3); // today not done yet
  assert.equal(S.streak(s, '2026-07-06'), 0); // gap on the 4th/5th
});

test('upcomingReviews piles overdue onto today and buckets future dates', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.GOOD, 5); // due 07-04 (overdue)
  S.recordSolve(s, 'a2', '2026-07-03', S.RATINGS.GOOD, 5); // due 07-06
  const fc = S.upcomingReviews(s, PROBLEMS, '2026-07-05', 7);
  assert.equal(fc[0].count, 1); // overdue a1 on today
  assert.equal(fc[1].date, '2026-07-06');
  assert.equal(fc[1].count, 1);
});

test('pullExtra adds the next unseen problem beyond the quota', () => {
  const s = freshState();
  S.assignToday(s, PROBLEMS, '2026-07-01');
  const extra = S.pullExtra(s, PROBLEMS, '2026-07-01');
  assert.equal(extra, 'b1');
  assert.deepEqual(s.dayLog['2026-07-01'].assigned, ['a1', 'a2', 'a3', 'b1']);
});

test('topicProgress and currentTopic track roadmap position', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', 2, 5);
  const tp = S.topicProgress(s, PROBLEMS);
  assert.equal(tp[0].topic, 'Arrays');
  assert.equal(tp[0].solved, 1);
  assert.equal(tp[0].total, 3); // core-only
  assert.equal(S.currentTopic(s, PROBLEMS), 'Arrays');
  S.recordSolve(s, 'a2', '2026-07-01', 2, 5);
  S.recordSolve(s, 'a3', '2026-07-01', 2, 5);
  assert.equal(S.currentTopic(s, PROBLEMS), 'Two Pointers');
});

test('easy first solve starts one rung up (7 days out)', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.EASY, 5);
  assert.equal(s.problems.a1.step, 1);
  assert.equal(s.problems.a1.nextReview, '2026-07-08');
});

test('recordReview clamps a corrupt step instead of producing NaN dates', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-01', S.RATINGS.GOOD, 5);
  s.problems.a1.step = 7; // corrupt (out of range)
  S.recordReview(s, 'a1', '2026-07-04', S.RATINGS.HARD);
  assert.match(s.problems.a1.nextReview, /^\d{4}-\d{2}-\d{2}$/);
  s.problems.a1.step = undefined;
  S.recordReview(s, 'a1', '2026-07-10', S.RATINGS.GOOD);
  assert.match(s.problems.a1.nextReview, /^\d{4}-\d{2}-\d{2}$/);
});

test('sanitizeState survives hostile/corrupt backups', () => {
  // Empty shells
  let st = S.sanitizeState({ settings: {}, problems: {}, dayLog: {} });
  assert.match(st.settings.startDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(st.settings.newPerDay, 3);
  // Every scheduler consumer works on the sanitized result
  S.assignToday(st, PROBLEMS, '2026-07-12');
  S.dueReviews(st, PROBLEMS, '2026-07-12');
  S.streak(st, '2026-07-12');
  S.overallStats(st, PROBLEMS);

  // Null/garbage entries, missing attempts, bad dayLog rows
  st = S.sanitizeState({
    settings: { startDate: 'lol', newPerDay: 99, theme: 9, username: 42 },
    problems: {
      x: null,
      a1: { status: 'solved', step: 99, nextReview: 'NaN-NaN-NaN' },
      a2: { status: 'weird', attempts: 'nope', notes: 5 },
    },
    dayLog: { 'not-a-date': { assigned: 'x' }, '2026-07-01': { assigned: ['a1', 7, null] } },
    lastSync: {},
  });
  assert.equal(st.problems.x, undefined);
  assert.equal(st.problems.a1.step, S.REVIEW_STEPS.length - 1);
  assert.match(st.problems.a1.nextReview, /^\d{4}-\d{2}-\d{2}$/); // resurfaces, never rots
  assert.equal(st.problems.a2, undefined); // unseen + no content dropped
  assert.equal(st.dayLog['not-a-date'], undefined);
  assert.deepEqual(st.dayLog['2026-07-01'].assigned, ['a1']);
  assert.deepEqual(st.dayLog['2026-07-01'].doneNew, []);
  assert.equal(st.settings.username, '');
  assert.equal(st.lastSync, null);
  S.dueReviews(st, PROBLEMS, '2026-07-12');
  S.streak(st, '2026-07-12');

  // Future start date clamps to today
  const future = S.addDays(S.todayISO(), 10);
  st = S.sanitizeState({ settings: { startDate: future }, problems: {}, dayLog: {} });
  assert.equal(st.settings.startDate, S.todayISO());

  // Valid data passes through unchanged
  const good = freshState();
  S.recordSolve(good, 'a1', '2026-07-01', 2, 12);
  good.problems.a1.gotcha = 'hash map';
  const round = S.sanitizeState(JSON.parse(JSON.stringify(good)));
  assert.equal(round.problems.a1.gotcha, 'hash map');
  assert.equal(round.problems.a1.attempts.length, 1);
  assert.equal(round.problems.a1.nextReview, good.problems.a1.nextReview);
});

test('custom problems: never auto-assigned, but reviewed and counted in core mode', () => {
  const s = freshState();
  const withCustom = PROBLEMS.concat([{ id: 'lc-zed', title: 'Zed', slug: 'zed', topic: 'Custom', difficulty: 'Hard', core: false, custom: true }]);
  const log = S.assignToday(s, withCustom, '2026-07-01');
  assert.ok(!log.assigned.includes('lc-zed'));
  assert.equal(S.pullExtra(s, withCustom, '2026-07-01'), 'b1');
  // Solved custom joins the review ladder and shows up as due, even in core mode
  S.recordSolve(s, 'lc-zed', '2026-07-01', S.RATINGS.GOOD, 20);
  const due = S.dueReviews(s, withCustom, '2026-07-04');
  assert.ok(due.some(x => x.id === 'lc-zed'));
  const stats = S.overallStats(s, withCustom);
  assert.equal(stats.solved, 1);
});

test('sanitizeState keeps valid customs and drops junk ones', () => {
  const st = S.sanitizeState({
    settings: {}, problems: {}, dayLog: {},
    custom: [
      { slug: 'design-twitter-ii', title: 'Design Twitter II', difficulty: 'Hard', topic: 'Design', num: 999 },
      { slug: 'BAD SLUG!', title: 'x' },
      { slug: 'no-title' },
      null,
      { slug: 'design-twitter-ii', title: 'dupe' },
    ],
  });
  assert.equal(st.custom.length, 1);
  assert.equal(st.custom[0].id, 'lc-design-twitter-ii');
  assert.equal(st.custom[0].custom, true);
});

test('activityCounts returns a trailing window with zeros for idle days', () => {
  const s = freshState();
  S.recordSolve(s, 'a1', '2026-07-10', 2, 5);
  S.recordSolve(s, 'a2', '2026-07-10', 2, 5);
  S.recordReview(s, 'a1', '2026-07-12', 2);
  const acts = S.activityCounts(s, '2026-07-12', 5);
  assert.equal(acts.length, 5);
  assert.deepEqual(acts.map(a => a.count), [0, 0, 2, 0, 1]);
  assert.equal(acts[0].date, '2026-07-08');
});

test('sanitizeState accepts the widened plan ranges and rejects out-of-range', () => {
  let st = S.sanitizeState({ settings: { newPerDay: 1, reviewEvery: 7 }, problems: {}, dayLog: {} });
  assert.equal(st.settings.newPerDay, 1);
  assert.equal(st.settings.reviewEvery, 7);
  st = S.sanitizeState({ settings: { newPerDay: 99, reviewEvery: 0 }, problems: {}, dayLog: {} });
  assert.equal(st.settings.newPerDay, 3);
  assert.equal(st.settings.reviewEvery, 3);
  // reviewEvery=1: every day is a review day
  const s = S.defaultState();
  s.settings.startDate = '2026-07-01';
  s.settings.reviewEvery = 1;
  assert.equal(S.isReviewDay(s, '2026-07-01'), true);
  assert.equal(S.isReviewDay(s, '2026-07-02'), true);
});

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
