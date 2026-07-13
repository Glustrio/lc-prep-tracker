// Scheduling engine: daily new-problem picks + spaced-repetition blind reviews.
// Pure functions over the state object; used by the browser app and node tests.

export const REVIEW_STEPS = [3, 7, 14, 30, 60]; // days until next blind review, by step
export const RATINGS = { AGAIN: 0, HARD: 1, GOOD: 2, EASY: 3 };

// ---- date helpers (local-time ISO dates, YYYY-MM-DD) ----

export function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO() {
  return toISODate(new Date());
}

export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + n);
  return toISODate(dt);
}

export function daysBetween(fromISO, toISO) {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const a = new Date(y1, m1 - 1, d1);
  const b = new Date(y2, m2 - 1, d2);
  return Math.round((b - a) / 86400000);
}

// ---- state ----

export function defaultState() {
  return {
    version: 1,
    settings: {
      startDate: todayISO(),
      newPerDay: 3,        // 2 or 3
      reviewEvery: 3,      // "every 3rd day" cadence
      listMode: 'core',    // 'core' (NeetCode 150) or 'all'
      username: '',
      theme: 'auto',
    },
    problems: {},          // id -> { status, step, nextReview, lastSolved, attempts:[], notes, gotcha }
    dayLog: {},            // dateISO -> { assigned:[ids], doneNew:[ids], doneReviews:[ids] }
    custom: [],            // user-added problems: { id, num, title, slug, topic, difficulty, core:false, custom:true }
    lastSync: null,
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function asDate(v, fallback) {
  return typeof v === 'string' && DATE_RE.test(v) ? v : fallback;
}

// Normalize untrusted state (imported backups, old versions, hand-edited
// files) into a shape every view can safely render. Never throws.
export function sanitizeState(raw) {
  const d = defaultState();
  if (!raw || typeof raw !== 'object') return d;
  const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  d.settings.startDate = asDate(s.startDate, d.settings.startDate);
  if (d.settings.startDate > todayISO()) d.settings.startDate = todayISO();
  d.settings.newPerDay = Number.isInteger(s.newPerDay) && s.newPerDay >= 1 && s.newPerDay <= 10 ? s.newPerDay : 3;
  d.settings.reviewEvery = Number.isInteger(s.reviewEvery) && s.reviewEvery >= 1 && s.reviewEvery <= 7 ? s.reviewEvery : 3;
  d.settings.listMode = s.listMode === 'all' ? 'all' : 'core';
  d.settings.username = typeof s.username === 'string' ? s.username.slice(0, 40) : '';
  d.settings.theme = ['light', 'dark'].includes(s.theme) ? s.theme : 'auto';

  const probs = raw.problems && typeof raw.problems === 'object' ? raw.problems : {};
  for (const [id, e] of Object.entries(probs)) {
    if (!e || typeof e !== 'object') continue;
    const ent = {
      status: ['solved', 'mastered'].includes(e.status) ? e.status : 'unseen',
      step: Math.min(REVIEW_STEPS.length - 1, Math.max(0, Number.isInteger(e.step) ? e.step : 0)),
      nextReview: asDate(e.nextReview, null),
      lastSolved: asDate(e.lastSolved, null),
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
      notes: typeof e.notes === 'string' ? e.notes : '',
      gotcha: typeof e.gotcha === 'string' ? e.gotcha : '',
    };
    // A solved problem with a lost/garbled review date resurfaces today
    // instead of silently never coming back.
    if (ent.status !== 'unseen' && !ent.nextReview) ent.nextReview = todayISO();
    if (ent.status === 'unseen' && !ent.attempts.length && !ent.notes && !ent.gotcha) continue;
    d.problems[id] = ent;
  }

  const logs = raw.dayLog && typeof raw.dayLog === 'object' ? raw.dayLog : {};
  for (const [date, l] of Object.entries(logs)) {
    if (!DATE_RE.test(date) || !l || typeof l !== 'object') continue;
    const ids = (x) => Array.isArray(x) ? x.filter(v => typeof v === 'string') : [];
    d.dayLog[date] = { assigned: ids(l.assigned), doneNew: ids(l.doneNew), doneReviews: ids(l.doneReviews) };
  }
  const SLUG_RE = /^[a-z0-9-]{1,80}$/;
  if (Array.isArray(raw.custom)) {
    const seen = new Set();
    for (const c of raw.custom) {
      if (!c || typeof c !== 'object') continue;
      if (typeof c.slug !== 'string' || !SLUG_RE.test(c.slug) || seen.has(c.slug)) continue;
      if (typeof c.title !== 'string' || !c.title) continue;
      seen.add(c.slug);
      d.custom.push({
        id: typeof c.id === 'string' ? c.id : `lc-${c.slug}`,
        num: Number.isInteger(c.num) ? c.num : null,
        title: c.title.slice(0, 200),
        slug: c.slug,
        topic: typeof c.topic === 'string' && c.topic ? c.topic.slice(0, 60) : 'Custom',
        difficulty: ['Easy', 'Medium', 'Hard'].includes(c.difficulty) ? c.difficulty : 'Medium',
        video: null,
        core: false,
        custom: true,
      });
    }
  }

  d.lastSync = typeof raw.lastSync === 'string' ? raw.lastSync : null;
  return d;
}

// Activity per day (new solves + reviews) for the trailing `days` window.
export function activityCounts(state, endISO, days) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(endISO, -i);
    const log = state.dayLog[date];
    out.push({ date, count: log ? log.doneNew.length + log.doneReviews.length : 0 });
  }
  return out;
}

