"use client";

import { useEffect } from "react";
import { RootRouteError, type RouteErrorProps } from "@/components/route-error";
import { readStoredThemePreference } from "@/lib/theme-preferences";
import { GeistMono, InterSans } from "./fonts";
import "./globals.css";

/**
 * Replaces the root layout when it fails, so it brings its own document,
 * fonts and stylesheet and follows the stored theme by hand because the
 * theme provider is gone with the layout.
 */
export default function GlobalError({ error, retry }: RouteErrorProps) {
  useEffect(() => {
    const preference = readStoredThemePreference();
    const dark =
      preference === "dark" ||
      (preference !== "light" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
  }, []);
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${InterSans.variable} ${GeistMono.variable} antialiased`}>
        <RootRouteError error={error} retry={retry} />
      </body>
    </html>
  );
}
