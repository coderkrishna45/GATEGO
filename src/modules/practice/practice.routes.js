const express = require('express');
const { z } = require('zod');
const Question = require('../pyq/question.model');
const UserQuestionProgress = require('./user-question-progress.model');
const { getQuestionProgress } = require('../test/progress');
const { gradeAnswer, round2 } = require('../test/scoring');
const { getTopics } = require('../analytics/topic-progress');
const { fail } = require('../../utils/http');

const router = express.Router();
const published = { status: 'PUBLISHED' };
const order = { year: -1, _id: 1 };
const publicFields = 'content options question_type marks negative_marking year paper paperSet section questionNumber taxonomy origin';
const filterText = z.string().trim().min(1).max(120).optional();
const filters = z.object({
  subject: filterText,
  chapter: filterText,
  topic: filterText,
  year: z.coerce.number().int().min(1991).max(9999).optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
  question_type: z.enum(['MCQ', 'MSQ', 'NAT']).optional(),
  status: z.enum(['ALL', 'UNSOLVED', 'SOLVED', 'INCORRECT']).default('ALL'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const submission = z.object({
  user_answer: z.union([z.string().trim().min(1).max(100), z.number(), z.array(z.string().trim().min(1).max(20)).min(1).max(10)]),
  time_taken_seconds: z.number().int().min(0).max(86400).default(0),
});

function viewProgress(record) {
  const timesSeen = record?.attempted || 0;
  const timesCorrect = record?.correct || 0;
  const lastIsCorrect = record?.lastIsCorrect ?? Boolean(record?.lastCorrect && (!record.lastWrong || record.lastCorrect >= record.lastWrong));
  const state = !timesSeen ? 'UNSOLVED' : lastIsCorrect ? 'CORRECT' : 'INCORRECT';
  return {
    times_seen: timesSeen,
    times_correct: timesCorrect,
    times_wrong: timesSeen - timesCorrect,
    last_seen: record?.lastAnswered || null,
    last_correct: record?.lastCorrect || null,
    last_wrong: record?.lastWrong || null,
    state,
  };
}

function matchQuestions(query, progress) {
  const filter = { ...published };
  for (const field of ['subject', 'chapter', 'topic', 'difficulty']) {
    if (query[field]) filter[`taxonomy.${field}`] = query[field];
  }
  if (query.year) filter.year = query.year;
  if (query.question_type) filter.question_type = query.question_type;
  if (query.status !== 'ALL') {
    const state = { UNSOLVED: 'UNSOLVED', SOLVED: 'CORRECT', INCORRECT: 'INCORRECT' }[query.status];
    const unsolved = state === 'UNSOLVED';
    const ids = progress.filter((record) => {
      const current = viewProgress(record).state;
      return unsolved ? current !== 'UNSOLVED' : current === state;
    }).map((record) => record._id);
    filter._id = { [unsolved ? '$nin' : '$in']: ids };
  }
  return filter;
}

function present(question, record) {
  const { _id, content, options, question_type, marks, negative_marking, year, paper, paperSet, section, questionNumber, taxonomy, origin } = question;
  return { id: String(_id), content, options, question_type, marks, negative_marking, year, paper, paperSet, section, questionNumber, taxonomy, origin, progress: viewProgress(record) };
}

router.get('/questions', async (req, res) => {
  const query = filters.parse(req.query);
  const progress = await getQuestionProgress(req.user._id);
  const filter = matchQuestions(query, progress);
  const [questions, total] = await Promise.all([
    Question.find(filter).select(publicFields).sort(order).skip((query.page - 1) * query.limit).limit(query.limit).lean(),
    Question.countDocuments(filter),
  ]);
  const byId = new Map(progress.map((record) => [String(record._id), record]));
  res.json({ success: true, data: { items: questions.map((question) => present(question, byId.get(String(question._id)))), total, page: query.page, limit: query.limit } });
});

router.get('/questions/:id', async (req, res) => {
  const query = filters.parse(req.query);
  const question = await Question.findOne({ ...published, _id: req.params.id }).select(publicFields).lean();
  if (!question) throw fail(404, 'Published question not found');
  const progress = await getQuestionProgress(req.user._id);
  const filter = matchQuestions(query, progress);
  const { _id, year } = question;
  function neighbor(yearOperator, idOperator, sort) {
    return Question.findOne({ ...filter, $or: [{ year: { [yearOperator]: year } }, { year, _id: { [idOperator]: _id } }] })
      .select('_id').sort(sort).lean();
  }
  const [previous, next] = await Promise.all([neighbor('$gt', '$lt', { year: 1, _id: -1 }), neighbor('$lt', '$gt', order)]);
  const data = present(question, progress.find((record) => String(record._id) === String(_id)));
  res.json({ success: true, data: { ...data, previous_id: previous ? String(previous._id) : null, next_id: next ? String(next._id) : null } });
});

function validateAnswer(question, answer) {
  if (question.question_type === 'NAT') {
    if (!Array.isArray(answer) && Number.isFinite(Number(answer))) return;
    throw fail(400, 'Enter a numeric answer');
  }
  const keys = new Set(question.options.map((option) => option.key));
  if (question.question_type === 'MCQ' && typeof answer === 'string' && keys.has(answer)) return;
  if (question.question_type === 'MSQ' && Array.isArray(answer) && answer.every((key) => keys.has(key))) return;
  throw fail(400, question.question_type === 'MCQ' ? 'Select an option' : 'Select one or more options');
}

async function recordAnswer(userId, questionId, grade, seconds) {
  const attemptedAt = new Date();
  const match = { userId, questionId };
  const update = {
    $inc: { times_seen: 1, times_correct: Number(grade.isCorrect), times_wrong: Number(!grade.isCorrect), time_taken_seconds: seconds },
    $currentDate: { last_seen: true, [grade.isCorrect ? 'last_correct' : 'last_wrong']: true },
    $set: { last_is_correct: grade.isCorrect },
    $push: { history: { attempted_at: attemptedAt, user_answer: grade.normalized, is_correct: grade.isCorrect, marks_awarded: round2(grade.marksAwarded), time_taken_seconds: seconds } },
  };
  await UserQuestionProgress.init();
  try {
    await UserQuestionProgress.updateOne(match, update, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    // Another first submission created the unique user/question row.
    await UserQuestionProgress.updateOne(match, update);
  }
}

router.post('/questions/:id/check', async (req, res) => {
  const { user_answer: answer, time_taken_seconds: seconds } = submission.parse(req.body);
  const question = await Question.findOne({ ...published, _id: req.params.id })
    .select('question_type options.key marks negative_marking correct_ans explanation notes').lean();
  if (!question) throw fail(404, 'Published question not found');
  validateAnswer(question, answer);
  const grade = gradeAnswer(question, answer);
  await recordAnswer(req.user._id, question._id, grade, seconds);
  const [progress] = await getQuestionProgress(req.user._id, question._id);
  res.json({ success: true, data: {
    is_correct: grade.isCorrect,
    marks_awarded: round2(grade.marksAwarded),
    correct_answer: question.correct_ans,
    explanation: question.explanation,
    notes: question.notes,
    updated_progress: viewProgress(progress),
  } });
});

function taxonomyLevel(name, childrenField, children, totals) {
  const { total, attempted, attempts, correct } = totals;
  return { name, total_questions: total, solved_count: attempted, accuracy_percentage: attempts ? Math.round(100 * correct / attempts) : null, ...(childrenField && { [childrenField]: children }) };
}

function aggregateLevel(rows, field, childrenField, buildChildren) {
  const groups = new Map();
  for (const row of rows) {
    const name = row[field];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  return [...groups].map(([name, group]) => {
    const totals = { total: 0, attempted: 0, attempts: 0, correct: 0 };
    for (const row of group) for (const key of Object.keys(totals)) totals[key] += row[key];
    return taxonomyLevel(name, childrenField, buildChildren(group), totals);
  });
}

router.get('/taxonomy', async (req, res) => {
  const [topics, years] = await Promise.all([getTopics(req.user._id), Question.distinct('year', published)]);
  const subjects = aggregateLevel(topics, 'subject', 'chapters', (rows) =>
    aggregateLevel(rows, 'chapter', 'topics', (chapter) => chapter.map((topic) => taxonomyLevel(topic.topic, null, null, topic))));
  res.json({ success: true, data: { subjects, years: years.sort((a, b) => b - a) } });
});

module.exports = router;
