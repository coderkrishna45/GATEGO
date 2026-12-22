const test = require('node:test');
const assert = require('node:assert/strict');
const { paddedFigureBounds, refineFigureBounds } = require('./pdf-figures');

test('an unobstructed crop is 10% wider and taller than the old padded crop', () => {
  const [top, left, bottom, right] = paddedFigureBounds([120, 180, 320, 480]);
  assert.ok(Math.abs((bottom - top) / 220 - 1.10) < 1e-10);
  assert.ok(Math.abs((right - left) / 320 - 1.10) < 1e-10);
});

test('padding stops before nearby options and stays within the page', () => {
  const box = [2, 5, 200, 300];
  const neighbors = [[50, 308, 180, 530], [202, 10, 280, 255]];
  assert.deepEqual(paddedFigureBounds(box, neighbors), [0, 0, 201, 304]);
  assert.deepEqual(paddedFigureBounds(box, neighbors.reverse()), [0, 0, 201, 304]);
});

test('a box with reversed or invalid coordinates does not produce a crop', () => {
  assert.equal(paddedFigureBounds([60, 20, 10, 40]), null);
  assert.equal(paddedFigureBounds([20, 10, 30, 1001]), null);
  assert.equal(paddedFigureBounds(null), null);
});

test('ink near a clipped edge extends the crop without reaching detached prose', () => {
  const pixels = Buffer.alloc(1000 * 1000, 255);
  for (let y = 174; y <= 220; y++) pixels.fill(0, y * 1000 + 295, y * 1000 + 298);
  for (let y = 612; y <= 620; y++) pixels.fill(0, y * 1000 + 260, y * 1000 + 370);
  const box = [200, 200, 600, 500];
  const [top, , bottom] = refineFigureBounds(box, [], { pixels, width: 1000, height: 1000 });
  assert.ok(top < 174);
  assert.ok(bottom < 612);
});

test('a wide graph clipped by the vision box extends along its edges until whitespace', () => {
  const pixels = Buffer.alloc(1000 * 1000, 255);
  for (let y = 350; y < 354; y++) pixels.fill(0, y * 1000 + 300, y * 1000 + 610);
  const box = [300, 200, 500, 450];
  const [, , , right] = refineFigureBounds(box, [box], { pixels, width: 1000, height: 1000 });
  assert.ok(right >= 610 && right < 630);
});
