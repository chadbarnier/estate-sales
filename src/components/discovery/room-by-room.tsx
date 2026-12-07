import Link from "next/link";
import { notForSaleSentence } from "@/lib/walkthrough/rooms";
import { itemPrice } from "@/lib/discovery/catalogue-window";
import { labelFor, CATEGORIES } from "@/lib/listing/options";
import type { PublicItem, PublicRoom } from "@/lib/discovery/catalogue";
import type { SalePhotoView } from "@/lib/discovery/queries";

function ItemCard({ item, slug }: { item: PublicItem; slug: string }) {
  return (
    <li>
      <Link
        href={`/sales/${slug}/items/${item.id}`}
        className="flex flex-col gap-1 rounded-lg border p-2 hover:bg-accent"
        data-testid="public-item"
      >
        {item.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
          <img src={item.thumbUrl} alt="" loading="lazy" className="aspect-square w-full rounded-md object-cover" />
        ) : (
          <span className="aspect-square w-full rounded-md bg-muted" />
        )}
        <span className="font-medium">{item.title}</span>
        <span className="text-muted-foreground">{item.sold ? "Sold" : itemPrice(item)}</span>
      </Link>
    </li>
  );
}

export function RoomByRoom({
  slug,
  rooms,
  photos,
  items,
  notice,
  summary,
}: {
  slug: string;
  rooms: PublicRoom[];
  photos: SalePhotoView[];
  items: PublicItem[];
  /** Why items aren't shown yet (tier windows), or null. */
  notice: React.ReactNode | null;
  summary: { category: string; item_count: number }[];
}) {
  const total = summary.reduce((n, c) => n + c.item_count, 0);
  const roomIds = new Set(rooms.map((r) => r.id));
  const looseItems = items.filter((i) => !i.room_id || !roomIds.has(i.room_id));

  return (
    <section aria-labelledby="rooms-heading" className="flex flex-col gap-4">
      <h2 id="rooms-heading" className="text-lg font-semibold">
        Room by room
      </h2>
      {notice && total > 0 && (
        <div className="rounded-lg border bg-muted p-3" data-testid="catalogue-locked">
          <p className="font-medium">
            {total} standout {total === 1 ? "item" : "items"}:{" "}
            {summary.map((c) => `${labelFor(CATEGORIES, c.category) || "Other"} (${c.item_count})`).join(", ")}
          </p>
          <div className="text-muted-foreground">{notice}</div>
        </div>
      )}
      {rooms.map((room) => {
        const roomPhotos = photos.filter((p) => p.roomId === room.id);
        const roomItems = items.filter((i) => i.room_id === room.id);
        const sentence = notForSaleSentence(room.name, room.not_for_sale);
        return (
          <div key={room.id} className="flex flex-col gap-2 border-t pt-4" data-testid="public-room">
            <h3 className="font-semibold">
              {room.name}{" "}
              {room.photo_count > 0 && (
                <span className="font-normal text-muted-foreground">
                  · {room.photo_count} {room.photo_count === 1 ? "photo" : "photos"}
                </span>
              )}
            </h3>
            {roomPhotos.length > 0 && (
              <ul className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1">
                {roomPhotos.map((p, i) => (
                  <li key={p.id} className="w-[70%] shrink-0 snap-start sm:w-[40%]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                    <img
                      src={p.url}
                      alt={p.alt ?? `${room.name}, photo ${i + 1}`}
                      width={p.width}
                      height={p.height}
                      loading="lazy"
                      className="aspect-[4/3] w-full rounded-lg object-cover"
                    />
                  </li>
                ))}
              </ul>
            )}
            {sentence ? <p>{sentence}</p> : <p className="text-muted-foreground">Everything here is for sale.</p>}
            {roomItems.length > 0 && (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {roomItems.map((item) => (
                  <ItemCard key={item.id} item={item} slug={slug} />
                ))}
              </ul>
            )}
          </div>
        );
      })}
      {looseItems.length > 0 && (
        <div className="flex flex-col gap-2 border-t pt-4">
          <h3 className="font-semibold">More standout items</h3>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {looseItems.map((item) => (
              <ItemCard key={item.id} item={item} slug={slug} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
