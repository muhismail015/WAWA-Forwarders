import { test } from "node:test";
import assert from "node:assert/strict";
import { isRepCommand, parseRep } from "./parseRep.js";

test("parseRep: pesan + nama admin", () => {
  assert.deepEqual(parseRep(".rep Halo kak &Ana&"), { message: "Halo kak", admin: "Ana" });
});

test("parseRep: huruf besar/kecil bebas", () => {
  assert.deepEqual(parseRep(".REP Halo"), { message: "Halo", admin: "admin" });
  assert.deepEqual(parseRep(".Rep Halo &Budi&"), { message: "Halo", admin: "Budi" });
});

test("parseRep: pesan banyak baris", () => {
  assert.deepEqual(parseRep(".rep\nbaris satu\nbaris dua &Citra&"), {
    message: "baris satu\nbaris dua",
    admin: "Citra",
  });
});

test("parseRep: .rep harus di awal pesan", () => {
  assert.equal(parseRep("tolong .rep halo"), null);
  assert.equal(parseRep("halo"), null);
  assert.equal(parseRep(".report halo"), null);
});

test("isRepCommand: mengenali .rep tanpa peduli huruf besar/kecil", () => {
  assert.equal(isRepCommand(".rep halo"), true);
  assert.equal(isRepCommand(".REP"), true);
  assert.equal(isRepCommand("  .Rep\nhalo"), true);
  assert.equal(isRepCommand(".report"), false);
  assert.equal(isRepCommand("halo .rep"), false);
});
