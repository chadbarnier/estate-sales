import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { requireUser } from "@/lib/auth";
import { getSellerProfile } from "@/lib/seller/data";
import { createSale } from "../actions";

export default async function NewSalePage() {
  const user = await requireUser("/seller/sales/new");
  if (!(await getSellerProfile(user.id))) redirect("/seller/onboarding");
  return (
    <PageShell className="flex max-w-xl flex-col gap-4">
      <PageTitle>Set up your sale</PageTitle>
      <p>
        There are a few short steps: the basics, dates, address, entry times, photos and information for buyers.
        Everything saves as you go, so you can stop and come back any time.
      </p>
      <form action={createSale}>
        <Button type="submit" size="lg">
          Start
        </Button>
      </form>
    </PageShell>
  );
}
