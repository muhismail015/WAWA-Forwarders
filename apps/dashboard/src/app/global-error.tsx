"use client";

import { useEffect } from "react";
import { reloadOnChunkError } from "@/lib/chunkError";

// Cadangan terakhir bila layout utama sendiri gagal. File ini menggantikan seluruh dokumen,
// jadi CSS, font, dan tema aplikasi tidak ikut termuat: gayanya ditulis sendiri di sini
// dan mode gelap mengikuti pengaturan sistem operasi.
const css = `
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    padding: 16px; box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    background: #064e3b; color: #0f172a; }
  .panel { width: 100%; max-width: 420px; background: #ffffff; border-radius: 16px; padding: 32px;
    text-align: center; box-sizing: border-box; }
  .code { margin: 0; font-size: 48px; font-weight: 700; color: #047857; }
  h1 { margin: 8px 0 0; font-size: 20px; }
  p { margin: 8px 0 0; font-size: 14px; line-height: 1.5; color: #334155; }
  .actions { margin-top: 24px; display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
  .btn { min-height: 44px; padding: 0 16px; border-radius: 8px; font: 600 14px system-ui, sans-serif;
    cursor: pointer; display: inline-flex; align-items: center; text-decoration: none; }
  .primary { background: #047857; color: #ffffff; border: 0; }
  .primary:hover { background: #065f46; }
  .outline { background: transparent; color: #047857; border: 1px solid #047857; }
  .outline:hover { background: #ecfdf5; }
  .btn:focus-visible { outline: 2px solid #10b981; outline-offset: 2px; }
  .digest { margin-top: 20px; font-size: 12px; color: #5b6676; }
  @media (prefers-color-scheme: dark) {
    .panel { background: #111827; color: #f1f5f9; }
    .code { color: #34d399; }
    p { color: #cbd5e1; }
    .outline { color: #34d399; border-color: #34d399; }
    .outline:hover { background: rgba(6, 78, 59, 0.4); }
    .digest { color: #94a3b8; }
  }
`;

export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    reloadOnChunkError(error);
  }, [error]);

  // Render ulang tidak menolong bila file JS lama sudah diganti deploy; muat ulang penuh saat online
  const retry = () => (navigator.onLine ? window.location.reload() : unstable_retry());

  return (
    <html lang="id">
      <head>
        <title>Terjadi kesalahan · WAWA Scheduler</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{css}</style>
      </head>
      <body>
        <main className="panel">
          <p className="code">500</p>
          <h1>Aplikasi gagal dimuat</h1>
          <p>Terjadi kesalahan sebelum halaman sempat tampil. Coba lagi, atau muat ulang halaman.</p>
          <div className="actions">
            <button type="button" className="btn primary" onClick={retry}>
              Coba lagi
            </button>
            {/* <a> biasa: memuat ulang penuh, karena router aplikasi ikut bermasalah */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="btn outline">
              Kembali ke dashboard
            </a>
          </div>
          {error.digest && (
            <p className="digest">
              Kode error: <code>{error.digest}</code>
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
