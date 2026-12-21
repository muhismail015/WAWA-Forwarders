import { describe, expect, test } from "bun:test";
import { isChunkError, shouldAutoReload } from "./chunkError";

describe("isChunkError", () => {
  test("mengenali pesan error potongan JS dari webpack, Turbopack, dan import dinamis", () => {
    expect(isChunkError({ name: "ChunkLoadError", message: "Loading chunk 123 failed." })).toBe(true);
    expect(isChunkError({ name: "Error", message: "Loading CSS chunk 9 failed" })).toBe(true);
    expect(isChunkError({ name: "Error", message: "Failed to load chunk /_next/static/chunks/a.js" })).toBe(true);
    expect(isChunkError({ name: "TypeError", message: "Failed to fetch dynamically imported module: x.js" })).toBe(true);
  });
  test("error lain tidak dianggap error potongan JS", () => {
    expect(isChunkError({ name: "TypeError", message: "Cannot read properties of undefined" })).toBe(false);
    expect(isChunkError(null)).toBe(false);
  });
});

describe("shouldAutoReload", () => {
  test("pertama kali boleh, dalam semenit tidak, setelah semenit boleh lagi", () => {
    expect(shouldAutoReload(null, 1_000_000)).toBe(true);
    expect(shouldAutoReload(1_000_000, 1_030_000)).toBe(false);
    expect(shouldAutoReload(1_000_000, 1_061_000)).toBe(true);
  });
});
