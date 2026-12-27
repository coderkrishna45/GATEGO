const { Router } = require('express');
const { randomUUID } = require('node:crypto');
const { z } = require('zod');
const { Item, Plan } = require('./models');
const { units, byId, version } = require('./course');
const { dateKey, schedule, grade, train } = require('./schedule');
const { collect } = require('./evidence');
const { topics, syllabus } = require('./syllabus');
const { pair } = require('./generator');
const { tutor } = require('./tutor');
const { fail } = require('../../utils/http');

const router = Router();
const defaults = { minutes: 30, days: [1, 2, 3, 4, 5, 6, 0], target: '', focus: '', zone: 'Asia/Kolkata' };
const unit = z.enum([...byId.keys()]);
const subjects = [...new Set(units.map((u) => u.subject))];
const settings = z.object({
  minutes: z.number().int().min(10).max(180),
  target: z.union([z.iso.date(), z.literal('')]),
  focus: z.enum(['', ...subjects]),
  days: z
    .array(z.number().int().min(0).max(6))
    .min(1)
    .max(7)
    .refine((d) => new Set(d).size === d.length),
  zone: z
    .string()
    .max(80)
    .refine((zone) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: zone });
        return true;
      } catch {
        return false;
      }
    }),
});
const card = z.object({
  front: z.string().trim().min(3).max(900),
  back: z.string().trim().min(2).max(5000),
  category: z.enum(['Concept', 'Calculation', 'Misread', 'Time', 'Notes', 'Guess']),
  source: z.string().trim().max(180).default('My notes'),
  unit: unit.optional(),
});
const edit = z.object({ event: z.string().uuid(), revision: z.number().int().nonnegative() });
const owner = (req) => req.user._id;
const ok = (res, data) => res.json({ success: true, data });
const profile = async (userId) => ({
  ...defaults,
  ...(await Plan.findOne({ userId }).select('-_id -__v -userId').lean()),
});
const today = async (userId) => dateKey(new Date(), (await profile(userId)).zone);
async function save(doc) {
  try {
    await doc.save();
  } catch (e) {
    if (e.name === 'VersionError' || e.code === 11000)
      throw fail(409, 'Your study record changed. Refresh before continuing.');
    throw e;
  }
}
router.get('/subjects', (req, res) => ok(res, subjects));
router.get('/', async (req, res) => {
  const userId = owner(req);
  const [plan, items, issues] = await Promise.all([
    profile(userId),
    Item.find({ userId }).select('-lastResult -lastEvent -userId -checks').lean(),
    collect(userId),
  ]);
  const calendar = schedule(plan, items, issues, dateKey(new Date(), plan.zone));
  ok(res, {
    plan,
    calendar,
    issues,
    subjects,
    units,
    topics,
    online: Boolean(process.env.GROQ_API_KEY?.trim()),
    items: items.map(({ trials, _id, __v, ...item }) => ({
      ...item,
      revision: item.topic ? __v + 1 : __v,
      delayed: trials.length,
      retained: trials.filter((t) => t.correct).length,
    })),
  });
});
router.put('/plan', async (req, res) => {
  const data = settings.parse(req.body);
  if (data.target && data.target < dateKey(new Date(), data.zone))
    throw fail(400, 'Choose today or a later target.');
  await Plan.updateOne({ userId: owner(req) }, { $set: data }, { upsert: true });
  ok(res, data);
});
router.put('/topics/:key', async (req, res) => {
  const topic = z.enum([...syllabus.keys()]).parse(req.params.key);
  const userId = owner(req);
  const { notes, reference, action, event, revision } = edit
    .extend({
      notes: z.string().max(12000),
      reference: z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(1000)]),
      action: z.enum(['save', 'queue', 'good', 'again', 'pause']),
    })
    .parse(req.body);
  const item = (await Item.findOne({ userId, key: topic })) || new Item({ userId, key: topic, topic });
  if (item.lastEvent !== event) {
    if ((item.isNew ? 0 : item.__v + 1) !== revision)
      throw fail(409, 'This topic changed. Reload before saving.');
    const day = await today(userId);
    Object.assign(item, { notes, reference, lastEvent: event });
    if (action === 'queue') {
      item.due = day;
      item.lastDay = undefined;
    }
    if (action === 'pause') item.due = undefined;
    if (action === 'good' || action === 'again') grade(item, day, action, event);
    await save(item);
  }
  ok(res, { due: item.due });
});
router.post('/cards', async (req, res) => {
  const userId = owner(req);
  const data = card.parse(req.body);
  const item = await Item.create({ ...data, userId, key: 'card-' + randomUUID(), due: await today(userId) });
  res.status(201).json({ success: true, data: { key: item.key } });
});
async function getCard(req) {
  const doc = await Item.findOne({ userId: owner(req), key: req.params.key, front: { $exists: true } });
  if (!doc) throw fail(404, 'Card not found');
  return doc;
}
router.put('/cards/:key', async (req, res) => {
  const doc = await getCard(req);
  const { revision, ...data } = card.extend({ revision: z.number().int() }).parse(req.body);
  if (doc.__v !== revision) throw fail(409, 'Refresh to see newer changes.');
  const changed = doc.front !== data.front || doc.back !== data.back;
  Object.assign(doc, data);
  if (changed)
    Object.assign(doc, {
      lastDay: undefined,
      lastGrade: undefined,
      lastEvent: undefined,
      count: 0,
      trials: [],
      streak: 0,
      misses: 0,
      due: await today(owner(req)),
    });
  await save(doc);
  ok(res, { key: doc.key });
});
router.delete('/cards/:key', async (req, res) => {
  const doc = await getCard(req);
  await doc.deleteOne();
  ok(res, {});
});
router.post('/cards/:key/review', async (req, res) => {
  const doc = await getCard(req);
  const { revision, rating, event } = edit
    .extend({ rating: z.enum(['again', 'hard', 'good']) })
    .parse(req.body);
  if (doc.lastEvent !== event) {
    if (doc.__v !== revision) throw fail(409, 'This card has changed. Refresh your notebook.');
    grade(doc, await today(owner(req)), rating, event);
    await save(doc);
  }
  ok(res, { due: doc.due });
});
router.get('/case/:unit', async (req, res) => {
  const key = unit.parse(req.params.unit),
    userId = owner(req);
  const item = await Item.findOne({ userId, key }).lean();
  const cases = pair(userId, key, item?.count || 0);
  ok(res, {
    revision: item ? item.__v + 1 : 0,
    version,
    questions: cases.map((c) => c.question),
    last: item?.lastResult,
  });
});
router.post('/case/:unit', async (req, res) => {
  const key = unit.parse(req.params.unit),
    userId = owner(req);
  const { answers, revision, confidence, event, assisted } = edit
    .extend({
      assisted: z.boolean().default(false),
      answers: z.array(z.number().int().safe()).length(2),
      confidence: z.enum(['Sure', 'Unsure', 'Guessing']),
      version: z.literal(version),
    })
    .parse(req.body);
  const item = (await Item.findOne({ userId, key })) || new Item({ userId, key, unit: key });
  if (item.lastEvent !== event) {
    if ((item.isNew ? 0 : item.__v + 1) !== revision)
      throw fail(409, 'This case was already checked. Refresh for a new one.');
    const results = pair(userId, key, item.count).map((c, i) => ({
      ...c,
      response: answers[i],
      correct: answers[i] === c.answer,
    }));
    const correct = results.every((c) => c.correct);
    const day = await today(userId);
    let forecast;
    // Predict before adding this outcome. The comparison uses only that learner's prior misses.
    if (!assisted && item.lastDay && day > item.lastDay) {
      const history = await Item.find({ userId, front: { $exists: false }, topic: { $exists: false } })
        .select('trials')
        .lean();
      const model = train(history);
      if (model.trained) forecast = { risk: model.risk(item, day), baseline: model.baseline };
    }
    const rating = !correct ? 'again' : confidence === 'Guessing' || assisted ? 'hard' : 'good';
    grade(item, day, rating, event, { results, correct, confidence, version, assisted, forecast });
    await save(item);
  }
  ok(res, { ...item.lastResult, due: item.due });
});
router.post('/tutor', async (req, res) => ok(res, await tutor(owner(req), req.body)));
module.exports = router;
