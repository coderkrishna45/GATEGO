const { Schema, model } = require('mongoose');
const id = Schema.Types.ObjectId;

const event = new Schema({
  userId: { type: id, required: true },
  questionId: id,
  skillId: String,
  kind: String,
  step: Number,
  version: String,
  exercise: String,
  eventId: String,
  answer: Schema.Types.Mixed,
  correct: Boolean,
  assisted: Boolean,
  seconds: Number,
  confidence: String,
  method: String,
  reason: String,
  delayed: Boolean,
  at: { type: Date, default: Date.now },
});
event.index({ userId: 1, eventId: 1 }, { unique: true });
event.index({ userId: 1, kind: 1, questionId: 1, at: 1 });
const report = new Schema(
  { userId: id, questionId: id, text: String, resolved: Date, resolution: String },
  { timestamps: true }
);
const bookmark = new Schema({ userId: id, questionId: id });
bookmark.index({ userId: 1, questionId: 1 }, { unique: true });
module.exports = {
  Outcome: model('Outcome', event),
  Report: model('QuestionReport', report),
  Bookmark: model('Bookmark', bookmark),
};
