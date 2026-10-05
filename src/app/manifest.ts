import type { MetadataRoute } from "next";

// Colours mirror the tokens in globals.css (--background light, --brand).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Run for Good: charity marathon spots (demo)",
    short_name: "Run for Good",
    description: "A live board of open charity marathon spots. Demo build with illustrative data.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fbfaf7",
    theme_color: "#14532d",
    icons: [
      { src: "/icons/icon-192.svg", sizes: "192x192", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-512.svg", sizes: "512x512", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/maskable.svg", sizes: "512x512", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
