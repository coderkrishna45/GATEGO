const { Schema, model } = require('mongoose');
const { createHash, randomUUID } = require('node:crypto');
const { fail } = require('../../utils/http');
const { extractPaper } = require('../ai/pdf.service');
const { withPdfs } = require('../ai/pdf-pages');

const expiry = { type: Date, expires: 0, required: true };
const File = model(
  'ImportFile',
  new Schema({ job: Schema.Types.ObjectId, kind: String, bytes: Buffer, expiresAt: expiry })
);
const Job = model(
  'ImportJob',
  new Schema(
    {
      owner: Schema.Types.ObjectId,
      source: Schema.Types.Mixed,
      refreshFigures: Boolean,
      fingerprint: String,
      stage: String,
      lease: Date,
      run: String,
      status: String,
      error: String,
      usage: Schema.Types.Mixed,
      result: Schema.Types.Mixed,
      cache: [Schema.Types.Mixed],
      expiresAt: expiry,
    },
    { timestamps: true }
  )
);

async function documents(job) {
  const files = await File.find({ job, expiresAt: { $gt: new Date() } });
  if (files.length !== 2) throw fail(410, 'Source expired. Upload the paper again.');
  return Object.fromEntries(files.map((f) => [f.kind, f.bytes]));
}
async function enqueue(owner, source, refreshFigures, paper, answerKey) {
  const expiresAt = new Date(Date.now() + 7 * 86400000);
  const fingerprint = createHash('sha256').update(paper).update(answerKey).digest('hex');
  const job = new Job({
    source,
    refreshFigures,
    fingerprint,
    owner,
    expiresAt,
    stage: 'Preflight',
    status: 'queued',
  });
  await File.insertMany(
    Object.entries({ paper, answerKey }).map(([kind, bytes]) => ({ job: job._id, kind, bytes, expiresAt }))
  );
  await job.save();
  return job._id;
}

// Claim one job atomically. A lease lets a restarted worker recover a lost run.
// Only completed model batches are reused. Replaying them rebuilds partial rows.
async function work(publish) {
  const run = randomUUID();
  const job = await Job.findOneAndUpdate(
    {
      expiresAt: { $gt: new Date() },
      $or: [{ status: 'queued' }, { status: 'running', lease: { $lt: new Date() } }],
    },
    { $set: { run, status: 'running', lease: new Date(Date.now() + 180000) } },
    { sort: { createdAt: 1 }, returnDocument: 'after' }
  );
  if (!job) return;
  const update = async (changes) => {
    const result = await Job.updateOne({ _id: job._id, run }, changes);
    if (!result.matchedCount) throw fail(409, 'Import resumed elsewhere');
  };
  const heartbeat = setInterval(
    () => update({ $set: { lease: new Date(Date.now() + 180000) } }).catch(() => {}),
    60000
  );
  try {
    const { paper, answerKey } = await documents(job._id);
    const { rows, usage } = await extractPaper(paper, answerKey, job.source, {
      cache: job.toObject().cache,
      progress: (name, page, count, usage) =>
        update({ $set: { stage: name + ' · ' + page + ' / ' + count, usage } }),
      save: (entry, usage) => update({ $push: { cache: entry }, $set: { usage } }),
    });
    await update({ $set: { stage: 'Saving' } });
    const result = await publish(rows, job.source, job.refreshFigures, String(job._id), job.fingerprint);
    await update({ $set: { result, usage, status: 'success', stage: 'Ready for review', cache: [] } });
  } catch (e) {
    await update({
      $set: {
        status: 'failed',
        error: e.statusCode ? e.message : 'Processing failed. Check the documents and retry.',
      },
    });
  } finally {
    clearInterval(heartbeat);
  }
}

function startWorker(publish) {
  let working = false;
  const tick = async () => {
    if (working) return;
    working = true;
    try {
      await work(publish);
    } catch (error) {
      console.error('Import worker', error.name);
    } finally {
      working = false;
    }
  };
  const interval = setInterval(tick, 3000);
  interval.unref();
  return () => clearInterval(interval);
}
function routes(router) {
  router.get('/jobs', async (req, res) => {
    const data = await Job.find({ owner: req.user._id, expiresAt: { $gt: new Date() } })
      .select('-cache -run')
      .sort({ createdAt: -1 })
      .limit(12)
      .lean();
    res.json({ success: true, data });
  });
  router.post('/jobs/:id/retry', async (req, res) => {
    const result = await Job.updateOne(
      { _id: req.params.id, owner: req.user._id, status: 'failed', expiresAt: { $gt: new Date() } },
      {
        $set: { status: 'queued', error: '', stage: 'Resuming' },
        ...(req.body?.restart ? { $unset: { cache: 1 } } : {}),
      }
    );
    if (!result.matchedCount) throw fail(409, 'This job cannot be resumed.');
    res.json({ success: true });
  });
  router.get('/jobs/:id/page/:page', async (req, res) => {
    const { paper, answerKey } = await documents(req.params.id);
    const n = Number(req.params.page);
    const data = await withPdfs(paper, answerKey, async (doc) => {
      if (!Number.isInteger(n) || n < 1 || n > doc.count) throw fail(400, 'Invalid page');
      return (await doc.render(n)).toString('base64');
    });
    res.json({ success: true, data });
  });
}
module.exports = { enqueue, startWorker, routes, work, Job };
