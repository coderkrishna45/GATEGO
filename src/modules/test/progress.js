const Attempt = require('./attempt.model');
const UserQuestionProgress = require('../practice/user-question-progress.model');

async function getQuestionProgress(userId, questionId) {
  const timed = [
    { $match: { userId, status: 'SUBMITTED', ...(questionId && { 'answers.questionId': questionId }) } },
    { $unwind: '$answers' },
    ...(questionId ? [{ $match: { 'answers.questionId': questionId } }] : []),
    { $group: {
      _id: '$answers.questionId',
      timesSeen: { $sum: 1 },
      correct: { $sum: { $cond: ['$answers.isCorrect', 1, 0] } },
      attempted: { $sum: { $cond: ['$answers.attempted', 1, 0] } },
      lastSeen: { $max: '$submittedAt' },
      lastAnswered: { $max: { $cond: ['$answers.attempted', '$submittedAt', null] } },
      lastCorrect: { $max: { $cond: ['$answers.isCorrect', '$submittedAt', null] } },
      lastWrong: { $max: { $cond: [
        { $and: ['$answers.attempted', { $not: ['$answers.isCorrect'] }] }, '$submittedAt', null,
      ] } },
    } },
  ];
  const [tests, practice] = await Promise.all([
    Attempt.aggregate(timed),
    UserQuestionProgress.find({ userId, ...(questionId && { questionId }) }).select('-history').lean(),
  ]);
  const rows = new Map(tests.map((item) => [String(item._id), item]));
  const latest = (a, b) => !a || (b && b > a) ? b ?? null : a;
  for (const item of practice) {
    const key = String(item.questionId);
    const test = rows.get(key);
    rows.set(key, {
      _id: item.questionId,
      timesSeen: (test?.timesSeen || 0) + item.times_seen,
      correct: (test?.correct || 0) + item.times_correct,
      attempted: (test?.attempted || 0) + item.times_seen,
      lastSeen: latest(test?.lastSeen, item.last_seen),
      lastAnswered: latest(test?.lastAnswered, item.last_seen),
      lastCorrect: latest(test?.lastCorrect, item.last_correct),
      lastWrong: latest(test?.lastWrong, item.last_wrong),
      lastIsCorrect: !test?.lastAnswered || item.last_seen >= test.lastAnswered ? item.last_is_correct : undefined,
    });
  }
  return [...rows.values()];
}

module.exports = { getQuestionProgress };
