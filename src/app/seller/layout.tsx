import type { Metadata } from "next";
import { SellerHelpBar } from "@/components/seller/help-bar";
import { requireUser } from "@/lib/auth";
import { getSellerProfile } from "@/lib/seller/data";
import type { SellerMode } from "@/lib/seller/copy";

export const metadata: Metadata = { title: "Your sale", robots: { index: false } };

export default async function SellerLayout({ children }: LayoutProps<"/seller">) {
  const user = await requireUser("/seller");
  const profile = await getSellerProfile(user.id);
  return (
    <div className="theme-seller min-h-full">
      <SellerHelpBar mode={(profile?.seller_mode ?? "standard") as SellerMode} />
      {children}
    </div>
  );
}
