import test from 'node:test';
import assert from 'node:assert/strict';
import {
  verify,
  schedule,
  selectCase,
  initial,
  predictions,
  freshCase,
  heldOut,
  conflicts,
  cacheTrace,
  separation,
} from './lab.mjs';
test('independent queue simulator agrees over the bounded domain', () => {
  assert.equal(verify(), 0);
  const shifted = initial.map(([a, b]) => [a + 12, b]);
  assert.deepEqual(
    schedule(shifted).map((r) => r.wait),
    [0, 8, 12]
  );
});
test('discriminating case separates predictions after rounding and excludes repeats', () => {
  const best = selectCase(initial, 6.67);
  assert.equal(best.split, 3);
  assert.equal(best.change, 13);
  assert.equal(best.split, separation(best.input, best.rules));
  assert.equal(selectCase(initial, 6.67, [JSON.stringify(best.input)]).change, 14);
  assert.equal(
    predictions([
      [0, 8],
      [0, 4],
      [6, 2],
    ]).wait,
    4.67
  );
  assert.ok(!heldOut.some((x) => JSON.stringify(x) === JSON.stringify(freshCase([], true))));
});
test('conflict cycle closes on the reverse edge and eviction policies diverge', () => {
  assert.equal(conflicts(['W1X', 'R2X', 'W1Y', 'R2Y']).cycle, null);
  assert.equal(conflicts(['W1X', 'R2X', 'R2Y', 'W1Y']).cycle.step, 4);
  const seq = [1, 2, 3, 1, 4];
  assert.equal(cacheTrace(seq, 'LRU').at(-1).evict, 2);
  assert.equal(cacheTrace(seq, 'FIFO').at(-1).evict, 1);
});
test('recursion levels include leaves and store-and-forward waits for both resources', async () => {
  const { recursionLevels, pipeline } = await import('./lab.mjs');
  assert.deepEqual(
    recursionLevels(2).map((x) => x.work),
    [16, 16, 16, 16, 16]
  );
  assert.equal(recursionLevels(3).at(-1).work, 81);
  assert.equal(pipeline(2).at(-1)[1].arrive, 13);
  assert.equal(pipeline(0.5).at(-1)[1].arrive, 8.5);
});
