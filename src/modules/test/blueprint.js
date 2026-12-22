const { createHash, randomUUID } = require('node:crypto');
const { fail } = require('../../utils/http');

function paperId(q) {
  return q.year + ' / ' + q.paperSet;
}
function section(q) {
  if (q.section === 'GA' || q.taxonomy.subject === 'General Aptitude') return 'GA';
  return q.taxonomy.subject === 'Engineering Mathematics' ? 'Math' : 'Core';
}
const sum = (rows) => rows.reduce((s, q) => s + q.marks, 0);
function paperIssues(rows) {
  const issues = [];
  const ids = new Set(rows.map((q) => q.questionNumber));
  const missing = Array.from({ length: 65 }, (_, i) => i + 1).filter((id) => !ids.has(id));
  if (missing.length) issues.push('Missing Q' + missing.join(', '));
  if (rows.length !== ids.size) issues.push('Duplicate numbers');
  if (rows.length !== 65 || sum(rows) !== 100)
    issues.push(rows.length + '/65 questions, ' + sum(rows) + '/100 marks');
  if (
    sum(rows.filter((q) => q.section === 'GA')) !== 15 ||
    rows.some((q) => q.section !== (q.questionNumber <= 10 ? 'GA' : 'CS'))
  )
    issues.push('Check section assignments');
  if (rows.some((q) => !q.reviewedAt)) issues.push('Review outstanding');
  return issues;
}

// Try every legal split of one- and two-mark slots across sections.
// The sum of two-mark slots must equal 100 - 65 = 35.
function fullMock(rows) {
  const groups = Object.entries({ GA: 15, Math: 13, Core: 72 }).map(([key, target]) => {
    const items = rows.filter((q) => section(q) === key);
    return {
      key,
      target,
      ones: items.filter((q) => q.marks === 1),
      twos: items.filter((q) => q.marks === 2),
    };
  });
  const solutions = [];
  function search(i, remaining, selected) {
    if (i === groups.length) {
      if (!remaining) solutions.push(selected);
      return;
    }
    const { target, ones, twos } = groups[i];
    for (let n = 0; n <= Math.min(remaining, twos.length, target / 2); n++) {
      if (target - 2 * n > ones.length) continue;
      search(i + 1, remaining - n, selected.concat(ones.slice(0, target - 2 * n), twos.slice(0, n)));
    }
  }
  search(0, 35, []);
  const diversity = (list) => new Set(list.map((q) => q.taxonomy.subject)).size;
  solutions.sort((a, b) => diversity(b) - diversity(a));
  if (!solutions.length)
    throw fail(
      422,
      'Cannot fill 65 slots with this mix of marks. Available / required marks · ' +
        groups.map((g) => g.key + ' ' + (g.ones.length + 2 * g.twos.length) + '/' + g.target).join(' · ') +
        '. Try a custom set.'
    );
  return solutions[0];
}
function shuffle(rows, seed = randomUUID()) {
  const ranks = rows.map((q) => ({
    q,
    rank: createHash('sha256')
      .update(seed + q._id)
      .digest('hex'),
  }));
  return ranks.sort((a, b) => a.rank.localeCompare(b.rank)).map((r) => r.q);
}
function fingerprint(rows, available) {
  return createHash('sha256')
    .update(JSON.stringify([available, ...rows.map((q) => [q._id, q.updatedAt, q.marks])]))
    .digest('hex');
}
module.exports = { fullMock, paperId, paperIssues, shuffle, sum, fingerprint };