export function problemEntry(state, id) {
  if (!state.problems[id]) {
    state.problems[id] = {
      status: 'unseen',    // unseen | solved | mastered
      step: 0,
      nextReview: null,
      lastSolved: null,
      attempts: [],        // { date, rating, blind, minutes }
      notes: '',
      gotcha: '',
    };
  }
  return state.problems[id];
}

// ---- day / cadence ----

export function dayNumber(state, dateISO) {
  return daysBetween(state.settings.startDate, dateISO) + 1;
}

export function isReviewDay(state, dateISO) {
  const n = dayNumber(state, dateISO);
  const every = state.settings.reviewEvery || 3;
  return n > 0 && n % every === 0;
}

// ---- problem list under current mode, roadmap order ----
// User-added custom problems always count, whatever the list mode.

export function activeProblems(state, problems) {
  return state.settings.listMode === 'all' ? problems : problems.filter(p => p.core || p.custom);
}

// ---- daily assignment of new problems (stable within a day) ----

export function assignToday(state, problems, dateISO) {
  const log = state.dayLog[dateISO] || (state.dayLog[dateISO] = { assigned: [], doneNew: [], doneReviews: [] });
  if (log.assigned.length > 0) {
    // Drop any that got solved through other means (e.g. sync) and weren't logged today
    log.assigned = log.assigned.filter(id => {
      const e = state.problems[id];
      return !e || e.status === 'unseen' || log.doneNew.includes(id);
    });
  }
  const quota = state.settings.newPerDay || 3;
  if (log.assigned.length < quota) {
    const taken = new Set(log.assigned);
    for (const p of activeProblems(state, problems)) {
      if (log.assigned.length >= quota) break;
      if (p.custom) continue; // customs are user-paced, not part of the roadmap quota
      const e = state.problems[p.id];
      if (e && e.status !== 'unseen') continue;
      if (taken.has(p.id)) continue;
      log.assigned.push(p.id);
      taken.add(p.id);
    }
  }
  return log;
}

// Pull one extra new problem beyond today's quota.
export function pullExtra(state, problems, dateISO) {
  const log = state.dayLog[dateISO] || (state.dayLog[dateISO] = { assigned: [], doneNew: [], doneReviews: [] });
  const taken = new Set(log.assigned);
  for (const p of activeProblems(state, problems)) {
    if (p.custom) continue;
    const e = state.problems[p.id];
    if (e && e.status !== 'unseen') continue;
    if (taken.has(p.id)) continue;
    log.assigned.push(p.id);
    return p.id;
  }
  return null;
}

