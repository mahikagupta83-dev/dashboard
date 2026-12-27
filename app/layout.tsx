import type { Metadata, Viewport } from "next";
import { Doto, Outfit, Playfair_Display } from "next/font/google";

import { paletteCss, PINKS } from "@/lib/theme";
import "./globals.css";

// An elegant serif for titles, a soft rounded sans for everything you read or tap, and dotted figures for key numbers.
const display = Playfair_Display({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const dots = Doto({ subsets: ["latin"], variable: "--font-dots", display: "swap" });

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Dashboard", statusBarStyle: "default" },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${sans.variable} ${display.variable} ${dots.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: paletteCss(PINKS) }} />
        <meta name="theme-color" content="#FBD9E5" />
      </head>
      <body>{children}</body>
    </html>
  );
}
