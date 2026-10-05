const express = require('express');
const router = express.Router();
const {
  createQuestion,
  getQuestions,
  getQuestion,
  updateQuestion,
  deleteQuestion,
  ingestQuestion,
  reclassifyQuestion,
} = require('./question.controller');

router.route('/').post(createQuestion).get(getQuestions);
router.post('/ingest', ingestQuestion);
router.post('/:id/classify', reclassifyQuestion);
router.route('/:id').get(getQuestion).patch(updateQuestion).delete(deleteQuestion);

module.exports = router;
