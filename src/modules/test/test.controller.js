const { z } = require('zod');
const Question = require('../pyq/question.model');
const Attempt = require('./attempt.model');
const { randomUUID } = require('node:crypto');
const { fullMock, paperId, paperIssues, sum, fingerprint, shuffle } = require('./blueprint');
const { scoreAttempt, validateResponse, accuracy, gradeAnswer, round2 } = require('./scoring');
const { fail, sendError } = require('../../utils/http');
const { getQuestionProgress } = require('./progress');
const { allocateSubjectCounts } = require('./subject-allocation');

const GenerateSchema = z
  .object({
    subject: z.string().trim().min(1).optional(),
    subjects: z.array(z.string().trim().min(1)).min(1).max(30).optional(),
    chapter: z.string().trim().min(1).optional(),
    topic: z.string().trim().min(1).optional(),
    count: z.coerce.number().int().min(1).max(65).default(20),
    durationMinutes: z.coerce.number().int().min(1).max(180).default(60),
    mode: z
      .enum(['FRESH', 'WEAK', 'INCORRECT_RETRY', 'SKIPPED_RETRY', 'CUSTOM', 'SPRINT', 'FULL', 'PAPER'])
      .default('FRESH'),
    balance: z.enum(['equal', 'weighted']).default('weighted'),
    paperId: z.string().max(50).optional(),
    seed: z.string().max(80).optional(),
    fingerprint: z.string().max(64).optional(),
    sourceAttemptId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
    yearFrom: z.number().int().min(1991).optional(),
    yearTo: z.number().int().min(1991).optional(),
    difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
    questionTypes: z
      .array(z.enum(['MCQ', 'MSQ', 'NAT']))
      .max(3)
      .optional(),
  })
  .refine(
    (value) =>
      value.mode === 'FULL' ||
      value.mode === 'SPRINT' ||
      (value.mode === 'PAPER'
        ? value.paperId
        : value.mode.endsWith('_RETRY')
          ? value.sourceAttemptId
          : value.subjects?.length || value.subject || value.chapter || value.topic),
    {
      message: 'Choose a subject, chapter, topic, or a completed test to retry',
    }
  )
  .refine(
    (value) => !value.yearFrom || !value.yearTo || value.yearFrom <= value.yearTo,
    'Start year must be before or equal to end year'
  );

const AnswerSchema = z.object({
  questionId: z.string().min(1),
  selected: z
    .union([z.string().max(100), z.number(), z.array(z.string().max(20)).max(10), z.null()])
    .optional(),
  markedForReview: z.boolean().optional(),
  timeTakenSeconds: z.number().int().min(0).max(10800).optional(),
});

const ProgressSchema = z.object({
  revision: z.number().int().nonnegative(),
  editId: z.string().min(1).max(100),
  position: z.number().int().nonnegative().optional(),
  answers: z.array(AnswerSchema).max(65),
});

function presentAttempt(attempt) {
  const data = attempt.toObject();
  const submitted = data.status === 'SUBMITTED';
  const answerById = new Map((data.answers || []).map((answer) => [String(answer.questionId), answer]));
  const elapsed = Math.max(0, Date.now() - new Date(data.startedAt).getTime());
  const remainingMs = submitted ? 0 : Math.max(0, data.durationSeconds * 1000 - elapsed);

  return {
    id: String(data._id),
    status: data.status,
    revision: data.__v,
    position: data.position,
    seed: data.seed,
    blueprint: data.blueprint,
    events: submitted ? data.events : undefined,
    eventsTruncated: submitted && data.eventsTruncated,
    mode: data.mode,
    startedAt: data.startedAt,
    submittedAt: data.submittedAt || null,
    durationSeconds: data.durationSeconds,
    timeTakenSeconds: submitted ? data.timeTakenSeconds : undefined,
    remainingMs,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    filters: data.filters,
    requested: data.requested,
    delivered: data.questions.length,
    score: submitted
      ? { ...data.score, accuracy: accuracy(data.counts.correct, data.counts.correct + data.counts.wrong) }
      : undefined,
    counts: submitted ? data.counts : undefined,
    topics: submitted
      ? data.topics.map((t) => ({ ...t, accuracy: accuracy(t.correct, t.correct + t.wrong) }))
      : undefined,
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
          figureAlt: question.figureAlt,
        };
        if (!submitted) return base;
        return {
          ...base,
          workshop: question.skillId?.startsWith('study.') ? question.skillId.slice(6) : undefined,
          explanation: question.explanation,
          commonError: question.commonError,
          source: question.source,
          version: question.version,
          awardAll: question.awardAll,
          visited: Boolean(answer?.visited),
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
          visited: Boolean(answer.visited),
          markedForReview: Boolean(answer.markedForReview),
          timeTakenSeconds: answer.timeTakenSeconds ?? 0,
        })),
  };
}

