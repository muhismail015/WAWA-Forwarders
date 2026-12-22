import { describe, expect, test } from "bun:test";
import {
  buildChannelSeries,
  jakartaDate,
  kindToMediaType,
  messageIdsFromResult,
  summarizeSnapshotMessage,
  parseStatsJids,
  statsCollections,
  summarizePost,
  type ChannelPost,
  type ChannelSnapshot,
} from "./channelStats";

const JID = "120363000000000000@newsletter";
const DAY = 24 * 60 * 60 * 1000;
// 2026-12-20 03:00 WIB = 2026-12-19T20:00:00Z
const T0 = Date.UTC(2026, 11, 19, 20, 0, 0);

const msg = (
  id: string,
  ts: number,
  views: number | null,
  reactions: number[] = [],
): ChannelSnapshot["messages"][number] => ({
  serverId: id,
  messageId: id,
  timestamp: Math.floor(ts / 1000),
  type: "text",
  views,
  reactions: reactions.map((count, i) => ({ code: ["👍", "❤️", "🙏"][i]!, count })),
});

const snap = (date: string, fetchedAt: number, subscribers: number | null, messages: ReturnType<typeof msg>[]) =>
  ({ channelJid: JID, date, subscribers, fetchedAt, messages }) as ChannelSnapshot;

describe("statsCollections", () => {
  test("production memakai koleksi asli, selain itu _dev", () => {
    expect(statsCollections("production")).toEqual({ posts: "channel_posts", stats: "channel_stats" });
    expect(statsCollections("staging")).toEqual({ posts: "channel_posts_dev", stats: "channel_stats_dev" });
    expect(statsCollections(undefined)).toEqual({ posts: "channel_posts_dev", stats: "channel_stats_dev" });
  });
});

describe("parseStatsJids", () => {
  test("pisah koma, buang spasi, kosong, dan yang bukan @newsletter", () => {
    expect(parseStatsJids(` ${JID} , ,123@g.us,${JID}`)).toEqual([JID]);
    expect(parseStatsJids(undefined)).toEqual([]);
  });
});

describe("jakartaDate", () => {
  test("tanggal mengikuti WIB, bukan UTC", () => {
    expect(jakartaDate(Date.UTC(2026, 11, 21, 18, 30))).toBe("2026-12-22");
    expect(jakartaDate(Date.UTC(2026, 11, 21, 16, 59))).toBe("2026-12-21");
  });
});

describe("messageIdsFromResult", () => {
  test("pakai messageIds dari gateway baru, jatuh ke data.key.id untuk gateway lama", () => {
    expect(messageIdsFromResult({ messageIds: ["A", "B"], data: { key: { id: "B" } } })).toEqual(["A", "B"]);
    expect(messageIdsFromResult({ data: { key: { id: "C" } } })).toEqual(["C"]);
    expect(messageIdsFromResult({})).toEqual([]);
  });
});

describe("summarizePost", () => {
  test("polling, teks dipotong 120 karakter, media tanpa teks", () => {
    expect(
      summarizePost({ mediaType: "poll", text: "", poll: { question: "Hadir?", options: ["Ya", "Tidak"], multiple: false } }),
    ).toBe("Polling: Hadir?");
    expect(summarizePost({ mediaType: "none", text: "x".repeat(150) })).toBe(`${"x".repeat(119)}…`);
    expect(summarizePost({ mediaType: "none", text: "  Halo\n dunia " })).toBe("Halo dunia");
    expect(summarizePost({ mediaType: "audio", text: "" })).toBe("Pesan suara");
    expect(summarizePost({ mediaType: "image", text: "" })).toBe("Foto");
  });
});

