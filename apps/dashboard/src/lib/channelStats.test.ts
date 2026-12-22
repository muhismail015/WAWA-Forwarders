import { describe, expect, test } from "bun:test";
import {
  averageViews,
  averageViewsByType,
  postsOf,
  postTitle,
  shortDate,
  shortDateTime,
  sortPosts,
  subscriberChange,
  sumNewViews,
  totalReactions,
  type ChannelStats,
  type PostStats,
  type StatsDay,
} from "./channelStats";

const day = (date: string, subscribers: number | null, newViews: number | null): StatsDay => ({
  date,
  subscribers,
  totalViews: null,
  newViews,
});

const post = (id: string, over: Partial<PostStats> = {}): PostStats => ({
  messageId: id,
  timestamp: 1766346660, // 2026-12-22 02.51 WIB
  type: "text",
  views: 1,
  reactions: 0,
  summary: null,
  mediaType: null,
  createdByName: null,
  ...over,
});

describe("shortDate / shortDateTime", () => {
  test("tanggal + bulan singkat bahasa Indonesia", () => {
    expect(shortDate("2026-12-20")).toBe("20 Des");
    expect(shortDate("2027-01-05")).toBe("5 Jan");
  });
  test("jam dalam WIB", () => {
    expect(shortDateTime(1766346660)).toBe("22 Des 02.51");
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

describe("postsOf", () => {
  test("pakai posts dari API P24, jatuh ke topPosts untuk API P23", () => {
    const base: ChannelStats = { jid: "x", tracked: true, latest: null, days: [], topPosts: [{ ...post("T"), views: 1 }] };
    expect(postsOf(base).map((p) => p.messageId)).toEqual(["T"]);
    expect(postsOf({ ...base, posts: [post("A"), post("B")] }).map((p) => p.messageId)).toEqual(["A", "B"]);
  });
});

describe("agregat postingan", () => {
  const posts = [
    post("A", { views: 10, reactions: 2, mediaType: "image" }),
    post("B", { views: 4, reactions: 5, mediaType: "image" }),
    post("C", { views: 9, mediaType: "audio" }),
    post("D", { views: null, mediaType: "none" }),
    post("E", { views: 3 }),
  ];
  test("rata-rata view mengabaikan view null", () => {
    expect(averageViews(posts)).toBe(Math.round(26 / 4));
    expect(averageViews([post("X", { views: null })])).toBeNull();
  });
  test("total reaksi", () => expect(totalReactions(posts)).toBe(7));
  test("rata-rata per jenis: hanya jenis diketahui yang punya view, terbesar dulu", () => {
    expect(averageViewsByType(posts)).toEqual([
      { label: "Pesan suara", average: 9, count: 1 },
      { label: "Foto", average: 7, count: 2 },
    ]);
  });
  test("urutkan view, reaksi, terbaru", () => {
    const timed = posts.map((p, i) => ({ ...p, timestamp: 1000 + i }));
    expect(sortPosts(timed, "views").map((p) => p.messageId)).toEqual(["A", "C", "B", "E", "D"]);
    expect(sortPosts(timed, "reactions").map((p) => p.messageId)).toEqual(["B", "A", "E", "D", "C"]);
    expect(sortPosts(timed, "recent").map((p) => p.messageId)).toEqual(["E", "D", "C", "B", "A"]);
  });
});

describe("postTitle", () => {
  test("ringkasan apa adanya", () => expect(postTitle(post("A", { summary: "Halo" }))).toEqual({ text: "Halo", muted: false }));
  test("penanda format WhatsApp dibuang", () =>
    expect(postTitle(post("A", { summary: "*Info* _pagi_" }))).toEqual({ text: "Info pagi", muted: false }));
  test("jenis diketahui tanpa teks", () =>
    expect(postTitle(post("A", { mediaType: "image" }))).toEqual({ text: "Foto tanpa keterangan", muted: true }));
  test("tanpa isi: jenis dari WhatsApp + waktu kirim, supaya baris bisa dibedakan", () => {
    expect(postTitle(post("A", { type: "media" }))).toEqual({ text: "Postingan media, 22 Des 02.51", muted: true });
    expect(postTitle(post("A", { type: null, timestamp: null }))).toEqual({ text: "Postingan", muted: true });
  });
});
