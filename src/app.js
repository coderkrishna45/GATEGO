const express = require('express');
const cors = require('cors');
const questionRoutes = require('./modules/pyq/question.routes');
const taxonomyRoutes = require('./modules/taxonomy/taxonomy.routes');
const testRoutes = require('./modules/test/test.routes');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'GATE PYQ API RUNNING' });
});

app.use('/api/v1/pyqs', questionRoutes);
app.use('/api/v1/taxonomy', taxonomyRoutes);
app.use('/api/v1/tests', testRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Not found' });
});

module.exports = app;
