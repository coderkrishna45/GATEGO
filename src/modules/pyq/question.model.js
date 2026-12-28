const mongoose  = require('mongoose');

const QuestionSchema = new mongoose.Schema({
    content:{
        text:String,
        paperImage:Boolean,
        image_url:[{type:String}],
        image_urls:{ type: [String], default: undefined }
    },
    question_type:{
        type:String,
        enum : ["MCQ","MSQ","NAT"],
        required : true
    },
    options:[
        {
            key:{type:String},
            text:{type:String},
            image_url:{type:String}
        },
    ],
    correct_ans:{
        type:mongoose.Schema.Types.Mixed,
        required: function () { return this.status === 'PUBLISHED'; },
    },
    explanation: String,
    hint: String,
    commonError: String,
    figureAlt: String,
    source: String,
    skillId: String, skillVersion: String,
    awardAll: Boolean,
    sourceTaxonomy: mongoose.Schema.Types.Mixed,
    sourcePage: Number,
    keyRow: String, sourceFingerprint: String, reviewNote: String,
    importId: String,
    reviewedAt: Date, reviewedBy: mongoose.Schema.Types.ObjectId,
    edits: [{ _id: false, at: Date, by: mongoose.Schema.Types.ObjectId, note: String, previous: mongoose.Schema.Types.Mixed }],
    notes: String,
    marks:{
        type:Number,
        enum:[1,2],
        required:true
    },
    negative_marking: { type: Number, default: 0 },
    exam: { type: String, default: 'GATE' },
    year: { type: Number, required: true },
    paper: { type: String, required: true },
    paperSet: String,
    section: { type: String, enum: ['GA', 'CS'] },
    questionNumber: Number,
    sourceKey: { type: String, unique: true, sparse: true },
    reviewFlags: [String],
    taxonomy: {
      subject: { type: String, required: true, index: true },
      chapter: { type: String, required: true, index: true },
      topic: { type: String, required: true, index: true },
      subtopic: { type: String, default: '' },
      difficulty: { type: String, enum: ['Easy', 'Medium', 'Hard'], default: 'Medium' },
    },
    status: {
      type: String,
      enum: ['PENDING_REVIEW', 'PUBLISHED'],
      default: 'PENDING_REVIEW',
      index: true,
    },
    origin: {
      type: String,
      enum: ['PYQ', 'SAMPLE', 'AUTHORED', 'GENERATED'],
      default: 'PYQ',
    },
    seedKey: {
      type: String,
      unique: true,
      sparse: true,
    },
},{timestamps:true});

QuestionSchema.index({
  'taxonomy.subject': 1,
  'taxonomy.topic': 1,
  status: 1,
});

QuestionSchema.index({ status: 1, 'taxonomy.subject': 1, year: 1, 'taxonomy.difficulty': 1, question_type: 1 });
QuestionSchema.index({ status: 1, year: -1, _id: 1 });

QuestionSchema.index({
  status: 1,
  'taxonomy.subject': 1,
  'taxonomy.chapter': 1,
  'taxonomy.topic': 1,
});

module.exports = mongoose.model('Question', QuestionSchema);