function applyAnswers(attempt, body) {
  const at = Math.min(attempt.durationSeconds, Math.floor((Date.now() - attempt.startedAt) / 1000));
  const record = (q, action, selected, delta) => {
    attempt.events.push({ at, order: q.order, action, selected, delta });
    if (attempt.events.length > 2000) {
      attempt.events.shift();
      attempt.eventsTruncated = true;
    }
  };
  const answerFor = (q) => {
    let answer = attempt.answers.find((a) => a.questionId.equals(q.questionId));
    if (!answer) {
      attempt.answers.push({ questionId: q.questionId, timeTakenSeconds: 0 });
      answer = attempt.answers.at(-1);
    }
    return answer;
  };
  if (body.position !== undefined) {
    const q = attempt.questions[body.position];
    if (!q) throw fail(400, 'Invalid position');
    const answer = answerFor(q);
    if (!answer.visited || body.position !== attempt.position) record(q, 'Opened');
    answer.visited = true;
    attempt.position = body.position;
  }
  for (const item of body.answers) {
    const q = attempt.questions.find((q) => String(q.questionId) === item.questionId);
    if (!q) throw fail(400, 'Invalid question');
    const answer = answerFor(q);
    if (item.selected !== undefined) {
      if (!validateResponse(q, item.selected))
        throw fail(400, 'Enter a decimal number or select valid options');
      if (JSON.stringify(answer.selected ?? null) !== JSON.stringify(item.selected))
        record(
          q,
          'Answer',
          item.selected,
          round2(gradeAnswer(q, item.selected).marksAwarded - gradeAnswer(q, answer.selected).marksAwarded)
        );
      answer.selected = item.selected;
      answer.visited = true;
    }
    if (item.markedForReview !== undefined && item.markedForReview !== answer.markedForReview) {
      record(q, item.markedForReview ? 'Flagged' : 'Unflagged');
      answer.markedForReview = item.markedForReview;
    }
    if (item.timeTakenSeconds !== undefined)
      answer.timeTakenSeconds = Math.min(attempt.durationSeconds, item.timeTakenSeconds);
  }
  attempt.lastEdit = body.editId;
}

