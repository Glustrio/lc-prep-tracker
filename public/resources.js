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

// Per-topic learning resources, shown inline in the Roadmap tab. For each of the
// 18 NeetCode roadmap topics: the best free video walkthrough (NeetCode — every
// video id below was verified real via YouTube's oEmbed endpoint) and the best
// free written guide. Article links are Tech Interview Handbook per-topic pages
// (free; they work in a browser) except Greedy/Bit Manipulation which use
// GeeksforGeeks. Keys must exactly match TOPICS in problems.js. Links only —
// nothing is fetched until you click, so the strict CSP and local-only model
// stay intact.
const yt = (id) => `https://www.youtube.com/watch?v=${id}`;

export const TOPIC_RESOURCES = {
  'Arrays & Hashing': {
    blurb: 'The arrays & hashing pattern uses a hash set or map to remember elements you’ve already seen for O(1) lookups; reach for it to detect duplicates, count frequencies, or find complements without slow nested-loop scans.',
    video: { name: 'Contains Duplicate — NeetCode', videoId: '3OamzN90kPg', url: yt('3OamzN90kPg') },
    article: { name: 'Tech Interview Handbook: Array cheatsheet', url: 'https://www.techinterviewhandbook.org/algorithms/array/' },
  },
  'Two Pointers': {
    blurb: 'The two-pointers pattern moves two indices through a sequence (from both ends or at different speeds) to solve problems in a single pass — ideal for finding pairs, comparing elements, or in-place work on sorted arrays and strings.',
    video: { name: 'Valid Palindrome — NeetCode', videoId: 'jJXJ16kPFWg', url: yt('jJXJ16kPFWg') },
    article: { name: 'Tech Interview Handbook: Two Pointers (Arrays)', url: 'https://www.techinterviewhandbook.org/algorithms/array/' },
  },
  'Sliding Window': {
    blurb: 'The sliding window keeps a moving contiguous range over an array or string, expanding and shrinking its two boundaries to track a running result in one pass; use it for the best or valid contiguous subarray/substring.',
    video: { name: 'Best Time to Buy & Sell Stock — NeetCode', videoId: '1pkOgXD63yU', url: yt('1pkOgXD63yU') },
    article: { name: 'Tech Interview Handbook: Sliding Window (Arrays)', url: 'https://www.techinterviewhandbook.org/algorithms/array/' },
  },
  'Stack': {
    blurb: 'A stack is a LIFO structure that pushes and pops from one end; reach for it when you must process the most recently seen item first — matching brackets, evaluating expressions, backtracking, or a monotonic running context.',
    video: { name: 'Valid Parentheses — NeetCode', videoId: 'WTzjTskDFMg', url: yt('WTzjTskDFMg') },
    article: { name: 'Tech Interview Handbook: Stack', url: 'https://www.techinterviewhandbook.org/algorithms/stack/' },
  },
  'Binary Search': {
    blurb: 'Binary search repeatedly halves a sorted (or monotonic) search space to find a target in O(log n); use it whenever the input is sorted or you can frame the answer as the smallest/largest value satisfying a monotonic condition.',
    video: { name: 'Binary Search — NeetCode', videoId: 's4DPM8ct1pI', url: yt('s4DPM8ct1pI') },
    article: { name: 'Tech Interview Handbook: Sorting & Searching', url: 'https://www.techinterviewhandbook.org/algorithms/sorting-searching/' },
  },
  'Linked List': {
    blurb: 'A linked list chains nodes with pointers, so you manipulate next-pointers directly using fast/slow two pointers and iterative reversal; reach for it to reorder, reverse, detect cycles, or find the middle in O(1) extra space.',
    video: { name: 'Reverse Linked List — NeetCode', videoId: 'G0_I-ZF0S38', url: yt('G0_I-ZF0S38') },
    article: { name: 'Tech Interview Handbook: Linked List', url: 'https://www.techinterviewhandbook.org/algorithms/linked-list/' },
  },
  'Trees': {
    blurb: 'Trees model hierarchical data and are solved with recursive DFS (pre/in/post-order) or queue-based BFS (level-order); reach for this whenever a problem involves parent-child relationships, path/depth computations, or structural comparison.',
    video: { name: 'Invert Binary Tree — NeetCode', videoId: 'OnSn2XEQ4MY', url: yt('OnSn2XEQ4MY') },
    article: { name: 'Tech Interview Handbook: Tree', url: 'https://www.techinterviewhandbook.org/algorithms/tree/' },
  },
  'Tries': {
    blurb: 'A trie (prefix tree) stores strings character-by-character along shared branches; use it whenever you need fast prefix lookups, autocomplete, or word-search over a set of strings.',
    video: { name: 'Implement Trie (Prefix Tree) — NeetCode', videoId: 'oobqoCJlHA0', url: yt('oobqoCJlHA0') },
    article: { name: 'Tech Interview Handbook: Trie', url: 'https://www.techinterviewhandbook.org/algorithms/trie/' },
  },
  'Heap / Priority Queue': {
    blurb: 'A heap (priority queue) keeps a collection partially ordered so you can repeatedly pull the smallest or largest element in O(log n); reach for it on top-K, running-median, merge-k-sorted-lists, and scheduling problems.',
    video: { name: 'Kth Largest Element in a Stream — NeetCode', videoId: 'hOjcdrqMoQ8', url: yt('hOjcdrqMoQ8') },
    article: { name: 'Tech Interview Handbook: Heap', url: 'https://www.techinterviewhandbook.org/algorithms/heap/' },
  },
  'Backtracking': {
    blurb: 'Backtracking incrementally builds candidate solutions with DFS and prunes any partial path the moment it can’t lead to a valid answer; use it for subsets, permutations, combinations, and constraint puzzles like N-Queens or Sudoku.',
    video: { name: 'Subsets (Backtracking) — NeetCode', videoId: 'REOH22Xwdkk', url: yt('REOH22Xwdkk') },
    article: { name: 'Tech Interview Handbook: Recursion & Backtracking', url: 'https://www.techinterviewhandbook.org/algorithms/recursion/' },
  },
  'Graphs': {
    blurb: 'Graphs model entities (nodes) connected by relationships (edges) and are traversed with BFS or DFS; reach for this on grid/matrix problems, connected components, shortest paths, cycle detection, and reachability.',
    video: { name: 'Number of Islands (BFS/DFS) — NeetCode', videoId: 'pV2kpPD66nE', url: yt('pV2kpPD66nE') },
    article: { name: 'Tech Interview Handbook: Graph', url: 'https://www.techinterviewhandbook.org/algorithms/graph/' },
  },
  'Advanced Graphs': {
    blurb: 'Advanced graphs cover weighted-graph algorithms — shortest path (Dijkstra, Bellman-Ford), minimum spanning tree (Prim, Kruskal), topological sort, and Eulerian paths — for weighted edges, minimum-cost connections, or dependency ordering.',
    video: { name: 'Reconstruct Itinerary — NeetCode', videoId: 'ZyB_gQ8vqGA', url: yt('ZyB_gQ8vqGA') },
    article: { name: 'Tech Interview Handbook: Graph (advanced)', url: 'https://www.techinterviewhandbook.org/algorithms/graph/' },
  },
  '1-D Dynamic Programming': {
    blurb: '1-D DP builds an answer over a single sequence of overlapping subproblems, storing results in a 1-D array or a few rolling variables; use it when each position depends only on a small number of earlier positions (Climbing Stairs, House Robber).',
    video: { name: 'Climbing Stairs (DP) — NeetCode', videoId: 'Y0lT9Fck7qI', url: yt('Y0lT9Fck7qI') },
    article: { name: 'Tech Interview Handbook: Dynamic Programming', url: 'https://www.techinterviewhandbook.org/algorithms/dynamic-programming/' },
  },
  '2-D Dynamic Programming': {
    blurb: '2-D DP fills a two-dimensional table where each cell is built from earlier subproblems; it’s the go-to when the state depends on two changing dimensions — grid coordinates, two sequences, or index ranges (unique paths, edit distance, LCS).',
    video: { name: 'Unique Paths (2-D DP) — NeetCode', videoId: 'IlEsdxuD4lY', url: yt('IlEsdxuD4lY') },
    article: { name: 'Tech Interview Handbook: Dynamic Programming', url: 'https://www.techinterviewhandbook.org/algorithms/dynamic-programming/' },
  },
  'Greedy': {
    blurb: 'Greedy makes the locally optimal choice at each step (often after sorting or using a heap), and works when a problem has the greedy-choice property and optimal substructure — as in interval scheduling or Kadane’s maximum subarray.',
    video: { name: 'Maximum Subarray (Kadane) — NeetCode', videoId: '5WZl3MMT0Eg', url: yt('5WZl3MMT0Eg') },
    article: { name: 'GeeksforGeeks: Greedy Algorithms', url: 'https://www.geeksforgeeks.org/greedy-algorithms/' },
  },
  'Intervals': {
    blurb: 'The intervals pattern sorts ranges by start (or end) and makes a single pass to merge, insert, or detect overlaps; reach for it whenever you’re given [start, end] pairs and asked to merge, insert, or count conflicts.',
    video: { name: 'Insert Interval — NeetCode', videoId: 'A8NUOmlwOlM', url: yt('A8NUOmlwOlM') },
    article: { name: 'Tech Interview Handbook: Interval', url: 'https://www.techinterviewhandbook.org/algorithms/interval/' },
  },
  'Math & Geometry': {
    blurb: 'Math & geometry problems manipulate numbers or grid coordinates directly with arithmetic rules and in-place index transformations (layer-by-layer rotation, spiral traversal) rather than a standard data-structure algorithm.',
    video: { name: 'Rotate Image — NeetCode', videoId: 'fMSJSS7eO1w', url: yt('fMSJSS7eO1w') },
    article: { name: 'Tech Interview Handbook: Geometry', url: 'https://www.techinterviewhandbook.org/algorithms/geometry/' },
  },
  'Bit Manipulation': {
    blurb: 'Bit manipulation uses bitwise operators (AND, OR, XOR, shifts) to set, clear, toggle, or count individual bits directly — ideal for O(1)-per-bit tricks like finding a unique number, checking powers of two, or subset masks.',
    video: { name: 'Single Number — NeetCode', videoId: 'qMPX1AOa83k', url: yt('qMPX1AOa83k') },
    article: { name: 'GeeksforGeeks: All about Bit Manipulation', url: 'https://www.geeksforgeeks.org/dsa/all-about-bit-manipulation/' },
  },
};
