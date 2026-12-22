import { Router } from "express";
import { session } from "../../whatsapp/session.js";
import { getLatestSocket } from "../../whatsapp/lifecycle.js";
import { normalizePairingNumber } from "../../whatsapp/pairing.js";
import { logoutAndReset, restartSocket } from "../../whatsapp/sessionControl.js";

// Koneksi WhatsApp dari dashboard (design.md dashboard §20 / P30). Dipanggil API, bukan browser.
// GET  /api/session              → status lengkap (termasuk QR mentah saat menunggu tautan)
// POST /api/session/pairing      { number? } → { code } (nomor kosong = WA_PAIRING_NUMBER)
// POST /api/session/restart      → sambung ulang socket di proses ini
// POST /api/session/logout       → keluarkan perangkat, hapus sesi, siapkan QR baru

type PairingSock = {
  requestPairingCode: (phone: string) => Promise<string>;
  authState?: { creds?: { registered?: boolean } };
  logout: (msg?: string) => Promise<void>;
  end: (err?: Error) => void;
};

export const createSessionRouter = (): Router => {
  const router = Router();

  // Tanpa GATEWAY_API_TOKEN, /api/* terbuka untuk siapa saja. Aksi sesi (QR, logout) terlalu
  // berbahaya untuk itu, jadi ditolak sampai token diisi.
  router.use((_req, res, next) => {
    if (!process.env.GATEWAY_API_TOKEN?.trim()) {
      res.status(503).json({ error: "GATEWAY_API_TOKEN belum diisi di gateway. Kelola koneksi dari web dinonaktifkan." });
      return;
    }
    next();
  });

  router.get("/", (_req, res) => {
    res.json({
      ...session.snapshot(),
      expectedNumber: normalizePairingNumber(process.env.WA_EXPECTED_NUMBER),
      defaultPairingNumber: normalizePairingNumber(process.env.WA_PAIRING_NUMBER),
    });
  });

  router.post("/pairing", async (req, res) => {
    const raw = typeof req.body?.number === "string" && req.body.number.trim() ? req.body.number : process.env.WA_PAIRING_NUMBER;
    const number = normalizePairingNumber(raw);
    if (!number) {
      res.status(400).json({ error: "Nomor tidak valid. Contoh: 0896-7553-4789." });
      return;
    }
    const expected = normalizePairingNumber(process.env.WA_EXPECTED_NUMBER);
    if (expected && number !== expected) {
      res.status(403).json({ error: `Gateway ini hanya untuk nomor ${expected} (WA_EXPECTED_NUMBER).` });
      return;
    }

    const sock = getLatestSocket<PairingSock>();
    if (!sock || session.snapshot().state !== "qr" || sock.authState?.creds?.registered) {
      res.status(409).json({ error: "Gateway belum siap menautkan. Tunggu QR muncul, atau keluarkan bot dulu." });
      return;
    }

    try {
      const code = await sock.requestPairingCode(number);
      session.setPairing(number, code);
      res.json({ pairing: session.snapshot().pairing });
    } catch (err) {
      console.error("❌ Gagal meminta kode pairing:", err);
      res.status(502).json({ error: `WhatsApp menolak permintaan kode pairing: ${(err as Error).message}` });
    }
  });

  router.post("/restart", (_req, res) => {
    restartSocket();
    res.status(202).json({ ok: true });
  });

  router.post("/logout", async (_req, res) => {
    console.log("🚪 Logout WhatsApp diminta dari dashboard.");
    await logoutAndReset(getLatestSocket<PairingSock>(), "Bot dikeluarkan dari dashboard. Tautkan nomor bot lagi.");
    res.status(202).json({ ok: true });
  });

  return router;
};
