const test = require('node:test');
const assert = require('node:assert/strict');
const { allocateSubjectCounts } = require('./subject-allocation');

test('allocates a multi-subject test approximately by GATE weightage', () => {
  const result = allocateSubjectCounts({
    'General Aptitude': 100, 'Engineering Mathematics': 100,
    'Programming and Data Structures': 100, Algorithms: 100,
    DBMS: 100, 'Operating Systems': 100, 'Computer Networks': 100,
    'Theory of Computation': 100, 'Computer Organization': 100,
  }, 40);
  assert.equal(Object.values(result).reduce((sum, value) => sum + value, 0), 40);
  assert.ok(result['General Aptitude'] >= result['Theory of Computation']);
  assert.ok(result['Engineering Mathematics'] >= result['Theory of Computation']);
});

test('redistributes a capped subject allocation to subjects with remaining stock', () => {
  const result = allocateSubjectCounts({ 'General Aptitude': 1, DBMS: 100, 'Operating Systems': 100 }, 20);
  assert.equal(Object.values(result).reduce((sum, value) => sum + value, 0), 20);
  assert.equal(result['General Aptitude'], 1);
  assert.ok(result.DBMS + result['Operating Systems'] === 19);
});

test('does not allocate more questions than available', () => {
  assert.deepEqual(allocateSubjectCounts({ DBMS: 2, 'Operating Systems': 3 }, 20), { DBMS: 2, 'Operating Systems': 3 });
});
