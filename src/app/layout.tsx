import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Toaster } from "sonner";
import { SiteHeader } from "@/components/layout/site-header";
import { MobileTabBar } from "@/components/layout/nav-link-list";
import { siteConfig } from "@/lib/site";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-sans-family", display: "swap" });

export function generateMetadata(): Metadata {
  const site = siteConfig();
  return {
    metadataBase: new URL(site.url),
    title: { default: site.name, template: `%s · ${site.name}` },
    description: site.description,
    applicationName: site.name,
    appleWebApp: { capable: true, title: site.name, statusBarStyle: "default" },
    formatDetection: { telephone: false },
    openGraph: { type: "website", siteName: site.name, locale: "en_AU" },
  };
}

export const viewport: Viewport = {
  themeColor: "#2f5d4c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-AU" className={sans.variable}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <SiteHeader />
        {/* Bottom padding keeps content clear of the mobile tab bar. */}
        <main id="main" className="flex-1 pb-24 md:pb-0">
          {children}
        </main>
        <MobileTabBar />
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
