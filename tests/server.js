// Self-contained local demo and browser fixture. Only --demo --ai may opt in to Groq.
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const fs = require('node:fs');
const demo = process.argv.includes('--demo');
const uri = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017';
if (!/^mongodb:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(uri))
  throw Error('Use a local TEST_MONGO_URI with a port and no database name');
if (!fs.existsSync('web/dist/index.html')) throw Error('Build the site with npm run build first');
Object.assign(process.env, {
  NODE_ENV: 'production',
  FIGURE_STORAGE: 'local',
  JWT_SECRET: randomUUID(),
  GROQ_API_KEY:
    demo && process.argv.includes('--ai')
      ? process.env.GROQ_API_KEY ||
        (fs.existsSync('.env') && require('dotenv').parse(fs.readFileSync('.env')).GROQ_API_KEY) ||
        ''
      : '',
});
const dbName = 'gatego_rehearsal_' + randomUUID().replaceAll('-', '');
const password = demo ? randomUUID() : 'local-browser-test';
const app = require('../src/app');
const samples = require('../src/seed/sampleQuestions');
const { saveRows } = require('../src/modules/pyq/admin.routes');
let server;
async function close() {
  server?.close();
  server?.closeAllConnections();
  if (mongoose.connection.name === dbName && mongoose.connection.readyState === 1)
    await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
async function start() {
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  await require('../src/modules/pyq/question.model').insertMany(samples);
  await require('../src/modules/auth/user.model').create({
    name: 'Reviewer',
    role: 'ADMIN',
    email: 'review@example.org',
    password: await bcrypt.hash(password, 10),
  });
  const q = samples[0];
  await saveRows(
    [
      {
        questionNumber: 11,
        section: 'CS',
        text: '[Simulated import] ' + q.content.text,
        questionType: q.question_type,
        marks: q.marks,
        options: q.options,
        taxonomy: q.taxonomy,
        key: { answer: q.correct_ans, raw: 'CS | 11 | MCQ | 2 | B' },
        image_urls: [],
        figureReview: [],
      },
    ],
    { year: 2026, paper: 'CS', paperSet: 'DEMO' },
    false
  );
  server = app.listen(29814, '127.0.0.1', () => {
    if (demo)
      console.log(
        'Temporary demo at http://127.0.0.1:29814\nSimulated import · Local reviewer review@example.org · password ' +
          password +
          '\nStop with Ctrl-C to remove ' +
          dbName
      );
  });
  let closing = false;
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'])
    process.on(signal, () => {
      if (closing) return;
      closing = true;
      close().then(() => process.exit(0));
    });
}
start().catch(async (e) => {
  console.error(e.message);
  await close();
  process.exitCode = 1;
});
