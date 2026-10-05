import type { MetadataRoute } from "next";
import { ROUTES } from "@/contract/routes";

export function robotsFor(mode: "demo" | "live", base: string): MetadataRoute.Robots {
  if (mode === "demo") return { rules: [{ userAgent: "*", disallow: "/" }] };
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/dashboard", "/api/", "/alerts/"] }], sitemap: `${base}${ROUTES.sitemap()}` };
}

/** Static pages + guides + races index only. Never demo listings or charities. */
export function sitemapFor(base: string, guideSlugs: string[], lastModified: Date): MetadataRoute.Sitemap {
  const paths = [ROUTES.home(), ROUTES.spots(), ROUTES.races(), ROUTES.guides(), ROUTES.methodology(), ROUTES.terms(), ROUTES.privacy(), ROUTES.afterTheLottery(), ...guideSlugs.map((s) => ROUTES.guide(s))];
  return paths.map((p) => ({ url: `${base}${p}`, lastModified }));
}
