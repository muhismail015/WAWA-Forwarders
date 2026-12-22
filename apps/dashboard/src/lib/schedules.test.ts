import { describe, expect, test } from "bun:test";
import { formatDayHeading, groupByDay } from "./schedules";

// Waktu lokal, supaya tes tidak bergantung zona waktu mesin
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const NOW = at(2026, 12, 22, 9);

describe("formatDayHeading", () => {
  test("hari relatif", () => {
    expect(formatDayHeading(at(2026, 12, 22, 23), NOW)).toBe("Hari ini");
    expect(formatDayHeading(at(2026, 12, 21, 1), NOW)).toBe("Kemarin");
    expect(formatDayHeading(at(2026, 12, 23, 5), NOW)).toBe("Besok");
  });
  test("hari lain memakai nama hari dan tanggal", () => {
    expect(formatDayHeading(at(2026, 12, 19), NOW)).toMatch(/19/);
  });
});

describe("groupByDay", () => {
  test("jadwal berurutan dikelompokkan per hari, urutan tetap", () => {
    const items = [at(2026, 12, 23, 5), at(2026, 12, 22, 20), at(2026, 12, 22, 4), at(2026, 12, 20, 8)].map(
      (scheduledAt, i) => ({ id: String(i), scheduledAt }),
    );
    expect(groupByDay(items).map((g) => g.items.map((x) => x.id))).toEqual([["0"], ["1", "2"], ["3"]]);
  });
  test("daftar kosong", () => expect(groupByDay([])).toEqual([]));
});
