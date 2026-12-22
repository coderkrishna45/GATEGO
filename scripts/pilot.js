// Supervised, single-machine pilot. No connection to app accounts or analytics.
const fs = require('node:fs');
const { randomInt, randomBytes } = require('node:crypto');
const { createInterface } = require('node:readline/promises');
const { heldOut, initial, predictions, schedule, selectCase, version } = require('../web/lib/lab.mjs');
const directory = '.gatego-private/pilot';
const day = 86400000;
const pretest = [
  initial,
  [
    [0, 4],
    [1, 2],
    [5, 3],
  ],
  [
    [2, 3],
    [2, 4],
    [12, 2],
  ],
];
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const percent = (xs) => (xs.length ? +(avg(xs) * 100).toFixed(2) : null);
const score = (answers) => avg(answers.map((q) => Number(q.correct)));
function report(rows) {
  const groups = {},
    values = {};
  for (const arm of ['guided', 'retry']) {
    const members = rows.filter((r) => r.arm === arm);
    const done = members.filter((r) => r.followup?.length === heldOut.length);
    values[arm] = done.map((r) => score(r.followup));
    groups[arm] = {
      enrolled: members.length,
      completed: done.length,
      missing: members.length - done.length,
      pretestPercent: percent(members.map((r) => score(r.pretest))),
      delayedPercent: percent(values[arm]),
      meanPracticeSeconds: avg(members.map((r) => r.seconds).filter(Number.isFinite)),
    };
  }
  const { guided, retry } = values;
  if (!guided.length || !retry.length) return { groups, differencePoints: null, interval: null };
  const diff = (a, b) => +((avg(a) - avg(b)) * 100).toFixed(2);
  const differencePoints = diff(guided, retry);
  if (Math.min(guided.length, retry.length) < 2) return { groups, differencePoints, interval: null };
  // Fixed seed for reproducible percentile intervals. Sample complete learners.
  let state = 7291;
  function sample(list) {
    return list.map(() => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return list[Math.floor((state / 2 ** 32) * list.length)];
    });
  }
  const estimates = Array.from({ length: 5000 }, () => diff(sample(guided), sample(retry))).sort(
    (a, b) => a - b
  );
  return { groups, differencePoints, interval: [estimates[125], estimates[4874]] };
}
async function main() {
  const [command, code] = process.argv.slice(2);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = (id) => directory + '/' + id + '.json';
  const save = (row) => {
    fs.writeFileSync(file(row.id) + '.tmp', JSON.stringify(row), { mode: 0o600 });
    fs.renameSync(file(row.id) + '.tmp', file(row.id));
  };
  const rows = fs
    .readdirSync(directory)
    .filter((n) => /^[a-f0-9]{12}\.json$/.test(n))
    .map((n) => JSON.parse(fs.readFileSync(directory + '/' + n, 'utf8')));
  if (command === 'report') return console.log(JSON.stringify(report(rows), null, 2));
  const existing = rows.find((r) => r.id === code);
  if (command === 'withdraw' && existing) {
    fs.unlinkSync(file(existing.id));
    return console.log('Record removed.');
  }
  if (command !== 'start' && !(command === 'follow' && existing))
    throw Error('Use start, follow CODE, report or withdraw CODE.');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log(
      'FCFS · One CPU, no switch cost. Break ties by process number. Round to two decimals. Enter an empty answer to skip.'
    );
    async function ask(input, deadline) {
      console.table(input.map(([arrival, burst], i) => ({ process: i + 1, arrival, burst })));
      const ms = deadline - Date.now();
      if (ms <= 0) return { input, answer: null, correct: false };
      let raw;
      try {
        raw = await rl.question('Mean wait in ms? ', { signal: AbortSignal.timeout(ms) });
      } catch (e) {
        if (e.name !== 'AbortError') throw e;
      }
      const answer = raw?.trim() && Number.isFinite(Number(raw)) ? Number(raw) : null;
      return { input, answer, correct: answer === predictions(input).wait };
    }
    async function assess(inputs) {
      const answers = [];
      for (const input of inputs) answers.push(await ask(input, Date.now() + 120000));
      return answers;
    }
    if (existing) {
      if (
        existing.version !== version ||
        !existing.finishedAt ||
        Date.now() < existing.finishedAt + 7 * day ||
        existing.followup ||
        existing.startedFollowup
      )
        throw Error('Requires completed practice, seven elapsed days and no prior follow-up exposure.');
      existing.startedFollowup = Date.now();
      save(existing);
      existing.followup = await assess(heldOut);
      save(existing);
      return console.log('Follow-up recorded. Thank you.');
    }
    console.log(
      'Optional local study. Random practice assignment. Stores familiarity, answers, timing and group under a random code. No name or email. Keep your code for follow-up and withdrawal.'
    );
    if (
      (
        await rl.question('After reading the study information, type YES to participate or Enter to leave. ')
      ).trim() !== 'YES'
    )
      return;
    const familiar = (await rl.question('Have you studied FCFS before? [y/n] ')).toLowerCase() === 'y';
    const before = await assess(pretest);
    const band = score(before) > 0.5 ? 'high' : 'low';
    const same = rows.filter((r) => r.band === band);
    const balance = same.reduce((sum, r) => sum + (r.arm === 'guided' ? 1 : -1), 0);
    const arm = (balance ? balance < 0 : randomInt(2)) ? 'guided' : 'retry';
    const row = {
      id: randomBytes(6).toString('hex'),
      arm,
      version,
      familiar,
      band,
      pretest: before,
      practice: [],
      startedAt: Date.now(),
    };
    save(row);
    console.log('Keep your code', row.id, '· Practice for up to four minutes.');
    const deadline = row.startedAt + 240000;
    const missed = before.filter((q) => !q.correct);
    const used = [];
    for (let i = 0; i < 3 && Date.now() < deadline; i++) {
      const input =
        arm === 'guided'
          ? selectCase(initial, before[0].answer, used).input
          : (missed.length ? missed : before)[i % (missed.length || before.length)].input;
      used.push(JSON.stringify(input));
      const item = await ask(input, deadline);
      row.practice.push(item);
      console.table(schedule(input).map(({ id, start, arrival, wait }) => ({ id, start, arrival, wait })));
      console.log('Waiting time = start minus arrival. Mean', predictions(input).wait);
      save(row);
    }
    row.finishedAt = Date.now();
    row.seconds = Math.round((row.finishedAt - row.startedAt) / 1000);
    save(row);
    console.log('Return in seven days with code', row.id);
  } finally {
    rl.close();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { report };
