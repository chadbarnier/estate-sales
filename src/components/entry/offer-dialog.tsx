"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog as D } from "radix-ui";
import { Button } from "@/components/ui/button";
import { declineOffer, takeOffer } from "@/app/bookings/actions";
import { displayTime } from "@/lib/time";

export interface Offer {
  id: string;
  sale_title: string | null;
  display_name: string | null;
  suburb: string | null;
  timezone: string;
  party_size: number;
  offer_starts_at: string | null;
  offer_expires_at: string | null;
}

/**
 * "A place came up" (102): it blocks the page until they answer, because the place is held for
 * them and nobody else can have it meanwhile.
 */
export function OfferDialog({ offer }: { offer: Offer }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const tz = offer.timezone;
  const at = offer.offer_starts_at ? displayTime(offer.offer_starts_at, tz) : "";
  const until = offer.offer_expires_at ? displayTime(offer.offer_expires_at, tz) : "";
  const minutes = offer.offer_expires_at
    ? Math.max(1, Math.round((new Date(offer.offer_expires_at).getTime() - Date.now()) / 60_000))
    : 0;
  const sale = offer.display_name ? `the ${offer.display_name} sale` : (offer.sale_title ?? "the sale");

  function act(fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, after: (d: unknown) => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) {
        setError(r.error ?? "Something went wrong. Please try again.");
        return;
      }
      setOpen(false);
      after(r.data);
    });
  }

  return (
    <D.Root open={open}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-ink/60" />
        <D.Content
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed inset-x-4 top-1/2 z-50 mx-auto flex max-w-sm -translate-y-1/2 flex-col gap-4 rounded-2xl bg-card p-5 shadow-xl"
          data-testid="offer-dialog"
        >
          <p className="text-sm font-extrabold tracking-[0.14em] text-pink uppercase">From the waitlist</p>
          <D.Title className="text-2xl">A place came up</D.Title>
          <p className="font-display text-5xl font-extrabold tracking-tight text-fig">{at}</p>
          <D.Description>
            at {sale}
            {offer.suburb ? ` in ${offer.suburb}` : ""}, for {offer.party_size}.
          </D.Description>
          <p className="rounded-lg bg-yel-soft p-3">
            It&apos;s held for you until {until}, about {minutes} {minutes === 1 ? "minute" : "minutes"} from now.
          </p>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <Button
            disabled={pending}
            onClick={() =>
              act(
                () => takeOffer(offer.id),
                (d) => router.push(`/me/bookings/${(d as { id: string }).id}`),
              )
            }
          >
            Take {at}
          </Button>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              act(
                () => declineOffer(offer.id),
                () => router.refresh(),
              )
            }
          >
            Not this time
          </Button>
          <p className="text-sm text-muted-foreground">
            &ldquo;Not this time&rdquo; keeps your place in line for the next one. If the hold runs out without an
            answer, you&apos;ll come off the waitlist.
          </p>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