const metadata = 'taxonomy.subject marks section year paperSet questionNumber updatedAt reviewedAt';
async function pickQuestions(parsed, userId) {
  if (parsed.mode === 'SPRINT') return require('../study/generator').sprint(parsed);
  if (parsed.mode === 'PAPER') {
    const rows = (
      await Question.find({ status: 'PUBLISHED', origin: 'PYQ', paper: 'CS', paperSet: { $exists: true } })
        .select(metadata)
        .sort({ questionNumber: 1 })
        .lean()
    ).filter((q) => paperId(q) === parsed.paperId);
    const issues = paperIssues(rows);
    if (issues.length) throw fail(422, issues.join('. '));
    // The 2017 master papers printed the 55 CS questions before GA.
    const picked = rows[0].year === 2017 ? rows.slice(10).concat(rows.slice(0, 10)) : rows;
    return { picked, available: rows.length };
  }
  if (parsed.mode.endsWith('_RETRY')) {
    const source = await Attempt.findOne({ _id: parsed.sourceAttemptId, userId, status: 'SUBMITTED' });
    if (!source) throw fail(404, 'Completed test not found');
    const wrong = new Set(
      source.answers
        .filter(
          (a) => !a.awardAll && (parsed.mode === 'SKIPPED_RETRY' ? !a.attempted : a.attempted && !a.isCorrect)
        )
        .map((a) => String(a.questionId))
    );
    const picked = source.questions
      .filter((q) => wrong.has(String(q.questionId)))
      .map((q) => ({ ...q.toObject(), _id: q.questionId }))
      .slice(0, parsed.count);
    return { picked, available: picked.length };
  }

  const selectedSubjects = [
    ...new Set(parsed.subjects?.length ? parsed.subjects : parsed.subject ? [parsed.subject] : []),
  ];
  const match = { status: 'PUBLISHED', awardAll: { $ne: true } };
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

  if (parsed.mode === 'FULL') {
    const rows = await Question.find({ ...match, origin: { $ne: 'SAMPLE' }, reviewedAt: { $ne: null } })
      .select(metadata)
      .lean();
    return { picked: fullMock(shuffle(rows, parsed.seed)), available: rows.length };
  }
  const [questions, history] = await Promise.all([
    Question.find(match).select(metadata).lean(),
    parsed.mode === 'CUSTOM' ? Promise.resolve([]) : getQuestionProgress(userId),
  ]);
  const progress = new Map(history.map((item) => [String(item._id), item]));
  const buckets = new Map();
  for (const question of shuffle(questions, parsed.seed)) {
    const subject = question.taxonomy?.subject || 'Uncategorised';
    if (!buckets.has(subject)) buckets.set(subject, []);
    buckets
      .get(subject)
      .push({ question, record: progress.get(String(question._id)), tie: buckets.get(subject).length });
  }
  for (const items of buckets.values()) {
    if (parsed.mode === 'CUSTOM') {
      items.sort((a, b) => a.tie - b.tie);
    } else {
      items.sort((a, b) => {
        if (parsed.mode === 'WEAK') {
          const wrong = (item) => (item.record?.attempted || 0) - (item.record?.correct || 0);
          const ratio = (item) => wrong(item) / (item.record?.attempted || 1);
          return (
            ratio(b) - ratio(a) ||
            wrong(b) - wrong(a) ||
            (b.record?.lastWrong || 0) - (a.record?.lastWrong || 0) ||
            a.tie - b.tie
          );
        }
        return (
          (a.record?.timesSeen || 0) - (b.record?.timesSeen || 0) ||
          (a.record?.lastSeen || 0) - (b.record?.lastSeen || 0) ||
          a.tie - b.tie
        );
      });
    }
  }
  const availability = Object.fromEntries([...buckets].map(([subject, items]) => [subject, items.length]));
  const allocation = allocateSubjectCounts(availability, parsed.count, parsed.balance);
  const picked = [];
  for (const [subject, amount] of Object.entries(allocation)) {
    picked.push(
      ...buckets
        .get(subject)
        .slice(0, amount)
        .map((item) => item.question)
    );
  }
  return { picked: shuffle(picked, parsed.seed), available: questions.length };
}

exports.listPapers = async (req, res) => {
  const rows = await Question.find({
    status: 'PUBLISHED',
    origin: 'PYQ',
    paper: 'CS',
    paperSet: { $exists: true },
  })
    .select(metadata)
    .sort({ year: -1 })
    .lean();
  res.json({
    success: true,
    data: Object.entries(Object.groupBy(rows, paperId)).map(([id, items]) => ({
      id,
      issues: paperIssues(items),
    })),
  });
};

