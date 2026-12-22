const { accuracy } = require('../test/scoring');
const { finalizeExpired } = require('../test/test.controller');
const { Outcome } = require('../learning/models');
const { labSummary } = require('../learning/routes');
const express = require('express');
const Attempt = require('../test/attempt.model');
const UserQuestionProgress = require('../practice/user-question-progress.model');
const { getTopics, summarize } = require('./topic-progress');

const router = express.Router();

router.get('/summary', async (req, res) => {
  const userId = req.user._id;
  await finalizeExpired(userId);
  const [topics, tests, [direct], [recent], lab, running] = await Promise.all([
    getTopics(req.user._id),
    Attempt.aggregate([
      { $match: { userId: req.user._id, status: 'SUBMITTED' } },
      {
        $group: {
          _id: null,
          completed: { $sum: 1 },
          correct: { $sum: '$counts.correct' },
          wrong: { $sum: '$counts.wrong' },
          unattempted: { $sum: '$counts.unattempted' },
          seconds: { $sum: '$timeTakenSeconds' },
        },
      },
      { $project: { _id: 0 } },
    ]),
    UserQuestionProgress.aggregate([
      { $match: { userId: req.user._id } },
      {
        $group: {
          _id: null,
          correct: { $sum: '$times_correct' },
          wrong: { $sum: '$times_wrong' },
          seconds: { $sum: '$time_taken_seconds' },
        },
      },
    ]),
    Outcome.aggregate([
      { $match: { userId, kind: 'PRACTICE' } },
      {
        $group: {
          _id: null,
          correct: { $sum: { $cond: ['$correct', 1, 0] } },
          wrong: { $sum: { $cond: ['$correct', 0, 1] } },
          seconds: { $sum: '$seconds' },
        },
      },
    ]),
    labSummary(userId),
    Attempt.findOne({ userId, status: 'IN_PROGRESS' })
      .select('startedAt durationSeconds mode position')
      .sort({ startedAt: -1 })
      .lean(),
  ]);
  const subjects = new Map();
  for (const topic of topics) {
    const subject = subjects.get(topic.subject) || {
      subject: topic.subject,
      total: 0,
      seen: 0,
      attempted: 0,
      attempts: 0,
      correct: 0,
    };
    for (const field of ['total', 'seen', 'attempted', 'attempts', 'correct']) subject[field] += topic[field];
    subjects.set(topic.subject, subject);
  }
  const overall = tests[0] || { completed: 0, correct: 0, wrong: 0, unattempted: 0, seconds: 0 };
  for (const item of [direct, recent].filter(Boolean)) {
    overall.correct += item.correct;
    overall.wrong += item.wrong;
    overall.seconds += item.seconds;
  }
  const answered = overall.correct + overall.wrong;
  overall.accuracy = accuracy(overall.correct, answered);
  const weakest =
    topics
      .filter((topic) => topic.recurring)
      .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts)[0] || null;
  res.json({
    success: true,
    data: { overall, lab, running, subjects: [...subjects.values()].map(summarize), topics, weakest },
  });
});

router.get('/concept-map', async (req, res) => {
  const topics = await getTopics(req.user._id);
  const tree = {};
  for (const { subject, chapter, ...topic } of topics) {
    const key = ` ${subject}`;
    const chapterKey = ` ${chapter}`;
    tree[key] ??= { name: subject, chapters: {} };
    tree[key].chapters[chapterKey] ??= { name: chapter, topics: [] };
    tree[key].chapters[chapterKey].topics.push(topic);
  }
  const subjects = Object.values(tree).map(({ name, chapters }) => ({
    name,
    chapters: Object.values(chapters),
  }));
  res.json({ success: true, data: { exam: 'GATE', paper: 'CS', subjects } });
});

module.exports = router;
