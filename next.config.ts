import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";
import { withSentryConfig } from "@sentry/nextjs/config";

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  // The offline page is precached so it can be shown with no connection.
  additionalPrecacheEntries: [{ url: "/~offline", revision: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" }],
  // Only HTML-free static build output is precached.
  exclude: [/\.map$/, /^manifest.*\.js$/, /\.html$/],
  disable: process.env.NODE_ENV === "development",
});

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

/**
 * Production sets NEXT_PUBLIC_SITE_URL. Vercel previews don't, so sign-in links would land on
 * localhost or production; use the preview's own branch address instead (allowed by decision H1).
 */
function siteUrl(): string | undefined {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const host = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
  return process.env.VERCEL_ENV === "preview" && host ? `https://${host}` : undefined;
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: siteUrl() ? { NEXT_PUBLIC_SITE_URL: siteUrl() } : {},
  poweredByHeader: false,
  typedRoutes: false,
  // Photos are posted to server actions; the phone shrinks them to 2000 px first (usually < 1 MB).
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default withSentryConfig(withSerwist(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  // Source maps upload only when a token is present (CI/Vercel), so local builds stay offline-friendly.
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  silent: !process.env.CI,
  widenClientFileUpload: true,
  telemetry: false,
});