async function generate(req, res, preview) {
  try {
    const parsed = GenerateSchema.parse(req.body || {});
    parsed.seed ||= randomUUID();
    if (['FULL', 'PAPER'].includes(parsed.mode)) {
      parsed.count = 65;
      parsed.durationMinutes = 180;
    }
    const { picked, available } = await pickQuestions(parsed, req.user._id);
    const signature = fingerprint(picked, available);
    if (preview)
      return res.json({
        success: true,
        data: {
          count: picked.length,
          available,
          marks: sum(picked),
          seed: parsed.seed,
          fingerprint: signature,
          durationMinutes: parsed.durationMinutes,
          subjects: Object.entries(Object.groupBy(picked, (q) => q.taxonomy.subject)).map(([name, qs]) => ({
            name,
            count: qs.length,
            marks: sum(qs),
          })),
        },
      });
    if (parsed.fingerprint && signature !== parsed.fingerprint)
      throw fail(409, 'Questions changed. Check the updated preview before starting.');
    if (parsed.mode !== 'SPRINT' && !parsed.mode.endsWith('_RETRY')) {
      const docs = await Question.find({
        _id: { $in: picked.map((q) => q._id) },
        status: 'PUBLISHED',
      }).lean();
      const byId = new Map(docs.map((q) => [String(q._id), q]));
      for (const q of picked) {
        const full = byId.get(String(q._id));
        if (!full || String(full.updatedAt?.getTime()) !== String(q.updatedAt?.getTime()))
          throw fail(409, 'Refresh the preview to continue');
        Object.assign(q, full);
      }
    }
    if (!picked.length)
      throw fail(
        404,
        parsed.mode === 'INCORRECT_RETRY'
          ? 'No incorrect answers to retry'
          : 'No published questions match these filters'
      );

    const attempt = await Attempt.create({
      userId: req.user._id,
      mode: parsed.mode,
      seed: parsed.seed,
      blueprint: parsed.mode === 'SPRINT' ? require('../study/course').version : 'CS-2026-v1',
      filters: {
        subject: parsed.subject || (parsed.subjects?.length === 1 ? parsed.subjects[0] : ''),
        subjects: parsed.subjects?.length ? parsed.subjects : parsed.subject ? [parsed.subject] : [],
        chapter: parsed.chapter || '',
        topic: parsed.topic || '',
        balance: parsed.balance,
        count: parsed.count,
        durationMinutes: parsed.durationMinutes,
        yearFrom: parsed.yearFrom,
        yearTo: parsed.yearTo,
        difficulty: parsed.difficulty,
        questionTypes: parsed.questionTypes,
      },
      requested: parsed.fingerprint ? picked.length : parsed.count,
      durationSeconds: parsed.durationMinutes * 60,
      questions: picked.map((question, index) => ({
        questionId: question._id,
        order: index + 1,
        explanation: question.explanation || question.notes,
        commonError: question.commonError,
        skillId: question.skillId,
        figureAlt: question.figureAlt,
        source: question.source,
        version: question.updatedAt || question.version,
        awardAll: question.awardAll,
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
      message:
        payload.delivered < payload.requested
          ? `Only ${payload.delivered} published questions match these filters`
          : undefined,
      data: payload,
    });
  } catch (error) {
    sendError(res, error);
  }
}

exports.generateTest = (req, res) => generate(req, res, false);
exports.preview = (req, res) => generate(req, res, true);

function expired(attempt) {
  return Date.now() >= attempt.startedAt.getTime() + attempt.durationSeconds * 1000;
}
async function finish(attempt, timedOut) {
  const { score, counts, topics } = scoreAttempt(attempt);
  const submittedAt = timedOut ? new Date(+attempt.startedAt + attempt.durationSeconds * 1000) : new Date();
  Object.assign(attempt, {
    status: 'SUBMITTED',
    submittedAt,
    score,
    counts,
    topics,
    timeTakenSeconds: Math.min(
      attempt.durationSeconds,
      Math.max(0, Math.round((submittedAt - attempt.startedAt) / 1000))
    ),
  });
  try {
    return await attempt.save();
  } catch (error) {
    if (error.name !== 'VersionError') throw error;
    const latest = await Attempt.findById(attempt._id);
    if (latest?.status === 'SUBMITTED') return latest;
    throw fail(409, 'The test changed in another tab. Reload to review your answers.');
  }
}
exports.finalizeExpired = async function (userId) {
  const stale = Attempt.find({
    userId,
    status: 'IN_PROGRESS',
    $expr: {
      $lte: [{ $add: ['$startedAt', { $multiply: ['$durationSeconds', 1000] }] }, new Date()],
    },
  });
  for await (const attempt of stale) await finish(attempt, true);
};

exports.getTest = async (req, res) => {
  try {
    const attempt = await Attempt.findOne({ _id: req.params.id, userId: req.user._id });
    if (!attempt) throw fail(404, 'Test not found');
    const data = presentAttempt(
      attempt.status === 'IN_PROGRESS' && expired(attempt) ? await finish(attempt, true) : attempt
    );
    if (data.status === 'SUBMITTED') {
      const latest = await Question.find({ _id: { $in: data.questions.map((q) => q.id) } })
        .select('updatedAt status')
        .lean();
      const current = new Map(latest.map((q) => [String(q._id), q]));
      for (const q of data.questions) {
        const item = current.get(q.id);
        q.unavailable = item?.status !== 'PUBLISHED';
        if (q.workshop) q.generatedCase = true;
        q.updatedSinceAttempt = Boolean(item && q.version && +item.updatedAt > +q.version);
      }
    }
    res.status(200).json({ success: true, data });
  } catch (error) {
    sendError(res, error);
  }
};

exports.listTests = async (req, res) => {
  const page = z.coerce.number().int().min(1).max(100000).default(1).parse(req.query.page);
  const limit = 20;
  await exports.finalizeExpired(req.user._id);
  const owner = { userId: req.user._id };
  const [total, items] = await Promise.all([
    Attempt.countDocuments(owner),
    Attempt.aggregate([
      { $match: owner },
      { $sort: { startedAt: -1, _id: -1 } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      {
        $project: {
          id: { $toString: '$_id' },
          _id: 0,
          status: 1,
          mode: 1,
          filters: 1,
          startedAt: 1,
          submittedAt: 1,
          score: 1,
          counts: 1,
          questionCount: { $size: { $ifNull: ['$questions', []] } },
        },
      },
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
    const ack = () => res.json({ success: true, data: { revision: attempt.__v, editId: attempt.lastEdit } });
    if (attempt.lastEdit === body.editId) return ack();
    if (expired(attempt)) throw fail(409, 'Time is up. Review your result.');
    if (body.revision !== attempt.__v) throw fail(409, 'Newer answers exist. Reload to review them.');
    applyAnswers(attempt, body);
    try {
      await attempt.save();
    } catch (error) {
      if (error.name === 'VersionError')
        throw fail(409, 'An overlapping save was detected. Reload to review.');
      throw error;
    }
    ack();
  } catch (error) {
    sendError(res, error);
  }
};

exports.submitTest = async (req, res) => {
  let attempt = await Attempt.findOne({ _id: req.params.id, userId: req.user._id });
  if (!attempt) throw fail(404, 'Test not found');
  if (attempt.status !== 'SUBMITTED') {
    const timedOut = expired(attempt);
    if (!timedOut && req.body?.answers !== undefined) {
      const body = ProgressSchema.parse(req.body);
      if (body.revision !== attempt.__v) throw fail(409, 'Review newer saved answers before submitting.');
      applyAnswers(attempt, body);
    } else if (!timedOut && req.body?.revision !== attempt.__v) {
      throw fail(409, 'Review newer saved answers before submitting.');
    }
    attempt = await finish(attempt, timedOut);
  }
  res.json({ success: true, data: presentAttempt(attempt) });
};
