import type { ChannelStats, PostStats, StatsDay } from "@/lib/channelStats";
import type { MediaType, PollData, ScheduleItem } from "@/lib/schedules";
import { DEMO_CHANNELS } from "@/utils/constants/channels";
import { createDemoWa } from "./waSession";

// Data contoh untuk mode preview /preview (design.md §16 / P26).
// Meniru balasan API (apps/api) secukupnya untuk halaman dashboard, sepenuhnya di memori browser:
// tidak ada yang dikirim ke API, Firestore, atau WhatsApp. Kembali ke awal saat halaman dimuat ulang.

export const DEMO_USER_ID = "preview-user";
// Domain email contoh. Sengaja bukan domain yayasan, supaya tidak ada alamat yang tampak asli.
export const DEMO_EMAIL_DOMAIN = "example.com";
export const DEMO_USER_EMAIL = `pengunjung.preview@${DEMO_EMAIL_DOMAIN}`;
export const DEMO_USER_NAME = "Pengunjung Preview";

export type DemoRequest = {
  method: string;
  path: string; // tanpa query, mis. "/api/schedule/abc"
  query?: URLSearchParams;
  body?: unknown; // JSON yang sudah di-parse
  file?: { url: string; type: string }; // upload multipart, sudah jadi blob URL
};
export type DemoResponse = { status: number; body: unknown };

type WhitelistItem = { id: string; email: string; addedBy: string; createdAt: number };

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const [KAJIAN, KABAR] = DEMO_CHANNELS.map((c) => c.channel_jid) as [string, string];
const OTHER_STAFF = { uid: "preview-staf", createdBy: `staf.contoh@${DEMO_EMAIL_DOMAIN}`, createdByName: "Staf Contoh" };
const ME = { uid: DEMO_USER_ID, createdBy: DEMO_USER_EMAIL, createdByName: DEMO_USER_NAME };

// Jam bulat terdekat, supaya jadwal contoh tampil rapi ("05.00", bukan "05.13")
function at(now: number, offsetMs: number, hour?: number): number {
  const d = new Date(now + offsetMs);
  if (hour !== undefined) d.setHours(hour, 0, 0, 0);
  else d.setMinutes(0, 0, 0);
  return d.getTime();
}

function seedSchedules(now: number): ScheduleItem[] {
  const item = (
    id: string,
    channelJid: string,
    scheduledAt: number,
    status: ScheduleItem["status"],
    who: typeof ME,
    content: { text?: string; mediaType?: MediaType; mediaUrl?: string; poll?: PollData; errorMessage?: string },
  ): ScheduleItem => ({
    id,
    channelJid,
    scheduledAt,
    status,
    text: content.text ?? "",
    mediaType: content.mediaType ?? "none",
    mediaUrl: content.mediaUrl,
    mediaKey: content.mediaUrl ? `preview/${id}` : undefined,
    poll: content.poll ?? null,
    errorMessage: content.errorMessage,
    updatedAt: status === "posted" ? scheduledAt + 4000 : undefined,
    createdByPhoto: null,
    ...who,
  });

  return [
    item("p-01", KAJIAN, at(now, DAY, 5), "pending", ME, {
      text: "*Kajian Subuh* bersama Ustadz contoh.\nTema: _Menjaga lisan di media sosial_.\n\nSampai jumpa di saluran ini pukul 05.30.",
    }),
    item("p-02", KABAR, at(now, 3 * HOUR), "pending", OTHER_STAFF, {
      mediaType: "poll",
      poll: { question: "Kegiatan bakti sosial bulan depan enaknya hari apa?", options: ["Sabtu pagi", "Ahad pagi", "Ahad sore"], multiple: false },
    }),
    item("p-03", KAJIAN, at(now, 2 * DAY, 19), "pending", OTHER_STAFF, {
      mediaType: "image",
      mediaUrl: "/demo/post-pagi.svg",
      text: "Poster kajian pekan ini. Silakan dibagikan ke keluarga dan teman.",
    }),
    item("p-04", KABAR, at(now, -2 * HOUR), "failed", ME, {
      mediaType: "video",
      text: "Dokumentasi pembagian paket sembako.",
      errorMessage: "Contoh: video lebih dari 50 MB, unggah ulang versi yang lebih kecil.",
    }),
    item("p-05", KAJIAN, at(now, -5 * HOUR), "posted", ME, {
      text: "Pengingat: jangan lupa sedekah pagi hari ini. Sekecil apa pun tetap berarti.",
    }),
    item("p-06", KABAR, at(now, -DAY, 16), "posted", OTHER_STAFF, {
      mediaType: "image",
      mediaUrl: "/demo/post-pagi.svg",
      text: "Terima kasih untuk semua relawan yang hadir kemarin.",
    }),
    item("p-07", KAJIAN, at(now, -DAY, 5), "posted", ME, {
      mediaType: "audio",
      text: "Rekaman singkat kajian subuh tadi.",
    }),
    item("p-08", KABAR, at(now, -2 * DAY, 9), "posted", OTHER_STAFF, {
      mediaType: "poll",
      poll: { question: "Materi apa yang ingin dibahas pekan depan?", options: ["Fiqih harian", "Sirah", "Parenting"], multiple: true },
    }),
    item("p-09", KAJIAN, at(now, -3 * DAY, 5), "posted", ME, {
      text: "Ringkasan kajian: tiga adab sebelum berbicara. Baca selengkapnya di catatan saluran.",
    }),
  ];
}

