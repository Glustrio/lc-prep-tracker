// Curated interview-prep resources. Everything listed is free (or has a
// genuinely useful free tier, marked as such). Community tips are distilled
// from widely repeated advice on r/cscareerquestions, r/leetcode, and
// engineering blogs.

export const RESOURCE_SECTIONS = [
  {
    title: 'Coding / DSA',
    items: [
      { name: 'NeetCode Roadmap', url: 'https://neetcode.io/roadmap', free: true,
        desc: 'The topic-ordered roadmap this app follows. Free video solution for every problem on the list.' },
      { name: 'NeetCode YouTube', url: 'https://www.youtube.com/c/NeetCode', free: true,
        desc: 'Clear pattern-focused walkthroughs. Watch after attempting, not before.' },
      { name: 'Tech Interview Handbook — Algorithms', url: 'https://www.techinterviewhandbook.org/algorithms/study-cheatsheet/', free: true,
        desc: 'Per-topic cheatsheets: what to know, edge cases to rehearse, and time-complexity expectations.' },
      { name: 'LeetCode', url: 'https://leetcode.com/problemset/', free: true,
        desc: 'Where you actually solve. The free tier covers nearly all of the NeetCode 150 (a handful are premium; NeetCode hosts free versions of those).' },
      { name: 'Big-O Cheat Sheet', url: 'https://www.bigocheatsheet.com/', free: true,
        desc: 'Complexity reference for common structures and algorithms.' },
    ],
  },
  {
    title: 'System Design',
    items: [
      { name: 'System Design Primer (GitHub)', url: 'https://github.com/donnemartin/system-design-primer', free: true,
        desc: 'The most referenced free system-design resource. Work through it once broadly, then revisit topics as needed.' },
      { name: 'Tech Interview Handbook — System Design', url: 'https://www.techinterviewhandbook.org/system-design/', free: true,
        desc: 'A compact framework for structuring a 45-minute design answer.' },
      { name: 'awesome-system-design-resources (GitHub)', url: 'https://github.com/ashishps1/awesome-system-design-resources', free: true,
        desc: 'Curated free articles/videos by concept (caching, sharding, consensus, queues).' },
      { name: 'ByteByteGo YouTube', url: 'https://www.youtube.com/@ByteByteGo', free: true,
        desc: 'Alex Xu’s animated explainers — great intuition for load balancing, sharding, CAP.' },
      { name: 'Gaurav Sen — System Design playlist', url: 'https://www.youtube.com/playlist?list=PLMCXHnjXnTnvo6alSjVkgxV-VH6EPyvoX', free: true,
        desc: 'Beginner-friendly walkthroughs of classic design questions.' },
      { name: 'MIT 6.824/6.5840 Distributed Systems', url: 'https://pdos.csail.mit.edu/6.824/', free: true,
        desc: 'Full lectures, papers, and labs — deep-end material once fundamentals are in place.' },
      { name: 'Hello Interview — System Design', url: 'https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction', free: true,
        desc: 'Modern, interview-focused guides. Core written guides are free; paid tier is mocks/coaching.' },
    ],
  },
  {
    title: 'Behavioral & Process',
    items: [
      { name: 'Tech Interview Handbook — Behavioral', url: 'https://www.techinterviewhandbook.org/behavioral-interview/', free: true,
        desc: 'STAR-format prep, common questions, and story-bank building.' },
      { name: 'Pramp', url: 'https://www.pramp.com/', free: true,
        desc: 'Free peer-to-peer mock interviews. The single highest-leverage practice once you can solve mediums.' },
      { name: 'interviewing.io mock recordings', url: 'https://interviewing.io/mocks', free: true,
        desc: 'Watch real (anonymized) technical interviews to calibrate what good communication sounds like.' },
      { name: 'Excalidraw', url: 'https://excalidraw.com/', free: true,
        desc: 'Free whiteboard — practice drawing system-design diagrams under time pressure.' },
      { name: 'levels.fyi', url: 'https://www.levels.fyi/', free: true,
        desc: 'Compensation data for negotiating once you have an offer.' },
    ],
  },
];

export const TIPS = [
  { head: 'The 25-minute rule',
    body: 'Set a timer (use the one on each card). If you’re stuck past ~25 minutes with no progress, read the solution deliberately, close it, and re-implement from scratch. Rate it "Failed" — the app will bring it back soon. Grinding 2 hours on one problem teaches less than 3 problems with tight feedback loops.' },
  { head: 'Blind re-solving is the real test',
    body: 'If you can’t solve a problem again a few days later without notes, you didn’t learn it — you transcribed it. That’s why review days here hide your notes and the solution link until you reveal them. Be honest with the rating buttons; they drive the schedule.' },
  { head: 'Learn patterns, not problems',
    body: 'Most interview questions are variations of ~15–20 patterns (two pointers, sliding window, BFS/DFS, backtracking, DP on sequences…). After each solve, write one line in the "gotcha" box naming the pattern and the key trick. That line is what you’ll actually remember.' },
  { head: 'Estimate complexity from the constraints before you code',
    body: 'n ≤ 10⁵ means you need roughly O(n log n) or better; n ≤ 20 hints at bitmask/backtracking; n ≤ 500 tolerates O(n²) DP. Doing this first prevents writing a doomed solution — and interviewers explicitly probe for it.' },
  { head: 'Say it out loud',
    body: 'In real interviews you think while talking. Narrate your approach even when practicing alone — restate the problem, name brute force, then improve it. When mediums feel comfortable, book free Pramp mocks; one mock is worth ~10 solo problems.' },
  { head: 'Consistency beats bingeing',
    body: '2–3 problems daily for 8 weeks beats 15 problems every Sunday. The streak counter isn’t decoration — spaced exposure is what moves patterns into long-term memory. Even 20 minutes on a busy day keeps the review queue from snowballing.' },
  { head: 'Easy → Medium is the transition that matters',
    body: 'Interview reality is mostly mediums. Use easies to learn a topic’s mechanics, but don’t farm them for the solved count. If an "Easy" rating felt trivial, the app pushes its next review far out — spend your energy where it’s uncomfortable.' },
  { head: 'Don’t start system design too late',
    body: 'If you’re interviewing for mid-level or above, start system design once you’re ~halfway through the roadmap — not after finishing it. One design topic per week alongside coding practice is enough at first.' },
];

export const METHOD_NOTE = {
  head: 'How this app schedules your work',
  points: [
    'New problems: 2–3 per day (you choose in Settings), strictly in NeetCode roadmap order — arrays & hashing first, bit manipulation last. Finish a topic before the next one begins.',
    'First solve: rate yourself honestly. "Solved" schedules a blind review 3 days out; "Failed/Struggled" brings it back in 2.',
    'Reviews climb a ladder: 3 → 7 → 14 → 30 → 60 days. "Easy" jumps two rungs, "Struggled" repeats the rung sooner, "Failed" resets it.',
    'Every 3rd day is a Review Day: due problems are front and center, solved blind — notes and solutions stay hidden until you reveal them.',
    'Clearing the top rung marks a problem Mastered. Overdue reviews always surface first, so nothing silently rots.',
    'Everything is free: this app runs locally on your machine, and it only talks to LeetCode’s public API when you press Sync.',
  ],
};
