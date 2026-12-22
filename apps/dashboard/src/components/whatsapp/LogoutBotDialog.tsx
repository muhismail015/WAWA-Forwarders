"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LogoutIcon } from "@/components/icons";
import { outlineButton } from "@/components/buttonStyles";
import { inputClass, Spinner } from "@/components/ui";
import { formatWaNumber, lastDigits } from "@/lib/waSession";

// Keluarkan nomor bot dari gateway (design.md §20 / P30). Aksi destruktif: bot berhenti mengirim
// sampai ditautkan ulang, jadi wajib mengetik 4 digit terakhir nomor.
export function LogoutBotDialog({
  open,
  number,
  onClose,
  onConfirm,
}: {
  open: boolean;
  number: string | null;
  onClose: () => void;
  onConfirm: () => Promise<boolean>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const inputId = useId();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const expected = lastDigits(number);
  const matches = expected.length > 0 && typed.trim() === expected;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setTyped("");
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const confirm = async () => {
    if (!matches) return;
    setBusy(true);
    try {
      if (await onConfirm()) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      aria-labelledby="logout-bot-title"
      aria-describedby="logout-bot-desc"
      className="dialog-pop m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-surface p-0 text-fg shadow-2xl"
    >
      <form
        className="p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void confirm();
        }}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
          <LogoutIcon className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 id="logout-bot-title" className="mt-4 text-lg font-semibold text-fg">
          Keluarkan bot {formatWaNumber(number)}?
        </h2>
        <div id="logout-bot-desc" className="mt-1.5 space-y-2 text-sm text-fg-soft">
          <p>
            Bot berhenti mengirim jadwal, meneruskan pesan, dan membalas perintah sampai nomor ditautkan lagi. Jadwal
            yang jatuh tempo selama itu ditahan dan dicoba ulang.
          </p>
          <p>Whitelist perintah dan riwayat pesan tidak dihapus.</p>
        </div>
        <label htmlFor={inputId} className="mt-5 block text-sm font-medium text-fg-soft">
          Ketik 4 digit terakhir nomor bot (<span className="font-semibold text-fg tabular-nums">{expected}</span>)
        </label>
        <input
          id={inputId}
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={typed}
          onChange={(e) => setTyped(e.target.value.replace(/\D/g, ""))}
          className={`${inputClass} mt-1.5 max-w-32 text-center text-lg tracking-[0.3em] tabular-nums`}
        />
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end [&>button]:min-h-11 sm:[&>button]:min-h-10">
          <button type="button" autoFocus onClick={onClose} disabled={busy} className={outlineButton}>
            Batal
          </button>
          <button
            type="submit"
            disabled={!matches || busy}
            aria-busy={busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-wait dark:bg-rose-600 dark:hover:bg-rose-500"
          >
            {busy ? <Spinner /> : <LogoutIcon className="h-4 w-4" aria-hidden="true" />}
            {busy ? "Mengeluarkan..." : "Keluarkan bot"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
