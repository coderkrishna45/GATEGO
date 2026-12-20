const { z } = require('zod');
const Question = require('../pyq/question.model');
const Attempt = require('./attempt.model');
const { scoreAttempt } = require('./scoring');
const { fail, sendError } = require('../../utils/http');
const { getQuestionProgress } = require('./progress');
const { allocateSubjectCounts } = require('./subject-allocation');

const GenerateSchema = z.object({
  subject: z.string().trim().min(1).optional(),
  subjects: z.array(z.string().trim().min(1)).min(1).max(30).optional(),
  chapter: z.string().trim().min(1).optional(),
  topic: z.string().trim().min(1).optional(),
  count: z.coerce.number().int().min(1).max(65).default(20),
  durationMinutes: z.coerce.number().int().min(1).max(180).default(60),
  mode: z.enum(['FRESH', 'WEAK', 'INCORRECT_RETRY', 'CUSTOM']).default('FRESH'),
  sourceAttemptId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  yearFrom: z.number().int().min(1991).optional(),
  yearTo: z.number().int().min(1991).optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
  questionTypes: z.array(z.enum(['MCQ', 'MSQ', 'NAT'])).max(3).optional(),
}).refine((value) => value.mode === 'INCORRECT_RETRY' ? value.sourceAttemptId : value.subjects?.length || value.subject || value.chapter || value.topic, {
  message: 'Choose a subject, chapter, topic, or a completed test to retry',
}).refine((value) => !value.yearFrom || !value.yearTo || value.yearFrom <= value.yearTo, 'Start year must be before or equal to end year');

const AnswerSchema = z.object({
  questionId: z.string().min(1),
  selected: z.union([z.string().max(100), z.number(), z.array(z.string().max(20)).max(10), z.null()]).optional(),
  markedForReview: z.boolean().optional(),
  timeTakenSeconds: z.number().int().min(0).max(10800).optional(),
});

const ProgressSchema = z.object({
  answers: z.array(AnswerSchema).max(65),
});

function presentAttempt(attempt) {
  const data = attempt.toObject();
  const submitted = data.status === 'SUBMITTED';
  const answerById = new Map((data.answers || []).map((answer) => [String(answer.questionId), answer]));
  const elapsed = Math.floor((Date.now() - new Date(data.startedAt).getTime()) / 1000);

  return {
    id: String(data._id),
    status: data.status,
    mode: data.mode,
    startedAt: data.startedAt,
    submittedAt: data.submittedAt || null,
    durationSeconds: data.durationSeconds,
    timeTakenSeconds: submitted ? data.timeTakenSeconds : undefined,
    remainingSeconds: submitted ? 0 : Math.max(0, data.durationSeconds - elapsed),
    filters: data.filters,
    requested: data.requested,
    delivered: data.questions.length,
    score: submitted ? data.score : undefined,
    counts: submitted ? data.counts : undefined,
    topics: submitted ? data.topics : undefined,
    questions: [...data.questions]
      .sort((a, b) => a.order - b.order)
      .map((question) => {
        const answer = answerById.get(String(question.questionId));
        const base = {
          id: String(question.questionId),
          order: question.order,
          content: question.content,
          options: question.options,
          question_type: question.question_type,
          marks: question.marks,
          negative_marking: question.negative_marking,
          year: question.year,
          paper: question.paper,
          paperSet: question.paperSet,
          section: question.section,
          questionNumber: question.questionNumber,
          taxonomy: question.taxonomy,
          origin: question.origin,
        };
        if (!submitted) return base;
        return {
          ...base,
          correct_ans: question.correct_ans,
          selected: answer ? answer.selected : null,
          markedForReview: Boolean(answer?.markedForReview),
          attempted: Boolean(answer?.attempted),
          isCorrect: Boolean(answer?.isCorrect),
          marksAwarded: answer?.marksAwarded ?? 0,
          timeTakenSeconds: answer?.timeTakenSeconds ?? 0,
        };
      }),
    answers: submitted
      ? undefined
      : (data.answers || []).map((answer) => ({
        questionId: String(answer.questionId),
        selected: answer.selected ?? null,
        markedForReview: Boolean(answer.markedForReview),
        timeTakenSeconds: answer.timeTakenSeconds ?? 0,
      })),
  };
}

