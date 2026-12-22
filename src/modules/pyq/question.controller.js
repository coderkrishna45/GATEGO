const { z } = require('zod');
const Question = require('./question.model');
const { classifyQuestion } = require('../ai/classifier.service');
const {
  prepareQuestion,
  inferQuestionType,
  defaultNegativeMarking,
  correctAnswerSchema,
} = require('./answers');
const { fail, sendError } = require('../../utils/http');
const { isFigureUrl } = require('./figure-storage');

const figureUrl = z.string().trim().refine(isFigureUrl, 'Enter an HTTP(S) image URL or upload an image');
const images = z.array(figureUrl).max(20);

const optionSchema = z.object({
  key: z.string().min(1),
  text: z.string().optional().default(''),
  image_url: figureUrl.optional(),
});

const taxonomySchema = z.object({
  subject: z.string().min(1),
  chapter: z.string().min(1),
  topic: z.string().min(1),
  subtopic: z.string().optional().default(''),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional().default('Medium'),
});

const teaching = {
  hint: z.string().trim().max(1500).optional(),
  explanation: z.string().trim().max(12000).optional(),
  source: z.string().trim().max(500).optional(),
  commonError: z.string().trim().max(1500).optional(),
  skillId: z.string().trim().max(100).optional(),
  figureAlt: z.string().trim().max(2000).optional(),
  paperSet: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[\w-]{1,30}$/)
    .optional(),
  section: z.enum(['GA', 'CS']).optional(),
  questionNumber: z.number().int().min(1).max(100).optional(),
  awardAll: z.boolean().optional(),
  reviewNote: z.string().trim().max(500).optional(),
  expectedUpdate: z.string().optional(),
  origin: z.enum(['PYQ', 'SAMPLE', 'AUTHORED', 'GENERATED']).optional(),
};
const CreateSchema = z.object({
  content: z.object({
    text: z.string().min(1),
    image_url: images.optional(),
    image_urls: images.optional(),
  }),
  question_type: z.enum(['MCQ', 'MSQ', 'NAT']),
  options: z.array(optionSchema).optional().default([]),
  correct_ans: correctAnswerSchema,
  marks: z.union([z.literal(1), z.literal(2)]),
  negative_marking: z.number().min(0).optional(),
  exam: z.string().optional(),
  year: z.number().int(),
  paper: z.string().min(1),
  taxonomy: taxonomySchema,
  status: z.enum(['PENDING_REVIEW', 'PUBLISHED']).optional(),
  ...teaching,
});

const UpdateSchema = z.object({
  content: z
    .object({
      text: z.string().min(1).optional(),
      image_url: images.optional(),
      image_urls: images.optional(),
    })
    .optional(),
  question_type: z.enum(['MCQ', 'MSQ', 'NAT']).optional(),
  options: z.array(optionSchema).optional(),
  correct_ans: correctAnswerSchema.optional(),
  marks: z.union([z.literal(1), z.literal(2)]).optional(),
  negative_marking: z.number().min(0).optional(),
  exam: z.string().optional(),
  year: z.number().int().optional(),
  paper: z.string().min(1).optional(),
  taxonomy: taxonomySchema.partial().optional(),
  status: z.enum(['PENDING_REVIEW', 'PUBLISHED']).optional(),
  ...teaching,
});

