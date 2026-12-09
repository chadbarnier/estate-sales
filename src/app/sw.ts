/// <reference lib="webworker" />
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import { CacheFirst, ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist, StaleWhileRevalidate } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Privacy: HTML pages, RSC payloads and API responses are never cached, because they can hold
// personal data (and, from Milestone 3, revealed addresses). Only static assets are cached.
// The one exception is door mode's page shell (decision 96), so the family can reopen it with no
// signal. That page carries no names: the list itself lives in IndexedDB on the phone.
const runtimeCaching: RuntimeCaching[] = [
  {
    matcher: ({ url, sameOrigin, request }) =>
      sameOrigin && request.destination === "document" && /^\/seller\/sales\/[^/]+\/door\/[^/]+$/.test(url.pathname),
    handler: new NetworkFirst({
      cacheName: "door-shell",
      networkTimeoutSeconds: 4,
      plugins: [new ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 3 })],
    }),
  },
  {
    matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/_next/static/"),
    handler: new CacheFirst({
      cacheName: "next-static",
      plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 365 })],
    }),
  },
  {
    matcher: ({ request, sameOrigin }) =>
      sameOrigin && (request.destination === "font" || request.destination === "image"),
    handler: new StaleWhileRevalidate({
      cacheName: "static-media",
      plugins: [new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 })],
    }),
  },
  {
    // Everything else (pages, RSC, API, cross-origin) always goes to the network.
    matcher: () => true,
    handler: new NetworkOnly(),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching,
  fallbacks: {
    entries: [{ url: "/~offline", matcher: ({ request }) => request.destination === "document" }],
  },
});

serwist.addEventListeners();
