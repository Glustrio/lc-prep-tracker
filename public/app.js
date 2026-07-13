// LeetCode Prep Tracker — UI. All dynamic content is inserted as text nodes
// (never markup), so user input can't become HTML.

import { PROBLEMS, TOPICS } from '/problems.js';
import * as S from '/scheduler.js';
import { RESOURCE_SECTIONS, TIPS, METHOD_NOTE } from '/resources.js';

const byId = new Map(PROBLEMS.map(p => [p.id, p]));
const bySlug = new Map(PROBLEMS.map(p => [p.slug, p]));

let state = null;
let tab = 'today';
const timers = {}; // problem id -> { startedAt, acc, el, iv }

// ---------- tiny DOM helper (XSS-safe: strings become text nodes) ----------
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'class') n.className = v;
    else if (k === 'style') n.style.cssText = v; // CSSOM assignment — allowed under strict CSP
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'value') n.value = v;
    else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'open') { if (v) n.setAttribute(k, ''); }
    else n.setAttribute(k, String(v));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    n.append(kid instanceof Node ? kid : String(kid));
  }
  return n;
}

// ---------- persistence ----------
let saveTimer = null;
async function doSave(keepalive = false) {
  try {
    const r = await fetch('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
      keepalive,
    });
    if (!r.ok) throw new Error('save failed');
  } catch {
    if (!keepalive) toast('⚠️ Could not save — is the server running?');
  }
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; doSave(); }, 350);
}
// Don't lose a rating/note typed just before the tab closes.
window.addEventListener('pagehide', () => {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; doSave(true); }
});

async function loadState() {
  try {
    const r = await fetch('/api/state');
    const j = await r.json();
    if (j.state) return j.state;
  } catch { /* server unreachable */ }
  return null;
}

// ---------- misc ----------
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2600);
}

