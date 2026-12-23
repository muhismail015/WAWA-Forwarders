// Toolbar format WhatsApp di kotak teks jadwal (design.md §19 / P29).
// Fungsi murni: menerima teks + posisi pilihan, mengembalikan satu penggantian rentang
// supaya bisa diterapkan lewat execCommand("insertText") dan tetap bisa di-undo (Ctrl+Z).

export type TextEdit = {
  from: number;
  to: number;
  insert: string;
  // Pilihan sesudah edit, dihitung pada teks hasil
  selStart: number;
  selEnd: number;
};

export type InlineMark = "*" | "_" | "~" | "```";
export type LineKind = "bullet" | "number" | "quote";

export const applyTextEdit = (value: string, edit: TextEdit) =>
  value.slice(0, edit.from) + edit.insert + value.slice(edit.to);

const wrapLine = (line: string, mark: string) => {
  const lead = line.length - line.trimStart().length;
  const core = line.trim();
  if (!core) return line;
  return line.slice(0, lead) + mark + core + mark + line.slice(lead + core.length);
};

export function toggleInline(value: string, start: number, end: number, mark: InlineMark): TextEdit {
  const len = mark.length;

  if (start === end) {
    return { from: start, to: end, insert: mark + mark, selStart: start + len, selEnd: start + len };
  }

  // Penanda tepat di luar pilihan: lepas
  if (value.slice(start - len, start) === mark && value.slice(end, end + len) === mark) {
    const inner = value.slice(start, end);
    return { from: start - len, to: end + len, insert: inner, selStart: start - len, selEnd: end - len };
  }

  const selected = value.slice(start, end);
  // Penanda ikut terpilih: lepas
  if (selected.length >= len * 2 + 1 && selected.startsWith(mark) && selected.endsWith(mark)) {
    const inner = selected.slice(len, -len);
    return { from: start, to: end, insert: inner, selStart: start, selEnd: start + inner.length };
  }

  // WhatsApp tidak memformat penanda yang menempel spasi atau melewati baris: bungkus per baris
  if (selected.includes("\n")) {
    const insert = selected.split("\n").map((line) => wrapLine(line, mark)).join("\n");
    return { from: start, to: end, insert, selStart: start, selEnd: start + insert.length };
  }
  const lead = selected.length - selected.trimStart().length;
  const core = selected.trim();
  const from = start + lead;
  return { from, to: from + core.length, insert: mark + core + mark, selStart: from + len, selEnd: from + len + core.length };
}

const PREFIX_RE: Record<LineKind, RegExp> = {
  bullet: /^[-*] /,
  number: /^\d+\. /,
  quote: /^> ?/,
};
const ANY_PREFIX_RE = /^([-*] |\d+\. |> ?)/;

export function toggleLines(value: string, start: number, end: number, kind: LineKind): TextEdit {
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  // Pilihan yang berakhir tepat di awal baris tidak menyentuh baris itu
  const lastPos = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const nl = value.indexOf("\n", lastPos);
  const lineEnd = nl === -1 ? value.length : nl;

  const lines = value.slice(lineStart, lineEnd).split("\n");
  const filled = lines.filter((l) => l.trim());
  const removing = filled.length > 0 && filled.every((l) => PREFIX_RE[kind].test(l));

  // Lanjutkan nomor dari item bernomor tepat di atasnya (bukan selalu mulai dari 1)
  let counter = 0;
  if (kind === "number" && !removing && lineStart > 0) {
    const prevLine = value.slice(value.lastIndexOf("\n", lineStart - 2) + 1, lineStart - 1);
    counter = Number(/^(\d+)\. /.exec(prevLine)?.[1] ?? 0);
  }
  const insert = lines
    .map((line) => {
      if (removing) return line.replace(PREFIX_RE[kind], "");
      if (!line.trim() && lines.length > 1) return line;
      const body = line.replace(ANY_PREFIX_RE, "");
      counter += 1;
      const prefix = kind === "bullet" ? "- " : kind === "number" ? `${counter}. ` : "> ";
      return prefix + body;
    })
    .join("\n");

  const caretOnly = start === end && lines.length === 1;
  const endPos = lineStart + insert.length;
  return {
    from: lineStart,
    to: lineEnd,
    insert,
    selStart: caretOnly ? endPos : lineStart,
    selEnd: endPos,
  };
}

const NUMBER_RE = /^(\d+)\. /;
const LIST_PREFIX_RE = /^(\d+\. |[-*] |> ?)/;

/**
 * Enter di dalam daftar: buat item berikutnya ("2. ", "- ", "> ") dan geser nomor di bawahnya.
 * Enter di item kosong keluar dari daftar. null = bukan daftar, biarkan Enter biasa.
 */
export function continueList(value: string, start: number, end: number): TextEdit | null {
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const nl = value.indexOf("\n", start);
  const lineEnd = nl === -1 ? value.length : nl;
  const line = value.slice(lineStart, lineEnd);
  const prefix = LIST_PREFIX_RE.exec(line)?.[0];
  if (!prefix || start < lineStart + prefix.length) return null;

  if (start === end && !line.slice(prefix.length).trim()) {
    return { from: lineStart, to: lineEnd, insert: "", selStart: lineStart, selEnd: lineStart };
  }

  const num = NUMBER_RE.exec(prefix);
  const next = num ? `${Number(num[1]) + 1}. ` : prefix.startsWith(">") ? "> " : prefix;
  const endNl = value.indexOf("\n", end);
  let to = endNl === -1 ? value.length : endNl;
  let insert = "\n" + next + value.slice(end, to);

  if (num) {
    let n = Number(num[1]) + 2;
    while (value[to] === "\n") {
      const after = value.indexOf("\n", to + 1);
      const lineAfterEnd = after === -1 ? value.length : after;
      const following = value.slice(to + 1, lineAfterEnd);
      const m = NUMBER_RE.exec(following);
      if (!m) break;
      insert += `\n${n}. ` + following.slice(m[0].length);
      n += 1;
      to = lineAfterEnd;
    }
  }

  const caret = start + 1 + next.length;
  return { from: start, to, insert, selStart: caret, selEnd: caret };
}
