const test = require('node:test');
const assert = require('node:assert/strict');
const { fullMock, shuffle, paperIssues, sum } = require('./blueprint');
const { scoreAttempt, validateResponse } = require('./scoring');
const { readKeyTable } = require('../ai/pdf.service');
const { prepareQuestion } = require('../pyq/answers');
const samples = require('../../seed/sampleQuestions');
function rows(subject, n, ones) {
  return Array.from({ length: n }, (_, i) => ({
    _id: subject + i,
    taxonomy: { subject },
    marks: i < ones ? 1 : 2,
  }));
}
test('full mock obeys exact blueprint and rejects insufficient sets', () => {
  const bank = [
    ...rows('General Aptitude', 10, 5),
    ...rows('Engineering Mathematics', 9, 5),
    ...rows('Core', 46, 20),
  ];
  const selected = fullMock(shuffle(bank, 'stable'));
  assert.equal(sum(selected), 100);
  assert.equal(selected.length, 65);
  assert.equal(new Set(selected.map((q) => q._id)).size, 65);
  assert.deepEqual(shuffle(bank, 'stable'), shuffle([...bank].reverse(), 'stable'));
  assert.throws(() => fullMock(bank.slice(1)), /Cannot fill/);
  const paper = bank.map((q, i) => ({
    ...q,
    questionNumber: i + 1,
    section: i < 10 ? 'GA' : 'CS',
    reviewedAt: new Date(),
  }));
  assert.deepEqual(paperIssues(paper), []);
  assert.match(paperIssues(paper.slice(1))[0], /Missing Q1/);
});
test('blank accuracy, marks-to-all and response validation', () => {
  const result = scoreAttempt({
    questions: [
      { questionId: 'a', marks: 2, awardAll: true },
      { questionId: 'b', marks: 1, question_type: 'NAT' },
    ],
  });
  assert.equal(result.score.accuracy, null);
  assert.equal(result.counts.unattempted, 1);
  assert.equal(result.score.obtained, 2);
  for (const v of ['0x10', '1/2', 'Infinity', '1e2', '-'])
    assert.equal(validateResponse({ question_type: 'NAT' }, v), false);
  for (const v of ['.1', '-0.4', '2.', 0]) assert.equal(validateResponse({ question_type: 'NAT' }, v), true);
  assert.equal(validateResponse(samples[0], 'Z'), false);
});
test('session-column tables retain key metadata and reject wrong sessions', () => {
  const table =
    'Q. No. Session Question Type Section Key/Range Marks\n1 3 MCQ GA B 1\n46 3 MSQ CS-1 A;C;D 2\n57 3 NAT CS-1 4.24 to 4.26 2\nPage 2 of 2';
  const rows = readKeyTable(table, 'CS1');
  assert.equal(rows[0].session, '3');
  assert.deepEqual(rows[1].answer, ['A', 'C', 'D']);
  assert.deepEqual(rows[2].answer, { min: 4.24, max: 4.26 });
  assert.equal(readKeyTable(table, 'CS2'), null);
});
test('all seed lessons have valid keys, worked solutions and balanced MCQs', () => {
  const counts = {};
  for (const q of samples) {
    assert.ok(prepareQuestion(q).explanation && q.hint);
    if (q.question_type === 'MCQ') counts[q.correct_ans] = (counts[q.correct_ans] || 0) + 1;
  }
  assert.deepEqual(Object.values(counts).sort(), [5, 5, 5, 6]);
  assert.throws(() => prepareQuestion({ ...samples[0], origin: 'PYQ' }), /section/);
});
