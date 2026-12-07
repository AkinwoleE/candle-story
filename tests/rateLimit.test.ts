import assert from "node:assert/strict";
import test from "node:test";
import { rateLimit } from "../lib/rateLimit.ts";

test("a sliding window blocks the request after the limit", () => {
  const key = `test-${Date.now()}`;
  assert.equal(rateLimit(key, 2, 60_000).ok, true);
  assert.equal(rateLimit(key, 2, 60_000).ok, true);
  const blocked = rateLimit(key, 2, 60_000);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSec >= 1);
});
