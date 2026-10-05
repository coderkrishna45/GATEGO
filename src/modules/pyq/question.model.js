const mongoose  = require('mongoose');

const QuestionSchema = new mongoose.Schema({
    content:{
        text:String,
        image_url:[{type:String}]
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
        required:true,
    },
    marks:{
        type:Number,
        enum:[1,2],
        required:true
    },
    negative_marking: { type: Number, default: 0 },
    exam: { type: String, default: 'GATE' },
    year: { type: Number, required: true },
    paper: { type: String, required: true },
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
      enum: ['PYQ', 'SAMPLE'],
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

QuestionSchema.index({
  status: 1,
  'taxonomy.subject': 1,
  'taxonomy.chapter': 1,
  'taxonomy.topic': 1,
});

module.exports = mongoose.model('Question', QuestionSchema);