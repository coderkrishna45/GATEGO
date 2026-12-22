const { accuracy: percent } = require('../test/scoring');
const { skills } = require('../taxonomy/skills');
const Question = require('../pyq/question.model');
const { getQuestionProgress } = require('../test/progress');

function summarize(stats) {
  const accuracy = percent(stats.correct, stats.attempts);
  return {
    ...stats,
    unseen: stats.total - stats.seen,
    accuracy,
    weakness: accuracy === null ? null : 100 - accuracy,
  };
}

async function getTopics(userId) {
  const [questions, history] = await Promise.all([
    Question.find({ status: 'PUBLISHED', awardAll: { $ne: true } })
      .select('taxonomy skillId reviewedAt origin')
      .lean(),
    getQuestionProgress(userId),
  ]);
  const progress = new Map(history.map((item) => [String(item._id), item]));
  const topics = new Map();
  for (const question of questions) {
    const skill = skills.find((s) => s.id === question.skillId);
    const { subject, chapter, topic } = skill
      ? { subject: skill.subject, chapter: skill.parent, topic: skill.name }
      : question.taxonomy;
    const key = question.skillId || JSON.stringify([subject, chapter, topic]);
    const stats = topics.get(key) || {
      subject,
      chapter,
      topic,
      skillId: question.skillId,
      sessions: new Set(),
      independent: 0,
      mistakes: 0,
      total: 0,
      seen: 0,
      attempted: 0,
      attempts: 0,
      correct: 0,
    };
    const record = progress.get(String(question._id));
    if (
      !record &&
      (question.reviewedAt || question.origin === 'SAMPLE') &&
      (!stats.nextId || (stats.sample && question.origin !== 'SAMPLE'))
    ) {
      stats.nextId = question._id;
      stats.sample = question.origin === 'SAMPLE';
    }
    // Review a previous miss only when it remains the latest answer. Repeats
    // never contribute a second independent first try.
    if (
      record?.lastWrong &&
      (!record.lastCorrect || record.lastWrong > record.lastCorrect) &&
      (question.reviewedAt || question.origin === 'SAMPLE')
    ) {
      const dueAt = +record.lastWrong + 7 * 86400000;
      if (dueAt <= Date.now() && (!stats.review || dueAt < stats.review.dueAt)) {
        stats.review = { id: question._id, dueAt, sample: question.origin === 'SAMPLE' };
      }
    }
    if (record?.first?.answered && !record.first.assisted && !record.legacy) {
      stats.independent++;
      stats.mistakes += Number(!record.first.correct);
      stats.sessions.add(String(record.first.session));
    }
    stats.total++;
    stats.seen += Number(Boolean(record));
    stats.attempted += Number(Boolean(record?.attempted));
    stats.attempts += record?.attempted || 0;
    stats.correct += record?.correct || 0;
    topics.set(key, stats);
  }
  return [...topics.values()]
    .map((row) =>
      summarize({
        ...row,
        sessions: row.sessions.size,
        recurring: row.independent >= 3 && row.sessions.size >= 2 && row.mistakes >= 2,
      })
    )
    .sort(
      (a, b) =>
        a.subject.localeCompare(b.subject) ||
        a.chapter.localeCompare(b.chapter) ||
        a.topic.localeCompare(b.topic)
    );
}

module.exports = { getTopics, summarize };
