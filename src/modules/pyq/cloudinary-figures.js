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
  const { cloud_name, api_key, api_secret } = cloudinary.config();
  const params = {
    public_id: publicId(hash),
    timestamp: Math.floor(Date.now() / 1000),
    type: 'upload',
    overwrite: false,
  };
  const signature = cloudinary.utils.api_sign_request(params, api_secret);
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...params, api_key, signature })) form.set(name, String(value));
  form.set('file', new Blob([buffer]), `${hash}.${format}`);

  let response;
  let body;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${cloud_name}/image/upload`, {
      method: 'POST', body: form, signal: AbortSignal.timeout(30000), redirect: 'error',
    });
    body = await response.text();
    if (!response.ok) throw new Error('Cloudinary rejected the upload');
    const asset = JSON.parse(body);
    // A repeat upload can report that the same content-addressed asset already exists.
    if (!asset?.existing && asset?.public_id !== params.public_id) throw new Error('Unexpected Cloudinary upload response');
    return asset.secure_url?.startsWith('https://') ? asset.secure_url : cloudFigureUrl(hash, format);
  } catch (error) {
    const safe = (value = '') => {
      let text = String(value ?? '');
      for (const secret of [configuredUrl, api_key, api_secret, signature]) text = text.replaceAll(secret, '[redacted]');
      return text.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 2000);
    };
    console.error('Cloudinary figure upload failed', {
      status: response?.status,
      cldError: safe(response?.headers.get('x-cld-error')),
      body: safe(body),
      error: safe(error.cause?.code || error.message),
    });
    throw fail(502, 'Could not store the image in Cloudinary');
  }
}

module.exports = { configureCloudinary, cloudFigureUrl, uploadCloudFigure };
