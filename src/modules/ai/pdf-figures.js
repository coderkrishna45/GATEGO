const { execFile } = require('node:child_process');
const { mkdtemp, rmdir, unlink, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { saveFigure } = require('../pyq/figure-storage');

const run = promisify(execFile);
const basePadding = 10;
const extraPadding = 0.05;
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

function validBox(box) {
  return Array.isArray(box) && box.length === 4
    && box.every((edge) => Number.isFinite(edge) && edge >= 0 && edge <= 1000)
    && box[2] > box[0] && box[3] > box[1];
}

function paddedFigureBounds(box, neighbors = []) {
  if (!validBox(box)) return null;
  const [yMin, xMin, yMax, xMax] = box;
  const yPadding = basePadding + (yMax - yMin + 2 * basePadding) * extraPadding;
  const xPadding = basePadding + (xMax - xMin + 2 * basePadding) * extraPadding;
  const paddedTop = Math.max(0, yMin - yPadding);
  const paddedLeft = Math.max(0, xMin - xPadding);
  const paddedBottom = Math.min(1000, yMax + yPadding);
  const paddedRight = Math.min(1000, xMax + xPadding);
  let top = paddedTop;
  let left = paddedLeft;
  let bottom = paddedBottom;
  let right = paddedRight;

  for (const neighbor of neighbors) {
    const [otherTop, otherLeft, otherBottom, otherRight] = neighbor;
    if (otherBottom > paddedTop && otherTop < paddedBottom) {
      if (otherRight <= xMin) left = Math.max(left, (otherRight + xMin) / 2);
      if (otherLeft >= xMax) right = Math.min(right, (otherLeft + xMax) / 2);
    }
    if (otherRight > paddedLeft && otherLeft < paddedRight) {
      if (otherBottom <= yMin) top = Math.max(top, (otherBottom + yMin) / 2);
      if (otherTop >= yMax) bottom = Math.min(bottom, (otherTop + yMax) / 2);
    }
  }
  return [top, left, bottom, right];
}

function indexFiguresByPage(rows) {
  const bounds = new Map();
  for (const row of rows) {
    for (const figure of [row, ...row.options]) {
      if (!validBox(figure.figure_bbox)) continue;
      const page = figure.page_number ?? row.page_number;
      if (!page) continue;
      if (!bounds.has(page)) bounds.set(page, []);
      bounds.get(page).push(figure.figure_bbox);
    }
  }
  return bounds;
}

async function attachFigures(paper, rows) {
  const bounds = indexFiguresByPage(rows);
  const folder = bounds.size ? await mkdtemp(path.join(tmpdir(), 'gatego-pdf-')) : null;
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
      const cropBounds = size && paddedFigureBounds(box, bounds.get(pageNumber));
      if (!cropBounds) return undefined;
      const [top, left, bottom, right] = cropBounds;
      const dpi = Math.max(1, Math.min(240, Math.floor(72 * maxPagePixels / Math.max(...size))));
      const [width, height] = size.map((points) => Math.ceil(points * dpi / 72));
      const x = Math.floor(left * width / 1000);
      const y = Math.floor(top * height / 1000);
      const cropWidth = Math.ceil(right * width / 1000) - x;
      const cropHeight = Math.ceil(bottom * height / 1000) - y;
      try {
        const { stdout } = await poppler('pdftoppm', ['-f', pageNumber, '-l', pageNumber, '-singlefile', '-cropbox', '-r', dpi, '-x', x, '-y', y, '-W', cropWidth, '-H', cropHeight, '-png', file].map(String), 'buffer');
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

module.exports = { attachFigures, paddedFigureBounds };
