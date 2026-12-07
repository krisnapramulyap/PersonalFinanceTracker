import test from "node:test";
import assert from "node:assert/strict";
import { MAX_AUTO_ATTEMPTS, shouldAttempt, shouldNotifyFailure } from "./sync-policy";

test("item baru dicoba otomatis; yang sudah gagal berulang menunggu tindakan manual", () => {
  assert.equal(shouldAttempt({ attempts: 0 }, false), true);
  assert.equal(shouldAttempt({ attempts: MAX_AUTO_ATTEMPTS - 1 }, false), true);
  assert.equal(shouldAttempt({ attempts: MAX_AUTO_ATTEMPTS }, false), false);
  assert.equal(shouldAttempt({ attempts: MAX_AUTO_ATTEMPTS }, true), true);
});

test("pemberitahuan gagal tidak berulang tiap putaran otomatis", () => {
  assert.equal(shouldNotifyFailure([0], false), true);
  assert.equal(shouldNotifyFailure([1, 2], false), false);
  assert.equal(shouldNotifyFailure([2], true), true);
});
