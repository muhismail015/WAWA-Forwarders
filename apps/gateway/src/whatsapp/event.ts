import { DisconnectReason } from "baileys";
import { commandsMap } from "./commands/index.js";
import qrcode from "qrcode-terminal";
import { forwarder } from "./commands/forwarder.js";
import { isWhitelisted } from "../database/whitelist.js";
import { addToQueue } from "../queue/messageQueue.js";
import { markDisconnected, setActiveSock } from "../api/index.js";
import { checkAndSendEduwisata } from "./automations/eduwisata.js";
import { shouldReconnect } from "./reconnect.js";
import { handleCommand } from "./commandGate.js";
import { summarizeMessage } from "./logSummary.js";
import { CONFIG } from "../config/index.js";
import { isProduction } from "./sendGuard.js";
import { maybeRequestPairingCode, normalizePairingNumber } from "./pairing.js";
import { expectedNumberMismatch, session } from "./session.js";
import { isLatestSocket, restarts } from "./lifecycle.js";
import { clearAuthState } from "../auth.js";
import { logoutAndReset } from "./sessionControl.js";

// Khusus non-production: bantu mengisi DEV_ALLOWED_JIDS dengan menampilkan grup yang diikuti nomor ini.
async function logDevJidHints(sock: any) {
  try {
    const groups = Object.values(await sock.groupFetchAllParticipating()) as any[];
    console.log(
      `🧭 [dev] Grup yang diikuti nomor ini (${groups.length}). Salin JID grup DEV ke DEV_ALLOWED_JIDS:`,
    );
    for (const g of groups) console.log(`   ${g.id}  ${g.subject ?? ""}`);
    console.log(
      "🧭 [dev] Nomor tester: kirim pesan ke bot, lalu salin JID dari log '🚫 [sendGuard] Kirim ke ... diblokir'.",
    );
  } catch (err) {
    console.warn("⚠️ Gagal mengambil daftar grup untuk DEV_ALLOWED_JIDS:", err);
  }
}

export function registerEvents(sock: any) {
  sock.ev.on("messages.upsert", async ({ messages }: { messages: any[] }) => {
    const msg = messages[0];

    if (!msg?.message) return;

    console.log(summarizeMessage(msg));

    const text =
      msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      msg.message.imageMessage?.caption ||
      msg.message.videoMessage?.caption ||
      msg.message?.documentWithCaptionMessage?.message?.documentMessage
        ?.caption ||
      msg.message.documentMessage?.caption ||
      "";

    // 1. Jalankan forwarder terlebih dahulu (karena dia memproses semua chat masuk)
    await forwarder(sock, msg, text);

    // 2. Perintah titik: hanya di grup admin. Di chat klien diabaikan tanpa balasan.
    await handleCommand(sock, msg, text, {
      adminGroupJid: CONFIG.TARGET_GROUP_JID,
      isWhitelisted,
      commands: commandsMap,
      enqueue: addToQueue,
    });
  });

  sock.ev.on(
    "connection.update",
    (update: { connection: any; lastDisconnect: any; qr: string }) => {
      console.log("========== CONNECTION UPDATE ==========");
      // console.dir(update, { depth: null });

      const { connection, lastDisconnect, qr } = update;
      // Socket lama yang sudah diganti restart: abaikan supaya status dan restart tidak dobel
      if (!isLatestSocket(sock)) return;

      if (qr) {
        session.setQr(qr);
        if (normalizePairingNumber(process.env.WA_PAIRING_NUMBER)) {
          // Mode kode pairing (WA_PAIRING_NUMBER diisi): QR tidak dicetak.
          maybeRequestPairingCode(sock);
        } else {
          console.clear();
          console.log("📱 Scan QR berikut:");

          qrcode.generate(qr, {
            small: true,
          });
        }
      }

      if (connection === "open") {
        console.log(`✅ CONNECTED sebagai ${sock.user?.id ?? "-"}`);
        // Penjaga nomor (WA_EXPECTED_NUMBER): nomor lain yang tertaut langsung dikeluarkan
        const mismatch = expectedNumberMismatch(sock.user?.id, process.env.WA_EXPECTED_NUMBER);
        if (mismatch) {
          console.warn(
            `🛑 Nomor ${mismatch.actual} bukan nomor bot (${mismatch.expected}, WA_EXPECTED_NUMBER). Sesi dikeluarkan.`,
          );
          void logoutAndReset(
            sock,
            `Nomor ${mismatch.actual} bukan nomor bot yang diizinkan. Tautkan nomor ${mismatch.expected}.`,
          );
          return;
        }
        session.open({ id: sock.user?.id ?? "", name: sock.user?.name ?? sock.user?.verifiedName ?? null });
        setActiveSock(sock);
        if (!isProduction(process.env.APP_ENV)) logDevJidHints(sock);
        checkAndSendEduwisata(sock);
      }

      // if (connection === "close") {
      //   console.log(lastDisconnect);
      //   const shouldReconnect =
      //     (lastDisconnect?.error as any)?.output?.statusCode !==
      //     DisconnectReason.loggedOut;

      //   if (shouldReconnect) {
      //     setTimeout(() => {
      //       process.emit("restart"); // optional pattern (atau panggil factory ulang)
      //     }, 5000);
      //   }
      // }
      if (connection === "close") {
        const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
        const reasonName =
          (Object.entries(DisconnectReason).find(
            ([, code]) => code === statusCode,
          )?.[0] as string | undefined) ?? "unknown";
        const reason = `${statusCode ?? "-"} ${reasonName}: ${lastDisconnect?.error?.message ?? "-"}`;

        console.log(`❌ Koneksi terputus (${reason})`);
        console.log(
          "⚠️ Selama terputus, kiriman jadwal dibalas 503 dan akan di-retry oleh API.",
        );
        markDisconnected(sock, reason);
        session.closed(typeof statusCode === "number" ? statusCode : null, reason);

        if (statusCode === DisconnectReason.connectionReplaced) {
          console.log(
            "🛑 Sesi WA dibuka instance lain (440). Tidak reconnect: pastikan hanya 1 gateway yang jalan.",
          );
        }

        if (shouldReconnect(statusCode)) {
          console.log("🔌 Mencoba menyambung kembali dalam 5 detik...");
          restarts.schedule(5000); // Memicu listener "restart" di main.ts, satu kali saja
        } else if (statusCode === DisconnectReason.loggedOut) {
          // Sesi dicabut (dari HP, atau logout dari dashboard): hapus sesi lokal dan kembali ke mode tautkan
          console.log("🚫 Terkeluar (Logged Out). Sesi dihapus, menyiapkan QR / kode pairing baru.");
          if (!session.snapshot().notice) session.loggedOut("Perangkat dikeluarkan dari WhatsApp. Tautkan ulang nomor bot.");
          clearAuthState();
          restarts.schedule(1000);
        }
      }
    },
  );

  // sock.ev.on("chats.update", console.log);

  sock.ev.on("call", async (calls: any) => {
    for (const call of calls) {
      if (call.status === "offer") {
        await sock.rejectCall(call.id, call.from);

        console.log(`📞 Menolak panggilan dari ${call.from}`);
      }
    }
  });
}
