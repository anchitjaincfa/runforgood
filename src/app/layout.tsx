import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ModeBanner, SiteHeader, SiteFooter } from "@/components/system/shell";
import { PwaRegister } from "@/components/pwa";
import { getRuntime } from "@/lib/env";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export function generateMetadata(): Metadata {
  const live = getRuntime().mode === "live"; // demo build is noindex; live mode (guardrail-gated) is indexable
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://runforgood.example"),
    title: { default: "Run for Good — charity marathon spots", template: "%s · Run for Good" },
    description: "A live board of open charity marathon spots — filter by race, fundraising minimum and deadline. Demo build with illustrative data.",
    manifest: "/manifest.webmanifest",
    robots: live ? { index: true, follow: true } : { index: false, follow: false },
  };
}
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#fbfaf7" }, { media: "(prefers-color-scheme: dark)", color: "#0e1512" }] };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">Skip to content</a>
        <ModeBanner />
        <SiteHeader />
        <main id="main" className="flex-1">{children}</main>
        <SiteFooter />
        <PwaRegister />
      </body>
    </html>
  );
}
