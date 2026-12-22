const express = require('express');
const multer = require('multer');
const { z } = require('zod');
const Question = require('./question.model');
const { markReviewed, updateQuestion } = require('./question.controller');
const { defaultNegativeMarking, prepareQuestion } = require('./answers');
const jobs = require('./import-jobs');
const { normalizeSet } = require('../ai/pdf.service');
const { Report } = require('../learning/models');
const { fail } = require('../../utils/http');
const { saveFigure } = require('./figure-storage');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 2, fields: 4 },
});
const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
});
const metadata = z.object({
  year: z.coerce.number().int().min(1991).max(new Date().getFullYear()),
  paper: z.string().trim().toUpperCase().regex(/^CS$/),
  paperSet: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[\w-]{1,30}$/),
  refreshFigures: z.literal('yes').optional(),
});
jobs.routes(router);
const { skills, suggest } = require('../taxonomy/skills');
router.get('/skills', (req, res) => res.json({ success: true, data: skills }));
router.get('/mapping', async (req, res) => {
  const rows = await Question.find({ status: 'PUBLISHED' })
    .select('taxonomy sourceTaxonomy skillId content.text')
    .lean();
  res.json({
    success: true,
    data: rows.map((q) => ({
      id: q._id,
      ...(q.sourceTaxonomy || q.taxonomy),
      example: q.content?.text?.slice(0, 160),
      current: q.skillId,
      candidates: suggest(q.sourceTaxonomy || q.taxonomy).map((s) => s.id),
    })),
  });
});

function pdf(req, field) {
  const file = req.files?.[field]?.[0];
  if (!file || !file.buffer.subarray(0, 5).equals(Buffer.from('%PDF-')))
    throw fail(400, `Choose a valid PDF for ${field}`);
  return file.buffer;
}

const imageRouter = express.Router();
imageRouter.post('/', uploadImage.single('image'), async (req, res) => {
  if (!req.file) throw fail(400, 'Choose an image to upload');
  res.status(201).json({ url: await saveFigure(req.file.buffer) });
});

async function backfillFigures(questions, refreshFigures) {
  const generated = new Map(
    questions
      .filter(
        ({ content, options }) => content.image_urls.length || options.some((option) => option.image_url)
      )
      .map((question) => [question.sourceKey, question])
  );
  if (!generated.size) return 0;
  const existing = await Question.find({
    sourceKey: { $in: [...generated.keys()] },
    status: 'PENDING_REVIEW',
  })
    .select('sourceKey content.image_url content.image_urls options reviewFlags updatedAt')
    .lean();
  const updates = [];
  for (const item of existing) {
    const generatedQuestion = generated.get(item.sourceKey);
    const patch = {};
    const currentImages = new Set([...(item.content?.image_url || []), ...(item.content?.image_urls || [])]);
    const flags = item.reviewFlags || [];
    const questionFlag = 'Verify the cropped question figure against the original PDF.';
    if (
      generatedQuestion.content.image_urls.length &&
      (!currentImages.size || (refreshFigures && currentImages.size === 1 && flags.includes(questionFlag)))
    ) {
      patch['content.image_urls'] = generatedQuestion.content.image_urls;
      if (item.content?.image_url?.length) patch['content.image_url'] = [];
    }
    for (const [index, option] of item.options.entries()) {
      const image = generatedQuestion.options.find(({ key }) => key === option.key)?.image_url;
      const optionFlag = `Verify the cropped option ${option.key} figure against the original PDF.`;
      if (
        image &&
        image !== option.image_url &&
        (!option.image_url || (refreshFigures && flags.includes(optionFlag)))
      ) {
        patch[`options.${index}.image_url`] = image;
      }
    }
    if (!Object.keys(patch).length) continue;
    patch.reviewFlags = [...new Set([...(item.reviewFlags || []), ...generatedQuestion.reviewFlags])];
    updates.push({
      updateOne: {
        filter: { _id: item._id, status: 'PENDING_REVIEW', updatedAt: item.updatedAt },
        update: { $set: patch },
      },
    });
  }
  return updates.length ? (await Question.bulkWrite(updates)).modifiedCount : 0;
}

