"use client";

import { useEffect, useRef, useState } from "react";
import { LogoutIcon } from "@/components/icons";
import { outlineButton } from "@/components/buttonStyles";
import { Spinner } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { usePreview } from "@/context/PreviewContext";

// Konfirmasi sebelum keluar (design.md §17 / P27). <dialog> native: fokus terkunci di dalam,
// Escape menutup, dan latar tidak bisa diklik. Animasi muncul: .dialog-pop di globals.css.
export function LogoutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { logout } = useAuth();
  const { demo } = usePreview();
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const confirm = async () => {
    setLeaving(true);
    try {
      await logout();
    } finally {
      setLeaving(false);
      onClose();
    }
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // Klik di latar gelap (di luar kotak) = batal
      onClick={(e) => {
        if (e.target === e.currentTarget && !leaving) onClose();
      }}
      aria-labelledby="logout-title"
      aria-describedby="logout-desc"
      className="dialog-pop m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-line bg-surface p-0 text-fg shadow-2xl"
    >
      <div className="p-6">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
          <LogoutIcon className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 id="logout-title" className="mt-4 text-lg font-semibold text-fg">
          {demo ? "Keluar dari preview?" : "Keluar dari akun?"}
        </h2>
        <p id="logout-desc" className="mt-1.5 text-sm text-fg-soft">
          {demo
            ? "Data contoh yang Anda ubah akan kembali seperti semula. Anda akan diarahkan ke halaman masuk."
            : "Jadwal yang sudah dibuat tetap dikirim sesuai waktunya. Untuk membuka dashboard lagi, masuk dengan akun Google Anda."}
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end [&>button]:min-h-11 sm:[&>button]:min-h-10">
          <button type="button" autoFocus onClick={onClose} disabled={leaving} className={outlineButton}>
            Batal
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={leaving}
            aria-busy={leaving}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-wait disabled:opacity-70 dark:bg-rose-600 dark:hover:bg-rose-500"
          >
            {leaving ? <Spinner /> : <LogoutIcon className="h-4 w-4" aria-hidden="true" />}
            {leaving ? "Keluar..." : "Ya, keluar"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
