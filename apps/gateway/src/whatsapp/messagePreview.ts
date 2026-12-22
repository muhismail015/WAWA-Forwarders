// Ringkasan isi pesan channel untuk statistik (design.md dashboard §14 / P24 B).
// Respons query <messages type="jid"> membawa node <plaintext> berisi proto Message,
// sama dengan pesan newsletter masuk yang didekode Baileys di messages-recv.

import { normalizeMessageContent, proto } from "baileys";

export type MessageKind = "text" | "image" | "video" | "audio" | "poll" | "other";
export type MessagePreview = { kind: MessageKind; text: string | null };

const TEXT_MAX = 200;

const clean = (value: string | null | undefined): string | null => {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX - 1)}…` : text;
};

export function describeMessage(input: proto.IMessage | null | undefined): MessagePreview | null {
  const m = normalizeMessageContent(input);
  if (!m) return null;
  if (m.conversation) return { kind: "text", text: clean(m.conversation) };
  if (m.extendedTextMessage) return { kind: "text", text: clean(m.extendedTextMessage.text) };
  if (m.imageMessage) return { kind: "image", text: clean(m.imageMessage.caption) };
  if (m.videoMessage) return { kind: "video", text: clean(m.videoMessage.caption) };
  if (m.audioMessage) return { kind: "audio", text: null };
  const poll = m.pollCreationMessage ?? m.pollCreationMessageV2 ?? m.pollCreationMessageV3;
  if (poll) return { kind: "poll", text: clean(poll.name) };
  return { kind: "other", text: null };
}

// Isi node <plaintext> bisa Uint8Array atau string biner (lihat messages-recv Baileys)
export function decodePlaintext(content: Uint8Array | string): MessagePreview | null {
  try {
    const bytes = typeof content === "string" ? Buffer.from(content, "binary") : content;
    return describeMessage(proto.Message.decode(bytes));
  } catch {
    return null;
  }
}
