const mongoose = require('mongoose');

const QuestionSnapshotSchema = new mongoose.Schema({
  questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
  order: Number,
  content: {
    text: String,
    paperImage: Boolean,
    image_url: [String],
    image_urls: { type: [String], default: undefined },
  },
  options: [{
    key: String,
    text: String,
    image_url: String,
  }],
  question_type: String,
  marks: Number,
  negative_marking: Number,
  year: Number,
  paper: String,
  paperSet: String,
  section: String,
  questionNumber: Number,
  correct_ans: mongoose.Schema.Types.Mixed,
  taxonomy: {
    subject: String,
    chapter: String,
    topic: String,
    subtopic: String,
    difficulty: String,
  },
  origin: String,
  skillId: String, explanation: String, commonError: String, figureAlt: String, source: String,
  version: Date, awardAll: Boolean,
}, { _id: false });

const AnswerSchema = new mongoose.Schema({
  questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  selected: mongoose.Schema.Types.Mixed,
  markedForReview: { type: Boolean, default: false },
  visited: Boolean, awardAll: Boolean,
  attempted: Boolean,
  isCorrect: Boolean,
  marksAwarded: Number,
  timeTakenSeconds: Number,
}, { _id: false });

const AttemptSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  mode: { type: String, enum: ['FRESH', 'WEAK', 'INCORRECT_RETRY', 'CUSTOM', 'SPRINT', 'PAPER', 'FULL', 'SKIPPED_RETRY'], default: 'FRESH' },
  filters: {
    subject: { type: String, default: '' },
    subjects: { type: [String], default: [] },
    chapter: { type: String, default: '' },
    topic: { type: String, default: '' },
    balance:String,
    count: Number,
    durationMinutes: Number,
    yearFrom: Number,
    yearTo: Number,
    difficulty: String,
    questionTypes: [String],
  },
  requested: Number,
  durationSeconds: Number,
  questions: [QuestionSnapshotSchema],
  answers: [AnswerSchema],
  status: {
    type: String,
    enum: ['IN_PROGRESS', 'SUBMITTED'],
    default: 'IN_PROGRESS',
    index: true,
  },
  position: { type: Number, default: 0 },
  seed: String, blueprint: String,
  lastEdit: String,
  eventsTruncated: Boolean,
  events: [{ _id: false, delta: Number, at: Number, order: Number, action: String, selected: mongoose.Schema.Types.Mixed }],
  startedAt: { type: Date, default: Date.now },
  submittedAt: Date,
  timeTakenSeconds: Number,
  score: {
    obtained: Number,
    maximum: Number,
    accuracy: Number,
  },
  counts: {
    correct: Number,
    wrong: Number,
    unattempted: Number,
    total: Number,
  },
  topics: [{
    subject: String,
    chapter: String,
    topic: String,
    total: Number,
    correct: Number,
    wrong: Number,
    unattempted: Number,
    obtained: Number,
    maximum: Number,
    accuracy: Number,
  }],
}, { timestamps: true, optimisticConcurrency: true });

AttemptSchema.index({ userId: 1, status: 1, submittedAt: -1 });
AttemptSchema.index({ userId: 1, startedAt: -1, _id: -1 });

module.exports = mongoose.model('Attempt', AttemptSchema);
