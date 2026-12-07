import { describe, expect, it } from "vitest";
import { postAuthPath, safeNextPath } from "@/lib/safe-redirect";

const SITE = "https://example.com.au";

describe("safeNextPath", () => {
  it.each([
    ["/me", "/me"],
    ["/sales?when=weekend#map", "/sales?when=weekend#map"],
    ["https://example.com.au/me/weekend", "/me/weekend"],
    ["/../admin", "/admin"],
  ])("keeps same-site destination %s", (input, expected) => {
    expect(safeNextPath(input, SITE)).toBe(expected);
  });

  it.each([
    "https://evil.example/phish",
    "//evil.example/phish",
    "/\\evil.example",
    "javascript:alert(1)",
    "http://example.com.au/me", // different scheme = different origin
    "not a url",
    "",
  ])("rejects %s", (input) => {
    expect(safeNextPath(input, SITE)).toBe("/");
  });

  it("uses the fallback for missing values", () => {
    expect(safeNextPath(null, SITE, "/me")).toBe("/me");
    expect(safeNextPath(undefined, SITE, "/me")).toBe("/me");
  });
});

describe("postAuthPath", () => {
  it("defaults to the account page", () => {
    expect(postAuthPath(null, SITE)).toBe("/me");
  });

  it.each(["/login", "/signup?next=/me", "/auth/confirm", "/auth"])("never returns to auth page %s", (input) => {
    expect(postAuthPath(input, SITE)).toBe("/me");
  });

  it("keeps pages that merely start with the same letters", () => {
    expect(postAuthPath("/authors", SITE)).toBe("/authors");
  });
});
