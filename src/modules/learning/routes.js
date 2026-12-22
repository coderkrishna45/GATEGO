const router = require('express').Router();
const { z } = require('zod');
const { predictions, version, heldOut, schedule, freshCase } = require('../../../web/lib/lab.mjs');
const { Outcome } = require('./models');
const { fail } = require('../../utils/http');

const labEvent = z.object({
  input: z
    .array(z.tuple([z.number().int().min(0).max(120), z.number().int().min(1).max(30)]))
    .min(2)
    .max(5),
  step: z.number().int().positive().optional(),
  eventId: z.string().uuid(),
  answer: z.number().finite(),
  assisted: z.boolean(),
  seconds: z.number().int().min(0).max(86400),
  reason: z.string().max(150),
  confidence: z.enum(['Sure', 'Unsure', 'Guessing', '']).optional(),
  method: z.enum(['wait', 'start', 'turn', 'continuous', 'other', '']).optional(),
});
const week = 7 * 86400000;
async function labSummary(userId) {
  const rows = await Outcome.find({ userId, kind: 'FCFS' })
    .select('at exercise assisted step method correct delayed')
    .sort({ at: 1, _id: 1 })
    .lean();
  const first = new Map();
  let corrections = 0;
  for (const row of rows) {
    if (row.step) {
      if (row.correct) corrections++;
    } else if (!first.has(row.exercise)) first.set(row.exercise, row);
  }
  const independent = [...first.values()].filter((r) => !r.assisted);
  const delayed = independent.filter((r) => r.delayed);
  const baseline = delayed.at(-1) || independent[0];
  return {
    used: [...first.keys()],
    attempts: rows.filter((r) => !r.step).length,
    independent: independent.length,
    firstRight: independent.filter((r) => r.correct).length,
    corrections,
    delayed: delayed.length,
    retained: delayed.filter((r) => r.correct).length,
    due: baseline ? +baseline.at + week : null,
    method: rows.findLast((r) => r.method)?.method,
  };
}
router.get('/lab', async (req, res) => res.json({ success: true, data: await labSummary(req.user._id) }));
router.post('/lab', async (req, res) => {
  const { input, ...body } = labEvent.parse(req.body);
  const userId = req.user._id;
  const exercise = JSON.stringify(input);
  if (heldOut.some((x) => JSON.stringify(x) === exercise)) throw fail(400, 'Reserved assessment');
  const { due, used } = await labSummary(userId);
  const step = body.step && schedule(input).find((r) => r.id === body.step);
  if (body.step && (!step || !body.assisted || !used.includes(exercise)))
    throw fail(400, 'Check the original exercise first.');
  const delayed = Boolean(
    !body.step &&
      !body.assisted &&
      due &&
      Date.now() >= due &&
      JSON.stringify(freshCase(used, true)) === exercise
  );
  await Outcome.updateOne(
    { userId, eventId: body.eventId },
    {
      $setOnInsert: {
        ...body,
        userId,
        kind: 'FCFS',
        skillId: 'os.fcfs',
        version,
        exercise,
        delayed,
        correct: (step ? step.wait : predictions(input).wait) === body.answer,
      },
    },
    { upsert: true }
  );
  res.json({ success: true, data: await labSummary(userId) });
});
module.exports = router;
module.exports.labSummary = labSummary;
