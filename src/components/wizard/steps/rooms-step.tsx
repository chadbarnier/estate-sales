import Link from "next/link";
import { CheckCircle2, ChevronRight, Circle, MinusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { RoomSetup } from "@/components/walkthrough/room-setup";
import { addRoom, createRooms, movePhotoToRoom } from "@/app/seller/sales/walkthrough-actions";
import { signedPhotoUrls } from "@/lib/photos/storage";
import { isEditable } from "@/lib/seller/data";
import { sellerCopy } from "@/lib/seller/copy";
import { nextRoom, PHOTO_TIPS, roomsDone, ROOM_KIND_LABELS, ROOM_KINDS } from "@/lib/walkthrough/rooms";
import { MIN_LISTING_PHOTOS, MIN_LISTING_ROOMS } from "@/lib/listing/completeness";
import type { StepProps } from "./types";

export function RoomsStep(props: StepProps & { tips: boolean }) {
  return <RoomsStepInner {...props} />;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function RoomsStepInner({ data, mode, tips }: StepProps & { tips: boolean }) {
  const { sale, rooms, photos, items } = data;
  const editable = isEditable(sale.status);
  const base = `/seller/sales/${sale.id}`;

  if (rooms.length === 0 && editable) {
    return <RoomSetup action={createRooms.bind(null, sale.id)} />;
  }

  const next = nextRoom(rooms);

  if (tips) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">Photos that bring people in</h2>
          <p className="text-muted-foreground">
            Good room photos are the biggest reason buyers decide to come. Each room takes about a minute.
          </p>
        </div>
        <ol className="flex flex-col gap-3">
          {PHOTO_TIPS.map((t, i) => (
            <li key={t.head} className="flex gap-3 rounded-lg border p-3">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground"
              >
                {i + 1}
              </span>
              <span className="flex flex-col">
                <span className="font-medium">{t.head}</span>
                <span className="text-muted-foreground">{t.body}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="text-muted-foreground">{sellerCopy("photosIntro", mode)}</p>
        <Button asChild size="lg">
          <Link href={next ? `${base}/rooms/${next.id}` : `${base}/edit/rooms`}>Start with the first room</Link>
        </Button>
      </div>
    );
  }

  const done = roomsDone(rooms);
  const loose = photos.filter((p) => !p.room_id);
  const looseUrls = loose.length ? await signedPhotoUrls(loose.map((p) => p.storage_path)) : new Map<string, string>();
  const roomsWithPhotos = new Set(photos.flatMap((p) => (p.room_id ? [p.room_id] : []))).size;
  const photosLeft = Math.max(0, MIN_LISTING_PHOTOS - photos.length);
  const roomsLeft = Math.max(0, MIN_LISTING_ROOMS - roomsWithPhotos);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">Your rooms</h2>
        <p role="status">
          {done} of {plural(rooms.length, "room")} done · {plural(photos.length, "photo")} so far
        </p>
        {(photosLeft > 0 || roomsLeft > 0) && (
          <p className="text-muted-foreground">
            To list the sale you need at least {MIN_LISTING_PHOTOS} photos across {MIN_LISTING_ROOMS} rooms.
          </p>
        )}
      </div>

      <ul className="flex flex-col divide-y rounded-lg border">
        {rooms.map((r) => {
          const roomPhotos = photos.filter((p) => p.room_id === r.id).length;
          const standouts = items.filter((i) => i.room_id === r.id && i.status !== "keep").length;
          const keeps = items.filter((i) => i.room_id === r.id && i.status === "keep").length;
          const meta =
            r.status === "nothing_for_sale"
              ? "Nothing for sale"
              : [
                  roomPhotos ? plural(roomPhotos, "photo") : r.status === "todo" ? "Not started" : "No photos",
                  standouts ? plural(standouts, "standout item") : null,
                  keeps ? `${keeps} not for sale` : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
          const Icon = r.status === "done" ? CheckCircle2 : r.status === "nothing_for_sale" ? MinusCircle : Circle;
          return (
            <li key={r.id}>
              <Link
                href={`${base}/rooms/${r.id}`}
                className="flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-accent"
                data-testid="room-row"
              >
                <Icon
                  aria-hidden
                  className={r.status === "todo" ? "size-5 text-muted-foreground" : "size-5 text-primary"}
                />
                <span className="flex flex-1 flex-col">
                  <span className="font-medium">
                    {r.name}
                    <span className="sr-only">{r.status === "todo" ? ", to do" : ", done"}</span>
                  </span>
                  <span className="text-muted-foreground">{meta}</span>
                </span>
                <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
              </Link>
            </li>
          );
        })}
      </ul>

      {editable && rooms.length < 30 && (
        <details className="rounded-lg border p-3">
          <summary className="min-h-11 cursor-pointer content-center font-medium">Add a room</summary>
          <form action={addRoom.bind(null, sale.id)} className="mt-3 flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span>Kind of room</span>
              <NativeSelect name="kind" defaultValue="other">
                {ROOM_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {ROOM_KIND_LABELS[k]}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span>
                Name <span className="text-muted-foreground">(optional)</span>
              </span>
              <Input name="name" maxLength={40} placeholder="Sunroom" />
            </label>
            <Button type="submit" variant="outline" className="self-start">
              Add room
            </Button>
          </form>
        </details>
      )}

      {loose.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">Photos not in a room yet</h2>
          <p className="text-muted-foreground">Choose a room for each one so buyers see them in the right place.</p>
          <ul className="grid grid-cols-2 gap-3">
            {loose.map((p, i) => (
              <li key={p.id} className="flex flex-col gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                <img
                  src={looseUrls.get(p.storage_path) ?? ""}
                  alt={p.alt_text || `Photo ${i + 1}`}
                  className="aspect-[4/3] w-full rounded-md object-cover"
                />
                {editable && (
                  <form action={movePhotoToRoom.bind(null, sale.id, p.id)} className="flex flex-col gap-2">
                    <NativeSelect name="room_id" aria-label={`Room for photo ${i + 1}`} defaultValue="">
                      <option value="" disabled>
                        Choose a room
                      </option>
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </NativeSelect>
                    <Button type="submit" variant="outline" size="sm">
                      Move
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row-reverse sm:justify-start">
        {next && editable ? (
          <>
            <Button asChild>
              <Link href={`${base}/rooms/${next.id}`}>Next: {next.name}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`${base}/edit/pricing`}>Go on to pricing</Link>
            </Button>
          </>
        ) : (
          <Button asChild>
            <Link href={`${base}/edit/pricing`}>Continue to pricing</Link>
          </Button>
        )}
        <Button asChild variant="ghost">
          <Link href="/seller">Finish later</Link>
        </Button>
      </div>
    </div>
  );
}
