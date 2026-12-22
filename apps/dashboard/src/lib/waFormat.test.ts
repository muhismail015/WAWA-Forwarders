import { describe, expect, test } from "bun:test";
import { parseWa } from "./waFormat";

describe("parseWa", () => {
  test("teks biasa tetap utuh, termasuk baris baru", () => {
    expect(parseWa("Halo\nsemua")).toEqual(["Halo\nsemua"]);
  });

  test("tebal, miring, coret, dan monospace", () => {
    expect(parseWa("*Kajian* _pagi_ ~batal~ ```kode```")).toEqual([
      { type: "b", children: ["Kajian"] },
      " ",
      { type: "i", children: ["pagi"] },
      " ",
      { type: "s", children: ["batal"] },
      " ",
      { type: "code", text: "kode" },
    ]);
  });

  test("format bertumpuk", () => {
    expect(parseWa("*tebal _miring_*")).toEqual([{ type: "b", children: ["tebal ", { type: "i", children: ["miring"] }] }]);
  });

  test("penanda di tengah kata, tanpa penutup, atau berspasi tidak diformat", () => {
    expect(parseWa("2*3*4")).toEqual(["2*3*4"]);
    expect(parseWa("*belum ditutup")).toEqual(["*belum ditutup"]);
    expect(parseWa("* bukan tebal *")).toEqual(["* bukan tebal *"]);
    expect(parseWa("snake_case_name")).toEqual(["snake_case_name"]);
  });

  test("penanda tidak melewati baris baru", () => {
    expect(parseWa("*satu\ndua*")).toEqual(["*satu\ndua*"]);
  });

  test("link http(s) jadi node link, tanda baca penutup tidak ikut", () => {
    expect(parseWa("Dengar di https://contoh.com/lagu?id=1.")).toEqual([
      "Dengar di ",
      { type: "link", href: "https://contoh.com/lagu?id=1" },
      ".",
    ]);
  });

  test("tanda baca sesudah penutup tetap diformat", () => {
    expect(parseWa("ini *penting*!")).toEqual(["ini ", { type: "b", children: ["penting"] }, "!"]);
  });
});
