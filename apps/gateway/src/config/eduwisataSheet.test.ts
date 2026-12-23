import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PROD_EDUWISATA_SPREADSHEET_ID,
  eduwisataTargetProblem,
  resolveEduwisataSpreadsheetId,
} from "./eduwisataSheet.js";
import { parseAllowedJids } from "../whatsapp/sendGuard.js";

test("env diisi → selalu dipakai (production maupun staging)", () => {
  assert.equal(resolveEduwisataSpreadsheetId("production", "SHEET_LAIN"), "SHEET_LAIN");
  assert.equal(resolveEduwisataSpreadsheetId("staging", " SHEET_DEV "), "SHEET_DEV");
});

test("production tanpa env → sheet production yang lama (prod tidak perlu diubah)", () => {
  assert.equal(resolveEduwisataSpreadsheetId("production", undefined), PROD_EDUWISATA_SPREADSHEET_ID);
  assert.equal(resolveEduwisataSpreadsheetId("production", "  "), PROD_EDUWISATA_SPREADSHEET_ID);
});

test("di luar production tanpa env → null (tidak pernah membaca sheet pelanggan asli)", () => {
  for (const env of ["staging", "development", "", undefined]) {
    assert.equal(resolveEduwisataSpreadsheetId(env, undefined), null, String(env));
  }
});

test("grup tujuan: production → cukup terisi, apa pun JID-nya", () => {
  const allowed = parseAllowedJids("");
  assert.equal(eduwisataTargetProblem("production", "120363000000000001@g.us", allowed), null);
  assert.match(eduwisataTargetProblem("production", " ", allowed) ?? "", /EDUWISATA_JID kosong/);
});

test("grup tujuan: di luar production wajib ada di DEV_ALLOWED_JIDS", () => {
  const allowed = parseAllowedJids("120363999999999999@g.us");
  assert.equal(eduwisataTargetProblem("staging", "120363999999999999@g.us", allowed), null);
  assert.match(
    eduwisataTargetProblem("staging", "120363000000000001@g.us", allowed) ?? "",
    /bukan grup dev/,
  );
  assert.match(eduwisataTargetProblem(undefined, undefined, allowed) ?? "", /EDUWISATA_JID kosong/);
});
