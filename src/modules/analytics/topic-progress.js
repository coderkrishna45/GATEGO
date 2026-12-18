const Question = require('../pyq/question.model');
const { getQuestionProgress } = require('../test/progress');

function summarize(stats) {
  const accuracy = stats.attempts ? Math.round(100 * stats.correct / stats.attempts) : null;
  return { ...stats, unseen: stats.total - stats.seen, accuracy, weakness: accuracy === null ? null : 100 - accuracy };
}

async function getTopics(userId) {
  const [questions, history] = await Promise.all([
    Question.find({ status: 'PUBLISHED' }).select('taxonomy').lean(),
    getQuestionProgress(userId),
  ]);
  const progress = new Map(history.map((item) => [String(item._id), item]));
  const topics = new Map();
  for (const question of questions) {
    const { subject, chapter, topic } = question.taxonomy;
    const key = JSON.stringify([subject, chapter, topic]);
    const stats = topics.get(key) || { subject, chapter, topic, total: 0, seen: 0, attempted: 0, attempts: 0, correct: 0 };
    const record = progress.get(String(question._id));
    stats.total++;
    stats.seen += Number(Boolean(record));
    stats.attempted += Number(Boolean(record?.attempted));
    stats.attempts += record?.attempted || 0;
    stats.correct += record?.correct || 0;
    topics.set(key, stats);
  }
  return [...topics.values()].map(summarize).sort((a, b) => a.subject.localeCompare(b.subject) || a.chapter.localeCompare(b.chapter) || a.topic.localeCompare(b.topic));
}

module.exports = { getTopics, summarize };
