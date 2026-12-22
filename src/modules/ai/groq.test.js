const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyQuestion } = require('./classifier.service');
const { extractPaper, transcribe, parseKey, readKeyTable } = require('./pdf.service');

function mockGroq(t, ...replies) {
  const original = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'test-key';
  t.after(() => {
    if (original == null) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = original;
  });
  const calls = [];
  t.mock.method(global, 'fetch', async (url, init) => {
    calls.push({ url, auth: init.headers.Authorization, ...JSON.parse(init.body) });
    const reply = replies.shift();
    if (reply instanceof Response) return reply;
    return Response.json({
      choices: [{ message: { content: JSON.stringify(reply) }, finish_reason: 'stop' }],
      usage: { total_tokens: 1 },
    });
  });
  return calls;
}

const taxonomy = {
  subject: 'Algorithms',
  chapter: 'Sorting',
  topic: 'Merge sort',
  subtopic: '',
  difficulty: 'Easy',
};
const classification = { ...taxonomy, suggested_skill: 'UNMAPPED', question_type: 'MCQ', suggested_marks: 1 };
const pdf = { count: 1, text: async () => '', render: async (page) => Buffer.from('page' + page) };
const key = { rows: ['GA|1|MCQ|1|B', 'CS|2|NAT|2|-2.5 to -1'], moreOnPage: false };
const ga = {
  section: 'GA',
  questionNumber: 1,
  text: 'Pick one.',
  options: [
    { key: 'A', text: 'a' },
    { key: 'B', text: 'b' },
  ],
  marks: 1,
  questionType: 'MCQ',
  taxonomy,
  figures: [],
};
const cs = {
  section: 'CS',
  questionNumber: 2,
  text: 'How many?',
  options: [],
  marks: 2,
  questionType: 'NAT',
  taxonomy,
  figures: [],
};
const questions = (...rows) => ({ rows, lastRowContinues: false, moreOnPage: false });

