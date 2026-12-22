export const version = 'fcfs-1';
export const initial = [
  [0, 8],
  [0, 4],
  [0, 2],
];
export const followups = [
  [
    [2, 4],
    [0, 5],
    [6, 3],
  ],
  [
    [3, 2],
    [3, 5],
    [1, 4],
  ],
  [
    [0, 3],
    [8, 2],
    [4, 5],
  ],
  [
    [4, 3],
    [1, 2],
    [4, 4],
    [7, 2],
  ],
];
export const heldOut = [
  [
    [0, 2],
    [6, 4],
    [7, 4],
    [5, 4],
  ],
  [
    [3, 6],
    [1, 4],
    [5, 1],
    [2, 3],
  ],
  [
    [6, 1],
    [1, 2],
    [1, 4],
    [3, 1],
  ],
];
export const methods = {
  wait: 'Start minus arrival',
  start: 'Average start times',
  turn: 'Turnaround time',
  continuous: 'Ignore idle intervals',
};
export const mean = (xs) => +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2);
export function schedule(inputs) {
  let end = 0;
  return inputs
    .map(([arrival, burst], i) => ({ arrival, burst, id: i + 1 }))
    .sort((a, b) => a.arrival - b.arrival || a.id - b.id)
    .map((job) => {
      const start = Math.max(end, job.arrival);
      const idle = start - end;
      end = start + job.burst;
      return { ...job, start, end, idle, wait: start - job.arrival };
    });
}
export function predictions(inputs) {
  const rows = schedule(inputs);
  let elapsed = 0;
  return {
    wait: mean(rows.map((r) => r.wait)),
    start: mean(rows.map((r) => r.start)),
    turn: mean(rows.map((r) => r.end - r.arrival)),
    continuous: mean(
      rows.map((r) => {
        elapsed += r.burst;
        return elapsed - r.burst - r.arrival;
      })
    ),
  };
}
export function matching(input, value) {
  const scores = predictions(input);
  return Object.keys(methods).filter((key) => scores[key] === Number(value));
}
export function separation(inputs, rules) {
  const p = predictions(inputs);
  let split = 0;
  rules.forEach((rule, i) => {
    for (const other of rules.slice(i + 1)) if (p[rule] !== p[other]) split++;
  });
  return split;
}
export function selectCase(previous, value, used = []) {
  const possible = matching(previous, value);
  const rules = possible.length ? [...new Set(['wait', ...possible])] : Object.keys(methods);
  const candidates = [];
  // Keep process order fixed to isolate the effect of arrival and idle time.
  for (let t = 1; t <= 16; t++) {
    const input = [
      [0, 8],
      [0, 4],
      [t, 2],
    ];
    if (used.includes(JSON.stringify(input))) continue;
    candidates.push({ input, split: separation(input, rules), change: t });
  }
  candidates.sort((a, b) => b.split - a.split || a.change - b.change);
  const best = candidates[0];
  return best && { ...best, possible, rules, total: (rules.length * (rules.length - 1)) / 2 };
}
export function freshCase(used, delayed = false) {
  for (let i = 0; i < 2500; i++) {
    const jobs = delayed
      ? [
          [3, 2 + (i % 5)],
          [1, 4],
          [1, 3 + (Math.floor(i / 5) % 5)],
          [8 + Math.floor(i / 25), 4],
        ]
      : followups[i] || [
          [i % 5, 3 + (Math.floor(i / 5) % 5)],
          [0, 2 + (Math.floor(i / 25) % 5)],
          [5 + Math.floor(i / 125), 3],
        ];
    const key = JSON.stringify(jobs);
    if (!used.includes(key) && !heldOut.some((j) => JSON.stringify(j) === key)) return jobs;
  }
  return null;
}

// Independent, discrete-time oracle. Count each tick spent ready but waiting.
export function simulate(input) {
  const queue = [],
    waits = input.map(() => 0),
    order = [];
  let t = 0,
    running = 0,
    remaining = 0,
    finished = 0;
  while (finished < input.length) {
    input.forEach(([arrival], id) => {
      if (arrival === t) queue.push(id);
    });
    if (!remaining && queue.length) {
      running = queue.shift();
      remaining = input[running][1];
      order.push(running + 1);
    }
    for (const id of queue) waits[id]++;
    if (remaining > 0 && --remaining === 0) finished++;
    t++;
  }
  return { waits, order, end: t };
}
export function verify() {
  let failures = 0;
  for (let code = 0; code < 25 ** 3; code++) {
    let n = code;
    const input = Array.from({ length: 3 }, () => {
      const pair = [n % 5, 1 + (Math.floor(n / 5) % 5)];
      n = Math.floor(n / 25);
      return pair;
    });
    const expected = simulate(input),
      actual = schedule(input);
    if (
      actual.at(-1).end !== expected.end ||
      actual.some((row, i) => row.id !== expected.order[i] || row.wait !== expected.waits[row.id - 1])
    )
      failures++;
  }
  return failures;
}

export function cacheTrace(sequence, policy, capacity = 3) {
  const slots = [],
    queue = [];
  return sequence.map((page) => {
    const hit = slots.includes(page);
    const evict = !hit && slots.length === capacity ? queue.shift() : null;
    if (!hit) slots[evict == null ? slots.length : slots.indexOf(evict)] = page;
    if (hit && policy === 'LRU') queue.splice(queue.indexOf(page), 1);
    if (!hit || policy === 'LRU') queue.push(page);
    return { page, slots: [...slots], hit, evict };
  });
}
// Operations are e.g. R1X. Add edges for different transactions on
// the same item, where at least one writes. Check reachability per edge.
export function conflicts(operations) {
  const edges = [];
  let cycle = null;
  function reaches(from, to, seen = new Set()) {
    if (from === to) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return edges.some((edge) => edge.from === from && reaches(edge.to, to, seen));
  }
  operations.forEach(([op, to, item], i) => {
    for (const [prior, from, key] of operations.slice(0, i)) {
      if (item !== key || from === to || (op === 'R' && prior === 'R')) continue;
      if (edges.some((e) => e.from === from && e.to === to)) continue;
      const edge = { from, to, step: i + 1, item };
      if (!cycle && reaches(to, from)) cycle = edge;
      edges.push(edge);
    }
  });
  return { cycle, edges };
}

// T(n) = a T(n/2) + n with T(1) = 1.
export function recursionLevels(branches, depth = 4) {
  return Array.from({ length: depth + 1 }, (_, i) => {
    const nodes = branches ** i,
      size = 2 ** (depth - i);
    return { nodes, size, work: nodes * size };
  });
}

// Equal-size packets, two store-and-forward links, times in milliseconds.
export function pipeline(slow, count = 4) {
  const links = [1, slow];
  const free = [0, 0];
  return Array.from({ length: count }, () => {
    let ready = 0;
    return links.map((duration, i) => {
      const start = Math.max(ready, free[i]);
      free[i] = start + duration;
      ready = free[i] + 2;
      return { start, end: free[i], arrive: ready };
    });
  });
}