// ---- reviews ----

export function dueReviews(state, problems, dateISO) {
  const byId = new Map(problems.map(p => [p.id, p]));
  const due = [];
  for (const [id, e] of Object.entries(state.problems)) {
    if ((e.status === 'solved' || e.status === 'mastered') && e.nextReview && e.nextReview <= dateISO && byId.has(id)) {
      due.push({ id, overdueDays: daysBetween(e.nextReview, dateISO) });
    }
  }
  due.sort((a, b) => b.overdueDays - a.overdueDays);
  return due;
}

export function upcomingReviews(state, problems, dateISO, horizonDays) {
  const byId = new Map(problems.map(p => [p.id, p]));
  const counts = [];
  for (let i = 0; i < horizonDays; i++) counts.push({ date: addDays(dateISO, i), count: 0 });
  const idx = new Map(counts.map((c, i) => [c.date, i]));
  for (const [id, e] of Object.entries(state.problems)) {
    if (!e.nextReview || !byId.has(id)) continue;
    if (e.nextReview <= dateISO) counts[0].count++; // overdue piles onto today
    else if (idx.has(e.nextReview)) counts[idx.get(e.nextReview)].count++;
  }
  return counts;
}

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

// Mark solved externally (LeetCode sync) without a self-rating. The review is
// scheduled from today, not the (possibly months-old) submission date, so a
// first sync doesn't bury the user in overdue reviews.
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

// One-time repair for states created before recordSyncedSolve scheduled from
// today: spread never-reviewed synced solves that are long overdue across the
// coming days (~3 per day) instead of dumping them all on one Review Day.
// Idempotent: repaired entries are no longer >10 days overdue.
export function restaggerOverdueSynced(state, today = todayISO()) {
  let i = 0;
  for (const e of Object.values(state.problems)) {
    if (e.status === 'solved' && e.nextReview && daysBetween(e.nextReview, today) > 10 &&
        e.attempts.length === 1 && e.attempts[0]?.synced) {
      e.nextReview = addDays(today, REVIEW_STEPS[0] + Math.floor(i / 3));
      i++;
    }
  }
  return i;
}

// ---- stats ----

export function streak(state, dateISO) {
  let s = 0;
  let d = dateISO;
  const active = (log) => log && (log.doneNew.length > 0 || log.doneReviews.length > 0);
  if (!active(state.dayLog[d])) d = addDays(d, -1); // today not done yet doesn't break streak
  while (active(state.dayLog[d])) {
    s++;
    d = addDays(d, -1);
  }
  return s;
}

export function topicProgress(state, problems) {
  const topics = [];
  const seen = new Map();
  for (const p of activeProblems(state, problems)) {
    if (!seen.has(p.topic)) {
      seen.set(p.topic, { topic: p.topic, total: 0, solved: 0, mastered: 0 });
      topics.push(seen.get(p.topic));
    }
    const t = seen.get(p.topic);
    t.total++;
    const e = state.problems[p.id];
    if (e && e.status !== 'unseen') t.solved++;
    if (e && e.status === 'mastered') t.mastered++;
  }
  return topics;
}

export function currentTopic(state, problems) {
  for (const p of activeProblems(state, problems)) {
    const e = state.problems[p.id];
    if (!e || e.status === 'unseen') return p.topic;
  }
  return null;
}

export function overallStats(state, problems) {
  const act = activeProblems(state, problems);
  let solved = 0, mastered = 0, attempts = 0, blind = 0;
  const byDiff = { Easy: [0, 0], Medium: [0, 0], Hard: [0, 0] }; // [solved, total]
  for (const p of act) {
    byDiff[p.difficulty][1]++;
    const e = state.problems[p.id];
    if (e) {
      attempts += e.attempts.length;
      blind += e.attempts.filter(a => a.blind).length;
      if (e.status !== 'unseen') { solved++; byDiff[p.difficulty][0]++; }
      if (e.status === 'mastered') mastered++;
    }
  }
  return { total: act.length, solved, mastered, attempts, blind, byDiff };
}
