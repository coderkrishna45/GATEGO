const { v2: cloudinary } = require('cloudinary');
const { fail } = require('../../utils/http');

const publicId = (hash) => `gatego/figures/${hash}`;
let configuredUrl;

function configureCloudinary() {
  const value = process.env.CLOUDINARY_URL;
  if (value && value === configuredUrl) return;
  try {
    const url = new URL(value);
    if (url.protocol !== 'cloudinary:' || !/^[a-z0-9_-]+$/i.test(url.hostname) || !url.username || !url.password) throw new Error();
    cloudinary.config({
      cloud_name: url.hostname,
      api_key: decodeURIComponent(url.username),
      api_secret: decodeURIComponent(url.password),
      secure: true,
    });
    configuredUrl = value;
  } catch {
    throw fail(503, 'Set a valid CLOUDINARY_URL for Cloudinary figure storage');
  }
}

function cloudFigureUrl(hash, format) {
  configureCloudinary();
  return cloudinary.url(publicId(hash), { secure: true, format, version: 1, analytics: false });
}

async function uploadCloudFigure(buffer, hash, format) {
  configureCloudinary();
  try {
    return await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({
        public_id: publicId(hash),
        resource_type: 'image',
        type: 'upload',
        overwrite: false,
        timeout: 30000,
      }, (error, asset) => {
        if (error) return reject(error);
        // A repeat upload can report that the same content-addressed asset already exists.
        if (asset?.existing || asset?.public_id === publicId(hash)) {
          return resolve(asset.secure_url?.startsWith('https://') ? asset.secure_url : cloudFigureUrl(hash, format));
        }
        reject(new Error('Unexpected Cloudinary upload response'));
      });
      stream.once('error', reject);
      stream.end(buffer);
    });
  } catch (error) {
    console.warn('Cloudinary figure upload failed', error.http_code || error.code || error.name);
    throw fail(502, 'Could not store the image in Cloudinary');
  }
}

module.exports = { configureCloudinary, cloudFigureUrl, uploadCloudFigure };
