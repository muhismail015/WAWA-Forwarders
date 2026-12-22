import { describe, expect, test } from "bun:test";
import { resolveServiceAccount } from "./serviceAccount";

const PEM = "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n";
const b64 = (s: string) => Buffer.from(s).toString("base64");

describe("resolveServiceAccount", () => {
  test("memakai FIREBASE_SERVICE_ACCOUNT_B64 bila ada", () => {
    const json = JSON.stringify({
      project_id: "p",
      client_email: "e@x",
      private_key: PEM,
    });
    expect(
      resolveServiceAccount({ FIREBASE_SERVICE_ACCOUNT_B64: b64(json) }),
    ).toEqual({ projectId: "p", clientEmail: "e@x", privateKey: PEM });
  });

  test("fallback ke 3 env lama dan mengubah \\n literal jadi newline", () => {
    const sa = resolveServiceAccount({
      FIREBASE_PROJECT_ID: "p",
      FIREBASE_CLIENT_EMAIL: "e@x",
      FIREBASE_PRIVATE_KEY: PEM.replace(/\n/g, "\\n"),
    });
    expect(sa.privateKey).toBe(PEM);
    expect(sa.privateKey).not.toContain("\\n");
  });

  test("B64 bukan JSON -> error menyebut nama env saja", () => {
    const value = b64("not-json");
    let message = "";
    try {
      resolveServiceAccount({ FIREBASE_SERVICE_ACCOUNT_B64: value });
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toContain("FIREBASE_SERVICE_ACCOUNT_B64");
    expect(message).not.toContain(value);
    expect(message).not.toContain("not-json");
  });

  test("semua kosong -> error menyebut env yang kurang", () => {
    expect(() => resolveServiceAccount({})).toThrow("FIREBASE_PROJECT_ID");
  });
});
