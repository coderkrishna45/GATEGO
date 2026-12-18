const express = require('express');
const Attempt = require('../test/attempt.model');
const UserQuestionProgress = require('../practice/user-question-progress.model');
const { getTopics, summarize } = require('./topic-progress');

const router = express.Router();

router.get('/summary', async (req, res) => {
  const [topics, tests, [direct]] = await Promise.all([
    getTopics(req.user._id),
    Attempt.aggregate([
      { $match: { userId: req.user._id, status: 'SUBMITTED' } },
      { $group: { _id: null, completed: { $sum: 1 }, correct: { $sum: '$counts.correct' }, wrong: { $sum: '$counts.wrong' }, unattempted: { $sum: '$counts.unattempted' }, seconds: { $sum: '$timeTakenSeconds' } } },
      { $project: { _id: 0 } },
    ]),
    UserQuestionProgress.aggregate([
      { $match: { userId: req.user._id } },
      { $group: { _id: null, correct: { $sum: '$times_correct' }, wrong: { $sum: '$times_wrong' }, seconds: { $sum: '$time_taken_seconds' } } },
    ]),
  ]);
  const subjects = new Map();
  for (const topic of topics) {
    const subject = subjects.get(topic.subject) || { subject: topic.subject, total: 0, seen: 0, attempted: 0, attempts: 0, correct: 0 };
    for (const field of ['total', 'seen', 'attempted', 'attempts', 'correct']) subject[field] += topic[field];
    subjects.set(topic.subject, subject);
  }
  const overall = tests[0] || { completed: 0, correct: 0, wrong: 0, unattempted: 0, seconds: 0 };
  if (direct) {
    overall.correct += direct.correct;
    overall.wrong += direct.wrong;
    overall.seconds += direct.seconds;
  }
  const answered = overall.correct + overall.wrong;
  overall.accuracy = answered ? Math.round(100 * overall.correct / answered) : null;
  const weakest = topics.filter((topic) => topic.accuracy !== null).sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts)[0] || null;
  res.json({ success: true, data: { overall, subjects: [...subjects.values()].map(summarize), topics, weakest } });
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
  const subjects = Object.values(tree).map(({ name, chapters }) => ({ name, chapters: Object.values(chapters) }));
  res.json({ success: true, data: { exam: 'GATE', paper: 'CS', subjects } });
});

module.exports = router;
