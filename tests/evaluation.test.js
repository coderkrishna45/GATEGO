const test = require('node:test');
const assert = require('node:assert/strict');
const { report } = require('../scripts/pilot');
const { compare, reviewMetrics } = require('../scripts/benchmark');

test('fidelity compares each identity, both NAT bounds, and unordered MSQ keys', () => {
  const a = { section: 'CS', questionNumber: 11, questionType: 'MSQ', answer: ['B', 'A'], marks: 1 };
  const b = { ...a, questionNumber: 12, questionType: 'NAT', answer: { min: 2, max: 3 } };
  const c = { ...a, questionNumber: 13 };
  const results = compare(
    [
      { ...a, answer: ['A', 'B'] },
      { ...b, answer: { min: 2, max: 4 } },
    ],
    [a, b, c]
  );
  assert.deepEqual(results, {
    expected: 3,
    exact: 1,
    percent: 33.33,
    missing: ['CS-13'],
    mismatches: ['CS-12'],
    unexpected: [],
  });
  assert.equal(reviewMetrics([]).recall, null);
  assert.equal(reviewMetrics([{ reviewSeconds: 10 }, { reviewSeconds: 4 }]).medianSeconds, 7);
});
test('pilot aggregates by participant and discloses missing follow-ups', () => {
  const all = [true, true, true].map((correct) => ({ correct }));
  const row = { arm: 'guided', pretest: all, followup: all };
  const other = { ...row, arm: 'retry', followup: all.map(() => ({ correct: false })) };
  const stats = report([row, row, other, other, { ...row, followup: null }]);
  assert.equal(stats.groups.guided.missing, 1);
  assert.equal(stats.differencePoints, 100);
  assert.deepEqual(stats.interval, [100, 100]);
  assert.equal(report([row]).differencePoints, null);
});
