import type { Request, Response } from "express";
import type { WASocketInstance } from "../index.js";
import {
  buildPayloads,
  validatePoll,
  type PostType,
} from "./buildPayloads.js";
import { toVoiceNote } from "../../whatsapp/voiceNote.js";

const ACK_TIMEOUT_MS = 15000;
const MEDIA_FETCH_TIMEOUT_MS = 30000;

// Untuk newsletter, Baileys hanya mengirim stanza tanpa menunggu ack server,
// jadi penolakan dari WhatsApp tidak pernah sampai ke sendMessage.
// Ack ditampung sejak sebelum kirim karena ID pesan baru diketahui setelah sendMessage selesai.
function collectAcks(sock: WASocketInstance) {
  // Typing WebSocketClient di fork ini tidak mewarisi EventEmitter, padahal runtime-nya iya.
  const ws = sock.ws as any;
  const acks = new Map<string, any>();
  const waiters = new Map<string, (node: any) => void>();

  const onAck = (node: any) => {
    const id = node.attrs?.id;
    if (!id) return;
    const waiter = waiters.get(id);
    if (waiter) waiter(node);
    else acks.set(id, node);
  };
  ws.on("CB:ack,class:message", onAck);

  return {
    wait(msgId: string) {
      return new Promise<void>((resolve, reject) => {
        const settle = (node: any) => {
          clearTimeout(timer);
          waiters.delete(msgId);
          if (node.attrs.error) {
            reject(
              new Error(
                `Ditolak server WhatsApp (ack error ${node.attrs.error})`,
              ),
            );
          } else {
            resolve();
          }
        };
        const timer = setTimeout(() => {
          waiters.delete(msgId);
          reject(new Error("Tidak ada ack dari server WhatsApp"));
        }, ACK_TIMEOUT_MS);

        const early = acks.get(msgId);
        if (early) settle(early);
        else waiters.set(msgId, settle);
      });
    },
    stop() {
      ws.off("CB:ack,class:message", onAck);
    },
  };
}

type MediaKind = "image" | "video" | "audio";

async function downloadMedia(mediaUrl: string, mediaType: MediaKind) {
  const response = await fetch(mediaUrl, {
    signal: AbortSignal.timeout(MEDIA_FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Gagal unduh media (HTTP ${response.status})`);
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.startsWith(`${mediaType}/`)) {
    throw new Error(
      `URL media bukan ${mediaType} (content-type: ${contentType || "kosong"})`,
    );
  }

  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    mimetype: contentType.split(";")[0]!.trim(),
  };
}

export const handleSendMessage = (getSock: () => WASocketInstance | null) => {
  return async (req: Request, res: Response) => {
    const { scheduleId, channelJid, text, mediaUrl, poll } = req.body;
    const mediaType: PostType = req.body.mediaType || "none";
    const tag = `[Baileys API][${scheduleId || "manual"}]`;
    const startedAt = Date.now();
    const elapsed = () => `${Date.now() - startedAt} ms`;

    if (!channelJid) {
      console.error(`${tag} ❌ Ditolak: channelJid kosong`);
      return res
        .status(400)
        .json({ error: "Target JID (channelJid) wajib diisi" });
    }

    const sock = getSock();
    if (!sock) {
      console.error(
        `${tag} ⏳ Ditolak 503: WhatsApp belum terhubung (sedang connect/reconnect)`,
      );
      return res
        .status(503)
        .json({ error: "Client WhatsApp belum terhubung" });
    }

    console.log(
      `${tag} 📥 Permintaan kirim → ${channelJid} | media: ${mediaType || "none"}${mediaUrl ? ` (${mediaUrl})` : ""} | teks: ${(text || "").slice(0, 60).replace(/\n/g, " ")}`,
    );

    const isNewsletter = channelJid.endsWith("@newsletter");
    let acks: ReturnType<typeof collectAcks> | null = null;
    let step = "menyiapkan pesan";

    try {
      if (mediaType === "poll") {
        const invalid = validatePoll(poll);
        if (invalid) {
          console.error(`${tag} ❌ Ditolak: ${invalid}`);
          return res.status(400).json({ error: invalid });
        }
      }

      let media: { buffer: Buffer; mimetype: string } | undefined;
      if ((mediaType === "image" || mediaType === "video" || mediaType === "audio") && mediaUrl) {
        step = "mengunduh media";
        media = await downloadMedia(mediaUrl, mediaType);
        console.log(
          `${tag} 🖼️ Media terunduh: ${(media.buffer.length / 1024).toFixed(0)} KB, ${media.mimetype} (${elapsed()})`,
        );
        if (mediaType === "audio") {
          step = "mengubah audio jadi pesan suara";
          const original = media.mimetype;
          media = await toVoiceNote(media);
          console.log(
            `${tag} 🎙️ Pesan suara siap: ${original} → Ogg Opus, ${(media.buffer.length / 1024).toFixed(0)} KB (${elapsed()})`,
          );
        }
      }

      const payloads = buildPayloads({ mediaType, text: text || "", media, poll });

      if (isNewsletter) acks = collectAcks(sock);

      // Pesan suara + teks pengantar = 2 pesan; `data` milik pesan terakhir, `messageIds` berisi
      // semua ID untuk statistik channel (design.md dashboard §13 / P23).
      let result: any;
      const messageIds: string[] = [];
      for (const [i, payload] of payloads.entries()) {
        step = payloads.length > 1 ? `mengirim ke WhatsApp (pesan ${i + 1}/${payloads.length})` : "mengirim ke WhatsApp";
        result = await sock.sendMessage(channelJid, payload as any);
        const msgId = result?.key?.id;
        if (msgId) messageIds.push(msgId);
        console.log(`${tag} 📤 Terkirim ke socket, msgId: ${msgId ?? "-"} (${elapsed()})`);

        if (acks && msgId) {
          step = "menunggu ack server WhatsApp";
          await acks.wait(msgId);
          console.log(`${tag} 📬 Ack server diterima (${elapsed()})`);
        }
      }

      console.log(`${tag} ✅ Berhasil mengirim ke ${channelJid} (${elapsed()})`);
      return res.json({ status: "success", data: result, messageIds });
    } catch (error: any) {
      console.error(
        `${tag} ❌ Gagal saat ${step} (${elapsed()}): ${error?.message || error}`,
      );
      console.error(error);
      return res.status(500).json({
        error: `Gagal ${step}: ${error?.message || "unknown"}`,
      });
    } finally {
      acks?.stop();
    }
  };
};
