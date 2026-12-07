export type NavIcon = "home" | "browse" | "sell" | "account";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
}

export const MAIN_NAV: readonly NavItem[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/sales", label: "Browse", icon: "browse" },
  { href: "/sell", label: "Sell", icon: "sell" },
  { href: "/me", label: "Account", icon: "account" },
];

/** "/" is active only on the home page; other items are active for their whole section. */
export function isNavActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
