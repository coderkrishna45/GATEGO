const express = require('express');
const router = express.Router();
const {
  generateTest,
  getTest,
  saveProgress,
  submitTest,
} = require('./test.controller');

router.post('/', generateTest);
router.get('/:id', getTest);
router.patch('/:id', saveProgress);
router.post('/:id/submit', submitTest);

module.exports = router;
