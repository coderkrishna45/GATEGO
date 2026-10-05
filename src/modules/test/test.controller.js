const { z } = require('zod');
const Question = require('../pyq/question.model');
const Attempt = require('./attempt.model');
const { scoreAttempt } = require('./scoring');
const { fail, sendError } = require('../../utils/http');

const GenerateSchema = z.object({
  subject: z.string().trim().min(1).optional(),
  chapter: z.string().trim().min(1).optional(),
  topic: z.string().trim().min(1).optional(),
  count: z.coerce.number().int().min(1).max(50).default(20),
}).refine((value) => value.subject || value.chapter || value.topic, {
  message: 'Choose a subject, chapter, or topic',
});

const AnswerSchema = z.object({
  questionId: z.string().min(1),
  selected: z.any().optional(),
  markedForReview: z.boolean().optional(),
});

const ProgressSchema = z.object({
  answers: z.array(AnswerSchema),
});

const SECONDS_PER_QUESTION = 3 * 60;

function presentAttempt(attempt) {
  const data = attempt.toObject();
  const submitted = data.status === 'SUBMITTED';
  const answerById = new Map((data.answers || []).map((answer) => [String(answer.questionId), answer]));
  const elapsed = Math.floor((Date.now() - new Date(data.startedAt).getTime()) / 1000);

  return {
    id: String(data._id),
    status: data.status,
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
        };
      }),
    answers: submitted
      ? undefined
      : (data.answers || []).map((answer) => ({
        questionId: String(answer.questionId),
        selected: answer.selected ?? null,
        markedForReview: Boolean(answer.markedForReview),
      })),
  };
}

function applyAnswers(attempt, incoming) {
  const allowed = new Set(attempt.questions.map((question) => String(question.questionId)));
  const map = new Map((attempt.answers || []).map((answer) => [String(answer.questionId), {
    questionId: answer.questionId,
    selected: answer.selected,
    markedForReview: Boolean(answer.markedForReview),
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
    map.set(String(item.questionId), previous);
  }

  attempt.answers = [...map.values()];
}

exports.generateTest = async (req, res) => {
  try {
    const parsed = GenerateSchema.parse(req.body || {});
    const match = { status: 'PUBLISHED' };
    if (parsed.subject) match['taxonomy.subject'] = parsed.subject;
    if (parsed.chapter) match['taxonomy.chapter'] = parsed.chapter;
    if (parsed.topic) match['taxonomy.topic'] = parsed.topic;

    const available = await Question.countDocuments(match);
    if (available === 0) {
      throw fail(404, 'No published questions match these filters');
    }

    const delivered = Math.min(parsed.count, available);
    const picked = await Question.aggregate([
      { $match: match },
      { $sample: { size: delivered } },
    ]);

    const attempt = await Attempt.create({
      filters: {
        subject: parsed.subject || '',
        chapter: parsed.chapter || '',
        topic: parsed.topic || '',
        count: parsed.count,
      },
      requested: parsed.count,
      durationSeconds: delivered * SECONDS_PER_QUESTION,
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
    const attempt = await Attempt.findById(req.params.id);
    if (!attempt) throw fail(404, 'Test not found');
    res.status(200).json({ success: true, data: presentAttempt(attempt) });
  } catch (error) {
    sendError(res, error);
  }
};

exports.saveProgress = async (req, res) => {
  try {
    const body = ProgressSchema.parse(req.body || {});
    const attempt = await Attempt.findById(req.params.id);
    if (!attempt) throw fail(404, 'Test not found');
    if (attempt.status !== 'IN_PROGRESS') throw fail(409, 'This test is already submitted');

    applyAnswers(attempt, body.answers);
    await attempt.save();
    res.status(200).json({ success: true, data: presentAttempt(attempt) });
  } catch (error) {
    sendError(res, error);
  }
};

exports.submitTest = async (req, res) => {
  try {
    const attempt = await Attempt.findById(req.params.id);
    if (!attempt) throw fail(404, 'Test not found');

    if (attempt.status === 'SUBMITTED') {
      return res.status(200).json({ success: true, data: presentAttempt(attempt) });
    }

    if (req.body && Array.isArray(req.body.answers)) {
      const body = ProgressSchema.parse(req.body);
      applyAnswers(attempt, body.answers);
    }

    const result = scoreAttempt(attempt);
    attempt.status = 'SUBMITTED';
    attempt.submittedAt = new Date();
    attempt.timeTakenSeconds = Math.max(
      0,
      Math.round((attempt.submittedAt.getTime() - new Date(attempt.startedAt).getTime()) / 1000),
    );
    attempt.score = result.score;
    attempt.counts = result.counts;
    attempt.topics = result.topics;
    await attempt.save();

    res.status(200).json({ success: true, data: presentAttempt(attempt) });
  } catch (error) {
    sendError(res, error);
  }
};
