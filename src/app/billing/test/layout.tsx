import { notFound } from "next/navigation";
import { isFakeBilling } from "@/lib/billing/config";

/** The test checkout and portal exist only while the fake provider runs (decision 60). */
export default function TestBillingLayout({ children }: LayoutProps<"/billing/test">) {
  if (!isFakeBilling()) notFound();
  return children;
}

export const metadata = { robots: { index: false } };
