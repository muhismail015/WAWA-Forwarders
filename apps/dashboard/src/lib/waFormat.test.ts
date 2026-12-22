import { describe, expect, test } from "bun:test";
import { parseWa, parseWaBlocks, stripWa } from "./waFormat";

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

describe("parseWa: kode sebaris", () => {
  test("`kode` dengan satu backtick jadi monospace, ``` tetap blok", () => {
    expect(parseWa("pakai `npm` dan ```x```")).toEqual([
      "pakai ",
      { type: "code", text: "npm" },
      " dan ",
      { type: "code", text: "x" },
    ]);
  });
});

describe("parseWaBlocks", () => {
  test("daftar simbol, nomor, dan kutipan dikelompokkan per baris berurutan", () => {
    expect(parseWaBlocks("Bawa:\n- *mukena*\n* sajadah\n1. datang\n2. duduk\n> ingat\nSelesai")).toEqual([
      { type: "text", nodes: ["Bawa:"] },
      { type: "ul", items: [[{ type: "b", children: ["mukena"] }], ["sajadah"]] },
      { type: "ol", items: [{ n: "1", nodes: ["datang"] }, { n: "2", nodes: ["duduk"] }] },
      { type: "quote", lines: [["ingat"]] },
      { type: "text", nodes: ["Selesai"] },
    ]);
  });

  test("baris kosong tetap di blok teks; tanpa spasi bukan daftar", () => {
    expect(parseWaBlocks("a\n\n-b\n*tebal*")).toEqual([
      { type: "text", nodes: ["a\n\n-b\n", { type: "b", children: ["tebal"] }] },
    ]);
  });
});

describe("stripWa", () => {
  test("penanda inline dan baris dibuang, isi tetap", () => {
    expect(stripWa("*Kajian Subuh* bersama _Ustadz_ ~x~ `kode`")).toBe("Kajian Subuh bersama Ustadz x kode");
    expect(stripWa("Bawa:\n- mukena\n* sajadah\n1. datang\n> ingat")).toBe("Bawa:\nmukena\nsajadah\ndatang\ningat");
  });

  test("bintang yang bukan format tidak diubah", () => {
    expect(stripWa("2*3*4 dan *belum ditutup")).toBe("2*3*4 dan *belum ditutup");
    expect(stripWa("cek https://contoh.com/a_b_c")).toBe("cek https://contoh.com/a_b_c");
  });
});
