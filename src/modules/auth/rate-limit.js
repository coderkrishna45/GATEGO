function createRateLimiter({ limit, windowMs, now = () => Date.now() }) {
  const buckets = new Map();

  function hit(key) {
    const time = now();
    const recent = (buckets.get(key) || []).filter((stamp) => time - stamp < windowMs);
    if (recent.length >= limit) {
      buckets.set(key, recent);
      return {
        limited: true,
        retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (time - recent[0])) / 1000)),
      };
    }
    recent.push(time);
    buckets.set(key, recent);
    if (buckets.size > 5000) {
      for (const [stored, stamps] of buckets) {
        if (stamps.every((stamp) => time - stamp >= windowMs)) buckets.delete(stored);
      }
    }
    return { limited: false };
  }

  return { hit };
}

module.exports = { createRateLimiter };