function applyAnswers(attempt, incoming) {
  const allowed = new Set(attempt.questions.map((question) => String(question.questionId)));
  const map = new Map((attempt.answers || []).map((answer) => [String(answer.questionId), {
    questionId: answer.questionId,
    selected: answer.selected,
    markedForReview: Boolean(answer.markedForReview),
    timeTakenSeconds: answer.timeTakenSeconds,
  }]));

  for (const item of incoming) {
    if (!allowed.has(String(item.questionId))) continue;
    const previous = map.get(String(item.questionId)) || { questionId: item.questionId };
    if (Object.prototype.hasOwnProperty.call(item, 'selected')) {
      previous.selected = item.selected;
    }
    if (Object.prototype.hasOwnProperty.call(item, 'markedForReview')) {
      previous.markedForReview = Boolean(item.markedForReview);
    }
    if (item.timeTakenSeconds !== undefined) previous.timeTakenSeconds = Math.min(attempt.durationSeconds, item.timeTakenSeconds);
    map.set(String(item.questionId), previous);
  }

  attempt.answers = [...map.values()];
}

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

async function pickQuestions(parsed, userId) {
  if (parsed.mode === 'INCORRECT_RETRY') {
    const source = await Attempt.findOne({ _id: parsed.sourceAttemptId, userId, status: 'SUBMITTED' });
    if (!source) throw fail(404, 'Completed test not found');
    const wrong = new Set(source.answers.filter((answer) => answer.attempted && !answer.isCorrect).map((answer) => String(answer.questionId)));
    return source.questions.filter((question) => wrong.has(String(question.questionId))).map((question) => ({ ...question.toObject(), _id: question.questionId })).slice(0, parsed.count);
  }

  const selectedSubjects = [...new Set(parsed.subjects?.length ? parsed.subjects : (parsed.subject ? [parsed.subject] : []))];
  const match = { status: 'PUBLISHED' };
  if (selectedSubjects.length === 1) match['taxonomy.subject'] = selectedSubjects[0];
  else if (selectedSubjects.length > 1) match['taxonomy.subject'] = { $in: selectedSubjects };
  for (const field of ['chapter', 'topic', 'difficulty']) {
    if (parsed[field]) match['taxonomy.' + field] = parsed[field];
  }
  const year = {};
  if (parsed.yearFrom) year.$gte = parsed.yearFrom;
  if (parsed.yearTo) year.$lte = parsed.yearTo;
  if (Object.keys(year).length) match.year = year;
  if (parsed.questionTypes?.length) match.question_type = { $in: parsed.questionTypes };

  const [questions, history] = await Promise.all([
    Question.find(match).lean(),
    parsed.mode === 'CUSTOM' ? Promise.resolve([]) : getQuestionProgress(userId),
  ]);
  const progress = new Map(history.map((item) => [String(item._id), item]));
  const buckets = new Map();
  for (const question of questions) {
    const subject = question.taxonomy?.subject || 'Uncategorised';
    if (!buckets.has(subject)) buckets.set(subject, []);
    buckets.get(subject).push({ question, record: progress.get(String(question._id)), tie: Math.random() });
  }
  for (const items of buckets.values()) {
    if (parsed.mode === 'CUSTOM') {
      items.sort((a, b) => a.tie - b.tie);
    } else {
      items.sort((a, b) => {
        if (parsed.mode === 'WEAK') {
          const wrong = (item) => (item.record?.attempted || 0) - (item.record?.correct || 0);
          const ratio = (item) => wrong(item) / (item.record?.attempted || 1);
          return ratio(b) - ratio(a) || wrong(b) - wrong(a) || (b.record?.lastWrong || 0) - (a.record?.lastWrong || 0) || a.tie - b.tie;
        }
        return (a.record?.timesSeen || 0) - (b.record?.timesSeen || 0) || (a.record?.lastSeen || 0) - (b.record?.lastSeen || 0) || a.tie - b.tie;
      });
    }
  }
  const availability = Object.fromEntries([...buckets].map(([subject, items]) => [subject, items.length]));
  const allocation = allocateSubjectCounts(availability, parsed.count);
  const picked = [];
  for (const [subject, amount] of Object.entries(allocation)) {
    picked.push(...buckets.get(subject).slice(0, amount).map((item) => item.question));
  }
  return shuffle(picked);
}

