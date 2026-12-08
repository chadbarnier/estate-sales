import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SaveButton } from "@/components/discovery/save-button";
import { badges, dateSpan, distanceLabel, phaseLabel, type PublicSale } from "@/lib/discovery/format";

export function SaleCard({
  sale,
  imageUrl,
  distanceKm,
  saved,
  signedIn,
  now,
}: {
  sale: PublicSale;
  imageUrl: string | null;
  distanceKm: number | null;
  saved: boolean;
  signedIn: boolean;
  now?: Date;
}) {
  const href = `/sales/${sale.slug}`;
  const phase = phaseLabel(sale, now);
  return (
    <article
      data-testid="sale-card"
      className="relative flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs"
      aria-labelledby={`sale-${sale.id}`}
    >
      <div className="relative aspect-[4/3] bg-muted">
        {imageUrl && (
          // Guests get a 48 px pre-blurred image; the extra CSS blur only smooths the scaling.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className={signedIn ? "size-full object-cover" : "size-full scale-110 object-cover blur-md"}
          />
        )}
        {phase && (
          <span className="absolute top-2 left-2 rounded-md bg-background/95 px-2 py-0.5 text-sm font-medium">
            {phase}
          </span>
        )}
      </div>
      <div className="absolute top-2 right-2 z-10">
        <SaveButton saleId={sale.id!} title={sale.title ?? "sale"} saved={saved} signedIn={signedIn} nextPath={href} />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 id={`sale-${sale.id}`} className="text-lg leading-snug font-semibold">
          {/* The whole card is clickable through this link's ::after. */}
          <Link href={href} className="outline-none after:absolute after:inset-0 focus-visible:underline">
            {sale.title}
          </Link>
        </h3>
        <p className="flex items-center gap-2 text-muted-foreground">
          <MapPin aria-hidden className="size-4 shrink-0" />
          <span>
            {sale.suburb}
            {distanceKm != null && <span> · {distanceLabel(distanceKm)}</span>}
          </span>
        </p>
        <p className="flex items-center gap-2 text-muted-foreground">
          <CalendarDays aria-hidden className="size-4 shrink-0" />
          <span>{dateSpan(sale.first_day, sale.last_day)}</span>
        </p>
        {(sale.highlights?.length ?? 0) > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Highlights">
            {sale.highlights!.slice(0, 5).map((h) => (
              <li key={h}>
                <Badge variant="secondary" className="font-normal">
                  {h}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        {badges(sale).length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Good to know">
            {badges(sale).map((b) => (
              <li key={b}>
                <Badge variant={b === "Members' hour" ? "members" : "tint"}>{b}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