describe("buildChannelSeries", () => {
  const posts: ChannelPost[] = [
    {
      messageId: "B",
      channelJid: JID,
      scheduleId: "s1",
      mediaType: "poll",
      summary: "Polling: Hadir?",
      createdByName: "Budi",
      postedAt: T0 - DAY,
    },
  ];

  test("view baru per hari: selisih pesan lama + seluruh view pesan baru; hari pertama null", () => {
    const series = buildChannelSeries(
      [
        snap("2026-12-20", T0, 3, [msg("A", T0 - 2 * DAY, 10), msg("B", T0 - DAY, 4)]),
        // C baru terbit setelah snapshot kemarin; A naik 5, B naik 2
        snap("2026-12-21", T0 + DAY, 4, [msg("A", T0 - 2 * DAY, 15), msg("B", T0 - DAY, 6), msg("C", T0 + DAY / 2, 7)]),
      ],
      posts,
      { now: T0 + DAY, days: 30 },
    );
    expect(series.days).toEqual([
      { date: "2026-12-20", subscribers: 3, totalViews: 14, newViews: null },
      { date: "2026-12-21", subscribers: 4, totalViews: 28, newViews: 14 },
    ]);
    expect(series.latest).toEqual({ date: "2026-12-21", subscribers: 4, fetchedAt: T0 + DAY });
  });

  test("hari bolong: view baru null, bukan akumulasi beberapa hari", () => {
    const series = buildChannelSeries(
      [snap("2026-12-20", T0, 3, [msg("A", T0 - DAY, 10)]), snap("2026-12-22", T0 + 2 * DAY, 3, [msg("A", T0 - DAY, 30)])],
      [],
      { now: T0 + 2 * DAY, days: 30 },
    );
    expect(series.days.map((d) => d.newViews)).toEqual([null, null]);
  });

  test("view null dari WhatsApp tidak dihitung sebagai 0 dan tidak memunculkan selisih", () => {
    const series = buildChannelSeries(
      [
        snap("2026-12-20", T0, 3, [msg("A", T0 - DAY, null)]),
        snap("2026-12-21", T0 + DAY, 3, [msg("A", T0 - DAY, 5)]),
      ],
      [],
      { now: T0 + DAY, days: 30 },
    );
    expect(series.days[0]!.totalViews).toBeNull();
    expect(series.days[1]!.newViews).toBe(0);
  });

  test("postingan teratas: urut view dari snapshot terakhir, maks 5, beri nama dari channel_posts", () => {
    const messages = ["A", "B", "C", "D", "E", "F"].map((id, i) => msg(id, T0 - DAY, (i + 1) * 10, [i]));
    const series = buildChannelSeries([snap("2026-12-21", T0 + DAY, 4, messages)], posts, { now: T0 + DAY, days: 30 });
    expect(series.topPosts.map((p) => p.messageId)).toEqual(["F", "E", "D", "C", "B"]);
    const b = series.topPosts.find((p) => p.messageId === "B")!;
    expect(b).toMatchObject({ views: 20, reactions: 1, summary: "Polling: Hadir?", mediaType: "poll", createdByName: "Budi" });
    expect(series.topPosts[0]).toMatchObject({ summary: null, createdByName: null });
  });

  test("postingan di luar rentang hari tidak masuk daftar teratas; view null dilewati", () => {
    const series = buildChannelSeries(
      [snap("2026-12-21", T0 + DAY, 4, [msg("OLD", T0 - 40 * DAY, 999), msg("N", T0, null), msg("OK", T0, 3)])],
      [],
      { now: T0 + DAY, days: 30 },
    );
    expect(series.topPosts.map((p) => p.messageId)).toEqual(["OK"]);
  });

  test("tanpa snapshot: series kosong", () => {
    expect(buildChannelSeries([], [], { now: T0, days: 30 })).toEqual({
      latest: null,
      days: [],
      posts: [],
      topPosts: [],
      reactionTotals: [],
    });
  });

  test("posts: semua postingan dalam rentang, view null di akhir, isi dari WhatsApp bila tanpa catatan", () => {
    const messages = [
      { ...msg("X", T0, null), kind: "image", text: "Poster  kajian" },
      { ...msg("Y", T0, 5), kind: "poll", text: "Hadir?" },
      { ...msg("B", T0, 7), kind: "text", text: "isi WA diabaikan" },
      msg("Z", T0, 2),
    ];
    const series = buildChannelSeries([snap("2026-12-21", T0 + DAY, 4, messages)], posts, { now: T0 + DAY, days: 30 });
    expect(series.posts.map((p) => p.messageId)).toEqual(["B", "Y", "Z", "X"]);
    expect(series.posts.find((p) => p.messageId === "B")).toMatchObject({ summary: "Polling: Hadir?", recorded: true });
    expect(series.posts.find((p) => p.messageId === "Y")).toMatchObject({
      summary: "Polling: Hadir?",
      mediaType: "poll",
      recorded: false,
    });
    expect(series.posts.find((p) => p.messageId === "X")).toMatchObject({ summary: "Poster kajian", mediaType: "image" });
    // Snapshot lama tanpa kind/text
    expect(series.posts.find((p) => p.messageId === "Z")).toMatchObject({ summary: null, mediaType: null, recorded: false });
    expect(series.topPosts.map((p) => p.messageId)).toEqual(["B", "Y", "Z"]);
  });

  test("reactionTotals: dijumlah per emoji, terbanyak dulu, hanya dalam rentang", () => {
    const series = buildChannelSeries(
      [snap("2026-12-21", T0 + DAY, 4, [msg("A", T0, 1, [1, 4]), msg("B", T0, 1, [2]), msg("OLD", T0 - 40 * DAY, 1, [9])])],
      [],
      { now: T0 + DAY, days: 30 },
    );
    expect(series.reactionTotals).toEqual([
      { code: "❤️", count: 4 },
      { code: "👍", count: 3 },
    ]);
  });
});

describe("summarizeSnapshotMessage / kindToMediaType", () => {
  test("polling diberi awalan, teks kosong jadi null, jenis tak dikenal null", () => {
    expect(summarizeSnapshotMessage({ kind: "poll", text: "Hadir?" })).toBe("Polling: Hadir?");
    expect(summarizeSnapshotMessage({ kind: "image", text: "  " })).toBeNull();
    expect(summarizeSnapshotMessage({ kind: "text", text: "a".repeat(300) })!.length).toBe(120);
    expect(kindToMediaType("text")).toBe("none");
    expect(kindToMediaType("other")).toBeNull();
    expect(kindToMediaType(undefined)).toBeNull();
  });
});
