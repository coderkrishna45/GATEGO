const express = require('express');
const router = express.Router();
const {
  preview, listPapers, generateTest,
  listTests,
  getTest,
  saveProgress,
  submitTest,
} = require('./test.controller');

router.post('/', generateTest);
router.get('/', listTests);
router.post('/generate', generateTest);
router.post('/preview', preview);
router.get('/papers', listPapers);
router.get('/:id', getTest);
router.patch('/:id', saveProgress);
router.post('/:id/submit', submitTest);

module.exports = router;
