import type { MetadataRoute } from "next";
import { ALLOW_INDEXING, SITE_URL, buildRobots } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return buildRobots(ALLOW_INDEXING, SITE_URL);
}
