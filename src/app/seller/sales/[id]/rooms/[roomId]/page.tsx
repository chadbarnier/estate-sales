import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageShell } from "@/components/layout/page-shell";
import { PhotoManager } from "@/components/wizard/photo-manager";
import { ItemPhotoButton } from "@/components/walkthrough/item-photo-button";
import { finishRoom, removeRoom, renameRoom } from "@/app/seller/sales/walkthrough-actions";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedPhotoUrls } from "@/lib/photos/storage";
import { getFamilySale, isEditable, isUuid } from "@/lib/seller/data";
import { nextRoom, notForSaleSentence } from "@/lib/walkthrough/rooms";

export default async function RoomPage({ params }: PageProps<"/seller/sales/[id]/rooms/[roomId]">) {
  const { id, roomId } = await params;
  await requireUser(`/seller/sales/${id}/rooms/${roomId}`);
  if (!isUuid(roomId)) notFound();
  const { sale, rooms, photos, items } = await getFamilySale(id);
  const room = rooms.find((r) => r.id === roomId);
  if (!room) notFound();

  const editable = isEditable(sale.status);
  const base = `/seller/sales/${id}`;
  const roomPhotos = photos.filter((p) => p.room_id === roomId);
  const standouts = items.filter((i) => i.room_id === roomId && i.status !== "keep");
  const keeps = items.filter((i) => i.room_id === roomId && i.status === "keep");
  const next = nextRoom(rooms, roomId);

  const supabase = await createClient();
  const { data: itemPhotos } = standouts.length
    ? await supabase
        .from("item_photos")
        .select("item_id, thumb_path, sort")
        .in(
          "item_id",
          standouts.map((i) => i.id),
        )
        .order("sort")
    : { data: [] };
  const firstThumb = new Map<string, string>();
  for (const p of itemPhotos ?? []) if (!firstThumb.has(p.item_id)) firstThumb.set(p.item_id, p.thumb_path);
  const urls = await signedPhotoUrls([...roomPhotos.map((p) => p.storage_path), ...firstThumb.values()]);
  const coverId = sale.cover_photo_id ?? photos[0]?.id ?? null;

  const sentence = notForSaleSentence(
    room.name,
    keeps.map((k) => k.public_label ?? ""),
  );

  return (
    <PageShell className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={`${base}/edit/rooms`}
          className="inline-flex min-h-11 items-center gap-1 self-start text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft aria-hidden className="size-5" /> All rooms
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{room.name}</h1>
        {room.status !== "todo" && (
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            {room.status === "done" ? "Marked done." : "Marked as nothing for sale."}{" "}
            {editable && (
              <form action={finishRoom.bind(null, id, roomId, "todo")}>
                <button type="submit" className="min-h-11 text-primary underline underline-offset-4">
                  Reopen
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="whole-room">
        <h2 id="whole-room" className="text-lg font-semibold">
          1. The whole room
        </h2>
        <p className="text-muted-foreground">
          {roomPhotos.length === 0
            ? "One or two wide photos. Tip: stand in the doorway, phone sideways."
            : `${roomPhotos.length} ${roomPhotos.length === 1 ? "photo" : "photos"}. Tip: stand in the doorway, phone sideways.`}
        </p>
        <PhotoManager
          saleId={id}
          roomId={roomId}
          editable={editable}
          coverId={coverId}
          showCount={false}
          reorder={false}
          addLabel="Wide photo"
          photos={roomPhotos.map((p) => ({ id: p.id, url: urls.get(p.storage_path) ?? "", alt: p.alt_text ?? "" }))}
        />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="standouts">
        <h2 id="standouts" className="text-lg font-semibold">
          2. Anything special? <span className="font-normal text-muted-foreground">(optional)</span>
        </h2>
        <p className="text-muted-foreground">
          Things that might draw a crowd: good furniture, collections, art, tools.
        </p>
        {standouts.length > 0 && (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {standouts.map((item) => {
              const thumb = firstThumb.get(item.id);
              return (
                <li key={item.id}>
                  <Link
                    href={`${base}/rooms/${roomId}/items/${item.id}`}
                    className="flex flex-col gap-1 rounded-lg border p-2 hover:bg-accent"
                    data-testid="standout-item"
                  >
                    {thumb ? (
                      /* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */
                      <img
                        src={urls.get(thumb) ?? ""}
                        alt=""
                        className="aspect-square w-full rounded-md object-cover"
                      />
                    ) : (
                      <span className="aspect-square w-full rounded-md bg-muted" />
                    )}
                    <span className={item.title ? "font-medium" : "inline-flex items-center gap-1 text-primary"}>
                      {item.title ?? (
                        <>
                          <Pencil aria-hidden className="size-4" /> Name it
                        </>
                      )}
                    </span>
                    {item.status === "sold" && <span className="text-muted-foreground">Sold</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {editable && <ItemPhotoButton saleId={id} roomId={roomId} label="Item photo" />}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="keep">
        <h2 id="keep" className="text-lg font-semibold">
          3. Is anything in here not for sale?
        </h2>
        {sentence ? (
          <p className="rounded-lg bg-muted p-3">
            <span className="block text-sm text-muted-foreground">Buyers will see</span>
            {sentence}
          </p>
        ) : (
          <p className="text-muted-foreground">
            If you don&apos;t add anything, buyers will see that it&apos;s all for sale.
          </p>
        )}
        {editable && (
          <Button asChild variant="outline" className="self-start">
            <Link href={`${base}/rooms/${roomId}/not-for-sale`}>
              {keeps.length ? "Change what's not for sale" : "Yes, some things"}
            </Link>
          </Button>
        )}
      </section>

      {editable && (
        <div className="flex flex-col gap-3 border-t pt-6">
          <form action={finishRoom.bind(null, id, roomId, "done")}>
            <Button type="submit" className="w-full">
              {room.name} done{next ? ` · next: ${next.name}` : ""}
            </Button>
          </form>
          {roomPhotos.length === 0 && standouts.length === 0 && (
            <form action={finishRoom.bind(null, id, roomId, "nothing_for_sale")}>
              <Button type="submit" variant="outline" className="w-full">
                Nothing for sale in this room
              </Button>
            </form>
          )}
          <Button asChild variant="ghost">
            <Link href={`${base}/edit/rooms`}>Back to the checklist</Link>
          </Button>
        </div>
      )}

      {editable && (
        <details className="rounded-lg border p-3">
          <summary className="min-h-11 cursor-pointer content-center font-medium">Rename or remove this room</summary>
          <form action={renameRoom.bind(null, id, roomId)} className="mt-3 flex gap-2">
            <Input name="name" defaultValue={room.name} maxLength={40} aria-label="Room name" required />
            <Button type="submit" variant="outline">
              Rename
            </Button>
          </form>
          <form action={removeRoom.bind(null, id, roomId)} className="mt-3">
            <Button type="submit" variant="ghost">
              Remove this room
            </Button>
            <p className="text-muted-foreground">Its photos stay with the sale, ready to move to another room.</p>
          </form>
        </details>
      )}
    </PageShell>
  );
}
