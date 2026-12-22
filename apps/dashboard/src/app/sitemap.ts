import type { MetadataRoute } from "next";
import { SITE_URL, buildSitemap } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemap(SITE_URL);
}
