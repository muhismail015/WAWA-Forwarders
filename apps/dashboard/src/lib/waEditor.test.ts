import { describe, expect, test } from "bun:test";
import { applyTextEdit, toggleInline, toggleLines } from "./waEditor";

// Hasil akhir teks + pilihan setelah edit diterapkan
const run = (value: string, start: number, end: number, edit: ReturnType<typeof toggleInline>) => {
  const next = applyTextEdit(value, edit);
  return { value: next, sel: next.slice(edit.selStart, edit.selEnd) };
};

describe("toggleInline", () => {
  test("membungkus pilihan dan memilih isinya", () => {
    const v = "Kajian subuh";
    expect(run(v, 0, 6, toggleInline(v, 0, 6, "*"))).toEqual({ value: "*Kajian* subuh", sel: "Kajian" });
  });

  test("spasi di tepi pilihan tidak ikut dibungkus (WhatsApp butuh penanda menempel)", () => {
    const v = "ayo kajian ";
    expect(run(v, 3, 11, toggleInline(v, 3, 11, "_")).value).toBe("ayo _kajian_ ");
  });

  test("klik lagi melepas format, baik penanda di luar maupun di dalam pilihan", () => {
    const v = "*Kajian* subuh";
    expect(run(v, 1, 7, toggleInline(v, 1, 7, "*"))).toEqual({ value: "Kajian subuh", sel: "Kajian" });
    expect(run(v, 0, 8, toggleInline(v, 0, 8, "*"))).toEqual({ value: "Kajian subuh", sel: "Kajian" });
  });

  test("pilihan banyak baris dibungkus per baris, baris kosong dilewati", () => {
    const v = "satu\n\ndua";
    expect(run(v, 0, v.length, toggleInline(v, 0, v.length, "~")).value).toBe("~satu~\n\n~dua~");
  });

  test("tanpa pilihan: sisipkan sepasang penanda dengan kursor di tengah", () => {
    const edit = toggleInline("ab", 1, 1, "```");
    expect(applyTextEdit("ab", edit)).toBe("a``````b");
    expect([edit.selStart, edit.selEnd]).toEqual([4, 4]);
  });
});

describe("toggleLines", () => {
  test("daftar simbol untuk semua baris yang tersentuh pilihan", () => {
    const v = "Bawa:\nmukena\nsajadah";
    expect(applyTextEdit(v, toggleLines(v, 8, v.length, "bullet"))).toBe("Bawa:\n- mukena\n- sajadah");
  });

  test("daftar nomor berurutan, baris kosong tidak diberi nomor", () => {
    const v = "satu\n\ndua\ntiga";
    expect(applyTextEdit(v, toggleLines(v, 0, v.length, "number"))).toBe("1. satu\n\n2. dua\n3. tiga");
  });

  test("klik lagi menghapus penanda; jenis lain diganti, bukan ditumpuk", () => {
    const v = "- a\n- b";
    expect(applyTextEdit(v, toggleLines(v, 0, v.length, "bullet"))).toBe("a\nb");
    expect(applyTextEdit(v, toggleLines(v, 0, v.length, "number"))).toBe("1. a\n2. b");
    expect(applyTextEdit("1. a", toggleLines("1. a", 0, 0, "quote"))).toBe("> a");
  });

  test("kursor di baris kosong: penanda disisipkan dan kursor di akhir", () => {
    const edit = toggleLines("judul\n", 6, 6, "bullet");
    expect(applyTextEdit("judul\n", edit)).toBe("judul\n- ");
    expect([edit.selStart, edit.selEnd]).toEqual([8, 8]);
  });

  test("pilihan yang berakhir di awal baris tidak ikut mengubah baris itu", () => {
    const v = "a\nb";
    expect(applyTextEdit(v, toggleLines(v, 0, 2, "quote"))).toBe("> a\nb");
  });
});
