const { Outcome } = require('../learning/models');
const Attempt = require('./attempt.model');
const UserQuestionProgress = require('../practice/user-question-progress.model');

async function getQuestionProgress(userId, questionId) {
  const timed = [
    { $match: { userId, status: 'SUBMITTED', ...(questionId && { 'answers.questionId': questionId }) } },
    { $unwind: '$answers' },
    {
      $match: {
        'answers.awardAll': { $ne: true },
        $or: [{ 'answers.visited': true }, { 'answers.attempted': true }],
      },
    },
    { $sort: { submittedAt: 1 } },
    ...(questionId ? [{ $match: { 'answers.questionId': questionId } }] : []),
    {
      $group: {
        _id: '$answers.questionId',
        first: {
          $first: {
            at: '$submittedAt',
            answered: '$answers.attempted',
            correct: '$answers.isCorrect',
            session: '$_id',
          },
        },
        timesSeen: { $sum: 1 },
        correct: { $sum: { $cond: ['$answers.isCorrect', 1, 0] } },
        attempted: { $sum: { $cond: ['$answers.attempted', 1, 0] } },
        lastSeen: { $max: '$submittedAt' },
        lastAnswered: { $max: { $cond: ['$answers.attempted', '$submittedAt', null] } },
        lastCorrect: { $max: { $cond: ['$answers.isCorrect', '$submittedAt', null] } },
        lastWrong: {
          $max: {
            $cond: [{ $and: ['$answers.attempted', { $not: ['$answers.isCorrect'] }] }, '$submittedAt', null],
          },
        },
      },
    },
  ];
  const [tests, practice, outcomes, opens] = await Promise.all([
    Attempt.aggregate(timed),
    UserQuestionProgress.find({ userId, ...(questionId && { questionId }) })
      .select('-history')
      .lean(),
    Outcome.aggregate([
      { $match: { userId, kind: 'PRACTICE', ...(questionId && { questionId }) } },
      { $sort: { questionId: 1, at: 1, _id: 1 } },
      {
        $group: {
          _id: '$questionId',
          questionId: { $first: '$questionId' },
          times_seen: { $sum: 1 },
          times_correct: { $sum: { $cond: ['$correct', 1, 0] } },
          last_seen: { $last: '$at' },
          last_is_correct: { $last: '$correct' },
          last_correct: { $max: { $cond: ['$correct', '$at', null] } },
          last_wrong: { $max: { $cond: ['$correct', null, '$at'] } },
          first: {
            $first: {
              at: '$at',
              answered: true,
              correct: '$correct',
              assisted: '$assisted',
              session: { $dateToString: { date: '$at', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } },
            },
          },
        },
      },
    ]),
    Outcome.aggregate([
      { $match: { userId, kind: 'OPEN', ...(questionId && { questionId }) } },
      { $group: { _id: '$questionId', lastSeen: { $max: '$at' }, opens: { $sum: 1 } } },
    ]),
  ]);
  const rows = new Map(tests.map((item) => [String(item._id), item]));
  const latest = (a, b) => (!a || (b && b > a) ? (b ?? null) : a);
  for (const item of [...practice, ...outcomes]) {
    const key = String(item.questionId);
    const test = rows.get(key);
    rows.set(key, {
      _id: item.questionId,
      legacy: test?.legacy || !item.first,
      first: !test?.first || (item.first && item.first.at < test.first.at) ? item.first : test.first,
      timesSeen: (test?.timesSeen || 0) + item.times_seen,
      correct: (test?.correct || 0) + item.times_correct,
      attempted: (test?.attempted || 0) + item.times_seen,
      lastSeen: latest(test?.lastSeen, item.last_seen),
      lastAnswered: latest(test?.lastAnswered, item.last_seen),
      lastCorrect: latest(test?.lastCorrect, item.last_correct),
      lastWrong: latest(test?.lastWrong, item.last_wrong),
      lastIsCorrect:
        !test?.lastAnswered || item.last_seen >= test.lastAnswered
          ? item.last_is_correct
          : test.lastIsCorrect,
    });
  }
  for (const item of opens) {
    const key = String(item._id);
    const record = rows.get(key);
    if (record) record.lastSeen = latest(record.lastSeen, item.lastSeen);
    else
      rows.set(key, {
        _id: item._id,
        timesSeen: item.opens,
        lastSeen: item.lastSeen,
        correct: 0,
        attempted: 0,
      });
  }
  return [...rows.values()];
}

module.exports = { getQuestionProgress };
