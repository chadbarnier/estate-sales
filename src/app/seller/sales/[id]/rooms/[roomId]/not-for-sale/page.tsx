import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageShell } from "@/components/layout/page-shell";
import { StepForm } from "@/components/forms/step-form";
import { TextField } from "@/components/forms/fields";
import { FormActions } from "@/components/forms/form-actions";
import { deleteItem, saveKeepItem } from "@/app/seller/sales/walkthrough-actions";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedPhotoUrls } from "@/lib/photos/storage";
import { PHOTO_ACCEPT } from "@/lib/photos/shrink";
import { getFamilySale, isEditable, isUuid } from "@/lib/seller/data";
import { notForSaleSentence } from "@/lib/walkthrough/rooms";

/**
 * Things the family is keeping. Buyers see only the short label, in one sentence for the room;
 * the note and any photo are for the family alone (decision 48).
 */
export default async function NotForSalePage({
  params,
  searchParams,
}: PageProps<"/seller/sales/[id]/rooms/[roomId]/not-for-sale">) {
  const { id, roomId } = await params;
  const { edit } = await searchParams;
  await requireUser(`/seller/sales/${id}/rooms/${roomId}/not-for-sale`);
  if (!isUuid(roomId)) notFound();
  const { sale, rooms, items } = await getFamilySale(id);
  const room = rooms.find((r) => r.id === roomId);
  if (!room) notFound();

  const editable = isEditable(sale.status);
  const roomPath = `/seller/sales/${id}/rooms/${roomId}`;
  const keeps = items.filter((i) => i.room_id === roomId && i.status === "keep");
  const editing = keeps.find((k) => k.id === edit);

  const supabase = await createClient();
  const { data: photos } = keeps.length
    ? await supabase
        .from("item_photos")
        .select("item_id, thumb_path, sort")
        .in(
          "item_id",
          keeps.map((k) => k.id),
        )
        .order("sort")
    : { data: [] };
  const thumbs = new Map<string, string>();
  for (const p of photos ?? []) if (!thumbs.has(p.item_id)) thumbs.set(p.item_id, p.thumb_path);
  const urls = await signedPhotoUrls([...thumbs.values()]);
  const sentence = notForSaleSentence(
    room.name,
    keeps.map((k) => k.public_label ?? ""),
  );

  return (
    <PageShell className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={roomPath}
          className="inline-flex min-h-11 items-center gap-1 self-start text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft aria-hidden className="size-5" /> {room.name}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Not for sale in the {room.name.toLowerCase()}</h1>
        <p className="text-muted-foreground">
          Name each thing so buyers know to leave it. Add a photo if it helps the family.
        </p>
      </div>

      {keeps.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border">
          {keeps.map((k) => {
            const thumb = thumbs.get(k.id);
            return (
              <li key={k.id} className="flex items-center gap-3 p-3" data-testid="keep-item">
                {thumb ? (
                  /* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */
                  <img src={urls.get(thumb) ?? ""} alt="" className="size-14 rounded-md object-cover" />
                ) : null}
                <span className="flex flex-1 flex-col">
                  <span className="font-medium">{k.public_label}</span>
                  {k.keep_note && <span className="text-muted-foreground">For the family: {k.keep_note}</span>}
                </span>
                {editable && (
                  <span className="flex flex-col items-end">
                    <Link
                      href={`?edit=${k.id}`}
                      className="inline-flex min-h-11 items-center px-2 text-primary underline underline-offset-4"
                    >
                      Change<span className="sr-only"> {k.public_label}</span>
                    </Link>
                    <form action={deleteItem.bind(null, id, k.id, `${roomPath}/not-for-sale`)}>
                      <Button type="submit" variant="ghost" size="sm">
                        Remove<span className="sr-only"> {k.public_label}</span>
                      </Button>
                    </form>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {sentence && (
        <div className="rounded-lg bg-muted p-3">
          <p className="text-sm text-muted-foreground">On the listing</p>
          <p>{sentence}</p>
        </div>
      )}

      {editable && (
        <StepForm action={saveKeepItem.bind(null, id, roomId)} key={editing?.id ?? "new"}>
          <h2 className="text-lg font-semibold">{editing ? `Change “${editing.public_label}”` : "Add something"}</h2>
          {editing && <input type="hidden" name="item_id" value={editing.id} />}
          <TextField
            name="public_label"
            label="Buyers see"
            hint="A few words, like “Sewing machine” or “The piano”."
            maxLength={60}
            saved={editing?.public_label ?? ""}
          />
          <TextField
            name="keep_note"
            label="Note for the family only"
            optional
            hint="Buyers never see this. For example, who it's going to."
            maxLength={200}
            saved={editing?.keep_note ?? ""}
          />
          <label className="flex flex-col gap-2">
            <span className="font-medium">
              Photo of it <span className="font-normal text-muted-foreground">(optional, family only)</span>
            </span>
            <input type="file" name="photo" accept={PHOTO_ACCEPT} capture="environment" />
          </label>
          <FormActions primary="Save" showSecondary={false} />
        </StepForm>
      )}

      <Button asChild variant="outline">
        <Link href={roomPath}>Back to the {room.name.toLowerCase()}</Link>
      </Button>
    </PageShell>
  );
}
