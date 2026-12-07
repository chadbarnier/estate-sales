import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSellerProfile } from "@/lib/seller/data";

export default async function OnboardingStart() {
  const user = await requireUser("/seller/onboarding");
  const profile = await getSellerProfile(user.id);
  // First visit starts at the beginning; returning sellers carry on from the reason question.
  redirect(profile ? "/seller/onboarding/reason" : "/seller/onboarding/about-you");
}
