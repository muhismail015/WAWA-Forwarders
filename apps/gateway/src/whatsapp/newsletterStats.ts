// Statistik channel (newsletter): view & reaction per pesan dari respons mentah query
// <messages type="jid"> (newsletterFetchMessages bawaan Baileys tidak dijawab WhatsApp).
// Baileys tidak mengurai isinya, jadi diurai di sini. Bentuk node dicek di staging 2026-12-22.
// Isi pesan (<plaintext>) didekode lewat parameter decode supaya file ini tetap tanpa Baileys.
import type { MessageKind, MessagePreview } from "./messagePreview.js";

type Node = {
  tag: string;
  attrs?: Record<string, string>;
  content?: Node[] | Uint8Array | string;
};

export type NewsletterMessageStats = {
  serverId: string | null;
  messageId: string | null;
  timestamp: number | null;
  type: string | null;
  views: number | null;
  reactions: { code: string; count: number }[];
  kind: MessageKind | null;
  text: string | null;
};

const children = (node: Node | undefined): Node[] =>
  Array.isArray(node?.content) ? node.content : [];

const toInt = (v: string | undefined): number | null => {
  if (v === undefined) return null;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
};

// Semua node <message> di mana pun letaknya di dalam respons
function findMessages(node: Node | undefined, out: Node[] = []): Node[] {
  for (const child of children(node)) {
    if (child.tag === "message") out.push(child);
    else findMessages(child, out);
  }
  return out;
}

export function parseMessageUpdates(
  node: Node | undefined,
  decode?: (content: Uint8Array | string) => MessagePreview | null,
): NewsletterMessageStats[] {
  return findMessages(node).map((msg) => {
    const attrs = msg.attrs ?? {};
    const kids = children(msg);
    const viewsNode = kids.find((c) => c.tag === "views_count");
    const reactionsNode = kids.find((c) => c.tag === "reactions");
    const plaintext = kids.find((c) => c.tag === "plaintext")?.content;
    const preview =
      decode && (typeof plaintext === "string" || plaintext instanceof Uint8Array) ? decode(plaintext) : null;
    return {
      serverId: attrs.server_id ?? null,
      messageId: attrs.id ?? null,
      timestamp: toInt(attrs.t),
      type: attrs.type ?? null,
      views: toInt(viewsNode?.attrs?.count),
      reactions: children(reactionsNode)
        .filter((r) => r.tag === "reaction" && r.attrs?.code)
        .map((r) => ({ code: r.attrs!.code!, count: toInt(r.attrs!.count) ?? 0 })),
      kind: preview?.kind ?? null,
      text: preview?.text ?? null,
    };
  });
}

// Jumlah pengikut dari newsletterMetadata. newsletterSubscribers bawaan Baileys gagal
// ("unexpected response structure"), sedangkan metadata memuatnya sebagai string.
export function parseSubscribers(metadata: unknown): number | null {
  const raw = (metadata as { thread_metadata?: { subscribers_count?: unknown } } | null)?.thread_metadata
    ?.subscribers_count;
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isFinite(n) ? n : null;
}

export type Attempt<T> =
  | { ok: true; ms: number; value: T }
  | { ok: false; ms: number; error: string };

// Jalankan satu query dengan batas waktu sendiri. Tidak pernah melempar, supaya beberapa
// varian query bisa dicoba bersamaan dan hasil masing-masing tetap terlihat.
export async function tryWithin<T>(work: Promise<T>, timeoutMs: number): Promise<Attempt<T>> {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Attempt<T>>((resolve) => {
    timer = setTimeout(
      () => resolve({ ok: false, ms: Date.now() - started, error: `tidak dijawab dalam ${timeoutMs} ms` }),
      timeoutMs,
    );
  });
  const settled = work.then(
    (value): Attempt<T> => ({ ok: true, ms: Date.now() - started, value }),
    (e: unknown): Attempt<T> => ({ ok: false, ms: Date.now() - started, error: e instanceof Error ? e.message : String(e) }),
  );
  try {
    return await Promise.race([settled, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
