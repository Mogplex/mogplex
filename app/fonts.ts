import { Inter } from "next/font/google";
import localFont from "next/font/local";

// The authenticated app sets in Inter (optical sizing on, cv01/ss03 features
// applied in dashboard.css); mono stays Geist Mono. Marketing uses Inter Tight
// and Plex Mono from components/marketing/mpx-fonts.ts, so nothing here preloads.
export const InterSans = Inter({
  subsets: ["latin"],
  axes: ["opsz"],
  display: "swap",
  variable: "--font-inter",
  preload: false,
});

// Geist Sans remains as the fallback for the few surfaces that still name it.
export const GeistSans = localFont({
  src: "../node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  preload: false,
});

export const GeistMono = localFont({
  src: "../node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  adjustFontFallback: false,
  fallback: [
    "ui-monospace",
    "SFMono-Regular",
    "Roboto Mono",
    "Menlo",
    "Monaco",
    "Liberation Mono",
    "DejaVu Sans Mono",
    "Courier New",
    "monospace",
  ],
  weight: "100 900",
  preload: false,
});
