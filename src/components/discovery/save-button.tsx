"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { setSaleSaved } from "@/app/sales/actions";
import { cn } from "@/lib/utils";

export function SaveButton({
  saleId,
  title,
  saved,
  signedIn,
  nextPath,
  withLabel = false,
}: {
  saleId: string;
  title: string;
  saved: boolean;
  signedIn: boolean;
  nextPath: string;
  withLabel?: boolean;
}) {
  const [optimistic, setOptimistic] = useState(saved);
  const [pending, startTransition] = useTransition();
  const classes = cn(
    "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border bg-background/95 px-3 font-medium shadow-sm",
    "outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
  );

  if (!signedIn) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(nextPath)}`}
        className={classes}
        aria-label={`Sign in to save ${title}`}
      >
        <Heart aria-hidden className="size-5" />
        {withLabel && <span>Save</span>}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={classes}
      aria-pressed={optimistic}
      aria-label={withLabel ? undefined : `Save ${title}`}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const next = !optimistic;
          setOptimistic(next);
          const res = await setSaleSaved(saleId, next);
          if (!res.ok) {
            setOptimistic(!next);
            toast.error(
              res.error,
              res.upgrade
                ? { action: { label: "About membership", onClick: () => window.location.assign("/membership") } }
                : undefined,
            );
          } else toast.success(next ? "Saved to My weekend" : "Removed from My weekend");
        })
      }
    >
      <Heart aria-hidden className={cn("size-5", optimistic && "fill-primary text-primary")} />
      {withLabel && <span>{optimistic ? "Saved" : "Save"}</span>}
    </button>
  );
}
