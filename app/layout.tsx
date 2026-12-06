import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import { GeistSans, GeistMono, InterSans } from './fonts'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { ConsentManager } from '@/components/consent-manager'
import { ThemeProvider } from '@/components/theme-provider'
import { ThemeSettingsSync } from '@/components/theme-settings-sync'
import { Toaster } from '@/components/ui/toaster'
import { DeploymentFailureNotice } from '@/components/deployment-failure-notice'
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  SITE_NAME,
  SITE_URL,
  SOCIAL_IMAGE,
} from '@/lib/seo'
import {
  APP_THEME_COLORS,
  THEME_COOKIE_NAME,
  THEME_STORAGE_KEY,
  isThemePreference,
} from '@/lib/theme-preferences'
import './globals.css'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // Keyed to the OS scheme on purpose: the metas are static, and the in-app
  // theme only resolves on the client. Colours are the app shell's background.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: APP_THEME_COLORS.light },
    { media: '(prefers-color-scheme: dark)', color: APP_THEME_COLORS.dark },
  ],
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: DEFAULT_TITLE,
  description: DEFAULT_DESCRIPTION,
  icons: {
    icon: [
      { url: '/favicon.ico', type: 'image/x-icon', sizes: '16x16 32x32 48x48' },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180' }],
  },
  openGraph: {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    type: 'website',
    images: [SOCIAL_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [SOCIAL_IMAGE],
  },
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const cookieStore = await cookies()
  const themeCookie = cookieStore.get(THEME_COOKIE_NAME)?.value
  const defaultTheme = isThemePreference(themeCookie) ? themeCookie : "system"

  return (
    // The font variables live on <html> so `:root`'s --font-sans/--font-mono
    // (app/tailwind-theme.css) can resolve them for every var(--font-*) reader.
    <html
      lang="en"
      className={`${InterSans.variable} ${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme={defaultTheme}
          enableSystem
          storageKey={THEME_STORAGE_KEY}
        >
          <ThemeSettingsSync />
          <ConsentManager>{children}</ConsentManager>
          <Toaster />
          <DeploymentFailureNotice />
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