function seedWhitelist(now: number): WhitelistItem[] {
  return [
    { id: "w-1", email: `staf.satu@${DEMO_EMAIL_DOMAIN}`, addedBy: DEMO_USER_EMAIL, createdAt: now - 20 * DAY },
    { id: "w-2", email: `staf.dua@${DEMO_EMAIL_DOMAIN}`, addedBy: DEMO_USER_EMAIL, createdAt: now - 9 * DAY },
    { id: "w-3", email: `relawan@${DEMO_EMAIL_DOMAIN}`, addedBy: DEMO_USER_EMAIL, createdAt: now - 2 * DAY },
  ];
}

// PRNG kecil (mulberry32) supaya angka statistik contoh sama di setiap kunjungan
function random(seed: string) {
  let s = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761), 1) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WIB = 7 * HOUR;
const wibDate = (ts: number) => new Date(ts + WIB).toISOString().slice(0, 10);

const EXTRA_POSTS = [
  "Jadwal kajian rutin bulan ini sudah keluar.",
  "Doa pagi untuk memulai hari.",
  "Foto kegiatan santunan anak yatim.",
  "Info pendaftaran relawan baru.",
  "Kutipan hikmah hari Jumat.",
  "Laporan singkat donasi pekan ini.",
];

function buildStats(jid: string, days: number, now: number, schedules: ScheduleItem[]): ChannelStats {
  const rand = random(jid);
  const base = jid === KAJIAN ? 1840 : 960;
  const all: StatsDay[] = [];
  let subscribers = base;
  let totalViews = base * 40;
  for (let i = 89; i >= 0; i--) {
    subscribers += Math.round(rand() * 9) - 1;
    const newViews = Math.round(subscribers * (0.08 + rand() * 0.1));
    totalViews += newViews;
    all.push({ date: wibDate(now - i * DAY), subscribers, totalViews, newViews });
  }
  const range = all.slice(-days);

  // Postingan: yang terkirim dari jadwal contoh, ditambah postingan lama tanpa catatan jadwal
  const fromSchedules: PostStats[] = schedules
    .filter((s) => s.channelJid === jid && s.status === "posted")
    .map((s) => ({
      messageId: `m-${s.id}`,
      timestamp: Math.floor(s.scheduledAt / 1000),
      type: s.mediaType,
      views: Math.round(subscribers * (0.3 + rand() * 0.4)),
      reactions: Math.round(rand() * 40),
      summary: s.mediaType === "poll" ? `Polling: ${s.poll?.question ?? ""}` : s.text || null,
      mediaType: s.mediaType,
      createdByName: s.createdByName ?? null,
      recorded: true,
    }));
  const older: PostStats[] = EXTRA_POSTS.map((summary, i) => ({
    messageId: `m-${jid}-${i}`,
    timestamp: Math.floor((now - (4 + i * 5) * DAY) / 1000),
    type: i % 3 === 2 ? "image" : "none",
    views: Math.round(subscribers * (0.25 + rand() * 0.5)),
    reactions: Math.round(rand() * 60),
    summary,
    mediaType: (i % 3 === 2 ? "image" : "none") as MediaType,
    createdByName: null,
    recorded: false,
  }));
  const since = now / 1000 - days * 86400;
  const posts = [...fromSchedules, ...older].filter((p) => (p.timestamp ?? 0) >= since);
  const topPosts = [...posts].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 3) as ChannelStats["topPosts"];
  const reactions = posts.reduce((sum, p) => sum + p.reactions, 0);

  const today = new Date(now + WIB);
  today.setUTCHours(3, 0, 0, 0);
  return {
    jid,
    tracked: true,
    latest: { date: wibDate(now), subscribers, fetchedAt: today.getTime() - WIB },
    days: range,
    topPosts,
    posts,
    reactionTotals: [
      { code: "❤️", count: Math.round(reactions * 0.45) },
      { code: "🤲", count: Math.round(reactions * 0.3) },
      { code: "👍", count: Math.round(reactions * 0.25) },
    ],
  };
}

