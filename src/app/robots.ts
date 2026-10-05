import type { MetadataRoute } from "next";
import { getRuntime } from "@/lib/env";
import { SITE_URL, robotsFor } from "@/components/content";

export default function robots(): MetadataRoute.Robots {
  return robotsFor(getRuntime().mode, SITE_URL);
}
