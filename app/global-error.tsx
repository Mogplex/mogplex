"use client";

import { RootRouteError, type RouteErrorProps } from "@/components/route-error";
import { PREPAINT_THEME_SCRIPT } from "@/lib/theme-preferences";
import { GeistMono, InterSans } from "./fonts";
import "./globals.css";


/**
 * Replaces the root layout when it fails, so it brings its own document,
 * fonts and stylesheet and sets the theme class itself (before first paint,
 * from the stored preference, the theme cookie or the system) because the
 * theme provider is gone with the layout.
 */
export default function GlobalError({ error, retry }: RouteErrorProps) {
  return (
    <html
      lang="en"
      className={`${InterSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREPAINT_THEME_SCRIPT }} />
      </head>
      <body className="antialiased">
        <RootRouteError error={error} retry={retry} />
      </body>
    </html>
  );
}
