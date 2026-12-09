/** Areas that need a signed-in user. Role checks (admin) happen on the server in each area's layout. */
export const PROTECTED_PREFIXES = ["/me", "/seller", "/admin", "/billing"] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
