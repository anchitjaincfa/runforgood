import type { MetadataRoute } from "next";
import { GUIDES } from "@/lib/repos/guides";
import { SITE_URL, sitemapFor } from "@/components/content";

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapFor(SITE_URL, GUIDES.map((g) => g.slug), new Date("2026-10-05"));
}