function applyTheme() {
  const pref = state?.settings.theme || 'auto';
  const dark = pref === 'dark' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

const RATING_LABELS = ['Failed', 'Struggled', 'Solved', 'Easy'];
const RATING_HINTS = [
  'Couldn’t solve — looked at the solution',
  'Solved, but slow or with hints',
  'Solved it properly',
  'Instant — no hesitation',
];

function lcUrl(p) { return `https://leetcode.com/problems/${p.slug}/`; }
function videoUrl(p) { return p.video ? `https://www.youtube.com/watch?v=${p.video}` : null; }
function diffBadge(p) { return el('span', { class: 'badge ' + p.difficulty.toLowerCase() }, p.difficulty); }
function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ---------- timers ----------
function timerFor(id) {
  return timers[id] || (timers[id] = { startedAt: null, acc: 0, el: null, iv: null });
}
function timerSeconds(t) {
  return t.acc + (t.startedAt ? Math.floor((Date.now() - t.startedAt) / 1000) : 0);
}
function timerText(t) {
  const s = timerSeconds(t);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function timerWidget(id) {
  const t = timerFor(id);
  const disp = el('span', { class: 'timer' }, timerText(t));
  t.el = disp;
  const btn = el('button', { class: 'btn', onclick: () => {
    if (t.startedAt) {
      t.acc = timerSeconds(t); t.startedAt = null;
      clearInterval(t.iv); t.iv = null;
      btn.textContent = 'Resume';
    } else {
      t.startedAt = Date.now();
      t.iv = setInterval(() => { if (t.el) t.el.textContent = timerText(t); }, 1000);
      btn.textContent = 'Pause';
    }
  } }, t.startedAt ? 'Pause' : (t.acc ? 'Resume' : 'Start timer'));
  return el('span', {}, disp, ' ', btn);
}

// ---------- views ----------
const VIEWS = { today, roadmap, problems: problemsView, stats, resources, settings };
const TABS = [['today', 'Today'], ['roadmap', 'Roadmap'], ['problems', 'Problems'], ['stats', 'Stats'], ['resources', 'Resources'], ['settings', 'Settings']];

function render() {
  applyTheme();
  if (location.hash.slice(1) !== tab) history.replaceState(null, '', '#' + tab);
  const nav = document.getElementById('nav');
  nav.replaceChildren(...TABS.map(([id, label]) =>
    el('button', { class: tab === id ? 'active' : '', onclick: () => { tab = id; render(); } }, label)));
  const view = document.getElementById('view');
  view.replaceChildren(VIEWS[tab]());
  window.scrollTo(0, 0);
}

// ---------- problem card (today view) ----------
function problemCard(p, { review = false, overdueDays = 0 } = {}) {
  const e = state.problems[p.id];
  const dateISO = S.todayISO();
  const log = state.dayLog[dateISO];
  const doneToday = review ? log?.doneReviews.includes(p.id) : log?.doneNew.includes(p.id);

  const card = el('div', { class: 'card prob-card' });
  const head = el('div', { class: 'prob-head' },
    el('span', { class: 'prob-title' + (doneToday ? ' done' : '') }, p.title),
    diffBadge(p),
    el('span', { class: 'badge topic' }, p.topic),
    review && overdueDays > 0 ? el('span', { class: 'badge overdue' }, `${overdueDays}d overdue`) : null,
  );

  const links = el('span', { class: 'prob-links' },
    el('a', { href: lcUrl(p), target: '_blank', rel: 'noopener noreferrer' }, 'Solve on LeetCode ↗'));
  head.append(links);
  card.append(head);

  if (doneToday) {
    card.append(el('div', { class: 'prob-body' },
      el('span', { class: 'done-msg' }, review ? '✓ Reviewed today' : '✓ Done today'),
      el('button', { class: 'btn ghost', onclick: () => openDetail(p) }, 'Notes & history')));
    return card;
  }

  const body = el('div', { class: 'prob-body' }, timerWidget(p.id));
  card.append(body);

  // For blind reviews: video + notes stay hidden until revealed.
  const hidden = el('div', {});
  const vids = videoUrl(p);
  const helpBits = el('span', { class: 'prob-links' },
    vids ? el('a', { href: vids, target: '_blank', rel: 'noopener noreferrer' }, 'Video solution ↗') : null,
    el('button', { class: 'btn ghost', onclick: () => openDetail(p) }, e?.notes || e?.gotcha ? 'Your notes' : 'Notes'),
  );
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
}

// ---------- Today ----------
function today() {
  const d = S.todayISO();
  const dayNum = S.dayNumber(state, d);
  const reviewDay = S.isReviewDay(state, d);
  const log = S.assignToday(state, PROBLEMS, d);
  save();

  const due = S.dueReviews(state, PROBLEMS, d);
  const doneReviews = log.doneReviews.length;
  const streak = S.streak(state, d);

  const root = el('div', {});
  root.append(el('div', { class: 'day-hero' },
    el('span', { class: 'day-num' }, `Day ${dayNum}`),
    reviewDay ? el('span', { class: 'badge review-day' }, 'REVIEW DAY') : null,
    el('span', { class: 'sub' }, new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
    el('span', { class: 'sub' }, `🔥 ${streak}-day streak`),
  ));

  const curTopic = S.currentTopic(state, PROBLEMS);
  if (curTopic) root.append(el('div', { class: 'sub' }, 'Current topic: ', el('strong', {}, curTopic)));

  // Reviews first — they're the part that compounds.
  if (due.length || doneReviews) {
    root.append(el('h2', {}, `Blind reviews`, ' ', el('span', { class: 'sub' }, `${doneReviews} done · ${due.length} due`)));
    if (reviewDay && due.length) root.append(el('div', { class: 'sub' }, 'Solve these from scratch — no notes, no solutions, honest ratings.'));
    for (const { id, overdueDays } of due) {
      const p = byId.get(id);
      if (p) root.append(problemCard(p, { review: true, overdueDays }));
    }
    for (const id of log.doneReviews) {
      const p = byId.get(id);
      if (p && !due.some(x => x.id === id)) root.append(problemCard(p, { review: true }));
    }
  }

  const doneAssigned = log.assigned.filter(id => log.doneNew.includes(id)).length;
  root.append(el('h2', {}, 'New problems', ' ', el('span', { class: 'sub' }, `${doneAssigned}/${log.assigned.length || state.settings.newPerDay}`)));
  if (log.assigned.length === 0) {
    root.append(el('div', { class: 'empty' }, '🎉 Roadmap complete! Switch Settings → problem list to “All NeetCode problems” for more, or keep grinding reviews.'));
  } else {
    for (const id of log.assigned) {
      const p = byId.get(id);
      if (p) root.append(problemCard(p));
    }
    const allDone = log.assigned.every(id => log.doneNew.includes(id));
    if (allDone) {
      root.append(el('div', { class: 'prob-body' },
        el('span', { class: 'done-msg' }, `✓ Daily quota done.`),
        el('button', { class: 'btn', onclick: () => { S.pullExtra(state, PROBLEMS, S.todayISO()); save(); render(); } }, '+1 extra problem')));
    }
  }
  return root;
}

// ---------- Roadmap ----------
const expandedTopics = new Set();
function roadmap() {
  const root = el('div', {});
  root.append(el('h2', {}, 'Roadmap'), el('div', { class: 'sub' }, 'NeetCode’s topic order. Finish each topic to unlock intuition for the next.'));
  const progress = S.topicProgress(state, PROBLEMS);
  const cur = S.currentTopic(state, PROBLEMS);
  for (const t of progress) {
    const open = expandedTopics.has(t.topic);
    const row = el('div', { class: 'card topic-row' });
    const head = el('div', { class: 'topic-head', onclick: () => {
      open ? expandedTopics.delete(t.topic) : expandedTopics.add(t.topic);
      render();
    } },
      el('span', { class: 'topic-name' }, t.topic),
      t.topic === cur ? el('span', { class: 'here' }, 'YOU ARE HERE') : null,
      el('span', { class: 'topic-count' }, `${t.solved}/${t.total}`),
    );
    row.append(head);
    const pct = t.total ? (t.solved / t.total) * 100 : 0;
    row.append(el('div', { class: 'bar' }, el('i', { class: pct >= 100 ? 'full' : '', style: `width:${pct}%` })));
    if (open) {
      const list = el('div', { class: 'topic-problems' });
      for (const p of S.activeProblems(state, PROBLEMS).filter(p => p.topic === t.topic)) {
        const e = state.problems[p.id];
        const icon = !e || e.status === 'unseen' ? '·' : e.status === 'mastered' ? '★' : '✓';
        list.append(el('div', { class: 'tp-row', onclick: (ev) => { ev.stopPropagation(); openDetail(p); } },
          el('span', { class: 'tp-status', style: e && e.status !== 'unseen' ? 'color:var(--good-text)' : 'color:var(--muted)' }, icon),
          el('span', {}, p.title), diffBadge(p)));
      }
      row.append(list);
    }
    root.append(row);
  }
  return root;
}

// ---------- Problems (search/filter) ----------
const filter = { q: '', topic: '', diff: '', status: '' };
function problemsView() {
  const root = el('div', {});
  root.append(el('h2', {}, 'All problems'));
  const controls = el('div', { class: 'filters' },
    el('input', { type: 'search', placeholder: 'Search title…', value: filter.q,
      oninput: (e) => { filter.q = e.target.value; refresh(); } }),
    el('select', { onchange: (e) => { filter.topic = e.target.value; refresh(); } },
      el('option', { value: '' }, 'All topics'),
      TOPICS.map(t => el('option', { value: t, selected: filter.topic === t }, t))),
    el('select', { onchange: (e) => { filter.diff = e.target.value; refresh(); } },
      el('option', { value: '' }, 'Any difficulty'),
      ['Easy', 'Medium', 'Hard'].map(x => el('option', { value: x, selected: filter.diff === x }, x))),
    el('select', { onchange: (e) => { filter.status = e.target.value; refresh(); } },
      el('option', { value: '' }, 'Any status'),
      [['unseen', 'Not started'], ['solved', 'Solved'], ['mastered', 'Mastered']].map(([v, l]) =>
        el('option', { value: v, selected: filter.status === v }, l))),
  );
  const listBox = el('div', {});
  function refresh() {
    const q = filter.q.trim().toLowerCase();
    const rows = [];
    for (const p of S.activeProblems(state, PROBLEMS)) {
      if (q && !p.title.toLowerCase().includes(q)) continue;
      if (filter.topic && p.topic !== filter.topic) continue;
      if (filter.diff && p.difficulty !== filter.diff) continue;
      const st = state.problems[p.id]?.status || 'unseen';
      if (filter.status && st !== filter.status) continue;
      rows.push(el('div', { class: 'tp-row', onclick: () => openDetail(p) },
        el('span', { class: 'tp-status', style: st !== 'unseen' ? 'color:var(--good-text)' : 'color:var(--muted)' },
          st === 'unseen' ? '·' : st === 'mastered' ? '★' : '✓'),
        el('span', {}, p.title), diffBadge(p), el('span', { class: 'badge topic' }, p.topic),
        state.problems[p.id]?.nextReview ? el('span', { class: 'small muted' }, `review ${fmtDate(state.problems[p.id].nextReview)}`) : null,
      ));
    }
    listBox.replaceChildren(el('div', { class: 'card' },
      rows.length ? rows : el('div', { class: 'muted' }, 'No matches.')));
  }
  refresh();
  root.append(controls, listBox);
  return root;
}

// ---------- detail modal ----------
function openDetail(p, promptGotcha = false) {
  const e = S.problemEntry(state, p.id);
  const modal = document.getElementById('modal');
  const inner = document.getElementById('modal-inner');
  const gotchaInput = el('textarea', { placeholder: 'e.g. “Sliding window; shrink from left while invalid”', value: e.gotcha,
    oninput: (ev) => { e.gotcha = ev.target.value; save(); } });
  const notesInput = el('textarea', { placeholder: 'Longer notes, approach, complexity…', value: e.notes,
    oninput: (ev) => { e.notes = ev.target.value; save(); } });

  inner.replaceChildren(
    el('div', { class: 'stack' },
      el('div', { class: 'prob-head' },
        el('span', { class: 'prob-title' }, p.num ? `${p.num}. ${p.title}` : p.title),
        diffBadge(p), el('span', { class: 'badge topic' }, p.topic)),
      el('div', { class: 'prob-links' },
        el('a', { href: lcUrl(p), target: '_blank', rel: 'noopener noreferrer' }, 'LeetCode ↗'),
        videoUrl(p) ? el('a', { href: videoUrl(p), target: '_blank', rel: 'noopener noreferrer' }, 'NeetCode video ↗') : null),
      el('div', { class: 'sub' },
        e.status === 'unseen' ? 'Not started' :
          e.status === 'mastered' ? el('span', { class: 'badge status-mastered' }, 'MASTERED') :
            el('span', { class: 'badge status-solved' }, 'SOLVED'),
        e.nextReview ? ` · next blind review ${fmtDate(e.nextReview)}` : ''),
      el('h3', {}, 'Gotcha / pattern (one line)', promptGotcha ? el('span', { class: 'sub' }, ' — write it while it’s fresh!') : null),
      gotchaInput,
      el('h3', {}, 'Notes'),
      notesInput,
      e.attempts.length ? el('h3', {}, 'History') : null,
      e.attempts.slice().reverse().map(a =>
        el('div', { class: 'attempt-row' },
          el('span', { style: 'min-width:80px' }, fmtDate(a.date)),
          el('span', {}, a.blind ? '🕶 blind review' : (a.synced ? '⇄ synced' : 'first solve')),
          el('span', {}, RATING_LABELS[a.rating]),
          a.minutes ? el('span', { class: 'muted' }, `${a.minutes} min`) : null)),
      el('div', { class: 'prob-body' },
        e.status === 'unseen'
          ? el('button', { class: 'btn primary', onclick: () => { S.recordSolve(state, p.id, S.todayISO(), 2, null); save(); modal.close(); render(); } }, 'Mark solved today')
          : null,
        el('button', { class: 'btn', onclick: () => modal.close() }, 'Close')),
    ));
  modal.showModal();
  if (promptGotcha) gotchaInput.focus();
}

// ---------- Stats ----------
function stats() {
  const d = S.todayISO();
  const o = S.overallStats(state, PROBLEMS);
  const root = el('div', {});
  root.append(el('h2', {}, 'Progress'));
  root.append(el('div', { class: 'tiles' },
    tile(S.dayNumber(state, d), 'Day'),
    tile(`${S.streak(state, d)}`, 'Day streak'),
    tile(`${o.solved}/${o.total}`, state.settings.listMode === 'core' ? 'NeetCode 150' : 'Problems solved'),
    tile(o.mastered, 'Mastered'),
    tile(o.blind, 'Blind reviews'),
    tile(o.attempts, 'Total attempts'),
  ));

  const diffCard = el('div', { class: 'card chart' }, el('h3', { style: 'margin-top:0' }, 'By difficulty'));
  for (const [name, key] of [['Easy', 'Easy'], ['Medium', 'Medium'], ['Hard', 'Hard']]) {
    const [got, tot] = o.byDiff[key];
    const pct = tot ? (got / tot) * 100 : 0;
    diffCard.append(el('div', { class: 'diff-row' },
      el('span', { class: 'diff-label' }, name),
      el('div', { class: 'bar', style: 'flex:1; margin-top:0' },
        el('i', { class: pct >= 100 ? 'full' : '', style: `width:${pct}%; background:var(--${key.toLowerCase()})` })),
      el('span', { class: 'diff-count' }, `${got} / ${tot}`)));
  }
  root.append(diffCard);

  // 14-day review forecast — single series, direct labels on non-zero bars.
  const fc = S.upcomingReviews(state, PROBLEMS, d, 14);
  const max = Math.max(1, ...fc.map(c => c.count));
  const chart = el('div', { class: 'card chart' },
    el('h3', { style: 'margin-top:0' }, 'Blind reviews — next 14 days'),
    el('div', { class: 'sub' }, 'Overdue reviews are stacked onto today.'));
  const cols = el('div', { class: 'fc' });
  const axis = el('div', { class: 'fc-axis' });
  fc.forEach((c, i) => {
    const h = Math.round((c.count / max) * 88);
    cols.append(el('div', { class: 'col', title: `${fmtDate(c.date)}: ${c.count} review${c.count === 1 ? '' : 's'}` },
      el('span', { class: 'v' }, c.count || ''),
      el('i', { class: c.count ? '' : 'zero', style: `height:${c.count ? Math.max(6, h) : 3}px` })));
    axis.append(el('span', {}, i === 0 ? 'today' : fmtDate(c.date).replace(/\w+ /, '')));
  });
  chart.append(cols, axis);
  root.append(chart);

  const tp = el('div', { class: 'card chart' }, el('h3', { style: 'margin-top:0' }, 'By topic'));
  for (const t of S.topicProgress(state, PROBLEMS)) {
    const pct = t.total ? (t.solved / t.total) * 100 : 0;
    tp.append(el('div', { class: 'diff-row' },
      el('span', { class: 'diff-label', style: 'width:170px' }, t.topic),
      el('div', { class: 'bar', style: 'flex:1; margin-top:0' }, el('i', { class: pct >= 100 ? 'full' : '', style: `width:${pct}%` })),
      el('span', { class: 'diff-count' }, `${t.solved} / ${t.total}`)));
  }
  root.append(tp);
  return root;
}
function tile(v, k) { return el('div', { class: 'tile' }, el('div', { class: 'v' }, String(v)), el('div', { class: 'k' }, k)); }

// ---------- Resources ----------
function resources() {
  const root = el('div', {});
  root.append(el('h2', {}, 'Interview prep resources'),
    el('div', { class: 'sub' }, 'Everything below is free (or its free tier is what’s recommended). This app is 100% local and free.'));

  const method = el('div', { class: 'card', style: 'margin-top:14px' },
    el('h3', { style: 'margin-top:0' }, METHOD_NOTE.head),
    el('ul', { style: 'padding-left:20px' }, METHOD_NOTE.points.map(pt => el('li', { class: 'sub', style: 'margin:6px 0' }, pt))));
  root.append(method);

  root.append(el('h3', {}, 'Community wisdom that holds up'));
  for (const t of TIPS) {
    root.append(el('div', { class: 'tip' }, el('div', { class: 'res-name' }, t.head), el('div', { class: 'sub' }, t.body)));
  }

  for (const sec of RESOURCE_SECTIONS) {
    const card = el('div', { class: 'card', style: 'margin-top:14px' }, el('h3', { style: 'margin-top:0' }, sec.title));
    for (const it of sec.items) {
      card.append(el('div', { class: 'res-item' },
        el('a', { class: 'res-name', href: it.url, target: '_blank', rel: 'noopener noreferrer' }, it.name),
        it.free ? el('span', { class: 'free-tag' }, 'FREE') : null,
        el('div', { class: 'sub' }, it.desc)));
    }
    root.append(card);
  }
  return root;
}

// ---------- Settings ----------
function settings() {
  const s = state.settings;
  const root = el('div', {});
  root.append(el('h2', {}, 'Settings'));

  const syncCard = el('div', { class: 'card', style: 'margin-top:14px' },
    el('h3', { style: 'margin-top:0' }, 'LeetCode sync'),
    el('div', { class: 'sub' }, 'Pulls your 20 most recent accepted submissions from LeetCode’s public API (username only — no login, no cookies) and marks matching roadmap problems solved.'));
  const userInput = el('input', { type: 'text', placeholder: 'LeetCode username', value: s.username, style: 'margin-right:8px',
    oninput: (e) => { s.username = e.target.value.trim(); save(); } });
  const syncStatus = el('div', { class: 'sync-status muted' },
    state.lastSync ? `Last synced ${new Date(state.lastSync).toLocaleString()}` : 'Never synced.');
  const syncBtn = el('button', { class: 'btn primary', onclick: async () => {
    if (!s.username) return toast('Enter your LeetCode username first');
    syncBtn.disabled = true; syncStatus.textContent = 'Syncing…';
    try {
      const r = await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: s.username }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'sync failed');
      const subs = j.data?.recentAcSubmissionList || [];
      let marked = 0;
      for (const sub of subs) {
        const p = bySlug.get(sub.titleSlug);
        if (p && (!state.problems[p.id] || state.problems[p.id].status === 'unseen')) {
          S.recordSyncedSolve(state, p.id, S.toISODate(new Date(Number(sub.timestamp) * 1000)));
          marked++;
        }
      }
      state.lastSync = new Date().toISOString();
      save();
      const counts = j.data?.matchedUser?.submitStatsGlobal?.acSubmissionNum || [];
      const total = counts.find(c => c.difficulty === 'All')?.count;
      syncStatus.textContent = `Synced ${subs.length} recent ACs — ${marked} new roadmap problem${marked === 1 ? '' : 's'} marked solved.` +
        (total !== undefined ? ` LeetCode lifetime solved: ${total}.` : '');
      toast(marked ? `⇄ Marked ${marked} problem${marked === 1 ? '' : 's'} from LeetCode` : '⇄ Sync complete — nothing new');
    } catch (err) {
      syncStatus.textContent = `Sync failed: ${err.message}`;
    } finally {
      syncBtn.disabled = false;
    }
  } }, 'Sync now');
  syncCard.append(el('div', { style: 'margin-top:10px' }, userInput, syncBtn), syncStatus);
  root.append(syncCard);

  const planCard = el('div', { class: 'card', style: 'margin-top:14px' },
    el('h3', { style: 'margin-top:0' }, 'Study plan'),
    el('div', { class: 'settings-grid' },
      selectField('New problems per day', s.newPerDay, [[2, '2 per day'], [3, '3 per day']], v => { s.newPerDay = Number(v); }),
      selectField('Review day cadence', s.reviewEvery, [[2, 'Every 2nd day'], [3, 'Every 3rd day'], [4, 'Every 4th day']], v => { s.reviewEvery = Number(v); }),
      selectField('Problem list', s.listMode, [['core', 'NeetCode 150 (core)'], ['all', 'All NeetCode problems (420)']], v => { s.listMode = v; }),
      selectField('Theme', s.theme, [['auto', 'Auto (system)'], ['light', 'Light'], ['dark', 'Dark']], v => { s.theme = v; }),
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
    el('h3', { style: 'margin-top:0' }, 'Your data'),
    el('div', { class: 'sub' }, 'Stored locally in data/state.json next to the app. Nothing leaves your machine except the sync call to leetcode.com.'),
    el('div', { class: 'prob-body' },
      el('button', { class: 'btn', onclick: () => {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const a = el('a', { href: URL.createObjectURL(blob), download: `lc-prep-backup-${S.todayISO()}.json` });
        document.body.append(a); a.click(); a.remove();
      } }, 'Export backup'),
      el('button', { class: 'btn', onclick: () => document.getElementById('import-file').click() }, 'Import backup'),
      el('input', { type: 'file', id: 'import-file', accept: 'application/json', style: 'display:none', onchange: async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try {
          const parsed = JSON.parse(await f.text());
          if (!parsed || typeof parsed !== 'object' || !parsed.settings || !parsed.problems || !parsed.dayLog) throw new Error('not a valid backup');
          state = S.sanitizeState(parsed);
          save(); render();
          toast('Backup imported');
        } catch (err) { toast(`Import failed: ${err.message}`); }
      } }),
      el('button', { class: 'btn danger', onclick: () => {
        if (confirm('Reset ALL progress? Export a backup first if unsure.')) {
          state = S.defaultState();
          save(); render();
        }
      } }, 'Reset everything')));
  root.append(dataCard);
  return root;

  function selectField(label, cur, opts, onSet) {
    return el('label', { class: 'field' }, el('span', {}, label),
      el('select', { onchange: (e) => { onSet(e.target.value); save(); render(); } },
        opts.map(([v, l]) => el('option', { value: v, selected: String(cur) === String(v) }, l))));
  }
}

// ---------- boot ----------
window.addEventListener('hashchange', () => {
  const h = location.hash.slice(1);
  if (VIEWS[h] && h !== tab) { tab = h; render(); }
});

(async function boot() {
  const raw = await loadState();
  state = raw ? S.sanitizeState(raw) : S.defaultState();
  if (!raw) save();
  const h = location.hash.slice(1);
  if (VIEWS[h]) tab = h;
  render();

  // Re-render when the calendar day changes so Today doesn't go stale overnight.
  let renderedDay = S.todayISO();
  setInterval(() => {
    if (S.todayISO() !== renderedDay) { renderedDay = S.todayISO(); render(); }
  }, 60_000);
})();
