import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PageShell, PageTitle } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { getPublicSale } from "@/lib/discovery/queries";
import { publicItem } from "@/lib/discovery/catalogue";
import { itemPrice } from "@/lib/discovery/catalogue-window";
import { CATEGORIES, labelFor } from "@/lib/listing/options";

// Items are members-only, so keep them out of search engines.
export const metadata: Metadata = { robots: { index: false } };

export default async function ItemPage({ params }: PageProps<"/sales/[slug]/items/[itemId]">) {
  const { slug, itemId } = await params;
  const sale = await getPublicSale(slug);
  if (!sale) notFound();
  const found = await publicItem(itemId);
  if (!found || found.item.sale_id !== sale.id) notFound();
  const { item, photos } = found;

  return (
    <PageShell className="flex max-w-3xl flex-col gap-6">
      <Link
        href={`/sales/${slug}`}
        className="inline-flex min-h-11 items-center gap-1 self-start text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft aria-hidden className="size-5" /> {sale.title}
      </Link>
      <div className="flex flex-col gap-2">
        <PageTitle>{item.title}</PageTitle>
        <p className="text-xl font-semibold">{item.sold ? "Sold" : itemPrice(item)}</p>
        <div className="flex flex-wrap gap-2">
          {item.room_name && <Badge variant="secondary">{item.room_name}</Badge>}
          {item.category && <Badge variant="secondary">{labelFor(CATEGORIES, item.category)}</Badge>}
        </div>
      </div>
      <ul className="flex flex-col gap-3">
        {photos.map((p, i) => (
          <li key={p.id}>
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
            <img
              src={p.url}
              alt={`${item.title}, photo ${i + 1}`}
              width={p.width}
              height={p.height}
              className="w-full rounded-xl object-cover"
            />
          </li>
        ))}
      </ul>
      {item.description && <p className="whitespace-pre-wrap">{item.description}</p>}
      {item.dimensions && <p>Size: {item.dimensions}</p>}
      {item.condition && <p>Condition: {item.condition}</p>}
      <p className="text-muted-foreground">
        Items can&apos;t be held or bought ahead. Come along while the sale is open.
      </p>
    </PageShell>
  );
}
