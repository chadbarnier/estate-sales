import { publicEnv } from "@/lib/env";

// Product name and domain are open questions in the spec; both come from env so renaming is a config change.
export function siteConfig() {
  const env = publicEnv();
  return {
    name: env.NEXT_PUBLIC_APP_NAME,
    url: env.NEXT_PUBLIC_SITE_URL,
    description: "Find estate sales near you, book a time to go in, and get there first.",
  };
}
