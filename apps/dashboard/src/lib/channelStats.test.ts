import { describe, expect, test } from "bun:test";
import { niceTicks, shortDate, subscriberChange, sumNewViews, type StatsDay } from "./channelStats";

const day = (date: string, subscribers: number | null, newViews: number | null): StatsDay => ({
  date,
  subscribers,
  totalViews: null,
  newViews,
});

describe("niceTicks", () => {
  test("angka bulat untuk sumbu, mulai dari 0", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(124)).toEqual([0, 50, 100, 150]);
    expect(niceTicks(1000)).toEqual([0, 250, 500, 750, 1000]);
  });
});

describe("shortDate", () => {
  test("tanggal + bulan singkat bahasa Indonesia", () => {
    expect(shortDate("2026-12-20")).toBe("20 Des");
    expect(shortDate("2027-01-05")).toBe("5 Jan");
  });
});

describe("sumNewViews", () => {
  test("jumlah hari yang punya data; null bila tidak ada sama sekali", () => {
    expect(sumNewViews([day("2026-12-20", 3, null), day("2026-12-21", 3, 5), day("2026-12-22", 3, 7)])).toBe(12);
    expect(sumNewViews([day("2026-12-20", 3, null)])).toBeNull();
  });
});

describe("subscriberChange", () => {
  test("selisih pengikut terakhir dengan hari pertama yang diketahui dalam rentang", () => {
    expect(
      subscriberChange([day("2026-12-20", null, null), day("2026-12-21", 3, null), day("2026-12-22", 5, null)]),
    ).toEqual({ delta: 2, since: "2026-12-21" });
  });
  test("null bila kurang dari 2 hari yang diketahui", () => {
    expect(subscriberChange([day("2026-12-22", 5, null)])).toBeNull();
    expect(subscriberChange([day("2026-12-21", null, null), day("2026-12-22", 5, null)])).toBeNull();
  });
});
