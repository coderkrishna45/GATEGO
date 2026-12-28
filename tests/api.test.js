const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const samples = require('../src/seed/sampleQuestions');
const User = require('../src/modules/auth/user.model');
const Question = require('../src/modules/pyq/question.model');
const Attempt = require('../src/modules/test/attempt.model');
const { Outcome } = require('../src/modules/learning/models');
const { saveRows } = require('../src/modules/pyq/admin.routes');
const { Job, enqueue, work } = require('../src/modules/pyq/import-jobs');
const { transcribe } = require('../src/modules/ai/pdf.service');

test('integration with disposable MongoDB', { skip: !process.env.TEST_MONGO_URI }, async (t) => {
  const uri = process.env.TEST_MONGO_URI;
  assert.match(uri, /^mongodb:\/\/(localhost|127\.0\.0\.1):\d+\/?$/);
  process.env.JWT_SECRET = randomUUID();
  const dbName = 'gatego_test_' + randomUUID().replaceAll('-', '');
  await mongoose.connect(uri, { dbName });
  const server = require('../src/app').listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  async function call(path, token, body, method, code) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/v1/' + path, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await response.json();
    assert.equal(response.status, code || 200, path + ' ' + response.status + ' ' + json.message);
    return json.data;
  }
  const register = (name) =>
    call(
      'auth/register',
      null,
      { name, email: name + '@example.org', password: 'integration-test' },
      'POST',
      201
    );
  const learner = await register('learner'),
    admin = await register('admin');
  await User.updateOne({ _id: admin.user.id }, { $set: { role: 'ADMIN' } });
  const a = admin.token,
    u = learner.token;
  await t.test('a learner can study and complete a timed sprint with an empty bank', async () => {
    assert.equal(await Question.countDocuments(), 0);
    const { calendar } = await call('study', u);
    assert.equal(calendar.days[0].tasks.length, 3);
    const args = { mode: 'SPRINT', count: 5, durationMinutes: 10 };
    const { seed, fingerprint } = await call('tests/preview', u, args);
    const start = await call('tests', u, { ...args, seed, fingerprint }, 'POST', 201);
    const result = await call('tests/' + start.id + '/submit', u, { revision: 0 });
    assert.equal(result.counts.unattempted, 5);
    assert.equal((await call('study', u)).issues.length, 5);
    assert.equal(await Question.countDocuments(), 0);
    await call('auth/clear', u, { password: 'integration-test' });
  });
  await Question.insertMany(samples);
  await t.test('preview and start share filters, and changes force a new preview', async () => {
    const params = { subjects: ['Algorithms', 'DBMS', 'Operating Systems'], questionTypes: ['MSQ'] };
    const preview = await call('tests/preview', u, params);
    assert.equal(preview.available, 4);
    const body = { ...params, seed: preview.seed, fingerprint: preview.fingerprint };
    const start = await call('tests', u, body, 'POST', 201);
    assert.equal(start.delivered, 4);
    assert.equal(sum(start.questions), preview.marks);
    function sum(rows) {
      return rows.reduce((s, q) => s + q.marks, 0);
    }
    await Question.updateOne({ _id: start.questions[0].id }, { $set: { hint: 'Updated hint' } });
    await call('tests', u, body, 'POST', 409);
  });
  await t.test('ownership, hidden keys, idempotent saves, stale revisions and accuracy', async () => {
    const start = await call('tests', u, { subject: 'DBMS', questionTypes: ['MCQ'], count: 2 }, 'POST', 201);
    assert.doesNotMatch(JSON.stringify(start), /correct_ans|explanation|commonError/);
    const url = 'tests/' + start.id;
    await call(url, a, null, 'GET', 404);
    const q = await Question.findById(start.questions[0].id);
    const edit = {
      revision: 0,
      position: 0,
      editId: 'test-1',
      answers: [{ questionId: String(q._id), selected: q.correct_ans }],
    };
    const ack = await call(url, u, edit, 'PATCH');
    assert.equal(ack.revision, 1);
    assert.deepEqual(await call(url, u, edit, 'PATCH'), ack);
    await call(url, u, { ...edit, editId: 'second-tab' }, 'PATCH', 409);
    const result = await call(url + '/submit', u, { revision: 1 });
    assert.equal(result.score.accuracy, 100);
    assert.equal(result.events.at(-1).delta, q.marks);
    assert.equal(result.counts.unattempted, 1);
    assert.equal(result.questions[0].explanation, q.explanation);
    assert.equal((await call(url + '/submit', u, {})).submittedAt, result.submittedAt);
    const stats = await call('analytics/summary', u);
    assert.equal(stats.overall.accuracy, 100);
    assert.equal(stats.weakest, null);
    assert.equal(stats.subjects.find((s) => s.subject === 'DBMS').seen, 1);
    await call('analytics/summary?timeZone=invalid', u, null, 'GET', 400);
    const { activity } = await call('analytics/summary?timeZone=Asia%2FKolkata', u);
    assert.deepEqual(Object.values(activity), [{ mocks: 1, testAnswers: 1 }]);
    assert.deepEqual((await call('analytics/summary?timeZone=UTC', a)).activity, {});
    const retry = await call('tests', u, { mode: 'SKIPPED_RETRY', sourceAttemptId: start.id }, 'POST', 201);
    assert.equal(retry.delivered, 1);
  });
  await t.test('expired test finalizes without accepting late changes', async () => {
    const start = await call(
      'tests',
      u,
      { subject: 'Algorithms', count: 1, questionTypes: ['NAT'], durationMinutes: 1 },
      'POST',
      201
    );
    const edit = {
      editId: 'nat',
      revision: 0,
      answers: [{ questionId: start.questions[0].id, selected: '1/2' }],
    };
    await call('tests/' + start.id, u, edit, 'PATCH', 400);
    await Attempt.updateOne({ _id: start.id }, { startedAt: new Date(Date.now() - 65000) });
    const res = await call('tests/' + start.id, u);
    assert.equal(res.status, 'SUBMITTED');
    assert.equal(res.counts.unattempted, 1);
    assert.equal(res.score.accuracy, null);
    assert.equal(res.timeTakenSeconds, 60);
  });
  await t.test('review gate, edit conflict, stable snapshot and search', async () => {
    const base = {
      ...samples[0],
      origin: 'AUTHORED',
      status: 'PENDING_REVIEW',
      explanation: 'First solution',
    };
    const q = await call('pyqs', a, base, 'POST', 201);
    await call('admin/pyq/bulk-publish', a, { ids: [q._id] }, 'POST', 400);
    const patch = { reviewNote: 'Checked arithmetic', expectedUpdate: q.updatedAt };
    const reviewed = await call('admin/pyq/' + q._id + '/mark-reviewed', a, patch, 'PATCH');
    assert.equal(reviewed.explanation, base.explanation);
    await call('admin/pyq/' + q._id + '/mark-reviewed', a, patch, 'PATCH', 409);
    assert.equal((await call('admin/pyq/bulk-publish', a, { ids: [q._id] })).published, 1);
    const test = await call('tests', u, { subject: 'Operating Systems', count: 30 }, 'POST', 201);
    const latest = await call('pyqs/' + q._id, a);
    await call(
      'pyqs/' + q._id,
      a,
      { ...patch, expectedUpdate: latest.updatedAt, explanation: 'Corrected' },
      'PATCH'
    );
    const result = await call('tests/' + test.id + '/submit', u, { revision: 0 });
    assert.equal(result.questions.find((x) => x.id === q._id).explanation, 'First solution');
    const historical = await call('tests/' + test.id, u);
    assert.equal(historical.questions.find((x) => x.id === q._id).updatedSinceAttempt, true);
    assert.ok((await call('practice/questions?search=FCFS', u)).total);
    await call('practice/questions?search=%5B', u);
  });
  await t.test('direct practice and lab events are idempotent and assistance is separate', async () => {
    const q = await Question.findOne({ seedKey: 'sample-os-rr' });
    const body = { eventId: randomUUID(), user_answer: 12, assisted: true };
    for (let i = 0; i < 2; i++) await call('practice/questions/' + q.id + '/check', u, body);
    assert.equal(await Outcome.countDocuments({ eventId: body.eventId }), 1);
    const lab = {
      eventId: randomUUID(),
      input: [
        [0, 8],
        [0, 4],
        [0, 2],
      ],
      answer: 6.67,
      assisted: false,
      reason: 'diagnostic',
      seconds: 10,
    };
    await call('learning/lab', u, lab);
    await Outcome.updateOne({ eventId: lab.eventId }, { at: new Date(Date.now() - 8 * 86400000) });
    const follow = await call('learning/lab', u, {
      ...lab,
      eventId: randomUUID(),
      input: [
        [3, 2],
        [1, 4],
        [1, 3],
        [8, 4],
      ],
    });
    assert.equal(follow.independent, 2);
    assert.equal(follow.delayed, 1);
  });
  await t.test('interrupted import stays pending, reimport is unique, mismatched sets rejected', async () => {
    const source = { year: 2026, paper: 'CS', paperSet: 'CS1' };
    const row = {
      section: 'GA',
      questionNumber: 1,
      marks: 1,
      questionType: 'NAT',
      text: 'How many?',
      taxonomy: samples[0].taxonomy,
      image_urls: [],
      options: [],
      figureReview: [],
      key: { answer: 0, raw: 'GA|1|NAT|1|0' },
    };
    assert.equal((await saveRows([row], source, false, 'job')).inserted, 1);
    assert.equal((await saveRows([row], source, false, 'job')).duplicates, 1);
    const mock = { count: 1, text: async () => 'GATE CS-2' };
    await assert.rejects(transcribe(mock, mock, source), /different CS set/);
    delete process.env.GROQ_API_KEY;
    const id = await enqueue(
      admin.user.id,
      source,
      false,
      Buffer.from('%PDF-sample'),
      Buffer.from('%PDF-key')
    );
    await work(saveRows);
    assert.equal((await Job.findById(id)).status, 'failed');
    await call('admin/pyq/jobs/' + id + '/retry', a, {});
    assert.equal((await Job.findById(id)).status, 'queued');
  });
  await t.test('visits, version checks and recurring errors require independent evidence', async () => {
    const { token, user } = await register('progress');
    const qs = await Question.find({ skillId: 'algo.recurrence', question_type: 'MCQ' });
    const summary = () => call('analytics/summary', token);
    const url = (q) => 'practice/questions/' + q.id;
    await call(url(qs[0]) + '/open', token, { eventId: randomUUID() });
    const first = (await summary()).topics.find((t) => t.skillId === 'algo.recurrence');
    assert.equal(first.seen, 1);
    assert.equal(first.attempted, 0);
    const wrong = (q) => q.options.find((o) => o.key !== q.correct_ans).key;
    await call(url(qs[0]) + '/check', token, { user_answer: wrong(qs[0]), version: 'old' }, 'POST', 409);
    for (const q of qs.slice(0, 3)) await call(url(q) + '/check', token, { user_answer: wrong(q) });
    assert.equal((await summary()).weakest, null);
    await Outcome.updateOne(
      { userId: user.id, kind: 'PRACTICE', questionId: qs[0]._id },
      { at: new Date(Date.now() - 8 * 86400000) }
    );
    const days = (await call('analytics/summary?timeZone=UTC', token)).activity;
    assert.deepEqual(
      Object.values(days)
        .map((d) => d.practice)
        .sort(),
      [1, 2]
    );
    const weak = (await summary()).weakest;
    assert.equal(weak.skillId, 'algo.recurrence');
    assert.equal(weak.review.id, qs[0].id);
    const sample = (await call('samples'))[0];
    assert.doesNotMatch(JSON.stringify(await call('samples/' + sample.id)), /correct_ans|explanation/);
    await call('samples/' + qs[0].id, null, null, 'GET', 404);
  });
  await t.test(
    'complete paper replay preserves order and MTA, and the full sampler refuses a deficit',
    async () => {
      const spec = Array.from({ length: 65 }, (_, i) => {
        const subject = i < 10 ? 'General Aptitude' : i < 19 ? 'Engineering Mathematics' : 'Algorithms';
        const marks = i < 5 || (i >= 10 && i < 15) || (i >= 19 && i < 39) ? 1 : 2;
        return {
          paper: 'CS',
          year: 2026,
          paperSet: 'SYNTHETIC',
          questionNumber: i + 1,
          section: i < 10 ? 'GA' : 'CS',
          origin: 'PYQ',
          taxonomy: { subject, chapter: 'Test', topic: 'Test' },
          content: { text: 'Fixture ' + (i + 1) },
          question_type: 'NAT',
          marks,
          status: 'PUBLISHED',
          reviewedAt: new Date(),
          correct_ans: i === 0 ? 'MTA' : i,
          awardAll: i === 0,
        };
      });
      const [credited] = await Question.insertMany(spec);
      const listed = await call('practice/questions?year=2026&paperSet=OFFICIAL', u);
      assert.equal(listed.total, 65);
      assert.equal((await call('practice/questions?year=2026&paperSet=OFFICIAL&status=UNSOLVED', u)).total, 64);
      const url = 'practice/questions/' + credited.id;
      assert.equal((await call(url, u)).awardAll, true);
      await call(url + '/check', u, { user_answer: 1, time_taken_seconds: 1 }, 'POST', 404);
      const paper = { mode: 'PAPER', paperId: '2026 / SYNTHETIC' };
      const preview = await call('tests/preview', u, paper);
      assert.equal(preview.marks, 100);
      const start = await call(
        'tests',
        u,
        { ...paper, seed: preview.seed, fingerprint: preview.fingerprint },
        'POST',
        201
      );
      assert.equal(start.durationSeconds, 10800);
      assert.deepEqual(
        start.questions.map((q) => q.questionNumber),
        spec.map((q) => q.questionNumber)
      );
      const result = await call('tests/' + start.id + '/submit', u, { revision: 0 });
      assert.equal(result.score.obtained, 1);
      assert.equal(result.counts.unattempted, 64);
      await call('tests/preview', u, { mode: 'FULL' }, 'POST', 422);
      await Question.create({
        ...spec[0],
        origin: 'AUTHORED',
        paperSet: undefined,
        awardAll: false,
        correct_ans: 1,
      });
      const full = await call('tests/preview', u, { mode: 'FULL' });
      assert.equal(full.count, 65);
      assert.equal(full.marks, 100);
      assert.equal(full.subjects.find((s) => s.name === 'Engineering Mathematics').marks, 13);
      await Question.updateOne({ paperSet: 'SYNTHETIC', questionNumber: 61 }, { status: 'PENDING_REVIEW' });
      await call('tests/preview', u, paper, 'POST', 422);
    }
  );
  await t.test('learner study plan, cases, notebook, timed generation and later repair', async () => {
    const { token, user } = await register('scholar');
    const view = () => call('study', token);
    const desk = await view();
    assert.equal(desk.units.length, 33);
    assert.equal(desk.items.length, 0);
    await call('study/plan', token, { ...desk.plan, minutes: 20, focus: 'DBMS' }, 'PUT');
    assert.equal((await view()).calendar.days[0].tasks[0].subject, 'DBMS');
    const path = 'study/case/graphs';
    const pair = await call(path, token);
    assert.doesNotMatch(JSON.stringify(pair), /solution|answer/);
    const attempt = { ...pair, event: randomUUID(), answers: [-1, -1], confidence: 'Sure' };
    const result = await call(path, token, attempt);
    assert.equal(result.correct, false);
    assert.deepEqual(await call(path, token, attempt), result);
    await call(path, token, { ...attempt, event: randomUUID() }, 'POST', 409);
    const next = await call(path, token);
    assert.notDeepEqual(next.questions, pair.questions);
    assert.equal(next.revision, 1);
    const topic = 'study/topics/topic-dp';
    const update = {
      action: 'queue',
      notes: 'Choose subproblems carefully.',
      reference: 'https://gate.nptel.ac.in/',
      revision: 0,
      event: randomUUID(),
    };
    await call(topic, token, { ...update, reference: 'javascript:alert(1)' }, 'PUT', 400);
    await call(topic, token, update, 'PUT');
    assert.equal((await view()).calendar.days[0].tasks[0].key, 'topic-dp');
    assert.ok(!(await call('study', u)).items.some((i) => i.topic === 'topic-dp'));
    await call(topic, token, { ...update, revision: 1, event: randomUUID(), action: 'good' }, 'PUT');
    assert.equal(Object.values((await call('analytics/summary?timeZone=UTC', token)).activity)[0].reviews, 2);
    const note = { front: 'What is a leaf?', back: 'A node with no children.', category: 'Concept' };
    const { key } = await call('study/cards', token, note, 'POST', 201);
    const card = 'study/cards/' + key;
    await call(card, u, null, 'DELETE', 404);
    const edit = { rating: 'good', revision: 0, event: randomUUID() };
    const review = await call(card + '/review', token, edit);
    assert.ok(review.due > desk.calendar.today);
    assert.deepEqual(await call(card + '/review', token, edit), review);
    await call(card, token, { ...note, revision: 0 }, 'PUT', 409);
    await call(card, token, { ...note, revision: 1, back: 'Zero children' }, 'PUT');
    assert.equal((await view()).items.find((i) => i.key === key).count, 0);
    await call(card, token, null, 'DELETE');
    const local = await call('study/tutor', token, { mode: 'cards', text: note.back });
    assert.equal(local.cards[0].quote, note.back);
    const args = { mode: 'SPRINT', subject: 'COA', count: 5, durationMinutes: 10 };
    const before = await Question.countDocuments();
    const preview = await call('tests/preview', token, args);
    const test = await call(
      'tests',
      token,
      { ...args, seed: preview.seed, fingerprint: preview.fingerprint },
      'POST',
      201
    );
    assert.equal(test.questions.length, 5);
    assert.equal(before, await Question.countDocuments());
    assert.doesNotMatch(JSON.stringify(test), /correct_ans|explanation|workshop":/);
    const url = 'tests/' + test.id;
    await call(url + '/submit', token, { revision: 0 });
    const submitted = await call(url, token);
    assert.ok(submitted.questions.every((q) => q.generatedCase && q.workshop && q.explanation));
    const inbox = await view();
    assert.equal(inbox.issues.length, 5);
    const retry = await call(
      'tests',
      token,
      { mode: 'SKIPPED_RETRY', sourceAttemptId: test.id, count: 5 },
      'POST',
      201
    );
    const answers = submitted.questions.map((q) => ({ questionId: q.id, selected: q.correct_ans }));
    const ack = await call(
      'tests/' + retry.id,
      token,
      { answers, revision: 0, position: 0, editId: 'retry' },
      'PATCH'
    );
    await call('tests/' + retry.id + '/submit', token, { revision: ack.revision });
    assert.equal((await view()).issues.length, 0);
    await call('auth/clear', token, { password: 'integration-test' });
    assert.equal((await view()).items.length, 0);
    assert.equal((await view()).plan.focus, '');
    assert.equal(await Attempt.countDocuments({ userId: user.id }), 0);
  });
  await t.test('single-use recovery and invalidation', async () => {
    const { code } = await call('auth/recovery-code', u, { password: 'integration-test' });
    const body = { email: 'learner@example.org', password: 'replacement', code };
    const fresh = await call('auth/recover', null, body);
    await call('auth/me', u, null, 'GET', 401);
    await call('auth/recover', null, body, 'POST', 400);
    await call('auth/clear', fresh.token, { password: body.password, deleteAccount: true });
    assert.equal(await Outcome.countDocuments({ userId: learner.user.id }), 0);
  });
});
