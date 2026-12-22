// Local text path only. A page count is not a measure of key fidelity.
const fs = require('node:fs');
const { withPdfs } = require('../src/modules/ai/pdf-pages');
const { readKeyTable } = require('../src/modules/ai/pdf.service');
const { verify, version } = require('../web/lib/lab.mjs');
const samples = require('../src/seed/sampleQuestions');
const { round2, gradeAnswer } = require('../src/modules/test/scoring');
const id = (q) => q.section + '-' + q.questionNumber;
function canonical(row) {
  const { questionType: type, marks, answer, awardAll } = row;
  const key = awardAll
    ? 'MTA'
    : type === 'NAT'
      ? typeof answer === 'number'
        ? [answer, answer]
        : [answer?.min, answer?.max]
      : [answer].flat().sort();
  return JSON.stringify([type, marks, key]);
}
function signature(rows) {
  const entries = rows
    .map((row) => [id(row), row.session, canonical(row)])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return require('node:crypto').createHash('sha256').update(JSON.stringify(entries)).digest('hex');
}
function compare(rows, expected) {
  const grouped = Object.groupBy(rows, id);
  if (!expected.length || new Set(expected.map(id)).size !== expected.length)
    throw Error('Reference requires unique expected IDs');
  const missing = [],
    mismatches = [];
  for (const q of expected) {
    const actual = grouped[id(q)];
    if (!actual) missing.push(id(q));
    else if (
      actual.length !== 1 ||
      canonical(q) !== canonical(actual[0]) ||
      (q.session != null && String(q.session) !== actual[0].session)
    )
      mismatches.push(id(q));
    delete grouped[id(q)];
  }
  const exact = expected.length - missing.length - mismatches.length;
  return {
    expected: expected.length,
    exact,
    percent: round2((100 * exact) / expected.length),
    missing,
    mismatches,
    unexpected: Object.keys(grouped),
  };
}
function reviewMetrics(rows) {
  const flagged = rows.filter((r) => r.flagged);
  const serious = rows.filter((r) => r.serious);
  const caught = serious.filter((r) => r.flagged).length;
  const times = rows
    .map((r) => r.reviewSeconds)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const middle = Math.floor(times.length / 2);
  return {
    serious: serious.length,
    caught,
    flags: flagged.length,
    falseAlarms: flagged.length - caught,
    recall: serious.length ? round2(caught / serious.length) : null,
    falseAlarmShare: flagged.length ? round2(1 - caught / flagged.length) : null,
    timed: times.length,
    medianSeconds: times.length ? (times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2 : null,
  };
}
async function inspect(arg) {
  const [set, path, reference] = arg.split('=');
  if (!set || !path) throw Error('Expected CS1=path.pdf[=reference.json]');
  const file = fs.readFileSync(path);
  const start = performance.now();
  return withPdfs(file, file, async (_, key) => {
    const pages = [],
      rows = [];
    for (let i = 1; i <= key.count; i++) {
      const table = readKeyTable(await key.text(i), set);
      pages.push(table?.length ?? null);
      if (table) rows.push(...table);
    }
    const result = {
      set,
      pages,
      localPages: pages.filter(Boolean).length,
      rows: rows.length,
      signature: signature(rows),
      distinctIds: new Set(rows.map(id)).size,
      marks: rows.reduce((n, q) => n + q.marks, 0),
      elapsedMs: Math.round(performance.now() - start),
      modelRequests: 0,
    };
    if (reference) {
      const expected = JSON.parse(fs.readFileSync(reference, 'utf8'));
      result.fidelity = compare(rows, expected);
      if (expected.every((q) => typeof q.flagged === 'boolean' && typeof q.serious === 'boolean'))
        result.review = reviewMetrics(expected);
    }
    return result;
  });
}
async function main() {
  const single = samples.filter((q) => q.question_type === 'MCQ');
  const result = {
    version,
    solver: { checked: 15625, disagreements: verify() },
    samples: {
      total: samples.length,
      worked: samples.filter((q) => q.explanation).length,
      mcqKeys: Object.fromEntries(
        'ABCD'.split('').map((k) => [k, single.filter((q) => q.correct_ans === k).length])
      ),
      allB: round2(single.reduce((s, q) => s + gradeAnswer(q, 'B').marksAwarded, 0)),
    },
    keys: [],
  };
  for (const arg of process.argv.slice(2)) result.keys.push(await inspect(arg));
  console.log(JSON.stringify(result, null, 2));
  if (result.solver.disagreements) process.exitCode = 1;
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { compare, reviewMetrics };