test('classification sends options and a strict schema to Groq GPT-OSS', async (t) => {
  const calls = mockGroq(t, classification);
  assert.deepEqual(await classifyQuestion('Pick one.', ga.options), classification);
  const [call] = calls;
  assert.equal(call.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(call.auth, 'Bearer test-key');
  assert.equal(call.model, 'openai/gpt-oss-120b');
  assert.equal(call.response_format.json_schema.strict, true);
  assert.match(call.messages[0].content, /A\. a\nB\. b/);
});

test('missing configuration fails before network or Poppler access', async (t) => {
  const calls = mockGroq(t);
  delete process.env.GROQ_API_KEY;
  await assert.rejects(classifyQuestion('test'), { statusCode: 503 });
  await assert.rejects(extractPaper(null, null, {}), { statusCode: 503 });
  assert.equal(calls.length, 0);
});

test('invalid model output is rejected and daily limits do not retry or expose provider details', async (t) => {
  t.mock.method(console, 'error', () => {});
  const calls = mockGroq(
    t,
    { ...classification, subject: 'Other' },
    new Response('sensitive provider details', {
      status: 429,
      headers: { 'retry-after': '10', 'x-ratelimit-remaining-requests': '0' },
    })
  );
  await assert.rejects(classifyQuestion('test'), { statusCode: 502 });
  await assert.rejects(
    transcribe(pdf, pdf, {}),
    (error) => error.statusCode === 429 && !error.message.includes('sensitive')
  );
  assert.equal(calls.length, 2);
});

test('compact keys preserve MSQ, zero and ranges and flag ambiguous answers', () => {
  assert.deepEqual(parseKey('CS|1|MSQ|2|A,C').answer, ['A', 'C']);
  assert.equal(parseKey('CS|2|NAT|1|0').answer, 0);
  assert.deepEqual(parseKey(key.rows[1]).answer, { min: -2.5, max: -1 });
  const cancelled = parseKey('GA|3|?|?|MTA');
  assert.equal(cancelled.answer, null);
  assert.match(cancelled.note, /MTA/);
  assert.throws(() => parseKey('invalid'), { statusCode: 422 });
});

test('vision sends a single rendered page per request, resumes dense pages and reports usage', async (t) => {
  const calls = mockGroq(
    t,
    key,
    { ...questions(ga), moreOnPage: true },
    questions({ ...cs, figures: [{ target: 'stem', page: 1, bbox_2d: null }] })
  );
  const { rows, usage } = await transcribe(pdf, pdf, { year: 2025, paperSet: 'CS1' });
  assert.deepEqual(usage, { requests: 3, tokens: 3 });
  assert.deepEqual(rows[0].key.answer, ['B']);
  assert.deepEqual(rows[1].key.answer, { min: -2.5, max: -1 });
  assert.match(rows[1].figureReview[0], /missing question figure/);
  for (const call of calls) {
    assert.equal(call.model, 'qwen/qwen3.8-27b');
    assert.equal(call.reasoning_effort, 'none');
    assert.equal(call.max_completion_tokens, 1000);
    assert.equal(call.messages[0].content[1].image_url.url, 'data:image/jpeg;base64,cGFnZTE=');
  }
  assert.match(calls[2].messages[0].content[0].text, /AFTER GA:1/);
});

test('a question split across pages is matched once', async (t) => {
  const calls = mockGroq(
    t,
    key,
    { ...questions(ga, cs), lastRowContinues: true },
    questions({ ...cs, text: 'How many nodes?' })
  );
  const { rows } = await transcribe({ ...pdf, count: 2 }, pdf, {});
  assert.equal(rows.length, 2);
  assert.equal(rows[1].text, 'How many nodes?');
  assert.match(calls[2].messages[0].content[0].text, /How many\?/);
});

test('rejects missing, duplicate or mismatched question IDs before importing', async (t) => {
  mockGroq(t, { ...key, rows: [...key.rows, key.rows[0]] }, key, questions(ga), key, questions(ga, ga));
  await assert.rejects(transcribe(pdf, pdf, {}), /Duplicate answer key/);
  await assert.rejects(transcribe(pdf, pdf, {}), /Missing or incomplete question rows CS:2/);
  await assert.rejects(transcribe(pdf, pdf, {}), /duplicate question GA:1/);
});

test('recognized key tables skip Groq and unclear layouts fall back to vision', async (t) => {
  const table =
    'GATE 2025 CS1\nQ. No. Section Question Type Marks Key / Range\n1   GA MCQ 1 B\n2 CS NAT 2 -2.5 to -1';
  assert.equal(readKeyTable(table, 'CS2'), null);
  assert.equal(readKeyTable(table + '\n3 CS', 'CS1'), null);
  const calls = mockGroq(t, questions(ga, cs));
  const { rows, usage } = await transcribe(pdf, { ...pdf, text: async () => table }, { paperSet: 'CS1' });
  assert.equal(calls.length, 1);
  assert.equal(usage.requests, 1);
  assert.deepEqual(rows[1].key.answer, { min: -2.5, max: -1 });
});

test('recover a full cached paper after interruption without re-requesting completed batches', async (t) => {
  const calls = mockGroq(t);
  const entries = Array.from({ length: 65 }, (_, i) => ({
    ...cs,
    questionNumber: i + 1,
    section: i < 10 ? 'GA' : 'CS',
    marks: i < 5 || (i >= 10 && i < 35) ? 1 : 2,
  }));
  const key = {
    count: 1,
    text: async () =>
      [
        'Q. No. Section Question Type Marks Key / Range',
        ...entries.map((q) => [q.questionNumber, q.section, 'NAT', q.marks, 1].join(' ')),
      ].join('\n'),
  };
  const job = {
    cache: entries.map((q, i) => ({
      id: JSON.stringify(['questions', i + 1, '']),
      data: questions(q),
      tokens: 4,
    })),
    save: () => assert.fail('cached page was reprocessed'),
  };
  const { rows, usage } = await transcribe({ ...pdf, count: 65 }, key, { year: 2026, paperSet: 'CS1' }, job);
  assert.equal(calls.length, 0);
  assert.equal(rows.length, 65);
  assert.equal(usage.tokens, 260);
  await assert.rejects(
    transcribe(
      pdf,
      { ...key, text: async () => (await key.text()).split('\n').slice(0, -1).join('\n') },
      { year: 2026, paperSet: 'CS1' },
      job
    ),
    /complete CS key/
  );
});
