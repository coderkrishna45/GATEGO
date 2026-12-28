const test = require('node:test');
const assert = require('node:assert/strict');
const { readBank } = require('../src/seed/official');
const { paperId, paperIssues } = require('../src/modules/test/blueprint');
const { gradeAnswer, validateResponse, scoreAttempt } = require('../src/modules/test/scoring');

// Cross-check the machine-readable answer against the archived row before grading.
function checkKeyRow(q) {
  const match = /^(\d+) (?:\d+ )?(MCQ|MSQ|NAT) (GA|CS)(?:-?[12])? (.+) ([12])$/.exec(q.keyRow);
  assert.ok(match, q.keyRow);
  const [, printed, type, section, raw, marks] = match;
  const offset = q.year === 2017 && section === 'GA' ? -55 : q.year <= 2021 && section === 'CS' ? 10 : 0;
  assert.equal(Number(printed) + offset, q.questionNumber, q.sourceKey);
  assert.equal(type, q.question_type, q.sourceKey);
  assert.equal(section, q.section, q.sourceKey);
  assert.equal(Number(marks), q.marks, q.sourceKey);
  const keys = raw.split(/ or /i).map((answer) => {
    if (answer === 'MTA' || type === 'MCQ') return answer;
    if (type === 'MSQ') return answer.match(/[ABCD]/g).sort();
    const [min, max = min] = answer.split(/ to /i).map(Number);
    return min === max ? min : { min, max };
  });
  assert.deepEqual(q.correct_ans, keys.length === 1 ? keys[0] : { alternatives: keys }, q.sourceKey);
}

test('GATE CS 2017–2026 covers every session and scores every official key', () => {
  const bank = readBank();
  assert.equal(new Set(bank.map((q) => q.sourceKey)).size, 975);
  assert.equal(bank.filter((q) => q.awardAll).length, 2);
  assert.equal(bank.filter((q) => q.correct_ans.alternatives).length, 7);
  const groups = Object.groupBy(bank, paperId);
  for (let year = 2017; year <= 2026; year++) {
    for (const set of [2017, 2021, 2024, 2025, 2026].includes(year) ? ['CS1', 'CS2'] : ['CS']) {
      const questions = groups[year + ' / ' + set];
      assert.deepEqual(paperIssues(questions), []);
      const answers = [];
      for (const q of questions) {
        q.questionId = q.sourceKey;
        assert.ok(q.content.paperImage && q.sourcePage && q.keyRow);
        checkKeyRow(q);
        if (q.awardAll) continue;
        for (const key of q.correct_ans.alternatives || [q.correct_ans]) {
          for (const answer of key.min === undefined ? [key] : [key.min, key.max]) {
            assert.ok(validateResponse(q, answer), q.sourceKey);
            assert.equal(gradeAnswer(q, answer).marksAwarded, q.marks, q.sourceKey);
          }
        }
        const key = q.correct_ans.alternatives?.[0] ?? q.correct_ans;
        answers.push({ questionId: q.sourceKey, selected: key.min ?? key });
      }
      assert.equal(scoreAttempt({ questions, answers }).score.obtained, 100);
    }
  }
});
