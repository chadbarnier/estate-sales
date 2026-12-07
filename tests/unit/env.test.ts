import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "@/lib/env";

const base = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
};

describe("parsePublicEnv", () => {
  it("applies defaults", () => {
    const env = parsePublicEnv(base);
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
    expect(env.NEXT_PUBLIC_APP_NAME).toBe("Estate Sales");
    expect(env.NEXT_PUBLIC_AUTH_GOOGLE).toBe(false);
  });

  it("parses flags", () => {
    expect(parsePublicEnv({ ...base, NEXT_PUBLIC_AUTH_GOOGLE: "true" }).NEXT_PUBLIC_AUTH_GOOGLE).toBe(true);
    expect(parsePublicEnv({ ...base, NEXT_PUBLIC_AUTH_GOOGLE: "1" }).NEXT_PUBLIC_AUTH_GOOGLE).toBe(true);
    expect(parsePublicEnv({ ...base, NEXT_PUBLIC_AUTH_GOOGLE: "" }).NEXT_PUBLIC_AUTH_GOOGLE).toBe(false);
  });

  it("allows an empty Sentry DSN", () => {
    expect(() => parsePublicEnv({ ...base, NEXT_PUBLIC_SENTRY_DSN: "" })).not.toThrow();
  });

  it("fails clearly when Supabase is not configured", () => {
    expect(() => parsePublicEnv({})).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });
});
