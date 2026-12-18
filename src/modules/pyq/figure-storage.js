const { createHash, randomUUID } = require('node:crypto');
const { mkdir, rename, unlink, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { fail } = require('../../utils/http');
const { configureCloudinary, uploadCloudFigure } = require('./cloudinary-figures');

const directory = path.resolve(__dirname, '../../../uploads/figures');
const urlFor = (name) => `/uploads/figures/${name}`;
const figurePath = /^\/uploads\/figures\/([a-f0-9]{64})\.(png|jpg|webp)$/;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function imageExtension(buffer) {
  if (buffer.length >= 33 && buffer.subarray(0, 8).equals(pngSignature) && buffer.toString('ascii', 12, 16) === 'IHDR') return 'png';
  if (buffer.length >= 4 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255 && buffer.readUInt16BE(buffer.length - 2) === 0xffd9) return 'jpg';
  if (buffer.length >= 20 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  throw fail(415, 'Choose a PNG, JPEG, or WebP image');
}

function isFigureUrl(value) {
  if (figurePath.test(value)) return true;
  try {
    return ['https:', 'http:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function figureName(buffer) {
  const ext = imageExtension(buffer);
  const hash = createHash('sha256').update(buffer).digest('hex');
  return `${hash}.${ext}`;
}

function figureStorage() {
  const driver = process.env.FIGURE_STORAGE || (process.env.NODE_ENV === 'production' ? 'cloudinary' : 'local');
  if (!['local', 'cloudinary'].includes(driver)) throw fail(503, 'FIGURE_STORAGE must be local or cloudinary');
  if (driver === 'cloudinary') configureCloudinary();
  return driver;
}

async function saveFigure(buffer) {
  const name = figureName(buffer);
  if (figureStorage() === 'cloudinary') {
    const [hash, ext] = name.split('.');
    return uploadCloudFigure(buffer, hash, ext);
  }
  await mkdir(directory, { recursive: true });
  const temporary = path.join(directory, `.${randomUUID()}`);
  try {
    await writeFile(temporary, buffer, { flag: 'wx' });
    await rename(temporary, path.join(directory, name));
  } finally {
    await unlink(temporary).catch((error) => { if (error.code !== 'ENOENT') throw error; });
  }
  return urlFor(name);
}

module.exports = { directory, figureName, figurePath, figureStorage, isFigureUrl, saveFigure };
