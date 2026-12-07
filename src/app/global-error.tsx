"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en-AU">
      <body style={{ fontFamily: "system-ui, sans-serif", fontSize: 16, padding: 24, lineHeight: 1.5 }}>
        <h1 style={{ fontSize: 24 }}>Something went wrong</h1>
        <p>Sorry, that page didn&apos;t load. Please try again.</p>
        <button type="button" onClick={reset} style={{ minHeight: 44, padding: "0 16px", fontSize: 16 }}>
          Try again
        </button>
      </body>
    </html>
  );
}