router.post(
  '/ingest-pdf',
  upload.fields([
    { name: 'question_paper', maxCount: 1 },
    { name: 'answer_key', maxCount: 1 },
  ]),
  async (req, res) => {
    const { refreshFigures, ...source } = metadata.parse(req.body);
    const paper = pdf(req, 'question_paper');
    const answerKey = pdf(req, 'answer_key');
    source.paperSet = normalizeSet(source.paperSet);
    const id = await jobs.enqueue(req.user._id, source, refreshFigures, paper, answerKey);
    res.status(202).json({ success: true, data: { id } });
  }
);

async function saveRows(rows, source, refreshFigures, importId, sourceFingerprint) {
  const questions = rows.map((row) => {
    const sourceKey = [
      'GATE',
      source.paper,
      source.year,
      source.paperSet,
      row.section,
      row.questionNumber,
    ].join(':');
    const reviewFlags = [
      'Compare the question, symbols, options and answer with the source.',
      ...row.figureReview,
    ];
    if (
      row.questionType !== 'NAT' &&
      row.options
        .map((o) => o.key)
        .sort()
        .join('') !== 'ABCD'
    )
      reviewFlags.push('Missing or duplicate option letters. Compare A through D.');
    if (row.key.note) reviewFlags.push(row.key.note);
    if (row.key.questionType && row.key.questionType !== row.questionType)
      reviewFlags.push('Question type differs between the paper and answer key.');
    if (row.key.marks && row.key.marks !== row.marks)
      reviewFlags.push('Marks differ between the paper and answer key.');
    const question = {
      ...source,
      sourceKey,
      importId,
      sourceFingerprint,
      sourcePage: row.sourcePage,
      keyRow: row.key.raw,
      awardAll: row.key.awardAll,
      sourceTaxonomy: row.taxonomy,
      section: row.section,
      questionNumber: row.questionNumber,
      content: { text: row.text, image_urls: row.image_urls },
      options: row.options.map(({ key, text, image_url }) => ({ key, text, image_url })),
      question_type: row.questionType,
      correct_ans: row.key.awardAll ? 'MTA' : row.key.answer,
      marks: row.marks,
      negative_marking: defaultNegativeMarking(row.questionType, row.marks),
      taxonomy: row.taxonomy,
      status: 'PENDING_REVIEW',
      origin: 'PYQ',
      reviewFlags,
    };
    try {
      question.correct_ans = prepareQuestion(question).correct_ans;
    } catch {
      reviewFlags.push('Check the extracted text, options and official answer before publishing.');
    }
    return question;
  });
  const now = new Date();
  const operations = questions.map((question) => ({
    updateOne: {
      filter: { sourceKey: question.sourceKey },
      update: { $setOnInsert: { ...question, createdAt: now, updatedAt: now } },
      upsert: true,
      timestamps: false,
    },
  }));
  await Question.init();
  const result = await Question.bulkWrite(operations, { ordered: false });
  // A replacement upload restores access to expired originals only for identical files.
  if (sourceFingerprint && result.matchedCount)
    await Question.updateMany(
      {
        sourceKey: { $in: questions.map((q) => q.sourceKey) },
        sourceFingerprint,
        status: 'PENDING_REVIEW',
      },
      { $set: { importId } },
      { timestamps: false }
    );
  const figuresUpdated = result.matchedCount ? await backfillFigures(questions, Boolean(refreshFigures)) : 0;
  return {
    extracted: rows.length,
    inserted: result.upsertedCount,
    duplicates: result.matchedCount,
    figuresUpdated,
  };
}

