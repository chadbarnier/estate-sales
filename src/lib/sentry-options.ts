import type { DataCollection } from "@sentry/core";

/**
 * Privacy: requests here carry auth cookies, sign-in tokens in query strings
 * (/auth/confirm?token_hash=…) and, later, addresses and bereavement details.
 * None of that may reach Sentry.
 */
export const sentryDataCollection: DataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
};
