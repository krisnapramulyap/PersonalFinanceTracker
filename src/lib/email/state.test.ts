import test from "node:test";
import assert from "node:assert/strict";
import { makeState, readState } from "./state";

const secret = "rahasia-uji-0123456789abcdef-0123456789";

test("state hanya berlaku untuk akun yang memintanya, utuh, dan belum kedaluwarsa", () => {
  const { state, verifier } = makeState(secret, "akun-a", 1000);
  assert.equal(readState(secret, state, "akun-a", 2000), verifier);
  assert.equal(readState(secret, state, "akun-b", 2000), null);
  assert.equal(readState(secret, state, "akun-a", 1000 + 600_001), null);
  assert.equal(readState("rahasia-lain-0123456789abcdef-012345678", state, "akun-a", 2000), null);
  const [data, mac] = state.split(".");
  assert.equal(readState(secret, `${data}x.${mac}`, "akun-a", 2000), null);
  assert.equal(readState(secret, "sampah", "akun-a", 2000), null);
});
