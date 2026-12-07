import { MessageCircle, Phone } from "lucide-react";
import type { AppSettings } from "@/lib/settings";
import type { SellerMode } from "@/lib/seller/copy";

/**
 * Spec: bereavement mode shows "talk to a person" on every seller screen.
 * Other sellers get a smaller "Need help?" line in the same place.
 */
export function SellerHelpBar({ mode, contact }: { mode: SellerMode; contact: AppSettings["supportContact"] }) {
  const { phone, email, hours } = contact;
  if (!phone && !email) return null;

  if (mode === "bereavement") {
    return (
      <aside aria-label="Talk to a person" className="border-b bg-accent">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <p className="font-medium text-accent-foreground">Would you like to talk to a person?</p>
          <div className="flex flex-wrap gap-2">
            {phone && (
              <a
                href={`tel:${phone.replace(/\s/g, "")}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-background px-3 font-medium text-primary"
              >
                <Phone aria-hidden className="size-5" /> Call {phone}
              </a>
            )}
            {email && (
              <a
                href={`mailto:${email}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-background px-3 font-medium text-primary"
              >
                <MessageCircle aria-hidden className="size-5" /> Email us
              </a>
            )}
          </div>
          {hours && <p className="w-full text-accent-foreground/80">{hours}</p>}
        </div>
      </aside>
    );
  }

  return (
    <aside aria-label="Help" className="mx-auto max-w-3xl px-4 pt-4 text-muted-foreground">
      Need help?{" "}
      {phone ? (
        <a href={`tel:${phone.replace(/\s/g, "")}`} className="font-medium text-primary underline underline-offset-4">
          Call {phone}
        </a>
      ) : (
        <a href={`mailto:${email}`} className="font-medium text-primary underline underline-offset-4">
          Email us
        </a>
      )}
    </aside>
  );
}
