import { test } from "node:test";
import assert from "node:assert/strict";

test("import firebase.ts tanpa env tidak melempar; getDb() yang melempar", async () => {
  for (const k of Object.keys(process.env)) {
    if (k.startsWith("FIREBASE_WEB_")) delete process.env[k];
  }
  const mod = await import("./firebase.js");
  assert.throws(() => mod.getDb(), /FIREBASE_WEB_API_KEY/);
});
