"use client";

import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { continueList, toggleInline, toggleLines, type InlineMark, type LineKind, type TextEdit } from "@/lib/waEditor";

// Toolbar format WhatsApp di atas kotak teks (design.md §19 / P29). Yang tersimpan tetap teks
// dengan penanda WhatsApp (*tebal*, _miring_, "- " ...); tampilannya terlihat di pratinjau HP.

// execCommand("insertText") menjaga riwayat undo bawaan browser. Kalau tidak didukung,
// setRangeText + event input tetap memicu onChange React (undo-nya saja yang hilang).
function applyToTextarea(el: HTMLTextAreaElement, edit: TextEdit) {
  el.focus();
  el.setSelectionRange(edit.from, edit.to);
  const done = edit.insert.length > 0 && document.execCommand?.("insertText", false, edit.insert);
  if (!done) {
    el.setRangeText(edit.insert, edit.from, edit.to, "end");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  el.setSelectionRange(edit.selStart, edit.selEnd);
}

type Action =
  | { kind: "inline"; mark: InlineMark; label: string; shortcut?: string; glyph: ReactNode }
  | { kind: "line"; line: LineKind; label: string; glyph: ReactNode };

const svg = (path: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4.5 w-4.5">
    {path}
  </svg>
);

const ACTIONS: Action[][] = [
  [
    { kind: "inline", mark: "*", label: "Tebal", shortcut: "B", glyph: <span className="font-bold">B</span> },
    { kind: "inline", mark: "_", label: "Miring", shortcut: "I", glyph: <span className="font-serif italic">I</span> },
    { kind: "inline", mark: "~", label: "Coret", glyph: <span className="line-through">S</span> },
    { kind: "inline", mark: "```", label: "Monospace", glyph: svg(<path d="m8 8-4 4 4 4M16 8l4 4-4 4" />) },
  ],
  [
    {
      kind: "line",
      line: "bullet",
      label: "Daftar simbol",
      glyph: svg(<><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" fill="currentColor" /><circle cx="4.5" cy="12" r="1" fill="currentColor" /><circle cx="4.5" cy="18" r="1" fill="currentColor" /></>),
    },
    {
      kind: "line",
      line: "number",
      label: "Daftar nomor",
      glyph: svg(<><path d="M10 6h10M10 12h10M10 18h10" /><path d="M4 5h1.5v4M4 9h3M4 14.5a1.5 1.5 0 0 1 3 0c0 1-3 2-3 3.5h3" /></>),
    },
    {
      kind: "line",
      line: "quote",
      label: "Kutipan",
      glyph: svg(<><path d="M5 5v14" /><path d="M10 8h10M10 12h10M10 16h6" /></>),
    },
  ],
];

function run(el: HTMLTextAreaElement | null, action: Action) {
  if (!el) return;
  const { value, selectionStart: s, selectionEnd: e } = el;
  applyToTextarea(el, action.kind === "inline" ? toggleInline(value, s, e, action.mark) : toggleLines(value, s, e, action.line));
}

// Ctrl/Cmd+B dan Ctrl/Cmd+I di kotak teks. Enter di daftar membuat item berikutnya
// ("2. ", "- ", "> "); Shift+Enter tetap baris baru biasa.
export function handleFormatShortcut(event: KeyboardEvent<HTMLTextAreaElement>) {
  const plain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
  if (event.key === "Enter" && plain && !event.nativeEvent.isComposing) {
    const el = event.currentTarget;
    const edit = continueList(el.value, el.selectionStart, el.selectionEnd);
    if (edit) {
      event.preventDefault();
      applyToTextarea(el, edit);
    }
    return;
  }
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
  const key = event.key.toLowerCase();
  const action = ACTIONS.flat().find((a) => a.kind === "inline" && a.shortcut?.toLowerCase() === key);
  if (!action) return;
  event.preventDefault();
  run(event.currentTarget, action);
}

export function WaFormatToolbar({ textareaRef, controls }: { textareaRef: RefObject<HTMLTextAreaElement | null>; controls: string }) {
  return (
    <div
      role="toolbar"
      aria-label="Format teks WhatsApp"
      aria-controls={controls}
      className="flex flex-wrap items-center gap-0.5 rounded-t-lg border border-b-0 border-line-strong bg-surface-muted px-1 py-1"
    >
      {ACTIONS.map((group, gi) => (
        <div key={gi} className={`flex items-center gap-0.5 ${gi > 0 ? "ml-1 border-l border-line pl-1.5" : ""}`}>
          {group.map((action) => {
            const hint = action.kind === "inline" && action.shortcut ? ` (Ctrl/⌘+${action.shortcut})` : "";
            return (
              <button
                key={action.label}
                type="button"
                aria-label={action.label}
                title={action.label + hint}
                // Jangan curi fokus dari kotak teks agar pilihan teks tidak hilang
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => run(textareaRef.current, action)}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md text-[15px] text-fg-soft transition hover:bg-surface hover:text-fg active:bg-line focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent sm:h-8 sm:w-8"
              >
                {action.glyph}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
