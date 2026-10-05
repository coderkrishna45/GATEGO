const { z } = require('zod');
const Question = require('./question.model');
const { classifyQuestion } = require('../ai/classifier.service');
const { prepareQuestion, inferQuestionType, defaultNegativeMarking } = require('./answers');
const { fail, sendError } = require('../../utils/http');

const optionSchema = z.object({
  key: z.string().min(1),
  text: z.string().optional().default(''),
  image_url: z.string().optional(),
});

const taxonomySchema = z.object({
  subject: z.string().min(1),
  chapter: z.string().min(1),
  topic: z.string().min(1),
  subtopic: z.string().optional().default(''),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional().default('Medium'),
});

const CreateSchema = z.object({
  content: z.object({
    text: z.string().min(1),
    image_url: z.array(z.string()).optional(),
  }),
  question_type: z.enum(['MCQ', 'MSQ', 'NAT']),
  options: z.array(optionSchema).optional().default([]),
  correct_ans: z.any(),
  marks: z.union([z.literal(1), z.literal(2)]),
  negative_marking: z.number().min(0).optional(),
  exam: z.string().optional(),
  year: z.number().int(),
  paper: z.string().min(1),
  taxonomy: taxonomySchema,
  status: z.enum(['PENDING_REVIEW', 'PUBLISHED']).optional(),
  origin: z.enum(['PYQ', 'SAMPLE']).optional(),
});

const UpdateSchema = z.object({
  content: z.object({
    text: z.string().min(1).optional(),
    image_url: z.array(z.string()).optional(),
  }).optional(),
  question_type: z.enum(['MCQ', 'MSQ', 'NAT']).optional(),
  options: z.array(optionSchema).optional(),
  correct_ans: z.any().optional(),
  marks: z.union([z.literal(1), z.literal(2)]).optional(),
  negative_marking: z.number().min(0).optional(),
  exam: z.string().optional(),
  year: z.number().int().optional(),
  paper: z.string().min(1).optional(),
  taxonomy: taxonomySchema.partial().optional(),
  status: z.enum(['PENDING_REVIEW', 'PUBLISHED']).optional(),
  origin: z.enum(['PYQ', 'SAMPLE']).optional(),
});

const IngestSchema = z.object({
  text: z.string().min(1),
  options: z.array(optionSchema).optional().default([]),
  correct_ans: z.any(),
  year: z.number().int(),
  paper: z.string().min(1),
  marks: z.union([z.literal(1), z.literal(2)]).optional(),
  question_type: z.enum(['MCQ', 'MSQ', 'NAT']).optional(),
});

function toClient(question, { includeAnswers }) {
  const data = question.toObject ? question.toObject() : { ...question };
  if (!includeAnswers) delete data.correct_ans;
  return data;
}

exports.createQuestion = async (req, res) => {
  try {
    const prepared = prepareQuestion(CreateSchema.parse(req.body));
    const question = await Question.create(prepared);
    res.status(201).json({ success: true, data: question });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getQuestions = async (req, res) => {
  try {
    const { subject, chapter, topic, status } = req.query;
    const query = {};

    if (subject) query['taxonomy.subject'] = subject;
    if (chapter) query['taxonomy.chapter'] = chapter;
    if (topic) query['taxonomy.topic'] = topic;
    if (status && status !== 'ALL') query.status = status;
    if (!status) query.status = 'PUBLISHED';

    const limit = Math.min(Number(req.query.limit) || 100, 200);
    const questions = await Question.find(query).sort({ updatedAt: -1 }).limit(limit);
    const includeAnswers = req.query.includeAnswers === 'true';

    res.status(200).json({
      success: true,
      count: questions.length,
      data: questions.map((question) => toClient(question, { includeAnswers })),
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getQuestion = async (req, res) => {
  try {
    const question = await Question.findById(req.params.id);
    if (!question) throw fail(404, 'Question not found');
    res.status(200).json({ success: true, data: question });
  } catch (error) {
    sendError(res, error);
  }
};

exports.updateQuestion = async (req, res) => {
  try {
    const patch = UpdateSchema.parse(req.body);
    const question = await Question.findById(req.params.id);
    if (!question) throw fail(404, 'Question not found');

    const current = question.toObject();
    const merged = {
      ...current,
      ...patch,
      content: { ...current.content, ...(patch.content || {}) },
      taxonomy: { ...current.taxonomy, ...(patch.taxonomy || {}) },
      options: patch.options !== undefined ? patch.options : current.options,
      correct_ans: patch.correct_ans !== undefined ? patch.correct_ans : current.correct_ans,
    };

    const prepared = prepareQuestion(merged);
    question.content = prepared.content;
    question.question_type = prepared.question_type;
    question.options = prepared.options;
    question.correct_ans = prepared.correct_ans;
    question.marks = prepared.marks;
    question.negative_marking = prepared.negative_marking;
    question.exam = prepared.exam;
    question.year = prepared.year;
    question.paper = prepared.paper;
    question.taxonomy = prepared.taxonomy;
    question.status = prepared.status;
    question.origin = prepared.origin;
    await question.save();

    res.status(200).json({ success: true, data: question });
  } catch (error) {
    sendError(res, error);
  }
};

exports.deleteQuestion = async (req, res) => {
  try {
    const question = await Question.findByIdAndDelete(req.params.id);
    if (!question) throw fail(404, 'Question not found');
    res.status(200).json({ success: true, data: { id: req.params.id } });
  } catch (error) {
    sendError(res, error);
  }
};

exports.ingestQuestion = async (req, res) => {
  try {
    const body = IngestSchema.parse(req.body);
    const aiResult = await classifyQuestion(body.text, body.options);

    const questionType = body.question_type || aiResult.question_type;
    const marks = body.marks || aiResult.suggested_marks;
    const base = {
      content: { text: body.text },
      options: body.options,
      correct_ans: body.correct_ans,
      year: body.year,
      paper: body.paper,
      marks,
      question_type: questionType,
      negative_marking: defaultNegativeMarking(questionType, marks),
      status: 'PENDING_REVIEW',
      origin: 'PYQ',
      taxonomy: {
        subject: aiResult.subject,
        chapter: aiResult.chapter,
        topic: aiResult.topic,
        subtopic: aiResult.subtopic,
        difficulty: aiResult.difficulty,
      },
    };

    let prepared;
    try {
      prepared = prepareQuestion(base);
    } catch (error) {
      const inferred = inferQuestionType(body.options, body.correct_ans);
      if (!inferred || inferred === questionType) throw error;
      prepared = prepareQuestion({
        ...base,
        question_type: inferred,
        negative_marking: defaultNegativeMarking(inferred, marks),
      });
    }

    const question = await Question.create(prepared);
    res.status(201).json({
      success: true,
      message: 'Question classified and saved for review',
      data: question,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.reclassifyQuestion = async (req, res) => {
  try {
    const question = await Question.findById(req.params.id);
    if (!question) throw fail(404, 'Question not found');

    const aiResult = await classifyQuestion(question.content.text, question.options);
    question.taxonomy = {
      subject: aiResult.subject,
      chapter: aiResult.chapter,
      topic: aiResult.topic,
      subtopic: aiResult.subtopic || '',
      difficulty: aiResult.difficulty,
    };
    question.status = 'PENDING_REVIEW';
    await question.save();

    res.status(200).json({
      success: true,
      message: 'Classification updated. Review it before publishing.',
      data: question,
    });
  } catch (error) {
    sendError(res, error);
  }
};
