const SUBJECT_WEIGHTS = [
  [/general\s*aptitude|aptitude/i, 15],
  [/engineering\s*mathematics|mathematics|maths/i, 13],
  [/programming.*data\s*structure|data\s*structure|programming/i, 10],
  [/algorithm/i, 8],
  [/database|dbms/i, 8],
  [/operating\s*system|\bos\b/i, 7],
  [/computer\s*network|\bcn\b/i, 7],
  [/theory\s*of\s*computation|automata|\btoc\b/i, 6],
  [/computer\s*organization|architecture|\bcoa\b/i, 6],
  [/digital\s*logic/i, 5],
  [/compiler/i, 4],
];

function subjectWeight(subject) {
  const match = SUBJECT_WEIGHTS.find(([pattern]) => pattern.test(subject));
  return match ? match[1] : 1;
}

function allocateSubjectCounts(availability, requested, balance='weighted') {
  const entries = Object.entries(availability)
    .filter(([, count]) => count > 0)
    .map(([subject, count]) => ({ subject, available: count, weight: balance==='equal'?1:subjectWeight(subject), allocated: 0 }));
  const totalAvailable = entries.reduce((sum, item) => sum + item.available, 0);
  let remaining = Math.min(requested, totalAvailable);

  while (remaining > 0) {
    const active = entries.filter((item) => item.allocated < item.available);
    if (!active.length) break;
    const weightTotal = active.reduce((sum, item) => sum + item.weight, 0);
    const round = remaining;
    const shares = active.map((item) => {
      const exact = round * item.weight / weightTotal;
      return { item, base: Math.min(item.available - item.allocated, Math.floor(exact)), fraction: exact - Math.floor(exact) };
    });
    let assigned = 0;
    for (const share of shares) {
      share.item.allocated += share.base;
      assigned += share.base;
    }
    remaining -= assigned;
    if (remaining <= 0) break;
    shares.sort((a, b) => b.fraction - a.fraction || b.item.weight - a.item.weight);
    let progressed = false;
    for (const share of shares) {
      if (!remaining) break;
      if (share.item.allocated < share.item.available) {
        share.item.allocated += 1;
        remaining -= 1;
        progressed = true;
      }
    }
    if (!progressed && assigned === 0) break;
  }

  return Object.fromEntries(entries.map((item) => [item.subject, item.allocated]));
}

module.exports = { allocateSubjectCounts, subjectWeight };
