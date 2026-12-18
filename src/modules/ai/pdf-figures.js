const { execFile } = require('node:child_process');
const { mkdtemp, rmdir, unlink, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { saveFigure } = require('../pyq/figure-storage');

const run = promisify(execFile);
const padding = 10;
const maxPagePixels = 2400;

function poppler(program, args, encoding = 'utf8') {
  const binary = process.env.POPPLER_BIN ? path.join(process.env.POPPLER_BIN, program + (process.platform === 'win32' ? '.exe' : '')) : program;
  return run(binary, args, { encoding, windowsHide: true, timeout: 15000, maxBuffer: 12 * 1024 * 1024 });
}

function pageDimensions(info) {
  const rotations = new Map([...info.matchAll(/^Page\s+(\d+)\s+rot:\s+(\d+)/gm)].map(([, page, rotation]) => [Number(page), Number(rotation)]));
  const sizes = new Map();
  for (const [, page, left, bottom, right, top] of info.matchAll(/^Page\s+(\d+)\s+CropBox:\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/gm)) {
    const size = [Number(right) - Number(left), Number(top) - Number(bottom)];
    if (rotations.get(Number(page)) % 180 === 90) size.reverse();
    if (size.every((value) => value > 0)) sizes.set(Number(page), size);
  }
  return sizes;
}

async function attachFigures(paper, rows) {
  const hasFigures = rows.some((row) => row.figure_bbox || row.options.some((option) => option.figure_bbox));
  const folder = hasFigures ? await mkdtemp(path.join(tmpdir(), 'gatego-pdf-')) : null;
  const file = folder && path.join(folder, 'paper.pdf');
  let pages = new Map();
  try {
    if (file) {
      try {
        await writeFile(file, paper);
        const { stdout } = await poppler('pdfinfo', ['-f', '1', '-l', '9999', '-box', file]);
        pages = pageDimensions(stdout);
      } catch (error) {
        console.warn('PDF figure rendering unavailable', error.code || error.name);
      }
    }

    async function crop(pageNumber, box) {
      const size = pages.get(pageNumber);
      if (!size || !box) return undefined;
      const [yMin, xMin, yMax, xMax] = box;
      if (yMax <= yMin || xMax <= xMin) return undefined;
      const dpi = Math.max(1, Math.min(240, Math.floor(72 * maxPagePixels / Math.max(...size))));
      const [width, height] = size.map((points) => Math.ceil(points * dpi / 72));
      const x = Math.floor(Math.max(0, xMin - padding) * width / 1000);
      const y = Math.floor(Math.max(0, yMin - padding) * height / 1000);
      const right = Math.ceil(Math.min(1000, xMax + padding) * width / 1000);
      const bottom = Math.ceil(Math.min(1000, yMax + padding) * height / 1000);
      try {
        const { stdout } = await poppler('pdftoppm', ['-f', pageNumber, '-l', pageNumber, '-singlefile', '-cropbox', '-r', dpi, '-x', x, '-y', y, '-W', right - x, '-H', bottom - y, '-png', file].map(String), 'buffer');
        return await saveFigure(stdout);
      } catch (error) {
        console.warn('PDF figure crop failed on page', pageNumber, error.code || error.name);
        return undefined;
      }
    }

    for (const row of rows) {
      row.figureReview = [];
      const image = await crop(row.page_number, row.figure_bbox);
      row.image_urls = image ? [image] : [];
      if (image) row.figureReview.push('Verify the cropped question figure against the original PDF.');
      else if (row.needsFigure || row.figure_bbox) row.figureReview.push('Add the missing question figure or a text equivalent.');
      for (const option of row.options) {
        const url = await crop(option.page_number ?? row.page_number, option.figure_bbox);
        if (url) {
          option.image_url = url;
          row.figureReview.push(`Verify the cropped option ${option.key} figure against the original PDF.`);
        } else if (option.needsFigure || option.figure_bbox) {
          row.figureReview.push(`Add the missing option ${option.key} figure or a text equivalent.`);
        }
      }
    }
    return rows;
  } finally {
    if (file) {
      await unlink(file).catch((error) => { if (error.code !== 'ENOENT') throw error; });
      await rmdir(folder);
    }
  }
}

module.exports = { attachFigures };
