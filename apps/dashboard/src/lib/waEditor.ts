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

  let counter = 0;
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
