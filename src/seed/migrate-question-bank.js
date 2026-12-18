require('dotenv').config();
const mongoose = require('mongoose');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const Question = require('../modules/pyq/question.model');
const { directory, figureName, figurePath } = require('../modules/pyq/figure-storage');
const { configureCloudinary, uploadCloudFigure } = require('../modules/pyq/cloudinary-figures');

function localFigures(question) {
  return [
    ...(question.content?.image_urls || []),
    ...(question.content?.image_url || []),
    ...(question.options || []).map((option) => option.image_url),
  ].filter((url) => typeof url === 'string' && url.startsWith('/uploads/figures/'));
}

async function readFigure(url) {
  const match = figurePath.exec(url);
  if (!match) throw new Error('Invalid figure path in question bank');
  const [, hash, format] = match;
  const name = `${hash}.${format}`;
  const buffer = await readFile(path.join(directory, name)).catch(() => { throw new Error(`Cannot read local figure ${name}`); });
  if (figureName(buffer) !== name) throw new Error(`Local figure does not match its saved hash: ${name}`);
  return { hash, format, buffer };
}

function replaceFigures(question, urls) {
  const replace = (url) => urls.get(url) || url;
  const { _id, ...copy } = question;
  if (copy.content) {
    copy.content = { ...copy.content };
    for (const field of ['image_url', 'image_urls']) {
      if (Array.isArray(copy.content[field])) copy.content[field] = copy.content[field].map(replace);
    }
  }
  if (Array.isArray(copy.options)) {
    copy.options = copy.options.map((option) => option.image_url ? { ...option, image_url: replace(option.image_url) } : option);
  }
  return { updateOne: { filter: { _id }, update: { $setOnInsert: copy }, upsert: true } };
}

async function migrate() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--apply')) throw new Error('Usage: npm run bank:migrate [-- --apply]');
  const apply = args[0] === '--apply';
  const { MONGO_URI: sourceUri, TARGET_MONGO_URI: targetUri } = process.env;
  if (!sourceUri) throw new Error('Set MONGO_URI to the source question bank');
  if (apply) {
    if (!targetUri || targetUri === sourceUri) throw new Error('Set TARGET_MONGO_URI to a separate deployment database');
    configureCloudinary();
  }
  const connectionOptions = { serverSelectionTimeoutMS: 8000, autoCreate: false, autoIndex: false };
  const source = mongoose.createConnection(sourceUri, connectionOptions);
  let target;
  try {
    await source.asPromise().catch(() => { throw new Error('Cannot connect to the source MongoDB'); });
    const questions = await source.collection(Question.collection.name).find({}).toArray();
    const localUrls = [...new Set(questions.flatMap(localFigures))];
    const problems = [];
    for (const url of localUrls) {
      try { await readFigure(url); } catch (error) { problems.push(error.message); }
    }
    console.log(`Question bank: ${questions.length} questions and ${localUrls.length} distinct referenced local figures.`);
    for (const problem of problems) console.error(problem);
    if (problems.length) throw new Error('Restore the missing or invalid figures before copying the question bank');
    if (!apply) {
      console.log('Dry run complete. Use --apply to copy the verified bank to the configured target.');
      return;
    }
    if (!questions.length) return;
    target = mongoose.createConnection(targetUri, connectionOptions);
    await target.asPromise().catch(() => { throw new Error('Cannot connect to the target MongoDB'); });
    if (source.host === target.host && source.port === target.port && source.name === target.name) {
      throw new Error('The source and target point to the same database');
    }
    const urls = new Map();
    for (const url of localUrls) {
      const { buffer, hash, format } = await readFigure(url);
      urls.set(url, await uploadCloudFigure(buffer, hash, format));
    }
    const targetQuestions = target.model(Question.modelName, Question.schema);
    await targetQuestions.createIndexes();
    let inserted = 0;
    for (let start = 0; start < questions.length; start += 100) {
      const updates = questions.slice(start, start + 100).map((question) => replaceFigures(question, urls));
      const result = await targetQuestions.collection.bulkWrite(updates);
      inserted += result.upsertedCount;
    }
    console.log(`${inserted} questions copied. ${questions.length - inserted} already exist in the target.`);
  } finally {
    await Promise.allSettled([source.close(), target?.close()]);
  }
}

migrate().catch((error) => {
  console.error(error.name === 'Error' || error.statusCode ? error.message : `Migration stopped (${error.code || error.name})`);
  process.exitCode = 1;
});
