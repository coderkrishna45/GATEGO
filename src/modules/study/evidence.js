const Attempt = require('../test/attempt.model');
const Question = require('../pyq/question.model');
const { Outcome } = require('../learning/models');
const { matchUnit } = require('./generator');
const { round2 } = require('../test/scoring');
function label(value) {
  if (value == null) return 'Skipped';
  if (value.alternatives) return value.alternatives.map(label).join(' or ');
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') return value.min + ' to ' + value.max;
  return String(value);
}
function issue(q, answer, kind, at, link, tag) {
  return {
    kind,
    at,
    link,
    tag,
    unit: matchUnit(q),
    subject: q.taxonomy.subject,
    title: q.taxonomy.topic,
    stem: q.content.text?.slice(0, 1000),
    answer: label(answer),
    key: label(q.correct_ans),
    explanation: (q.explanation || q.notes || '').slice(0, 1100),
    options: q.options
      ?.map((o) => o.key + ' · ' + o.text)
      .join('\n')
      .slice(0, 800),
  };
}
// Limit the inbox to recent work. Keep the newest result for any question,
// including a later correct answer, so a repaired item leaves the inbox.
async function collect(userId) {
  const [tests, practice] = await Promise.all([
    Attempt.find({ userId, status: 'SUBMITTED' })
      .sort({ submittedAt: -1 })
      .limit(8)
      .select('submittedAt questions answers durationSeconds mode')
      .lean(),
    Outcome.find({ userId, kind: 'PRACTICE' })
      .sort({ at: -1 })
      .limit(100)
      .select('questionId at correct answer version')
      .lean(),
  ]);
  const bank = await Question.find({ _id: { $in: practice.map((p) => p.questionId) }, status: 'PUBLISHED' })
    .select('taxonomy skillId options content.text explanation notes correct_ans updatedAt awardAll')
    .lean();
  const questions = new Map(bank.map((q) => [String(q._id), q]));
  const history = [];
  for (const p of practice) {
    const q = questions.get(String(p.questionId));
    if (!q || q.awardAll || (p.version && q.updatedAt?.toISOString() !== p.version)) continue;
    history.push({
      id: String(q._id),
      at: p.at,
      problem: !p.correct && issue(q, p.answer, 'Practice', p.at, '/practice/' + q._id, 'Incorrect'),
    });
  }
  for (const t of tests) {
    const answers = new Map(t.answers.map((a) => [String(a.questionId), a]));
    for (const q of t.questions) {
      if (q.awardAll) continue;
      const id = String(q.questionId),
        a = answers.get(id);
      const skipped = !a?.attempted;
      const problem = !a?.isCorrect && {
        ...issue(
          q,
          a?.selected,
          'Test',
          t.submittedAt,
          '/test/' + t._id + '/result#question-' + id,
          skipped ? 'Skipped' : 'Incorrect'
        ),
        seconds: a?.timeTakenSeconds || 0,
        order: q.order,
        penalty: round2(Math.max(0, -(a?.marksAwarded || 0))),
      };
      history.push({ id, at: t.submittedAt, problem });
    }
  }
  const latest = new Map();
  for (const h of history.sort((a, b) => b.at - a.at)) if (!latest.has(h.id)) latest.set(h.id, h.problem);
  return [...latest.entries()]
    .filter(([, p]) => p)
    .map(([id, p]) => ({ id, ...p }))
    .sort(
      (a, b) =>
        Number(a.tag === 'Skipped') - Number(b.tag === 'Skipped') ||
        (b.penalty || 0) - (a.penalty || 0) ||
        b.at - a.at
    )
    .slice(0, 50);
}
module.exports = { collect };
