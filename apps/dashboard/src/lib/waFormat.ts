// Format teks WhatsApp untuk pratinjau saluran (design.md §16 / P26):
// *tebal*, _miring_, ~coret~, ```monospace```, dan link http(s) yang bisa diklik.
// Penanda hanya berlaku di batas kata, sama seperti WhatsApp: "2*3*4" tidak jadi tebal.

export type WaNode =
  | string
  | { type: "b" | "i" | "s"; children: WaNode[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string };

const MARKERS: { mark: string; type: "b" | "i" | "s" | "code" }[] = [
  { mark: "```", type: "code" },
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
