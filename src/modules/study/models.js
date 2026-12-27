const { Schema, model } = require('mongoose');
const userId = { type: Schema.Types.ObjectId, required: true };
const plan = new Schema({
  userId: { ...userId, unique: true },
  target: String,
  minutes: Number,
  days: [Number],
  focus: String,
  zone: String,
});
const item = new Schema(
  {
    userId,
    topic: String,
    notes: String,
    reference: String,
    checks: [Date],
    key: String,
    unit: String,
    front: String,
    back: String,
    source: String,
    category: String,
    streak: { type: Number, default: 0 },
    misses: { type: Number, default: 0 },
    count: { type: Number, default: 0 },
    due: String,
    lastDay: String,
    lastEvent: String,
    lastGrade: String,
    lastResult: Schema.Types.Mixed,
    trials: [
      {
        _id: false,
        day: String,
        gap: Number,
        streak: Number,
        misses: Number,
        correct: Boolean,
        confidence: String,
        risk: Number,
        baseline: Number,
      },
    ],
  },
  { timestamps: true, optimisticConcurrency: true }
);
item.index({ userId: 1, key: 1 }, { unique: true });
module.exports = { Plan: model('StudyPlan', plan), Item: model('StudyItem', item) };
