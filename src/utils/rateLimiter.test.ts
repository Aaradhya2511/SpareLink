import test from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindowRateLimiter } from './rateLimiter.ts';

test('allows requests up to the per-window limit and blocks excess', () => {
  const limiter = new SlidingWindowRateLimiter([{ windowMs: 60_000, maxRequests: 3 }]);
  const start = 1_000_000;

  assert.equal(limiter.check('user-1', start).allowed, true);
  assert.equal(limiter.check('user-1', start + 1_000).allowed, true);
  assert.equal(limiter.check('user-1', start + 2_000).allowed, true);

  const blocked = limiter.check('user-1', start + 3_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 57);
  assert.equal(blocked.remaining, 0);
});

test('allows requests again after the window elapses', () => {
  const limiter = new SlidingWindowRateLimiter([{ windowMs: 10_000, maxRequests: 2 }]);
  const start = 50_000;

  assert.equal(limiter.check('user-a', start).allowed, true);
  assert.equal(limiter.check('user-a', start + 1_000).allowed, true);
  assert.equal(limiter.check('user-a', start + 2_000).allowed, false);
  assert.equal(limiter.check('user-a', start + 10_001).allowed, true);
});

test('tracks different keys independently', () => {
  const limiter = new SlidingWindowRateLimiter([{ windowMs: 60_000, maxRequests: 1 }]);
  const start = 10_000;

  assert.equal(limiter.check('uid-1', start).allowed, true);
  assert.equal(limiter.check('uid-1', start + 100).allowed, false);
  assert.equal(limiter.check('uid-2', start + 100).allowed, true);
});

test('enforces combined per-minute and per-hour rules', () => {
  const limiter = new SlidingWindowRateLimiter([
    { windowMs: 60_000, maxRequests: 2 },
    { windowMs: 3_600_000, maxRequests: 3 },
  ]);
  const start = 100_000;

  assert.equal(limiter.check('u1', start).allowed, true);
  assert.equal(limiter.check('u1', start + 1_000).allowed, true);
  assert.equal(limiter.check('u1', start + 2_000).allowed, false); // minute cap

  assert.equal(limiter.check('u1', start + 120_000).allowed, true); // 3rd in hour
  const hourBlocked = limiter.check('u1', start + 121_000);
  assert.equal(hourBlocked.allowed, false); // hour cap
  assert.ok(hourBlocked.retryAfterSeconds > 3_000);
});

test('prune removes stale buckets', () => {
  const limiter = new SlidingWindowRateLimiter([{ windowMs: 5_000, maxRequests: 2 }]);
  limiter.check('old', 1_000);
  limiter.check('fresh', 10_000);
  assert.equal(limiter.size, 2);

  limiter.prune(12_000);
  assert.equal(limiter.size, 1);
});
