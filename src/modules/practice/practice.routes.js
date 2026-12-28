const express = require('express');
const { z } = require('zod');
const Question = require('../pyq/question.model');
const { randomUUID } = require('node:crypto');
const { Outcome, Bookmark, Report } = require('../learning/models');
const { getQuestionProgress } = require('../test/progress');
const { gradeAnswer, round2, validateResponse, accuracy } = require('../test/scoring');
const { getTopics } = require('../analytics/topic-progress');
const { fail } = require('../../utils/http');

const router = express.Router();
const published = { status: 'PUBLISHED' };
const order = { year: -1, _id: 1 };
const publicFields =
  'awardAll updatedAt hint figureAlt skillId content options question_type marks negative_marking year paper paperSet section questionNumber taxonomy origin';
const filterText = z.string().trim().min(1).max(120).optional();
const filters = z.object({
  search: filterText,
  paperSet: z.enum(['OFFICIAL', 'CS', 'CS1', 'CS2']).optional(),
  skillId: filterText,
  subject: filterText,
  chapter: filterText,
  topic: filterText,
  year: z.coerce.number().int().min(1991).max(9999).optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
  question_type: z.enum(['MCQ', 'MSQ', 'NAT']).optional(),
  status: z.enum(['ALL', 'UNSOLVED', 'SOLVED', 'INCORRECT', 'SAVED']).default('ALL'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const submission = z.object({
  version: z.string().optional(),
  eventId: z.string().uuid().optional(),
  assisted: z.boolean().default(false),
  user_answer: z.union([
    z.string().trim().min(1).max(100),
    z.number(),
    z.array(z.string().trim().min(1).max(20)).min(1).max(10),
  ]),
  time_taken_seconds: z.number().int().min(0).max(86400).default(0),
});

function viewProgress(record) {
  const timesSeen = record?.attempted || 0;
  const timesCorrect = record?.correct || 0;
  const lastIsCorrect =
    record?.lastIsCorrect ??
    Boolean(record?.lastCorrect && (!record.lastWrong || record.lastCorrect >= record.lastWrong));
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

function matchQuestions(query, progress, saved) {
  const filter = { ...published };
  for (const field of ['subject', 'chapter', 'topic', 'difficulty']) {
    if (query[field]) filter[`taxonomy.${field}`] = query[field];
  }
  if (query.search) {
    const term = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and = [
      {
        $or: ['content.text', 'taxonomy.subject', 'taxonomy.chapter', 'taxonomy.topic'].map((k) => ({
          [k]: term,
        })),
      },
    ];
  }
  if (query.skillId) {
    filter.skillId = query.skillId;
    delete filter['taxonomy.chapter'];
    delete filter['taxonomy.topic'];
  } else if (query.chapter) {
    const ids = require('../taxonomy/skills')
      .skills.filter(
        (s) =>
          s.subject === query.subject &&
          s.parent === query.chapter &&
          (!query.topic || s.name === query.topic)
      )
      .map((s) => s.id);
    if (ids.length) {
      delete filter['taxonomy.chapter'];
      delete filter['taxonomy.topic'];
      filter.$or = [
        { skillId: { $in: ids } },
        { 'taxonomy.chapter': query.chapter, ...(query.topic && { 'taxonomy.topic': query.topic }) },
      ];
    }
  }
  if (query.paperSet) {
    filter.origin = 'PYQ';
    filter.paper = 'CS';
    filter.paperSet = query.paperSet === 'OFFICIAL' ? { $exists: true } : query.paperSet;
  }
  if (query.year) filter.year = query.year;
  if (query.question_type) filter.question_type = query.question_type;
  if (query.status === 'SAVED') filter._id = { $in: saved };
  else if (query.status !== 'ALL') {
    const state = { UNSOLVED: 'UNSOLVED', SOLVED: 'CORRECT', INCORRECT: 'INCORRECT' }[query.status];
    const unsolved = state === 'UNSOLVED';
    if (unsolved) filter.awardAll = { $ne: true };
    const ids = progress
      .filter((record) => {
        const current = viewProgress(record).state;
        return unsolved ? current !== 'UNSOLVED' : current === state;
      })
      .map((record) => record._id);
    filter._id = { [unsolved ? '$nin' : '$in']: ids };
  }
  return filter;
}

function present(question, record) {
  const {
    _id,
    content,
    options,
    question_type,
    marks,
    negative_marking,
    year,
    paper,
    paperSet,
    section,
    questionNumber,
    taxonomy,
    origin,
  } = question;
  return {
    id: String(_id),
    version: question.updatedAt,
    awardAll: question.awardAll,
    hint: question.hint,
    figureAlt: question.figureAlt,
    skillId: question.skillId,
    content,
    options,
    question_type,
    marks,
    negative_marking,
    year,
    paper,
    paperSet,
    section,
    questionNumber,
    taxonomy,
    origin,
    progress: viewProgress(record),
  };
}

router.get('/questions', async (req, res) => {
  const query = filters.parse(req.query);
  const progress = await getQuestionProgress(req.user._id);
  const saved = await Bookmark.distinct('questionId', { userId: req.user._id });
  const filter = matchQuestions(query, progress, saved);
  const [questions, total] = await Promise.all([
    Question.find(filter)
      .select('awardAll content.text question_type marks year paper paperSet section questionNumber taxonomy origin')
      .sort(order)
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    Question.countDocuments(filter),
  ]);
  const byId = new Map(progress.map((record) => [String(record._id), record]));
  res.json({
    success: true,
    data: {
      items: questions.map((question) => present(question, byId.get(String(question._id)))),
      total,
      page: query.page,
      limit: query.limit,
    },
  });
});

router.get('/questions/:id', async (req, res) => {
  const query = filters.parse(req.query);
  const question = await Question.findOne({ ...published, _id: req.params.id })
    .select(publicFields)
    .lean();
  if (!question) throw fail(404, 'Published question not found');
  const progress = await getQuestionProgress(req.user._id);
  const saved = await Bookmark.distinct('questionId', { userId: req.user._id });
  const filter = matchQuestions(query, progress, saved);
  const { _id, year } = question;
  function neighbor(yearOperator, idOperator, sort) {
    return Question.findOne({
      $and: [filter, { $or: [{ year: { [yearOperator]: year } }, { year, _id: { [idOperator]: _id } }] }],
    })
      .select('_id')
      .sort(sort)
      .lean();
  }
  const [previous, next] = await Promise.all([
    neighbor('$gt', '$lt', { year: 1, _id: -1 }),
    neighbor('$lt', '$gt', order),
  ]);
  const data = present(
    question,
    progress.find((record) => String(record._id) === String(_id))
  );
  res.json({
    success: true,
    data: {
      ...data,
      saved: saved.some((id) => id.equals(_id)),
      previous_id: previous ? String(previous._id) : null,
      next_id: next ? String(next._id) : null,
    },
  });
});

router.post('/questions/:id/open', async (req, res) => {
  const question = await Question.findOne({ ...published, _id: req.params.id })
    .select('updatedAt skillId')
    .lean();
  if (!question) throw fail(404, 'Published question not found');
  const eventId = z.string().uuid().parse(req.body.eventId);
  const userId = req.user._id;
  await Outcome.updateOne(
    { userId, eventId },
    {
      $setOnInsert: {
        userId,
        eventId,
        kind: 'OPEN',
        questionId: question._id,
        version: question.updatedAt?.toISOString(),
        skillId: question.skillId,
      },
    },
    { upsert: true }
  );
  res.json({ success: true });
});

router.post('/questions/:id/bookmark', async (req, res) => {
  const match = { userId: req.user._id, questionId: req.params.id };
  if (z.boolean().parse(req.body.saved))
    await Bookmark.updateOne(match, { $setOnInsert: match }, { upsert: true });
  else await Bookmark.deleteOne(match);
  res.json({ success: true });
});
router.post('/questions/:id/report', async (req, res) => {
  const text = z.string().trim().min(3).max(500).parse(req.body.text);
  await Report.create({ userId: req.user._id, questionId: req.params.id, text });
  res.status(201).json({ success: true });
});

router.post('/questions/:id/check', async (req, res) => {
  const {
    user_answer: answer,
    time_taken_seconds: seconds,
    eventId = randomUUID(),
    assisted,
    version,
  } = submission.parse(req.body);
  const question = await Question.findOne({ ...published, _id: req.params.id, awardAll: { $ne: true } })
    .select(
      'question_type options.key marks negative_marking correct_ans explanation notes skillId commonError updatedAt'
    )
    .lean();
  if (!question) throw fail(404, 'Published question not found');
  if (version && version !== question.updatedAt?.toISOString())
    throw fail(409, 'This question changed. Reload it before checking your answer.');
  if (!validateResponse(question, answer)) throw fail(400, 'Enter a decimal number or select valid options');
  const grade = gradeAnswer(question, answer);
  await Outcome.updateOne(
    { userId: req.user._id, eventId },
    {
      $setOnInsert: {
        userId: req.user._id,
        questionId: question._id,
        eventId,
        kind: 'PRACTICE',
        assisted,
        answer: grade.normalized,
        correct: grade.isCorrect,
        skillId: question.skillId,
        seconds,
        version: question.updatedAt?.toISOString(),
      },
    },
    { upsert: true }
  );
  const [progress] = await getQuestionProgress(req.user._id, question._id);
  res.json({
    success: true,
    data: {
      is_correct: grade.isCorrect,
      marks_awarded: round2(grade.marksAwarded),
      correct_answer: question.correct_ans,
      explanation: question.explanation,
      notes: question.notes,
      commonError: question.commonError,
      updated_progress: viewProgress(progress),
    },
  });
});

function taxonomyLevel(name, childrenField, children, totals) {
  const { total, attempted, attempts, correct } = totals;
  return {
    name,
    skillId: totals.skillId,
    total_questions: total,
    solved_count: attempted,
    accuracy_percentage: accuracy(correct, attempts),
    ...(childrenField && { [childrenField]: children }),
  };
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
    aggregateLevel(rows, 'chapter', 'topics', (chapter) =>
      chapter.map((topic) => taxonomyLevel(topic.topic, null, null, topic))
    )
  );
  res.json({ success: true, data: { subjects, years: years.sort((a, b) => b - a) } });
});

// Guest samples use seed keys in memory. They cannot access MongoDB questions or progress.
const guest = express.Router();
const samples = require('../../seed/sampleQuestions').filter((q) =>
  ['sample-os-sjf', 'sample-db-conflict-graph', 'sample-algo-merge-rec'].includes(q.seedKey)
);
guest.get('/', (req, res) =>
  res.json({
    success: true,
    data: samples.map((q) => ({
      id: q.seedKey,
      topic: q.taxonomy.topic,
      subject: q.taxonomy.subject,
      text: q.content.text,
    })),
  })
);
guest.param('id', (req, res, next) => {
  req.index = samples.findIndex((q) => q.seedKey === req.params.id);
  if (req.index < 0) throw fail(404, 'Sample not found');
  next();
});
guest.get('/:id', (req, res) => {
  const i = req.index;
  res.json({
    success: true,
    data: {
      ...present({ ...samples[i], _id: req.params.id }),
      previous_id: samples[i - 1]?.seedKey,
      next_id: samples[i + 1]?.seedKey,
    },
  });
});
guest.post('/:id/check', (req, res) => {
  const { user_answer: answer } = submission.parse(req.body);
  const q = samples[req.index];
  if (!validateResponse(q, answer)) throw fail(400, 'Select a valid answer');
  const grade = gradeAnswer(q, answer);
  res.json({
    success: true,
    data: {
      is_correct: grade.isCorrect,
      marks_awarded: round2(grade.marksAwarded),
      correct_answer: q.correct_ans,
      explanation: q.explanation,
      commonError: q.commonError,
    },
  });
});
module.exports = router;
module.exports.guest = guest;
