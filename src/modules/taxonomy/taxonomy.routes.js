const express = require('express');
const router = express.Router();
const { getTree } = require('./taxonomy.controller');

router.get('/tree', getTree);

module.exports = router;
