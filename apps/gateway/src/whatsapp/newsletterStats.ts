// Statistik channel (newsletter): view & reaction per pesan dari respons mentah
// sock.newsletterFetchMessages(). Baileys tidak mengurai isinya, jadi diurai di sini.
// Bentuk node masih dugaan; endpoint uji coba ikut mengembalikan data mentahnya.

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

export function parseMessageUpdates(node: Node | undefined): NewsletterMessageStats[] {
  return findMessages(node).map((msg) => {
    const attrs = msg.attrs ?? {};
    const kids = children(msg);
    const viewsNode = kids.find((c) => c.tag === "views_count");
    const reactionsNode = kids.find((c) => c.tag === "reactions");
    return {
      serverId: attrs.server_id ?? null,
      messageId: attrs.id ?? null,
      timestamp: toInt(attrs.t),
      type: attrs.type ?? null,
      views: toInt(viewsNode?.attrs?.count),
      reactions: children(reactionsNode)
        .filter((r) => r.tag === "reaction" && r.attrs?.code)
        .map((r) => ({ code: r.attrs!.code!, count: toInt(r.attrs!.count) ?? 0 })),
    };
  });
}

// Node mentah → JSON yang bisa dibaca (buffer jadi teks UTF-8, dipotong 500 karakter)
export function nodeToJson(node: Node): unknown {
  const base = { tag: node.tag, attrs: node.attrs ?? {} };
  if (Array.isArray(node.content)) {
    return { ...base, content: node.content.map(nodeToJson) };
  }
  if (node.content instanceof Uint8Array) {
    return { ...base, text: Buffer.from(node.content).toString("utf8").slice(0, 500) };
  }
  if (typeof node.content === "string") {
    return { ...base, text: node.content.slice(0, 500) };
  }
  return base;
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
