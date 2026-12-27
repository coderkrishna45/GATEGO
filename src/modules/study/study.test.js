const test = require('node:test');
const assert = require('node:assert/strict');
const { units, exercise, byId } = require('./course');
const { sprint, pair } = require('./generator');
const { grade, schedule, train, dateKey } = require('./schedule');
const { tutor, retrieve } = require('./tutor');
const { topics, syllabus } = require('./syllabus');

test('workshop domain yields distinct paired prompts and valid whole-number keys', () => {
  assert.equal(units.length, 33);
  assert.equal(byId.size, units.length);
  assert.equal(syllabus.size, topics.length);
  assert.deepEqual(new Set(topics.flatMap((t) => t.units)), new Set(byId.keys()));
  for (const u of units) {
    assert.ok(u.requires.every((r) => byId.has(r)));
    for (let seed = 0; seed < 96 * 96; seed++) {
      const a = exercise(u.id, seed),
        b = exercise(u.id, seed, true);
      assert.notEqual(a.question, b.question);
      if (['search', 'fcfs'].includes(u.id)) assert.notEqual(a.answer, b.answer);
      for (const sample of [a, b]) {
        assert.ok(
          Number.isSafeInteger(sample.answer) &&
            sample.solution &&
            !/undefined|NaN|Infinity/.test(sample.question + sample.solution),
          u.id
        );
      }
    }
  }
  assert.equal(exercise('graphs', 0).answer, 44);
  assert.equal(exercise('signed', 0).answer, -128);
  assert.equal(exercise('fcfs', 0).answer, 15);
  assert.equal(exercise('fcfs', 95).answer, 0);
  assert.equal(exercise('cache', 0).answer, 2);
  assert.equal(exercise('conditional', 0).answer, 1);
  assert.equal(exercise('percent', 0).answer, 9999);
  assert.equal(exercise('average', 0).answer, 27);
  for (const subject of new Set(units.map((u) => u.subject))) {
    const args = { subject, count: 25, seed: 'preview' };
    const { picked } = sprint(args);
    assert.deepEqual(sprint(args).picked, picked);
    assert.equal(new Set(picked.map((q) => q._id)).size, 25);
    assert.ok(picked.every((q) => q.taxonomy.subject === subject));
  }
  assert.notDeepEqual(pair('u', 'graphs', 0), pair('u', 'graphs', 1));
});
test('delayed trials exclude same-day practice, isolate notebook and learn from variation', () => {
  const i = { key: 'fcfs', count: 0, streak: 0, misses: 0, trials: [] };
  grade(i, '2026-11-01', 'good', 'a');
  grade(i, '2026-11-01', 'good', 'b');
  assert.equal(i.streak, 1);
  assert.equal(i.trials.length, 0);
  for (let n = 2; n <= 9; n++) grade(i, '2026-11-0' + n, n % 2 ? 'again' : 'good', 'r' + n);
  assert.equal(i.due, '2026-11-10');
  assert.equal(train([{ ...i, front: 'manual' }]).trained, false);
  assert.equal(train([{ ...i, trials: i.trials.map((t) => ({ ...t, correct: true })) }]).trained, false);
  const model = train([i]);
  assert.equal(model.trained, true);
  assert.ok(model.risk(i, '2026-11-10') <= model.risk(i, '2026-11-20'));
});
test('weekly schedule respects local dates, days off, priorities and time limits', () => {
  const day = dateKey(new Date('2026-11-01T19:00:00Z'), 'Asia/Kolkata');
  assert.equal(day, '2026-11-02');
  const p = { minutes: 12, days: [1, 3, 5], target: '2026-11-05' };
  const c = schedule(p, [{ key: 'card-1', front: 'queue', due: day }], [{ unit: 'fcfs', kind: 'Test' }], day);
  assert.deepEqual(
    c.days.map((d) => d.minutes),
    [12, 0, 10, 0, 0, 0, 0]
  );
  assert.deepEqual(
    c.days[0].tasks.map((t) => t.key),
    ['fcfs', 'card-1']
  );
  const all = units.map((u) => ({ key: u.id, due: '2026-11-04', lastDay: '2026-11-01', trials: [] }));
  const revisit = schedule(p, all, [], day);
  assert.equal(revisit.days[0].minutes, 0);
  assert.equal(revisit.days[2].minutes, 10);
});
test('local retrieval stays local and remote citations must exist in the supplied lesson', async (t) => {
  assert.equal(retrieve('FCFS scheduling')[0].id, 'fcfs');
  const key = process.env.GROQ_API_KEY;
  t.after(() => {
    if (key === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = key;
  });
  process.env.GROQ_API_KEY = 'stub';
  let quote = byId.get('fcfs').rule;
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /^https:\/\/api\.groq\.com\//);
    const body = JSON.parse(options.body);
    assert.equal(body.response_format.json_schema.name, 'study_tutor');
    assert.match(body.messages[0].content, /oral examiner/);
    assert.ok(!options.body.includes('private-id'));
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              answer: 'Check waiting time.',
              followUp: 'Why?',
              quote,
              source: 1,
              cards: [{ prompt: 'What counts as waiting?', quote, source: 1 }],
            }),
          },
        },
      ],
    });
  });
  const body = { mode: 'explain', text: 'P2 always waits until P1 finishes', unit: 'fcfs' };
  assert.equal((await tutor('private-id', body)).engine, 'local');
  assert.equal(mock.mock.callCount(), 0);
  const response = await tutor('private-id', { ...body, remote: true });
  assert.equal(response.engine, 'groq');
  assert.equal(response.cards[0].quote, quote);
  quote = 'A fabricated quotation';
  await assert.rejects(tutor('private-id', { ...body, remote: true }), /substantiate/);
});

test('assisted answers stay out of recall training and forecasts are evaluated against future outcomes', () => {
  const i = { key: 'heap', lastDay: '2026-11-01', count: 1, streak: 0, misses: 0, trials: [] };
  grade(i, '2026-11-02', 'hard', '1', { assisted: true });
  assert.equal(i.trials.length, 0);
  grade(i, '2026-11-03', 'again', '2', { confidence: 'Sure', forecast: { risk: 70, baseline: 50 } });
  const model = train([i]);
  assert.equal(model.overconfident, 1);
  assert.deepEqual(model.evaluation, { count: 1, personal: 0.09, baseline: 0.25 });
});
