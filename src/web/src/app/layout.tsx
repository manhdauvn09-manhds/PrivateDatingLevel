import { Inter } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";

import { Providers } from "@/components/providers/providers";
import { ServiceWorkerRegister } from "@/components/providers/sw-register";
import { WebVitals } from "@/components/providers/web-vitals";

import type { Metadata, Viewport } from "next";


import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  preload: true,
});

// PHASE-19-seo2: site URL drives canonical + OG. Defaults to prod domain;
// override via NEXT_PUBLIC_SITE_URL in dev/staging.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://app.privatelevelup.dating";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  // PHASE-19-seo: title template — per-page metadata can set unique tab title.
  title: {
    default: "PrivateLevelUp",
    template: "%s · PrivateLevelUp",
  },
  description: "Internal anonymous dating platform — web v2",
  applicationName: "PrivateLevelUp",
  robots: { index: false, follow: false, nocache: true },
  manifest: "/manifest.json",
  // PHASE-19-seo2: canonical + vi/en alternates for share-target preview.
  alternates: {
    canonical: "/",
    languages: {
      vi: "/",
      en: "/",
    },
  },
  // OG/Twitter for in-org share previews (Slack/Zalo). robots=noindex still
  // applies; this only affects how rich-previews render the share card.
  openGraph: {
    type: "website",
    siteName: "PrivateLevelUp",
    title: "PrivateLevelUp",
    description: "Internal anonymous dating platform — web v2",
    locale: "vi_VN",
  },
  twitter: {
    card: "summary",
    title: "PrivateLevelUp",
    description: "Internal anonymous dating platform — web v2",
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "PrivateLevelUp",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0f" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Resolve locale + messages on the server so hydration is deterministic.
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} className="dark" suppressHydrationWarning>
      <body
        className={`${inter.variable} min-h-screen bg-background font-sans text-foreground antialiased`}
      >
        {/* PHASE-19-seo3: noscript fallback so JS-disabled clients see a real message
            instead of a blank page (crawlers + a11y tools also benefit). */}
        <noscript>
          <div style={{ padding: "1rem", textAlign: "center", fontFamily: "system-ui" }}>
            PrivateLevelUp yêu cầu bật JavaScript để hoạt động. Vui lòng bật JS trong
            cài đặt trình duyệt.
          </div>
        </noscript>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
        <ServiceWorkerRegister />
        <WebVitals />
      </body>
    </html>
  );
}
