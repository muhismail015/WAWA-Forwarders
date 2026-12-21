import { test } from "node:test";
import assert from "node:assert/strict";
import { isAuthorized, requireGatewayToken } from "./auth.js";

test("token kosong/tidak diset → semua diizinkan (mode terbuka)", () => {
  assert.equal(isAuthorized(undefined, undefined), true);
  assert.equal(isAuthorized(undefined, ""), true);
  assert.equal(isAuthorized("Bearer apa", "  "), true);
});

test("token diset → hanya 'Bearer <token>' yang cocok", () => {
  assert.equal(isAuthorized("Bearer rahasia123", "rahasia123"), true);
  assert.equal(isAuthorized("bearer rahasia123", "rahasia123"), true);
  assert.equal(isAuthorized(undefined, "rahasia123"), false);
  assert.equal(isAuthorized("rahasia123", "rahasia123"), false);
  assert.equal(isAuthorized("Bearer salah", "rahasia123"), false);
  assert.equal(isAuthorized("Bearer rahasia1234", "rahasia123"), false);
});

function run(token: string | undefined, authorization?: string) {
  let status = 200;
  let body: any;
  let nextCalled = false;
  const req: any = { headers: authorization ? { authorization } : {} };
  const res: any = {
    status(code: number) {
      status = code;
      return this;
    },
    json(b: any) {
      body = b;
      return this;
    },
  };
  requireGatewayToken(token)(req, res, () => {
    nextCalled = true;
  });
  return { status, body, nextCalled };
}

test("middleware: tanpa token yang benar → 401 dan handler tidak jalan", () => {
  const r = run("rahasia123");
  assert.equal(r.status, 401);
  assert.equal(r.nextCalled, false);
  assert.ok(!JSON.stringify(r.body).includes("rahasia123"));
});

test("middleware: token benar → lanjut", () => {
  assert.equal(run("rahasia123", "Bearer rahasia123").nextCalled, true);
});