const IngestSchema = z.object({
  ...teaching,
  text: z.string().min(1),
  images: images.optional(),
  options: z.array(optionSchema).optional().default([]),
  correct_ans: correctAnswerSchema,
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
    const body = CreateSchema.parse(req.body);
    const prepared = prepareQuestion(body);
    prepared.sourceTaxonomy = prepared.taxonomy;
    prepared.skillVersion = require('../taxonomy/skills').version;
    if (prepared.status === 'PUBLISHED') {
      if (!body.reviewNote) throw fail(400, 'Confirm review with a note before publishing.');
      prepared.reviewNote = body.reviewNote;
      prepared.reviewedAt = new Date();
      prepared.reviewedBy = req.user._id;
    } else prepared.reviewFlags = ['Confirm wording, key and solution before publishing.'];
    if (prepared.origin === 'PYQ' && prepared.paperSet && prepared.section && prepared.questionNumber) {
      prepared.sourceKey = [
        'GATE',
        prepared.paper,
        prepared.year,
        prepared.paperSet,
        prepared.section,
        prepared.questionNumber,
      ].join(':');
    }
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

async function updateQuestion(req, res, markReviewed = false) {
  try {
    const patch = UpdateSchema.parse(req.body);
    const question = await Question.findById(req.params.id);
    if (!question) throw fail(404, 'Question not found');
    if (markReviewed && question.status !== 'PENDING_REVIEW')
      throw fail(409, 'This question is no longer pending');

    const current = question.toObject();
    const updatedImages = patch.content?.image_urls ?? patch.content?.image_url;
    const merged = {
      ...current,
      ...patch,
      content: { ...current.content, ...patch.content, ...(updatedImages && { image_urls: updatedImages }) },
      taxonomy: { ...current.taxonomy, ...(patch.taxonomy || {}) },
      options: patch.options !== undefined ? patch.options : current.options,
      correct_ans: patch.correct_ans !== undefined ? patch.correct_ans : current.correct_ans,
      negative_marking:
        patch.negative_marking ?? (patch.marks || patch.question_type ? undefined : current.negative_marking),
    };

    if (!patch.expectedUpdate || new Date(patch.expectedUpdate).getTime() !== +current.updatedAt)
      throw fail(409, 'This item changed. Reload it before saving.');
    const approving = markReviewed || merged.status === 'PUBLISHED';
    if (approving && !patch.reviewNote)
      throw fail(400, 'Enter a review note to confirm the key and resolve any flags.');
    if (
      current.sourceKey &&
      (merged.origin !== 'PYQ' ||
        [merged.paper, merged.year, merged.paperSet, merged.section, merged.questionNumber].join(':') !==
          current.sourceKey.slice(5))
    )
      throw fail(400, 'Imported source identity cannot be changed');
    const prepared = prepareQuestion({ ...merged, status: approving ? 'PUBLISHED' : 'PENDING_REVIEW' });
    question.$where = { updatedAt: current.updatedAt, status: current.status };
    const previous = { ...current };
    delete previous.edits;
    question.edits.push({
      at: new Date(),
      by: req.user._id,
      note: patch.reviewNote || 'Saved draft',
      previous,
    });
    for (const field of Object.keys(teaching)) if (field in prepared) question[field] = prepared[field];
    question.reviewNote = patch.reviewNote;
    question.skillVersion = require('../taxonomy/skills').version;
    question.sourceTaxonomy ||= current.taxonomy;
    if (approving) {
      question.reviewedAt = new Date();
      question.reviewedBy = req.user._id;
      question.reviewFlags = [];
    } else {
      question.reviewedAt = undefined;
      question.reviewedBy = undefined;
      if (!question.reviewFlags.length) question.reviewFlags = ['Verify changes before publishing.'];
    }
    if (prepared.origin === 'PYQ' && prepared.paperSet && prepared.section && prepared.questionNumber) {
      question.sourceKey = [
        'GATE',
        prepared.paper,
        prepared.year,
        prepared.paperSet,
        prepared.section,
        prepared.questionNumber,
      ].join(':');
    }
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
    question.status = markReviewed ? 'PENDING_REVIEW' : prepared.status;
    question.origin = prepared.origin;
    if (markReviewed) {
      question.$where = { status: 'PENDING_REVIEW', updatedAt: current.updatedAt ?? null };
      question.reviewFlags = [];
    }
    await question.save();

    res.status(200).json({ success: true, data: question });
  } catch (error) {
    if (['DocumentNotFoundError', 'VersionError'].includes(error.name)) {
      return sendError(
        res,
        fail(409, 'This question changed while you were editing. Open it again before marking it reviewed')
      );
    }
    sendError(res, error);
  }
}

exports.updateQuestion = (req, res) => updateQuestion(req, res);
exports.markReviewed = (req, res) => updateQuestion(req, res, true);

exports.deleteQuestion = async (req, res) => {
  try {
    const question = await Question.findByIdAndDelete(req.params.id);
    if (!question) throw fail(404, 'Question not found');
    res.status(200).json({ success: true, data: { id: req.params.id } });
  } catch (error) {
    sendError(res, error);
  }
};

function suggestion(aiResult) {
  const match = require('../taxonomy/skills').skills.find(
    (s) => s.id === aiResult.suggested_skill && s.subject === aiResult.subject
  );
  return match
    ? 'Suggested skill · ' + match.id + ' · ' + match.definition
    : 'Unmapped skill. Check the source labels.';
}
exports.ingestQuestion = async (req, res) => {
  try {
    const body = IngestSchema.parse(req.body);
    const aiResult = await classifyQuestion(body.text, body.options);

    const questionType = body.question_type || aiResult.question_type;
    const marks = body.marks || aiResult.suggested_marks;
    const base = {
      content: { text: body.text, image_url: body.images },
      options: body.options,
      correct_ans: body.correct_ans,
      year: body.year,
      paper: body.paper,
      marks,
      question_type: questionType,
      negative_marking: defaultNegativeMarking(questionType, marks),
      status: 'PENDING_REVIEW',
      ...body,
      origin: body.origin || 'AUTHORED',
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

    prepared.sourceTaxonomy = prepared.taxonomy;
    prepared.reviewFlags = ['Check suggested classification and solution.', suggestion(aiResult)];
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

    question.sourceTaxonomy ||= question.toObject().taxonomy;
    const aiResult = await classifyQuestion(question.content.text, question.options);
    question.taxonomy = {
      subject: aiResult.subject,
      chapter: aiResult.chapter,
      topic: aiResult.topic,
      subtopic: aiResult.subtopic || '',
      difficulty: aiResult.difficulty,
    };
    question.reviewedAt = undefined;
    question.reviewedBy = undefined;
    question.skillId = undefined;
    question.reviewFlags.push('Check updated classification.', suggestion(aiResult));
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
