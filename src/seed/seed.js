require('dotenv').config();
const mongoose = require('mongoose');
const Question = require('../modules/pyq/question.model');
const samples = require('./sampleQuestions');

async function seed() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is missing');
  }

  await mongoose.connect(process.env.MONGO_URI);

  for (const question of samples) {
    const doc = new Question(question);
    await doc.validate();
    await Question.updateOne({ seedKey: question.seedKey }, { $set: question }, { upsert: true });
  }

  const published = await Question.countDocuments({ status: 'PUBLISHED' });
  console.log(`Upserted ${samples.length} sample questions. Published questions in the bank: ${published}.`);
  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error(error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
