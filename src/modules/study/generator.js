const { createHash } = require('node:crypto');
const { units, byId, version, exercise } = require('./course');
const { fail } = require('../../utils/http');

const hash = (key) => createHash('sha256').update(key).digest();
const number = (key) => hash(key).readUInt32BE(0);
function pair(user, key, count) {
  const seed = ((number(String(user) + ':' + key) % 9216) + count * 1543) % 9216;
  return [exercise(key, seed), exercise(key, seed, true)];
}
function sprint({ subject, seed, count }) {
  const pool = units.filter((u) => !subject || u.subject === subject);
  if (!pool.length) throw fail(400, 'Choose a supported workshop subject');
  if (count > 25) throw fail(400, 'Choose up to 25 generated questions');
  const rank = (unit) => number(seed + ':' + unit.id);
  pool.sort((a, b) => rank(a) - rank(b));
  const seen = new Set();
  const picked = Array.from({ length: count }, (_, i) => {
    const unit = pool[i % pool.length];
    let n = number(seed + ':' + i) % 9216;
    let sample = exercise(unit.id, n);
    while (seen.has(sample.question)) sample = exercise(unit.id, ++n);
    seen.add(sample.question);
    return {
      _id: hash(version + ':' + sample.question)
        .toString('hex')
        .slice(0, 24),
      marks: 1,
      question_type: 'NAT',
      correct_ans: sample.answer,
      options: [],
      negative_marking: 0,
      content: { text: sample.question },
      taxonomy: { subject: unit.subject, chapter: 'Workshops', topic: unit.title },
      skillId: 'study.' + unit.id,
      origin: 'GENERATED',
      explanation: sample.solution,
      commonError: unit.trap,
      source: 'GATEGO · ' + version,
    };
  });
  return { picked, available: picked.length };
}
function matchUnit(q) {
  const key = q.skillId?.split('.').at(-1);
  if (byId.get(key)?.subject === q.taxonomy?.subject) return key;
  const tokens = (q.taxonomy?.topic + ' ' + q.taxonomy?.subtopic)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (t) => t.length > 2 && !['and', 'the', 'with', 'for', 'management', 'data', 'memory'].includes(t)
    );
  const ranked = units
    .filter((u) => u.subject === q.taxonomy?.subject)
    .map((u) => {
      const terms = new Set((u.title + ' ' + u.terms).toLowerCase().split(/[^a-z0-9]+/));
      return { id: u.id, score: tokens.filter((t) => terms.has(t)).length };
    })
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.score ? ranked[0].id : undefined;
}
module.exports = { pair, sprint, matchUnit };
