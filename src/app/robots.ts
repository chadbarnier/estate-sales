import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const base = siteConfig().url;
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/me", "/seller", "/admin", "/api/", "/auth/"] },
    sitemap: new URL("/sitemap.xml", base).toString(),
  };
}
