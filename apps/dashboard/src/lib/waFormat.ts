// Format teks WhatsApp untuk pratinjau saluran (design.md §16 / P26):
// *tebal*, _miring_, ~coret~, ```monospace```, `kode`, link http(s) yang bisa diklik,
// serta baris daftar "- "/"* ", "1. " dan kutipan "> " (parseWaBlocks, design.md §19 / P29).
// Penanda hanya berlaku di batas kata, sama seperti WhatsApp: "2*3*4" tidak jadi tebal.

export type WaNode =
  | string
  | { type: "b" | "i" | "s"; children: WaNode[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string };

const MARKERS: { mark: string; type: "b" | "i" | "s" | "code" }[] = [
  { mark: "```", type: "code" },
  { mark: "`", type: "code" },
  { mark: "*", type: "b" },
  { mark: "_", type: "i" },
  { mark: "~", type: "s" },
];

const isWordChar = (ch: string | undefined) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);
const isSpace = (ch: string | undefined) => ch === undefined || /\s/.test(ch);
const URL_RE = /https?:\/\/[^\s<>"]+[^\s<>".,!?:;)'\]]/g;

function linkify(text: string): WaNode[] {
  const out: WaNode[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_RE)) {
    const start = match.index ?? 0;
    if (start > last) out.push(text.slice(last, start));
    out.push({ type: "link", href: match[0] });
    last = start + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

// Cari penutup penanda di baris yang sama: tidak didahului spasi dan tidak diikuti huruf/angka
function findClose(text: string, mark: string, from: number): number {
  for (let j = text.indexOf(mark, from); j !== -1; j = text.indexOf(mark, j + 1)) {
    if (text.slice(from, j).includes("\n")) return -1;
    if (j > from && !isSpace(text[j - 1]) && !isWordChar(text[j + mark.length])) return j;
  }
  return -1;
}

export function parseWa(text: string): WaNode[] {
  const out: WaNode[] = [];
  let plain = "";
  let i = 0;
  const flush = () => {
    if (plain) out.push(...linkify(plain));
    plain = "";
  };

  while (i < text.length) {
    const marker = MARKERS.find(({ mark }) => text.startsWith(mark, i));
    if (marker && !isWordChar(text[i - 1]) && !isSpace(text[i + marker.mark.length])) {
      const start = i + marker.mark.length;
      const close = findClose(text, marker.mark, start);
      if (close !== -1) {
        flush();
        const inner = text.slice(start, close);
        out.push(marker.type === "code" ? { type: "code", text: inner } : { type: marker.type, children: parseWa(inner) });
        i = close + marker.mark.length;
        continue;
      }
    }
    plain += text[i];
    i += 1;
  }
  flush();
  return out;
}

export type WaBlock =
  | { type: "text"; nodes: WaNode[] }
  | { type: "ul"; items: WaNode[][] }
  | { type: "ol"; items: { n: string; nodes: WaNode[] }[] }
  | { type: "quote"; lines: WaNode[][] };

const BULLET_RE = /^[-*] (.*)$/;
const NUMBER_RE = /^(\d+)\. (.*)$/;
const QUOTE_RE = /^> ?(.*)$/;

// Kelompokkan baris berurutan dengan jenis sama; baris biasa (termasuk kosong) tetap satu blok teks
export function parseWaBlocks(text: string): WaBlock[] {
  const blocks: WaBlock[] = [];
  let plain: string[] = [];
  const flushPlain = () => {
    if (plain.length) blocks.push({ type: "text", nodes: parseWa(plain.join("\n")) });
    plain = [];
  };

  for (const line of text.split("\n")) {
    const bullet = BULLET_RE.exec(line);
    const number = NUMBER_RE.exec(line);
    const quote = line.startsWith(">") ? QUOTE_RE.exec(line) : null;
    if (!bullet && !number && !quote) {
      plain.push(line);
      continue;
    }
    flushPlain();
    const last = blocks[blocks.length - 1];
    if (bullet) {
      const nodes = parseWa(bullet[1]);
      if (last?.type === "ul") last.items.push(nodes);
      else blocks.push({ type: "ul", items: [nodes] });
    } else if (number) {
      const item = { n: number[1], nodes: parseWa(number[2]) };
      if (last?.type === "ol") last.items.push(item);
      else blocks.push({ type: "ol", items: [item] });
    } else if (quote) {
      const nodes = parseWa(quote[1]);
      if (last?.type === "quote") last.lines.push(nodes);
      else blocks.push({ type: "quote", lines: [nodes] });
    }
  }
  flushPlain();
  return blocks;
}

const nodesToText = (nodes: WaNode[]): string =>
  nodes
    .map((n) => (typeof n === "string" ? n : n.type === "code" ? n.text : n.type === "link" ? n.href : nodesToText(n.children)))
    .join("");

// Teks polos untuk daftar dan ringkasan: penanda format dan awalan daftar/kutipan dibuang
export function stripWa(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const body = BULLET_RE.exec(line)?.[1] ?? NUMBER_RE.exec(line)?.[2] ?? (line.startsWith(">") ? QUOTE_RE.exec(line)?.[1] : undefined) ?? line;
      return nodesToText(parseWa(body));
    })
    .join("\n");
}
