const test = require('node:test');
const assert = require('node:assert/strict');
const { gradeAnswer, judge, scoreAttempt } = require('./scoring');

test('MCQ judges the selected key and treats a blank as unattempted', () => {
  const question = { question_type: 'MCQ', correct_ans: 'B' };
  assert.deepEqual(judge(question, 'B'), { attempted: true, isCorrect: true, normalized: 'B' });
  assert.equal(judge(question, 'A').isCorrect, false);
  assert.equal(judge(question, '').attempted, false);
  assert.equal(judge(question, null).attempted, false);
});

test('MSQ ignores order and rejects a partial set', () => {
  const question = { question_type: 'MSQ', correct_ans: ['C', 'B'] };
  assert.equal(judge(question, ['B', 'C']).isCorrect, true);
  assert.equal(judge(question, ['B']).isCorrect, false);
  assert.equal(judge(question, []).attempted, false);
});

test('NAT accepts an equivalent numeric string', () => {
  const question = { question_type: 'NAT', correct_ans: 7 };
  assert.equal(judge(question, '7').isCorrect, true);
  assert.equal(judge(question, '7.0').isCorrect, true);
  assert.equal(judge(question, '8').isCorrect, false);
});

test('single-answer grading matches the marks stored by a timed test', () => {
  const cases = [
    [{ question_type: 'MCQ', correct_ans: 'A', marks: 2, negative_marking: 2 / 3 }, 'B', -0.67],
    [{ question_type: 'MSQ', correct_ans: ['A', 'C'], marks: 2, negative_marking: 1 }, ['C', 'A'], 2],
    [{ question_type: 'MSQ', correct_ans: ['A', 'C'], marks: 2, negative_marking: 1 }, ['A'], 0],
    [{ question_type: 'NAT', correct_ans: { min: 4.9, max: 5.1 }, marks: 1 }, '5.1', 1],
  ];
  for (const [question, selected, expected] of cases) {
    const attempt = { questions: [{ ...question, questionId: 'q1' }], answers: [{ questionId: 'q1', selected }] };
    const graded = gradeAnswer(question, selected);
    scoreAttempt(attempt);
    assert.equal(graded.isCorrect, attempt.answers[0].isCorrect);
    assert.equal(attempt.answers[0].marksAwarded, expected);
  }
});

test('NAT ranges include both endpoints and reject values outside the range', () => {
  const question = { question_type: 'NAT', correct_ans: { min: -1.5, max: 2.5 } };
  assert.equal(judge(question, '-1.5').isCorrect, true);
  assert.equal(judge(question, '2.5').isCorrect, true);
  assert.equal(judge(question, '2.50001').isCorrect, false);
  assert.equal(judge(question, 'text').isCorrect, false);
});

test('score subtracts negative marks only for attempted wrong MCQs', () => {
  const attempt = {
    questions: [
      {
        questionId: 'q1',
        question_type: 'MCQ',
        marks: 2,
        negative_marking: 0.67,
        correct_ans: 'B',
        taxonomy: { subject: 'Operating Systems', chapter: 'Process Management', topic: 'CPU Scheduling' },
      },
      {
        questionId: 'q2',
        question_type: 'NAT',
        marks: 2,
        negative_marking: 0,
        correct_ans: 7,
        taxonomy: { subject: 'Operating Systems', chapter: 'Process Management', topic: 'CPU Scheduling' },
      },
      {
        questionId: 'q3',
        question_type: 'MSQ',
        marks: 2,
        negative_marking: 0,
        correct_ans: ['B', 'C'],
        taxonomy: { subject: 'DBMS', chapter: 'Transactions', topic: 'Concurrency Control' },
      },
      {
        questionId: 'q4',
        question_type: 'MCQ',
        marks: 1,
        negative_marking: 0.33,
        correct_ans: 'A',
        taxonomy: { subject: 'DBMS', chapter: 'Transactions', topic: 'ACID' },
      },
    ],
    answers: [
      { questionId: 'q1', selected: 'A', markedForReview: true },
      { questionId: 'q2', selected: '7' },
      { questionId: 'q3', selected: ['C', 'B'] },
    ],
  };

  const result = scoreAttempt(attempt);

  assert.equal(result.score.obtained, 3.33);
  assert.equal(result.score.maximum, 7);
  assert.equal(result.score.accuracy, 66.7);
  assert.deepEqual(result.counts, { correct: 2, wrong: 1, unattempted: 1, total: 4 });
  assert.equal(attempt.answers[0].marksAwarded, -0.67);
  assert.equal(attempt.answers[0].markedForReview, true);
  assert.equal(attempt.answers[3].attempted, false);
  assert.equal(attempt.answers[3].marksAwarded, 0);

  const scheduling = result.topics.find((topic) => topic.topic === 'CPU Scheduling');
  assert.equal(scheduling.correct, 1);
  assert.equal(scheduling.wrong, 1);
  assert.equal(scheduling.accuracy, 50);
});

test('alternate official keys accept only whole solutions, including disjoint numeric ranges', () => {
  for (const [question_type, alternatives, valid, invalid] of [
    ['MCQ', ['C', 'D'], ['C', 'D'], ['B']],
    ['MSQ', [['A', 'C', 'D'], ['C', 'D']], [['D', 'C'], ['A', 'C', 'D']], [['C'], ['A', 'D']]],
    ['NAT', [2, 4], [2, '4.0'], [3]],
    ['NAT', [{ min: 819, max: 820 }, 205], ['819.5', 205], [206, 818]],
  ]) {
    const q = { question_type, correct_ans: { alternatives }, marks: 2, negative_marking: 2 / 3 };
    for (const answer of valid) assert.equal(gradeAnswer(q, answer).marksAwarded, 2);
    for (const answer of invalid) assert.equal(judge(q, answer).isCorrect, false);
    assert.equal(gradeAnswer(q, '').attempted, false);
  }
});
