import { test } from "node:test";
import assert from "node:assert/strict";
import { eduwisataStateDocId } from "./eduwisataStateDoc.js";

test("production memakai dokumen state eduwisata_state", () => {
  assert.equal(eduwisataStateDocId("production"), "eduwisata_state");
  assert.equal(eduwisataStateDocId(" Production "), "eduwisata_state");
});

test("non-production (termasuk kosong) memakai dokumen terpisah", () => {
  for (const env of [undefined, "", "staging", "development"]) {
    assert.equal(eduwisataStateDocId(env), "eduwisata_state_dev", String(env));
  }
});
