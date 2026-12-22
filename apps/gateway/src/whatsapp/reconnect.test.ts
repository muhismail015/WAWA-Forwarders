import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldReconnect } from "./reconnect.js";

test("tidak reconnect saat logout (401) atau sesi dipakai instance lain (440)", () => {
  assert.equal(shouldReconnect(401), false);
  assert.equal(shouldReconnect(440), false);
});

test("reconnect untuk putus koneksi biasa", () => {
  for (const code of [408, 428, 500, 503, 515, undefined]) {
    assert.equal(shouldReconnect(code), true, String(code));
  }
});
