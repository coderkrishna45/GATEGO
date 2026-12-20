const test = require('node:test');
const assert = require('node:assert/strict');
const { paddedFigureBounds } = require('./pdf-figures');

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
