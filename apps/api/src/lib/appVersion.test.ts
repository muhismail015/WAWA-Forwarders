import { describe, expect, test } from "bun:test";
import { resolveVersion } from "./appVersion";

describe("resolveVersion", () => {
  test("pakai tag rilis dari CI (tanpa awalan v)", () => {
    expect(resolveVersion("v0.2.0", "1.1.0")).toBe("0.2.0");
    expect(resolveVersion("v0.2.0-dev.3", "1.1.0")).toBe("0.2.0-dev.3");
  });

  test("tanpa tag (lokal) → versi package.json", () => {
    expect(resolveVersion(undefined, "1.1.0")).toBe("1.1.0");
    expect(resolveVersion("  ", "1.1.0")).toBe("1.1.0");
  });

  test("keduanya kosong → 0.0.0", () => {
    expect(resolveVersion(undefined, undefined)).toBe("0.0.0");
  });
});