router.get('/reports', async (req, res) => {
  const data = await Report.find({ resolved: null })
    .select('-userId')
    .sort({ createdAt: 1 })
    .limit(50)
    .lean();
  res.json({ success: true, data });
});
router.post('/reports/:id/resolve', async (req, res) => {
  const resolution = z.string().trim().min(3).max(500).parse(req.body.resolution);
  await Report.updateOne({ _id: req.params.id }, { $set: { resolution, resolved: new Date() } });
  res.json({ success: true });
});
const reviewQuery = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  state: z.enum(['all', 'ready', 'flagged']).default('all'),
  search: z.string().trim().max(100).default(''),
});
const ready = { reviewedAt: { $ne: null }, 'reviewFlags.0': { $exists: false } };
const flagged = { $nor: [ready] };

function pendingFilter(search) {
  const filter = { status: 'PENDING_REVIEW' };
  if (!search) return filter;
  const pattern = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  filter.$or = [
    'content.text',
    'taxonomy.subject',
    'taxonomy.chapter',
    'taxonomy.topic',
    'paperSet',
    'question_type',
  ].map((field) => ({ [field]: pattern }));
  const number = search.match(/^(?:q\.?\s*)?(\d{1,4})$/i);
  if (number)
    filter.$or.push(
      Number(number[1]) >= 1991 ? { year: Number(number[1]) } : { questionNumber: Number(number[1]) }
    );
  return filter;
}

router.get('/pending', async (req, res) => {
  const { page, state, search } = reviewQuery.parse(req.query);
  const pending = pendingFilter(search);
  const filter = { ...pending, ...(state === 'ready' ? ready : state === 'flagged' ? flagged : {}) };
  const limit = 25;
  const [items, readyCount, flaggedCount] = await Promise.all([
    Question.find(filter)
      .sort({ createdAt: -1, questionNumber: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Question.countDocuments({ ...pending, ...ready }),
    Question.countDocuments({ ...pending, ...flagged }),
  ]);
  const counts = { all: readyCount + flaggedCount, ready: readyCount, flagged: flaggedCount };
  res.json({ success: true, data: { items, page, limit, total: counts[state], counts } });
});

router.get('/pending/ready-ids', async (req, res) => {
  const { search } = reviewQuery.parse(req.query);
  const items = await Question.find({ ...pendingFilter(search), ...ready })
    .select('_id')
    .lean();
  res.json({ success: true, data: { ids: items.map((item) => String(item._id)) } });
});

router.patch('/:id/publish', (req, res) => {
  req.body = { ...req.body, status: 'PUBLISHED' };
  return updateQuestion(req, res);
});

router.patch('/:id/mark-reviewed', markReviewed);

router.post('/bulk-publish', async (req, res) => {
  const ids = z
    .array(z.string().regex(/^[a-f\d]{24}$/i))
    .min(1)
    .max(100)
    .parse(req.body?.ids);
  const pending = await Question.find({ _id: { $in: ids }, status: 'PENDING_REVIEW' }).lean();
  if (pending.length !== new Set(ids).size) throw fail(409, 'One or more questions are no longer pending');
  for (const question of pending) {
    if (!question.reviewedAt || question.reviewFlags?.length)
      throw fail(400, 'Open flagged questions and review them individually before publishing');
    prepareQuestion({ ...question, status: 'PUBLISHED' });
  }
  const result = await Question.updateMany(
    {
      status: 'PENDING_REVIEW',
      ...ready,
      $or: pending.map(({ _id, updatedAt }) => ({ _id, updatedAt: updatedAt ?? null })),
    },
    { $set: { status: 'PUBLISHED' } }
  );
  if (result.modifiedCount !== pending.length)
    throw fail(
      409,
      'Some items changed during publishing. Refresh the queue and verify the remaining items.'
    );
  res.json({ success: true, data: { published: result.modifiedCount } });
});

module.exports = router;
module.exports.imageRouter = imageRouter;
module.exports.startWorker = () => jobs.startWorker(saveRows);
module.exports.saveRows = saveRows;
