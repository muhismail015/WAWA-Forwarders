import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePairingNumber } from "./pairing.js";

test("nomor lokal 08xx diubah ke format internasional 628xx", () => {
  assert.equal(normalizePairingNumber("089675534789"), "6289675534789");
});

test("format +62 / 62 / dengan spasi & strip tetap 62xx", () => {
  assert.equal(normalizePairingNumber("+62 896-7553-4789"), "6289675534789");
  assert.equal(normalizePairingNumber("6289675534789"), "6289675534789");
});

test("kosong atau terlalu pendek menghasilkan null", () => {
  assert.equal(normalizePairingNumber(undefined), null);
  assert.equal(normalizePairingNumber(""), null);
  assert.equal(normalizePairingNumber("0812"), null);
});
