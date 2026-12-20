const test = require('node:test');
const assert = require('node:assert/strict');
const { correctAnswerSchema, prepareQuestion } = require('./answers');

function question(overrides) {
  return {
    content: { text: 'What is 2 + 2?' },
    question_type: 'MCQ',
    options: [{ key: 'A', text: '3' }, { key: 'B', text: '4' }],
    correct_ans: 'B',
    marks: 1,
    year: 2024,
    paper: 'CS',
    taxonomy: { subject: 'DBMS', chapter: 'SQL', topic: 'Joins' },
    ...overrides,
  };
}

test('official answers accept a key, a key list, a number, and an inclusive range', () => {
  assert.equal(correctAnswerSchema.parse(' B '), 'B');
  assert.deepEqual(correctAnswerSchema.parse(['A', 'C']), ['A', 'C']);
  assert.equal(correctAnswerSchema.parse(7), 7);
  assert.deepEqual(correctAnswerSchema.parse({ min: -1.5, max: 2.5 }), { min: -1.5, max: 2.5 });
  for (const value of [null, true, {}, { min: 1 }, { min: 1, max: '2' }, [], ['']]) {
    assert.equal(correctAnswerSchema.safeParse(value).success, false, JSON.stringify(value));
  }
});

test('saved questions keep only an answer that matches the question type', () => {
  assert.equal(prepareQuestion(question({ correct_ans: ['b'] })).correct_ans, 'B');
  assert.deepEqual(
    prepareQuestion(question({
      question_type: 'MSQ',
      correct_ans: ['C', 'A'],
      options: [{ key: 'A', text: '1' }, { key: 'B', text: '2' }, { key: 'C', text: '3' }],
    })).correct_ans,
    ['A', 'C'],
  );
  assert.equal(prepareQuestion(question({ question_type: 'NAT', options: [], correct_ans: '4' })).correct_ans, 4);
  assert.deepEqual(
    prepareQuestion(question({ question_type: 'NAT', options: [], correct_ans: { min: 1, max: 2 } })).correct_ans,
    { min: 1, max: 2 },
  );

  for (const overrides of [
    { correct_ans: 'Z' },
    { correct_ans: null },
    { question_type: 'NAT', options: [], correct_ans: { min: 3, max: 1 } },
    { question_type: 'MSQ', correct_ans: [] },
  ]) {
    assert.throws(() => prepareQuestion(question(overrides)));
  }
});
