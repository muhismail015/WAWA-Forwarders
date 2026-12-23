import { test } from "node:test";
import assert from "node:assert/strict";
import { HELP_TEXT } from "./help.js";

test("daftar perintah memuat semua perintah beserta contohnya", () => {
  for (const cmd of [
    ".rep",
    ".wladd",
    ".wldel",
    ".wllist",
    ".dbinfo",
    ".dbgetall",
    ".dbdel",
    ".dbclear",
    ".cmd",
  ]) {
    assert.ok(HELP_TEXT.includes(cmd), `${cmd} tidak ada di daftar perintah`);
  }
  assert.match(HELP_TEXT, /Contoh/);
  assert.ok(!HELP_TEXT.includes("—"), "tanpa em dash");
});
