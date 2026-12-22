require('dotenv').config();
const { access } = require('node:fs/promises');
const path = require('node:path');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { figureStorage } = require('./src/modules/pyq/figure-storage');

async function start() {
  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port');
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required');
  if ((process.env.JWT_SECRET || '').length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  const storage = figureStorage();
  if (process.env.NODE_ENV === 'production') {
    try {
      await access(path.join(__dirname, 'web/dist/index.html'));
    } catch {
      throw new Error('Run npm run build before starting the production server');
    }
  }
  await connectDB();
  require("./src/modules/pyq/admin.routes").startWorker();
  const server = app.listen(port, '0.0.0.0', () => console.log(`GATEGO listening on ${port} (${storage} figure storage)`));
  server.on('error', (error) => {
    console.error('HTTP server failed', error.code || error.name);
    process.exit(1);
  });
}

start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
