"use client";

import { useEffect, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { shareLinks, withRef } from "@/lib/discovery/share";

/** Native share sheet where the browser has one, plus plain links that work everywhere. */
export function ShareButtons({ url, title }: { url: string; title: string }) {
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && "share" in navigator), []);

  return (
    <section aria-labelledby="share-heading" className="flex flex-col gap-3">
      <h2 id="share-heading" className="text-lg font-semibold">
        Share this sale
      </h2>
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <Button
            type="button"
            onClick={() => navigator.share({ title, url: withRef(url, "native") }).catch(() => undefined)}
          >
            <Share2 aria-hidden />
            Share
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(withRef(url, "copy"));
              toast.success("Link copied");
            } catch {
              toast.error("Couldn't copy the link");
            }
          }}
        >
          <Copy aria-hidden />
          Copy link
        </Button>
        {shareLinks(url, title).map((l) => (
          <Button key={l.channel} asChild variant="outline">
            <a href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">
              {l.label}
            </a>
          </Button>
        ))}
      </div>
    </section>
  );
}
