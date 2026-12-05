"use client";

import { RootRouteError, type RouteErrorProps } from "@/components/route-error";
import { THEME_STORAGE_KEY } from "@/lib/theme-preferences";
import { GeistMono, InterSans } from "./fonts";
import "./globals.css";

// Runs before first paint, the way next-themes does in the root layout, so a
// dark preference never flashes light. Same resolution as the theme provider:
// a stored "dark" or "light" wins, anything else follows the system.
const themeScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

/**
 * Replaces the root layout when it fails, so it brings its own document,
 * fonts and stylesheet and sets the theme class itself because the theme
 * provider is gone with the layout.
 */
export default function GlobalError({ error, retry }: RouteErrorProps) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${InterSans.variable} ${GeistMono.variable} antialiased`}>
        <RootRouteError error={error} retry={retry} />
      </body>
    </html>
  );
}
