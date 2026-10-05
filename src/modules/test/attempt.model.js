const mongoose = require('mongoose');

const QuestionSnapshotSchema = new mongoose.Schema({
  questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
  order: Number,
  content: {
    text: String,
    image_url: [String],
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
  correct_ans: mongoose.Schema.Types.Mixed,
  taxonomy: {
    subject: String,
    chapter: String,
    topic: String,
    subtopic: String,
    difficulty: String,
  },
  origin: String,
}, { _id: false });

const AnswerSchema = new mongoose.Schema({
  questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  selected: mongoose.Schema.Types.Mixed,
  markedForReview: { type: Boolean, default: false },
  attempted: Boolean,
  isCorrect: Boolean,
  marksAwarded: Number,
}, { _id: false });

const AttemptSchema = new mongoose.Schema({
  filters: {
    subject: { type: String, default: '' },
    chapter: { type: String, default: '' },
    topic: { type: String, default: '' },
    count: Number,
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
}, { timestamps: true });

module.exports = mongoose.model('Attempt', AttemptSchema);
