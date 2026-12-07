import { describe, expect, it } from "vitest";
import { isProtectedPath } from "@/lib/routes";
import { MAIN_NAV, isNavActive } from "@/lib/nav";

describe("isProtectedPath", () => {
  it.each(["/me", "/me/weekend", "/seller", "/seller/sales/new", "/admin", "/admin/review"])("protects %s", (p) => {
    expect(isProtectedPath(p)).toBe(true);
  });

  it.each(["/", "/sales", "/sales/abc", "/login", "/membership", "/sellers-guide", "/meet", "/administrator"])(
    "leaves %s public",
    (p) => {
      expect(isProtectedPath(p)).toBe(false);
    },
  );
});

describe("isNavActive", () => {
  it("home is active only on /", () => {
    expect(isNavActive("/", "/")).toBe(true);
    expect(isNavActive("/", "/sales")).toBe(false);
  });

  it("sections are active for nested pages", () => {
    expect(isNavActive("/sales", "/sales/abc")).toBe(true);
    expect(isNavActive("/me", "/me/weekend")).toBe(true);
    expect(isNavActive("/sell", "/seller")).toBe(false);
  });

  it("has four mobile tabs", () => {
    expect(MAIN_NAV).toHaveLength(4);
  });
});
