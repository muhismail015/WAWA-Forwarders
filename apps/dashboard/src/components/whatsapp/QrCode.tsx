"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Skeleton } from "@/components/ui";

// QR dari gateway digambar di browser sebagai SVG. Selalu hitam di atas putih (juga di mode gelap)
// karena kamera WhatsApp butuh kontras itu.
export function QrCode({ value, label }: { value: string; label: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } })
      .then((out) => {
        if (!alive) return;
        setSvg(out);
        setFailed(false);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [value]);

  if (failed) {
    return <p className="text-sm text-rose-700 dark:text-rose-300">QR gagal digambar. Pakai tab Kode pairing.</p>;
  }
  if (!svg) return <Skeleton className="aspect-square w-full max-w-60" />;
  return (
    <div
      role="img"
      aria-label={label}
      className="aspect-square w-full max-w-60 rounded-xl bg-white p-3 ring-1 ring-line [&>svg]:h-full [&>svg]:w-full"
      // SVG buatan pustaka qrcode dari string QR, bukan HTML dari luar
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
