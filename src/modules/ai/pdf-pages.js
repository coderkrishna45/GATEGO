const { execFile } = require('node:child_process');
const { mkdtemp, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { fail } = require('../../utils/http');

const run = promisify(execFile);

function poppler(program, args, encoding = 'utf8') {
  const binary = process.env.POPPLER_BIN ? path.join(process.env.POPPLER_BIN, program + (process.platform === 'win32' ? '.exe' : '')) : program;
  return run(binary, args, { encoding, windowsHide: true, timeout: 15000, maxBuffer: 12 * 1024 * 1024 });
}

async function readPdf(program, args, encoding) {
  try {
    return await poppler(program, args, encoding);
  } catch (error) {
    if (error.code === 'ENOENT') throw fail(503, 'Install Poppler or set POPPLER_BIN on the server');
    console.error('PDF processing failed', error.name, error.code);
    throw fail(422, 'Could not render the PDFs. Check that both files are readable and unlocked.');
  }
}

async function openPdf(folder, name, buffer) {
  const file = path.join(folder, name + '.pdf');
  await writeFile(file, buffer);
  const { stdout } = await readPdf('pdfinfo', [file]);
  const count = Number(/^Pages:\s+(\d+)/m.exec(stdout)?.[1]);
  if (!count) throw fail(422, 'Cannot read the PDF page count');
  return {
    file, count,
    async text(page) {
      try {
        const { stdout } = await poppler('pdftotext', ['-layout', '-f', String(page), '-l', String(page), file, '-']);
        return stdout;
      } catch {
        // Text extraction is optional. Scans and unsupported layouts use vision.
        return '';
      }
    },
    async render(page) {
      const { stdout: image } = await readPdf('pdftoppm', [
        '-f', String(page), '-l', String(page), '-singlefile', '-cropbox',
        '-scale-to', '1800', '-jpeg', '-jpegopt', 'quality=90', file,
      ], 'buffer');
      return image;
    },
  };
}

async function withPdfs(paperBuffer, keyBuffer, extract) {
  const folder = await mkdtemp(path.join(tmpdir(), 'gatego-pdf-'));
  try {
    const paper = await openPdf(folder, 'paper', paperBuffer);
    const key = await openPdf(folder, 'key', keyBuffer);
    // Every paper page needs at least one request. Some key pages are local.
    if (paper.count > 100) {
      throw fail(422, 'This paper exceeds Groq’s free daily request limit');
    }
    return await extract(paper, key);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

module.exports = { poppler, withPdfs };
