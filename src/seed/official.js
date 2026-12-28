const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const Question = require('../modules/pyq/question.model');
const { prepareQuestion, correctAnswerSchema } = require('../modules/pyq/answers');
const { paperIssues } = require('../modules/test/blueprint');
const { skills, version } = require('../modules/taxonomy/skills');
const papers = require('./gate-cs/papers.json');

const reviewNote =
  'Matched the original question image, section, type, marks and official key. Extracted text is for search.';

function readBank() {
  const seen = new Set();
  const reviewedAt = new Date();
  return papers.flatMap(({ year, paperSet, paperUrl, keyUrl, archiveEntry, paperSHA256 }) => {
    const file = path.join(__dirname, 'gate-cs', year + '-' + paperSet + '.jsonl');
    const rows = readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((line) => {
        const {
          number,
          type,
          marks,
          key,
          keyRow,
          subject,
          chapter,
          topic,
          difficulty,
          text,
          image,
          choices,
          page,
        } = JSON.parse(line);
        const section = number <= 10 ? 'GA' : 'CS';
        const sourceKey = ['GATE', 'CS', year, paperSet, section, number].join(':');
        assert.equal(subject === 'General Aptitude', section === 'GA', sourceKey);
        assert.equal(choices.length, type === 'NAT' ? 0 : 4, sourceKey);
        assert.equal(marks, number <= 5 || (number >= 11 && number <= 35) ? 1 : 2, sourceKey);
        assert.match(
          image,
          /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/v\d+\/gatego\/figures\/[a-f0-9]{64}\.webp$/
        );
        assert(!seen.has(image), 'Duplicate image at ' + sourceKey);
        seen.add(image);
        const skill = skills.find((s) => s.subject === subject && s.name === topic);
        const question = prepareQuestion({
          year,
          paperSet,
          section,
          marks,
          paper: 'CS',
          questionNumber: number,
          content: { text, paperImage: true, image_urls: [image] },
          options: choices.map((text, i) => ({ key: 'ABCD'[i], text })),
          taxonomy: { subject, chapter, topic, difficulty },
          skillId: skill?.id,
          question_type: type,
          correct_ans: correctAnswerSchema.parse(key),
          awardAll: key === 'MTA',
          status: 'PUBLISHED',
          origin: 'PYQ',
          source: [
            'GATE ' + year + ' ' + paperSet,
            archiveEntry,
            'Page ' + page,
            paperUrl,
            keyUrl !== paperUrl && 'Key ' + keyUrl,
          ]
            .filter(Boolean)
            .join(' · '),
          figureAlt: 'Original GATE ' + year + ' ' + paperSet + ' question, page ' + page + '. ' + topic,
        });
        return {
          ...question,
          sourceKey,
          sourcePage: page,
          keyRow,
          sourceFingerprint: paperSHA256,
          reviewedAt,
          reviewNote,
          reviewFlags: [],
          ...(skill && { skillVersion: version }),
        };
      });
    assert.deepEqual(paperIssues(rows), [], file);
    return rows;
  });
}

// Never overwrite a reviewed paper, an admin edit or a concurrent change.
async function install(questions, apply) {
  const bank = await Promise.all(
    questions.map(async (row) => {
      const doc = new Question(row);
      await doc.validate();
      return doc.toObject();
    })
  );
  const existing = await Question.find({ sourceKey: { $in: bank.map((q) => q.sourceKey) } }).lean();
  const bySource = new Map(existing.map((q) => [q.sourceKey, q]));
  const changes = [];
  let added = 0;
  for (const row of bank) {
    const current = bySource.get(row.sourceKey);
    if (!current) {
      changes.push({ insertOne: { document: row } });
      added++;
    } else if (!current.reviewedAt && !current.edits?.length && current.origin === 'PYQ') {
      const { _id, createdAt, edits, ...values } = row;
      changes.push({
        updateOne: {
          filter: { _id: current._id, updatedAt: current.updatedAt ?? null, reviewedAt: null },
          update: {
            $set: values,
            $push: { edits: { at: row.reviewedAt, note: reviewNote, previous: current } },
          },
        },
      });
    }
  }
  console.log({
    total: bank.length,
    newQuestions: added,
    unreviewed: changes.length - added,
    preserved: bank.length - changes.length,
  });
  if (!apply) return;
  if (changes.length) {
    const result = await Question.bulkWrite(changes);
    assert.equal(result.insertedCount + result.matchedCount, changes.length, 'Concurrent edits detected');
  }
  const expectedKeys = new Map(questions.map((q) => [q.sourceKey, q]));
  for (const { year, paperSet } of papers) {
    const rows = await Question.find({
      year,
      paperSet,
      paper: 'CS',
      status: 'PUBLISHED',
      origin: 'PYQ',
    }).lean();
    assert.deepEqual(paperIssues(rows), [], year + ' ' + paperSet);
    for (const row of rows) {
      const expected = expectedKeys.get(row.sourceKey);
      assert(expected, 'Unexpected question ' + row.sourceKey);
      for (const field of ['correct_ans', 'marks', 'question_type', 'awardAll']) {
        assert.deepEqual(row[field], expected[field], row.sourceKey + ' ' + field);
      }
    }
  }
  console.log('Verified ' + papers.length + ' complete papers and ' + bank.length + ' official keys.');
}

if (require.main === module) {
  require('dotenv').config();
  const flags = process.argv.slice(2);
  assert(
    flags.every((flag) => ['--apply', '--target'].includes(flag)),
    'Use [--target] [--apply]'
  );
  const env = flags.includes('--target') ? 'TARGET_MONGO_URI' : 'MONGO_URI';
  const bank = readBank();
  console.log(env, flags.includes('--apply') ? 'apply' : 'dry run');
  mongoose
    .connect(process.env[env], { family: 4, autoIndex: false, autoCreate: false })
    .then(() => install(bank, flags.includes('--apply')))
    .catch((error) => {
      console.error(
        error.name,
        error.code || '',
        error instanceof assert.AssertionError ? error.message : 'Bank import failed'
      );
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { readBank, install };
