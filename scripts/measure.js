// Isolated fixture for comparing Progress request patterns on the same data.
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { Outcome } = require('../src/modules/learning/models');
const Question = require('../src/modules/pyq/question.model');
const samples = require('../src/seed/sampleQuestions');
const uri = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017';
const dbName = 'gatego_metrics_' + randomUUID().replaceAll('-', '');
async function main() {
  if (!/^mongodb:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(uri))
    throw Error('TEST_MONGO_URI must use a local host and port');
  process.env.JWT_SECRET = randomUUID();
  await mongoose.connect(uri, { dbName });
  const server = require('../src/app').listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
    const signup = await fetch(base + 'auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'fixture@example.org', name: 'Fixture', password: randomUUID() }),
    });
    const { data } = await signup.json();
    const questions = await Question.insertMany(
      Array.from({ length: 1024 }, (_, i) => ({ ...samples[i % samples.length], seedKey: 'fixture-' + i }))
    );
    const outcomes = await Outcome.insertMany(
      Array.from({ length: 4096 }, (_, i) => ({
        userId: data.user.id,
        questionId: questions[i % questions.length]._id,
        eventId: 'answer-' + i,
        kind: 'PRACTICE',
        correct: i % 3 !== 0,
        seconds: 10,
        at: new Date(1700000000000 + 100000 * i),
      }))
    );
    async function run(paths) {
      const start = performance.now();
      const sizes = await Promise.all(
        paths.map(async (path) => {
          const res = await fetch(base + 'analytics/' + path, {
            headers: { Authorization: 'Bearer ' + data.token },
          });
          if (!res.ok) throw Error('Analytics returned ' + res.status);
          return (await res.arrayBuffer()).byteLength;
        })
      );
      return { ms: performance.now() - start, bytes: sizes.reduce((a, b) => a + b, 0) };
    }
    const modes = [['summary', 'concept-map'], ['summary']];
    const stats = modes.map(() => []);
    for (const paths of modes) await run(paths);
    for (let i = 0; i < 30; i++) for (const j of [i % 2, 1 - (i % 2)]) stats[j].push(await run(modes[j]));
    console.log(
      JSON.stringify(
        {
          questions: questions.length,
          outcomes: outcomes.length,
          results: stats.map((list, i) => {
            const times = list.map((s) => s.ms).sort((a, b) => a - b);
            return {
              paths: modes[i],
              runs: times.length,
              bytes: list[0].bytes,
              p95ms: +times[Math.ceil(0.95 * times.length) - 1].toFixed(1),
            };
          }),
        },
        null,
        2
      )
    );
  } finally {
    server.close();
    server.closeAllConnections();
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