const json = (status: number, body: unknown): DemoResponse => ({ status, body });
const notFound = json(404, { error: "Data contoh tidak ditemukan." });

export function createDemoStore(createdAt = Date.now()) {
  let schedules = seedSchedules(createdAt);
  let whitelist = seedWhitelist(createdAt);
  let counter = 0;
  const wa = createDemoWa(createdAt);
  const nextId = (prefix: string) => `${prefix}-baru-${++counter}`;

  // Jadwal contoh yang jatuh tempo dianggap terkirim, seperti cron API tiap menit
  const settle = (now: number) => {
    schedules = schedules.map((s) =>
      s.status === "pending" && s.scheduledAt <= now ? { ...s, status: "posted", updatedAt: now } : s,
    );
  };

  function handle(req: DemoRequest, now = Date.now()): DemoResponse {
    const method = req.method.toUpperCase();
    const parts = req.path.split("/").filter(Boolean); // ["api", "schedule", ":id"]
    if (parts[0] !== "api") return notFound;
    const [, resource, id, action] = parts;
    const body = (req.body ?? {}) as Record<string, unknown>;

    if (resource === "info") return json(200, { version: "preview" });

    if (resource === "schedule") {
      settle(now);
      if (!id) {
        if (method === "GET") return json(200, [...schedules].sort((a, b) => b.scheduledAt - a.scheduledAt));
        if (method === "POST") {
          const created: ScheduleItem = {
            id: nextId("jadwal"),
            channelJid: String(body.channelJid ?? KAJIAN),
            text: String(body.text ?? ""),
            mediaType: (body.mediaType as MediaType) ?? "none",
            mediaUrl: (body.mediaUrl as string | null) ?? undefined,
            mediaKey: (body.mediaKey as string | null) ?? undefined,
            poll: (body.poll as PollData | null) ?? null,
            scheduledAt: Number(body.scheduledAt) || now,
            status: "pending",
            createdByPhoto: null,
            ...ME,
          };
          schedules = [created, ...schedules];
          return json(201, created);
        }
      }
      const index = schedules.findIndex((s) => s.id === id);
      const current = schedules[index];
      if (!current) return notFound;
      if (method === "GET") return json(200, current);
      if (method === "DELETE") {
        schedules = schedules.filter((s) => s.id !== id);
        return json(200, { success: true });
      }
      if (method === "PUT" || (method === "POST" && action === "cancel")) {
        if (current.status !== "pending" && current.status !== "failed") {
          return json(400, { error: "Jadwal hanya bisa diubah saat menunggu atau gagal." });
        }
        // Field yang dikirim menimpa nilai lama; null berarti dikosongkan (mis. media dihapus)
        const pick = <K extends "text" | "mediaType" | "mediaUrl" | "mediaKey" | "scheduledAt">(key: K) =>
          (key in body ? (body[key] ?? undefined) : current[key]) as ScheduleItem[K];
        const updated: ScheduleItem =
          action === "cancel"
            ? { ...current, status: "cancelled" }
            : {
                ...current,
                text: pick("text") ?? "",
                mediaType: pick("mediaType") ?? "none",
                mediaUrl: pick("mediaUrl"),
                mediaKey: pick("mediaKey"),
                poll: "poll" in body ? ((body.poll as PollData | null) ?? null) : current.poll,
                scheduledAt: Number(pick("scheduledAt")) || current.scheduledAt,
                // Sama dengan API: menyimpan ulang mengembalikan status ke menunggu
                status: "pending",
                errorMessage: undefined,
              };
        schedules = schedules.map((s, i) => (i === index ? updated : s));
        return json(200, updated);
      }
    }

    if (resource === "upload" && method === "POST") {
      if (id === "url") {
        const url = typeof body.url === "string" ? body.url.trim() : "";
        if (!/^https?:\/\//.test(url)) return json(400, { error: "URL media harus diawali http:// atau https://." });
        return json(200, { mediaUrl: url, mediaKey: nextId("preview/url") });
      }
      if (!req.file) return json(400, { error: "Pilih file dulu." });
      return json(200, { mediaUrl: req.file.url, mediaKey: nextId("preview/file") });
    }

    if (resource === "stats" && id) {
      const jid = decodeURIComponent(id);
      if (!DEMO_CHANNELS.some((c) => c.channel_jid === jid)) return notFound;
      const days = Number(req.query?.get("days")) || 30;
      settle(now);
      return json(200, buildStats(jid, Math.min(Math.max(days, 1), 90), now, schedules));
    }

    if (resource === "whitelist") {
      if (id === "check") return json(200, { isWhitelisted: true });
      if (!id && method === "GET") return json(200, whitelist);
      if (!id && method === "POST") {
        const email = String(body.email ?? "").trim().toLowerCase();
        if (!email) return json(400, { error: "Email wajib diisi." });
        if (whitelist.some((w) => w.email === email)) return json(409, { error: `${email} sudah ada di whitelist.` });
        whitelist = [...whitelist, { id: nextId("w"), email, addedBy: DEMO_USER_EMAIL, createdAt: now }];
        return json(201, { success: true });
      }
      if (id && method === "DELETE") {
        if (!whitelist.some((w) => w.id === id)) return notFound;
        whitelist = whitelist.filter((w) => w.id !== id);
        return json(200, { success: true });
      }
    }

    // Koneksi WhatsApp (design.md §20 / P30): /api/wa/status, /api/wa/session[/aksi]
    if (resource === "wa") {
      if (id === "status" && method === "GET") return json(200, wa.status(now));
      if (id === "session" && !action && method === "GET") return json(200, wa.session(now));
      if (id === "session" && method === "POST") {
        const result =
          action === "pairing"
            ? wa.pairing(String(body.number ?? ""), now)
            : action === "restart"
              ? wa.restart(now)
              : action === "logout"
                ? wa.logout(now)
                : action === "simulate-scan"
                  ? wa.simulateScan(now)
                  : null;
        if (result) return json(result.status, result.body);
      }
    }

    return json(404, { error: "Fitur ini tidak tersedia di mode preview." });
  }

  return { handle };
}

export type DemoStore = ReturnType<typeof createDemoStore>;
