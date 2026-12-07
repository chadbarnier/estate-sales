"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { saveItemDetails, uploadItemPhoto } from "@/app/seller/sales/walkthrough-actions";
import { CATEGORIES } from "@/lib/listing/options";
import { PHOTO_ACCEPT, photoFormData, shrinkPhoto } from "@/lib/photos/shrink";
import { defaultCategoryForRoom, findTag, tagsForRoom, type Tag } from "@/lib/walkthrough/tags";
import type { RoomKind } from "@/lib/walkthrough/rooms";
import { cn } from "@/lib/utils";

interface Props {
  saleId: string;
  roomId: string;
  roomKind: RoomKind | null;
  roomName: string;
  itemId: string;
  saved: { title: string; tag: string; category: string; price: string; make_offer: boolean };
  editable: boolean;
}

/** "What is it?": one tap on a tag names the item and sets its category; a price is optional. */
export function ItemNamer({ saleId, roomId, roomKind, roomName, itemId, saved, editable }: Props) {
  const router = useRouter();
  const fileId = useId();
  const [title, setTitle] = useState(saved.title);
  const [tag, setTag] = useState(saved.tag);
  const [category, setCategory] = useState(saved.category);
  const [showOther, setShowOther] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const all = tagsForRoom(roomKind);
  // Keep the first screen short: a dozen of the room's usual things, the rest behind "Show more".
  const common = all.common.slice(0, 12);
  const other = [...all.common.slice(12), ...all.other];
  const roomPath = `/seller/sales/${saleId}/rooms/${roomId}`;

  const choose = (t: Tag) => {
    setTitle(t.label);
    setTag(t.label);
    setCategory(t.category);
  };

  const save = async (form: HTMLFormElement): Promise<boolean> => {
    const fd = new FormData(form);
    // A typed name that matches a tag picks up its category; otherwise a sensible default for the room.
    if (!fd.get("category")) {
      const match = findTag(String(fd.get("title") ?? ""));
      fd.set("category", match?.category ?? (fd.get("title") ? defaultCategoryForRoom(roomKind) : ""));
    }
    const result = await saveItemDetails(saleId, itemId, fd);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    setError(null);
    return true;
  };

  const chip = (t: Tag) => (
    <button
      key={t.label}
      type="button"
      onClick={() => choose(t)}
      aria-pressed={tag === t.label}
      className={cn(
        "min-h-11 rounded-full border px-4 py-2",
        tag === t.label ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent",
      )}
    >
      {t.label}
    </button>
  );

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        startTransition(async () => {
          if (await save(form)) {
            toast.success("Saved");
            router.push(roomPath);
            router.refresh();
          }
        });
      }}
    >
      <input type="hidden" name="tag" value={tag} />
      <div className="flex flex-col gap-2">
        <label htmlFor="item-title" className="font-medium">
          What is it?
        </label>
        <Input
          id="item-title"
          name="title"
          value={title}
          maxLength={80}
          placeholder="Type a name, or tap one below"
          onChange={(e) => {
            setTitle(e.target.value);
            setTag("");
          }}
          disabled={!editable}
        />
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground">Often found in a {roomName.toLowerCase()}</p>
        <div className="flex flex-wrap gap-2">{(common.length ? common : all.other.slice(0, 12)).map(chip)}</div>
        {common.length > 0 && (
          <>
            <button
              type="button"
              className="min-h-11 self-start text-primary underline underline-offset-4"
              aria-expanded={showOther}
              onClick={() => setShowOther(!showOther)}
            >
              {showOther ? "Show fewer" : "Show more things"}
            </button>
            {showOther && <div className="flex flex-wrap gap-2">{other.map(chip)}</div>}
          </>
        )}
      </div>

      <label className="flex flex-col gap-2">
        <span className="font-medium">Category</span>
        <NativeSelect
          name="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          disabled={!editable}
        >
          <option value="">Choose for me</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </NativeSelect>
      </label>

      <div className="flex flex-col gap-2">
        <label htmlFor="item-price" className="font-medium">
          Price <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <p className="text-muted-foreground">Leave blank to follow your pricing plan.</p>
        <span className="flex items-center gap-2">
          <span aria-hidden>$</span>
          <Input
            id="item-price"
            name="price"
            inputMode="decimal"
            defaultValue={saved.price}
            className="max-w-32"
            disabled={!editable}
          />
        </span>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="make_offer"
            defaultChecked={saved.make_offer}
            className="size-5 accent-[var(--primary)]"
            disabled={!editable}
          />
          Make an offer instead
        </label>
      </div>

      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}

      {editable && (
        <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row-reverse sm:justify-start">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
          {/* Opening the camera has to happen on the tap itself, so the save runs once a photo is chosen. */}
          <input
            id={fileId}
            type="file"
            accept={PHOTO_ACCEPT}
            capture="environment"
            className="sr-only"
            disabled={pending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              const form = e.currentTarget.form!;
              e.target.value = "";
              if (!file) return;
              startTransition(async () => {
                if (!(await save(form))) return;
                const blob = await shrinkPhoto(file);
                const r = await uploadItemPhoto(saleId, photoFormData("photo", blob, file.name, { room_id: roomId }));
                if (!r.ok) {
                  setError(r.message);
                  return;
                }
                router.push(`${roomPath}/items/${r.itemId}`);
                router.refresh();
              });
            }}
          />
          <Button asChild variant="outline">
            <label htmlFor={fileId} className="cursor-pointer">
              <Camera aria-hidden /> Save, take another
            </label>
          </Button>
        </div>
      )}
    </form>
  );
}
