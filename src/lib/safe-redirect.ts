/**
 * Turns an untrusted `next` value into a same-site path, so sign-in links
 * can't be used to bounce people to another website.
 * Accepts relative paths ("/me") and absolute URLs on our own origin.
 */
export function safeNextPath(next: string | null | undefined, siteUrl: string, fallback = "/"): string {
  if (!next) return fallback;
  const trimmed = next.trim();

  // Reject protocol-relative ("//evil.com") and backslash tricks ("/\evil.com").
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.startsWith("/\\")) {
    return normalise(trimmed, siteUrl) ?? fallback;
  }

  try {
    const url = new URL(trimmed);
    if (url.origin !== new URL(siteUrl).origin) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

function normalise(path: string, siteUrl: string): string | null {
  try {
    const base = new URL(siteUrl);
    const url = new URL(path, base);
    if (url.origin !== base.origin) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

/** Auth pages shouldn't be a post-login destination. */
export function postAuthPath(next: string | null | undefined, siteUrl: string): string {
  const path = safeNextPath(next, siteUrl, "/me");
  return /^\/(login|signup|auth)(\/|$|\?)/.test(path) ? "/me" : path;
}
