import { describe, expect, test } from "bun:test";
import { buildRobots, buildSitemap, normalizeSiteUrl, pageMeta, privateMeta } from "./site";

describe("metadata situs", () => {
  test("URL situs: default localhost, spasi dan garis miring akhir dibuang", () => {
    expect(normalizeSiteUrl(undefined)).toBe("http://localhost:3000");
    expect(normalizeSiteUrl("  ")).toBe("http://localhost:3000");
    expect(normalizeSiteUrl(" https://contoh.example// ")).toBe("https://contoh.example");
  });

  test("robots: selain production semua ditutup", () => {
    expect(buildRobots(false, "https://contoh.example")).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  test("robots production: dashboard ditutup, sitemap dicantumkan", () => {
    expect(buildRobots(true, "https://contoh.example")).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: "/dashboard" },
      sitemap: "https://contoh.example/sitemap.xml",
    });
  });

  test("sitemap hanya halaman publik", () => {
    expect(buildSitemap("https://contoh.example").map((e) => e.url)).toEqual([
      "https://contoh.example/login",
      "https://contoh.example/preview",
    ]);
  });

  test("pageMeta mengisi ulang siteName, locale, canonical, dan kartu twitter", () => {
    const meta = pageMeta({ title: "Masuk", description: "Deskripsi", path: "/login" });
    expect(meta.alternates?.canonical).toBe("/login");
    expect(meta.openGraph).toMatchObject({ siteName: "WAWA Scheduler", locale: "id_ID", url: "/login", title: "Masuk · WAWA Scheduler" });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
  });

  test("privateMeta tidak diindeks", () => {
    expect(privateMeta("Akun")).toEqual({ title: "Akun", robots: { index: false, follow: false } });
  });
});
