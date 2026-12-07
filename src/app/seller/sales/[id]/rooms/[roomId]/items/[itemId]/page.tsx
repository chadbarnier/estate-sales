import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageShell } from "@/components/layout/page-shell";
import { ItemNamer } from "@/components/walkthrough/item-namer";
import { ItemPhotoButton } from "@/components/walkthrough/item-photo-button";
import { deleteItem, setItemSold } from "@/app/seller/sales/walkthrough-actions";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedPhotoUrls } from "@/lib/photos/storage";
import { getFamilySale, isEditable, isUuid } from "@/lib/seller/data";
import { isRoomKind } from "@/lib/walkthrough/rooms";

export default async function ItemPage({ params }: PageProps<"/seller/sales/[id]/rooms/[roomId]/items/[itemId]">) {
  const { id, roomId, itemId } = await params;
  await requireUser(`/seller/sales/${id}/rooms/${roomId}/items/${itemId}`);
  if (!isUuid(roomId) || !isUuid(itemId)) notFound();
  const { sale, rooms, items } = await getFamilySale(id);
  const room = rooms.find((r) => r.id === roomId);
  const item = items.find((i) => i.id === itemId && i.status !== "keep");
  if (!room || !item) notFound();

  const supabase = await createClient();
  const { data: photos } = await supabase
    .from("item_photos")
    .select("id, storage_path")
    .eq("item_id", itemId)
    .order("sort");
  const urls = await signedPhotoUrls((photos ?? []).map((p) => p.storage_path));
  const editable = isEditable(sale.status);
  const roomPath = `/seller/sales/${id}/rooms/${roomId}`;
  const live = sale.status === "scheduled" || sale.status === "live";

  return (
    <PageShell className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={roomPath}
          className="inline-flex min-h-11 items-center gap-1 self-start text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft aria-hidden className="size-5" /> {room.name}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{item.title ?? "Name a standout item"}</h1>
      </div>

      <div className="flex flex-col gap-2">
        <ul className="grid grid-cols-3 gap-2">
          {(photos ?? []).map((p, i) => (
            <li key={p.id} className={i === 0 ? "col-span-3" : undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
              <img
                src={urls.get(p.storage_path) ?? ""}
                alt={i === 0 ? "The photo just taken" : `Photo ${i + 1}`}
                className="aspect-[4/3] w-full rounded-md object-cover"
              />
            </li>
          ))}
        </ul>
        {editable && (photos?.length ?? 0) < 6 && (
          <ItemPhotoButton
            saleId={id}
            roomId={roomId}
            itemId={itemId}
            label="Another photo of it"
            goTo={() => `${roomPath}/items/${itemId}`}
          />
        )}
      </div>

      <ItemNamer
        saleId={id}
        roomId={roomId}
        roomKind={isRoomKind(room.kind) ? room.kind : null}
        roomName={room.name}
        itemId={itemId}
        editable={editable}
        saved={{
          title: item.title ?? "",
          tag: item.tag ?? "",
          category: item.category ?? "",
          price: item.price_cents != null ? String(item.price_cents / 100) : "",
          make_offer: item.make_offer,
        }}
      />

      {(live || editable) && (
        <div className="flex flex-col gap-3 border-t pt-6">
          {live && (item.status === "for_sale" || item.status === "sold") && (
            <form action={setItemSold.bind(null, id, itemId, item.status !== "sold")}>
              <Button type="submit" variant="outline">
                {item.status === "sold" ? "It's not sold after all" : "Mark as sold"}
              </Button>
            </form>
          )}
          {editable && (
            <form action={deleteItem.bind(null, id, itemId, roomPath)}>
              <Button type="submit" variant="ghost">
                Remove this item
              </Button>
            </form>
          )}
        </div>
      )}
    </PageShell>
  );
}
