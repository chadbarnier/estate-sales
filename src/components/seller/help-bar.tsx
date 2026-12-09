import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { SellerMode } from "@/lib/seller/copy";

/**
 * Help on every seller screen, in the app (decision 132): no phone numbers. Bereavement mode offers it
 * more warmly, as the spec's "talk to a person"; a person from our team replies in the app.
 */
export function SellerHelpBar({ mode }: { mode: SellerMode }) {
  if (mode === "bereavement") {
    return (
      <aside aria-label="Help from a person" className="border-b bg-accent">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <p className="flex-1 text-accent-foreground">
            Would you like some help? Send us a message and a person will reply here.
          </p>
          <Link
            href="/help"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-background px-3 font-medium text-primary"
          >
            <MessageCircle aria-hidden className="size-5" /> Ask for help
          </Link>
        </div>
      </aside>
    );
  }

  return (
    <aside aria-label="Help" className="mx-auto max-w-3xl px-4 pt-4 text-muted-foreground">
      Need help?{" "}
      <Link href="/help" className="font-medium text-primary underline underline-offset-4">
        Ask us in the app
      </Link>
    </aside>
  );
}
