import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeBase64Json, requireEnv } from "./env.js";

const b64 = (s: string) => Buffer.from(s).toString("base64");

test("decodeBase64Json: kosong atau undefined menghasilkan null", () => {
  assert.equal(decodeBase64Json(undefined, "X"), null);
  assert.equal(decodeBase64Json("", "X"), null);
});

test("decodeBase64Json: base64 JSON valid di-decode", () => {
  assert.deepEqual(decodeBase64Json(b64('{"a":1}'), "X"), { a: 1 });
});

test("decodeBase64Json: isi tidak valid menyebut nama env, bukan nilainya", () => {
  assert.throws(
    () => decodeBase64Json("bm90LWpzb24=", "GOOGLE_SA_CREDENTIALS_B64"),
    (err: Error) =>
      err.message.includes("GOOGLE_SA_CREDENTIALS_B64") &&
      !err.message.includes("bm90LWpzb24=") &&
      !err.message.includes("not-json"),
  );
});

test("requireEnv: melempar error yang hanya mendaftar nama env kosong", () => {
  process.env.TEST_ENV_A = "1";
  delete process.env.TEST_ENV_B;
  assert.throws(
    () => requireEnv(["TEST_ENV_A", "TEST_ENV_B"]),
    (err: Error) =>
      err.message.includes("TEST_ENV_B") && !err.message.includes("TEST_ENV_A"),
  );
});

test("requireEnv: semua terisi mengembalikan nilainya", () => {
  process.env.TEST_ENV_A = "1";
  process.env.TEST_ENV_B = "2";
  assert.deepEqual(requireEnv(["TEST_ENV_A", "TEST_ENV_B"]), {
    TEST_ENV_A: "1",
    TEST_ENV_B: "2",
  });
});
