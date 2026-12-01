import type { Metadata } from "next";
import localFont from "next/font/local";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { CookieConsent } from "@/components/layout/cookie-consent";
import { GooeyToaster } from "@/components/ui/goey-toaster";
import { siteConfig } from "@/lib/site-config";
import { connection } from "next/server";
import "@aejkatappaja/phantom-ui/ssr.css";
import "goey-toast/styles.css";
import "./globals.css";

const inter = localFont({
  src: "./fonts/inter.woff2",
  variable: "--font-inter",
  weight: "100 900",
});

const cormorant = localFont({
  src: "./fonts/cormorantgaramond.woff2",
  variable: "--font-cormorant-garamond",
  weight: "300 700",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    template: "%s | MOEMA",
    default: "MOEMA | Koleksi Tas",
  },
  description: siteConfig.description,
  keywords: ["moema", "premium bags", "fashion bags", "designer handbags", "women bags", "luxury bags"],
  authors: [{ name: "Koleksi MOEMA" }],
  creator: "Koleksi MOEMA",
  publisher: "Koleksi MOEMA",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: siteConfig.url,
    siteName: siteConfig.siteName,
    title: "MOEMA | Koleksi Tas",
    description: siteConfig.description,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "MOEMA premium fashion bags",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MOEMA | Premium Fashion Bags",
    description: siteConfig.description,
    images: ["/og-image.png"],
    creator: "@moemacollection",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'MOEMA',
  },
  other: {
    'theme-color': '#111111',
  },
};


export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Nonce-based CSP requires a fresh server render so every script receives
  // the per-request nonce generated in proxy.ts.
  await connection();

  return (
    <html lang="id">
      <head>
        {/* Preconnect to Typekit for faster font loading */}
        <link rel="preconnect" href="https://use.typekit.net" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://p.typekit.net" crossOrigin="anonymous" />
      </head>
      <body className={`${inter.variable} ${cormorant.variable} antialiased`}>
        <NuqsAdapter>
          {children}
        </NuqsAdapter>
        <CookieConsent />
        <GooeyToaster
          position="top-center"
          duration={4200}
          gap={12}
          offset={24}
          preset="smooth"
          spring={false}
          bounce={0.08}
          closeButton="top-right"
          closeOnEscape
          maxQueue={4}
          queueOverflow="drop-oldest"
          showTimestamp={false}
          swipeToDismiss
          visibleToasts={3}
        />
      </body>
    </html>
  );
}
