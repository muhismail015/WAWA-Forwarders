import { describe, expect, test } from "bun:test";
import type { ChannelStats } from "@/lib/channelStats";
import type { ScheduleItem } from "@/lib/schedules";
import { DEMO_CHANNELS } from "@/utils/constants/channels";
import { createDemoStore } from "./store";

const NOW = new Date(2026, 11, 22, 9, 0).getTime();
const JID = DEMO_CHANNELS[0]!.channel_jid;

const list = (store: ReturnType<typeof createDemoStore>, now = NOW) =>
  store.handle({ method: "GET", path: "/api/schedule" }, now).body as ScheduleItem[];

describe("createDemoStore: jadwal", () => {
  test("daftar awal urut waktu menurun dan memuat setiap status contoh", () => {
    const items = list(createDemoStore(NOW));
    const times = items.map((s) => s.scheduledAt);
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(new Set(items.map((s) => s.status))).toEqual(new Set(["pending", "failed", "posted"]));
  });

  test("tambah jadwal tersimpan sebagai menunggu milik pengunjung", () => {
    const store = createDemoStore(NOW);
    const res = store.handle(
      { method: "POST", path: "/api/schedule", body: { channelJid: JID, text: "Halo", mediaType: "none", scheduledAt: NOW + 3600_000 } },
      NOW,
    );
    expect(res.status).toBe(201);
    const created = list(store).find((s) => s.text === "Halo");
    expect(created).toMatchObject({ status: "pending", uid: "preview-user", channelJid: JID });
  });

  test("jadwal yang jatuh tempo berubah jadi terkirim", () => {
    const store = createDemoStore(NOW);
    store.handle({ method: "POST", path: "/api/schedule", body: { channelJid: JID, text: "Segera", scheduledAt: NOW + 60_000 } }, NOW);
    expect(list(store, NOW).find((s) => s.text === "Segera")?.status).toBe("pending");
    expect(list(store, NOW + 120_000).find((s) => s.text === "Segera")?.status).toBe("posted");
  });

  test("kirim ulang jadwal gagal mengembalikan status ke menunggu dan menghapus error", () => {
    const store = createDemoStore(NOW);
    const failed = list(store).find((s) => s.status === "failed")!;
    const res = store.handle({ method: "PUT", path: `/api/schedule/${failed.id}`, body: { scheduledAt: NOW + 120_000 } }, NOW);
    expect(res.status).toBe(200);
    const after = list(store).find((s) => s.id === failed.id)!;
    expect(after).toMatchObject({ status: "pending", errorMessage: undefined, text: failed.text });
  });

  test("edit dengan mediaUrl null mengosongkan media", () => {
    const store = createDemoStore(NOW);
    const withMedia = list(store).find((s) => s.status === "pending" && s.mediaUrl)!;
    store.handle(
      { method: "PUT", path: `/api/schedule/${withMedia.id}`, body: { text: "Tanpa gambar", mediaType: "none", mediaUrl: null, mediaKey: null, poll: null, scheduledAt: withMedia.scheduledAt } },
      NOW,
    );
    expect(list(store).find((s) => s.id === withMedia.id)).toMatchObject({ mediaType: "none", mediaUrl: undefined, text: "Tanpa gambar" });
  });

  test("jadwal terkirim tidak bisa diubah, dan hapus benar-benar menghapus", () => {
    const store = createDemoStore(NOW);
    const posted = list(store).find((s) => s.status === "posted")!;
    expect(store.handle({ method: "PUT", path: `/api/schedule/${posted.id}`, body: { text: "x" } }, NOW).status).toBe(400);
    expect(store.handle({ method: "DELETE", path: `/api/schedule/${posted.id}` }, NOW).status).toBe(200);
    expect(list(store).some((s) => s.id === posted.id)).toBe(false);
    expect(store.handle({ method: "DELETE", path: `/api/schedule/${posted.id}` }, NOW).status).toBe(404);
  });
});

describe("createDemoStore: upload, statistik, whitelist", () => {
  test("upload file memakai blob URL yang diberikan; upload URL harus http(s)", () => {
    const store = createDemoStore(NOW);
    const file = store.handle({ method: "POST", path: "/api/upload", file: { url: "blob:x", type: "image/png" } }, NOW);
    expect(file).toMatchObject({ status: 200, body: { mediaUrl: "blob:x" } });
    expect(store.handle({ method: "POST", path: "/api/upload/url", body: { url: "ftp://a" } }, NOW).status).toBe(400);
  });

  test("statistik mengikuti rentang hari dan hanya untuk saluran contoh", () => {
    const store = createDemoStore(NOW);
    const stats = store.handle({ method: "GET", path: `/api/stats/${encodeURIComponent(JID)}`, query: new URLSearchParams("days=7") }, NOW)
      .body as ChannelStats;
    expect(stats.days).toHaveLength(7);
    expect(stats.latest?.subscribers).toBe(stats.days.at(-1)!.subscribers);
    expect(stats.topPosts.length).toBeLessThanOrEqual(3);
    expect(store.handle({ method: "GET", path: "/api/stats/123@newsletter" }, NOW).status).toBe(404);
  });

  test("statistik contoh sama di setiap kunjungan", () => {
    const get = () => createDemoStore(NOW).handle({ method: "GET", path: `/api/stats/${JID}`, query: new URLSearchParams("days=30") }, NOW).body;
    expect(get()).toEqual(get());
  });

  test("whitelist: tambah, tolak duplikat, hapus", () => {
    const store = createDemoStore(NOW);
    const add = () => store.handle({ method: "POST", path: "/api/whitelist", body: { email: "baru@example.com" } }, NOW);
    expect(add().status).toBe(201);
    expect(add().status).toBe(409);
    const items = store.handle({ method: "GET", path: "/api/whitelist" }, NOW).body as { id: string; email: string }[];
    const added = items.find((w) => w.email === "baru@example.com")!;
    expect(store.handle({ method: "DELETE", path: `/api/whitelist/${added.id}` }, NOW).status).toBe(200);
  });

  test("endpoint lain ditolak dengan pesan mode preview", () => {
    const res = createDemoStore(NOW).handle({ method: "POST", path: "/api/stats/x/unknown/thing" }, NOW);
    expect(res.status).toBe(404);
  });
});
