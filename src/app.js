const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('node:path');
const questionRoutes = require('./modules/pyq/question.routes');
const taxonomyRoutes = require('./modules/taxonomy/taxonomy.routes');
const testRoutes = require('./modules/test/test.routes');
const { router: authRoutes, protect, adminOnly } = require('./modules/auth/auth.routes');
const adminRoutes = require('./modules/pyq/admin.routes');
const analyticsRoutes = require('./modules/analytics/analytics.routes');
const practiceRoutes = require('./modules/practice/practice.routes');
const { getTree } = require('./modules/taxonomy/taxonomy.controller');
const { sendError } = require('./utils/http');
const { directory: figureDirectory } = require('./modules/pyq/figure-storage');

const app = express();
const production = process.env.NODE_ENV === 'production';
if (production) app.set('trust proxy', 1);
const webDirectory = path.resolve(__dirname, '../web/dist');
const extraOrigins = (process.env.CORS_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean);

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('X-Frame-Options', 'DENY');
  next();
});
if (!production || extraOrigins.length) app.use(cors({ origin: production ? extraOrigins : '*' }));
app.use(express.json());
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/uploads/figures', express.static(figureDirectory, {
  index: false,
  redirect: false,
  immutable: true,
  maxAge: '1y',
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
}));

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'GATE PYQ API RUNNING' });
});
app.get('/ready', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.set('Cache-Control', 'no-store').status(ready ? 200 : 503).json({ ready });
});

app.use('/api/v1/auth', authRoutes);
app.get('/api/v1/pyqs/taxonomy', getTree);
app.use('/api/v1/pyqs', protect, adminOnly, questionRoutes);
app.use('/api/v1/taxonomy', taxonomyRoutes);
app.use(['/api/v1/tests', '/api/v1/test'], protect, testRoutes);
app.use('/api/v1/admin/pyq', protect, adminOnly, adminRoutes);
app.use('/api/v1/admin/upload-image', protect, adminOnly, adminRoutes.imageRouter);
app.use('/api/v1/analytics', protect, analyticsRoutes);
app.use('/api/v1/study', protect, require('./modules/study/routes'));
app.use('/api/v1/learning', protect, require('./modules/learning/routes'));
app.use('/api/v1/samples',practiceRoutes.guest);
app.use('/api/v1/practice', protect, practiceRoutes);

if (production) {
  app.use('/assets', express.static(path.join(webDirectory, 'assets'), { immutable: true, maxAge: '1y', index: false }));
  app.get(/^\/(?!api(?:\/|$)|uploads(?:\/|$)|assets(?:\/|$)|health(?:\/|$)|ready(?:\/|$)).*$/i, (req, res, next) => {
    if (path.extname(req.path) || !req.accepts('html')) return next();
    res.set('Cache-Control', 'no-cache');
    return res.sendFile('index.html', { root: webDirectory, cacheControl: false }, (error) => {
      if (error) next(error);
    });
  });
}

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Not found' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.name === 'MulterError') error.statusCode = 400;
  return sendError(res, error);
});

module.exports = app;
