const { Schema, model } = require('mongoose');

const historyEntry = new Schema({
  attempted_at: Date,
  user_answer: Schema.Types.Mixed,
  is_correct: Boolean,
  marks_awarded: Number,
  time_taken_seconds: Number,
}, { _id: false });

const progressSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
  times_seen: { type: Number, default: 0 },
  times_correct: { type: Number, default: 0 },
  times_wrong: { type: Number, default: 0 },
  time_taken_seconds: { type: Number, default: 0 },
  last_seen: Date,
  last_correct: Date,
  last_wrong: Date,
  last_is_correct: Boolean,
  history: { type: [historyEntry], default: undefined },
});

progressSchema.index({ userId: 1, questionId: 1 }, { unique: true });

module.exports = model('UserQuestionProgress', progressSchema);
