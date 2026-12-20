const test = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimiter } = require('./rate-limit');

test('a key is limited inside the window and allowed again after it', () => {
  let now = 1_000;
  const limiter = createRateLimiter({ limit: 2, windowMs: 1_000, now: () => now });

  assert.equal(limiter.hit('a').limited, false);
  assert.equal(limiter.hit('a').limited, false);
  const blocked = limiter.hit('a');
  assert.equal(blocked.limited, true);
  assert.equal(blocked.retryAfterSeconds, 1);
  assert.equal(limiter.hit('b').limited, false);

  now = 2_000;
  assert.equal(limiter.hit('a').limited, false);
});
