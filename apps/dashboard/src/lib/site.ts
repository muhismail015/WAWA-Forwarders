import type { Metadata, MetadataRoute } from "next";

// Identitas dan metadata SEO situs (design.md §19 / P29).
// NEXT_PUBLIC_SITE_URL dan NEXT_PUBLIC_ALLOW_INDEXING dibaca saat build, sama seperti NEXT_PUBLIC_* lain.

export const SITE_NAME = "WAWA Scheduler";
export const SITE_TAGLINE = "Penjadwal postingan saluran WhatsApp";
export const SITE_DESCRIPTION =
  "Tulis sekarang, tayang nanti. Jadwalkan teks, foto, video, polling, dan pesan suara ke saluran WhatsApp Indah Berbagi Foundation.";

// Tanpa NEXT_PUBLIC_SITE_URL (lokal), link og:image mengarah ke localhost
export const normalizeSiteUrl = (raw: string | undefined) =>
  (raw?.trim() || "http://localhost:3000").replace(/\/+$/, "");
export const SITE_URL = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

// Hanya production yang boleh diindeks mesin pencari; staging dan lokal selalu noindex
export const ALLOW_INDEXING = process.env.NEXT_PUBLIC_ALLOW_INDEXING === "true";

// Halaman yang boleh muncul di mesin pencari (dipakai sitemap)
export const PUBLIC_PATHS = ["/login", "/preview"] as const;

// Production: halaman publik boleh diindeks, dashboard tidak. Staging/lokal: tutup semua.
export function buildRobots(allowIndexing: boolean, siteUrl: string): MetadataRoute.Robots {
  if (!allowIndexing) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/dashboard" },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}

export function buildSitemap(siteUrl: string): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((path) => ({
    url: `${siteUrl}${path}`,
    changeFrequency: "monthly",
    priority: path === "/login" ? 1 : 0.6,
  }));
}

type PageMetaInput = { title: string; description: string; path: string };

// openGraph/twitter di halaman anak menimpa seluruh objek milik induk,
// jadi field bersama (siteName, locale, card) diisi ulang di sini
export function pageMeta({ title, description, path }: PageMetaInput): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "id_ID",
      siteName: SITE_NAME,
      title: `${title} · ${SITE_NAME}`,
      description,
      url: path,
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} · ${SITE_NAME}`,
      description,
    },
  };
}

// Halaman di balik login: judul tab saja, tidak diindeks
export function privateMeta(title: string): Metadata {
  return { title, robots: { index: false, follow: false } };
}