exports.generateTest = async (req, res) => {
  try {
    const parsed = GenerateSchema.parse(req.body || {});
    const picked = await pickQuestions(parsed, req.user._id);
    if (!picked.length) throw fail(404, parsed.mode === 'INCORRECT_RETRY' ? 'No incorrect answers to retry' : 'No published questions match these filters');

    const attempt = await Attempt.create({
      userId: req.user._id,
      mode: parsed.mode,
      filters: {
        subject: parsed.subject || (parsed.subjects?.length === 1 ? parsed.subjects[0] : ''),
        subjects: parsed.subjects?.length ? parsed.subjects : (parsed.subject ? [parsed.subject] : []),
        chapter: parsed.chapter || '',
        topic: parsed.topic || '',
        count: parsed.count,
        durationMinutes: parsed.durationMinutes,
        yearFrom: parsed.yearFrom,
        yearTo: parsed.yearTo,
        difficulty: parsed.difficulty,
        questionTypes: parsed.questionTypes,
      },
      requested: parsed.count,
      durationSeconds: parsed.durationMinutes * 60,
      questions: picked.map((question, index) => ({
        questionId: question._id,
        order: index + 1,
        content: question.content,
        options: question.options || [],
        question_type: question.question_type,
        marks: question.marks,
        negative_marking: question.negative_marking || 0,
        year: question.year,
        paper: question.paper,
        paperSet: question.paperSet,
        section: question.section,
        questionNumber: question.questionNumber,
        correct_ans: question.correct_ans,
        taxonomy: question.taxonomy,
        origin: question.origin || 'PYQ',
      })),
      answers: [],
      status: 'IN_PROGRESS',
    });

    const payload = presentAttempt(attempt);
    res.status(201).json({
      success: true,
      message: payload.delivered < payload.requested
        ? `Only ${payload.delivered} published questions match these filters`
        : undefined,
      data: payload,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getTest = async (req, res) => {
  try {
    const attempt = await Attempt.findOne({ _id: req.params.id, userId: req.user._id });
    if (!attempt) throw fail(404, 'Test not found');
    res.status(200).json({ success: true, data: presentAttempt(attempt) });
  } catch (error) {
    sendError(res, error);
  }
};

exports.listTests = async (req, res) => {
  const page = z.coerce.number().int().min(1).max(100000).default(1).parse(req.query.page);
  const limit = 20;
  const owner = { userId: req.user._id };
  const [total, items] = await Promise.all([
    Attempt.countDocuments(owner),
    Attempt.aggregate([
      { $match: owner },
      { $sort: { startedAt: -1, _id: -1 } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $project: {
        id: { $toString: '$_id' }, _id: 0, status: 1, mode: 1, filters: 1,
        startedAt: 1, submittedAt: 1, score: 1, counts: 1,
        questionCount: { $size: { $ifNull: ['$questions', []] } },
      } },
    ]),
  ]);
  res.json({ success: true, data: { total, page, limit, items } });
};

exports.saveProgress = async (req, res) => {
  try {
    const body = ProgressSchema.parse(req.body || {});
    const attempt = await Attempt.findOne({ _id: req.params.id, userId: req.user._id });
    if (!attempt) throw fail(404, 'Test not found');
    if (attempt.status !== 'IN_PROGRESS') throw fail(409, 'This test is already submitted');
    if (Date.now() >= attempt.startedAt.getTime() + attempt.durationSeconds * 1000) throw fail(409, 'Time is up. Submit the test to see your score');

    applyAnswers(attempt, body.answers);
    try {
      await attempt.save();
    } catch (error) {
      if (error.name !== 'VersionError') throw error;
      throw fail(409, 'The test changed in another request. Try saving again');
    }
    res.status(200).json({ success: true, data: presentAttempt(attempt) });
  } catch (error) {
    sendError(res, error);
  }
};

exports.submitTest = async (req, res) => {
  try {
    const attempt = await Attempt.findOne({ _id: req.params.id, userId: req.user._id });
    if (!attempt) throw fail(404, 'Test not found');

    if (attempt.status === 'SUBMITTED') {
      return res.status(200).json({ success: true, data: presentAttempt(attempt) });
    }

    if (req.body?.answers !== undefined && Date.now() < attempt.startedAt.getTime() + attempt.durationSeconds * 1000) {
      const body = ProgressSchema.parse(req.body);
      applyAnswers(attempt, body.answers);
    }

    const result = scoreAttempt(attempt);
    attempt.status = 'SUBMITTED';
    attempt.submittedAt = new Date();
    attempt.timeTakenSeconds = Math.min(attempt.durationSeconds, Math.max(0, Math.round((attempt.submittedAt - attempt.startedAt) / 1000)));
    attempt.score = result.score;
    attempt.counts = result.counts;
    attempt.topics = result.topics;
    try {
      await attempt.save();
    } catch (error) {
      if (error.name !== 'VersionError') throw error;
      const latest = await Attempt.findOne({ _id: attempt._id, userId: req.user._id, status: 'SUBMITTED' });
      if (latest) return res.json({ success: true, data: presentAttempt(latest) });
      throw fail(409, 'An answer was saved while submitting. Submit again to finish');
    }

    res.status(200).json({ success: true, data: presentAttempt(attempt) });
  } catch (error) {
    sendError(res, error);
  }
};
