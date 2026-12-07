"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ImagePlus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { deleteSalePhoto, movePhoto, setCoverPhoto, updatePhotoAlt, uploadSalePhoto } from "@/app/seller/sales/actions";

interface Photo {
  id: string;
  url: string;
  alt: string;
}

const MIN_PHOTOS = 5;
const MAX_PHOTOS = 40;
const CLIENT_MAX_EDGE = 2000;

/** Spec: resize to 2000 px on the phone before upload (the server re-encodes and strips metadata again). */
async function shrink(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, CLIENT_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.85),
    );
  } catch {
    return file; // let the server try
  }
}

export function PhotoManager({
  saleId,
  photos,
  coverId,
  editable,
}: {
  saleId: string;
  photos: Photo[];
  coverId: string | null;
  editable: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [pending, startTransition] = useTransition();

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, MAX_PHOTOS - photos.length);
    setProgress({ done: 0, total: list.length });
    let failures = 0;
    for (const [i, file] of list.entries()) {
      const fd = new FormData();
      fd.append("photo", await shrink(file), file.name.replace(/\.\w+$/, "") + ".jpg");
      const result = await uploadSalePhoto(saleId, fd);
      if (!result.ok) {
        failures++;
        toast.error(result.message);
      }
      setProgress({ done: i + 1, total: list.length });
    }
    setProgress(null);
    if (input.current) input.current.value = "";
    if (failures === 0) toast.success(list.length === 1 ? "Photo added" : `${list.length} photos added`);
    router.refresh();
  };

  const act = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      const r = await fn();
      if (!r.ok && "message" in r) toast.error(r.message);
      router.refresh();
    });

  const remaining = Math.max(MIN_PHOTOS - photos.length, 0);

  return (
    <div className="flex flex-col gap-4">
      <p role="status" aria-live="polite" className={remaining ? "font-medium" : "text-muted-foreground"}>
        {photos.length} of up to {MAX_PHOTOS} photos
        {remaining > 0 ? `. Add ${remaining} more to submit your listing.` : "."}
      </p>

      {editable && photos.length < MAX_PHOTOS && (
        <div>
          <input
            ref={input}
            id="photo-upload"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            multiple
            className="sr-only"
            onChange={(e) => void upload(e.target.files)}
            disabled={progress !== null}
          />
          <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
            <label htmlFor="photo-upload" className="cursor-pointer">
              <ImagePlus aria-hidden />
              {progress ? `Uploading ${progress.done} of ${progress.total}…` : "Add photos"}
            </label>
          </Button>
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2">
        {photos.map((p, i) => (
          <li key={p.id} className="flex flex-col gap-2 rounded-lg border p-3" data-testid="sale-photo">
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket */}
              <img
                src={p.url}
                alt={p.alt || `Photo ${i + 1}`}
                loading="lazy"
                className="aspect-[4/3] w-full rounded-md object-cover"
              />
              {p.id === coverId && (
                <Badge className="absolute top-2 left-2">
                  <Star aria-hidden className="size-4" /> Cover photo
                </Badge>
              )}
            </div>
            {editable && (
              <>
                <form className="flex gap-2" action={(fd) => act(() => updatePhotoAlt(saleId, p.id, fd))}>
                  <Input
                    name="alt_text"
                    defaultValue={p.alt}
                    maxLength={200}
                    aria-label={`Describe photo ${i + 1}`}
                    placeholder="Describe it, e.g. Lounge room"
                  />
                  <Button type="submit" variant="outline" disabled={pending}>
                    Save
                  </Button>
                </form>
                <div className="flex flex-wrap gap-1">
                  {p.id !== coverId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => act(() => setCoverPhoto(saleId, p.id))}
                    >
                      <Star aria-hidden /> Make cover
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move photo ${i + 1} earlier`}
                    disabled={pending || i === 0}
                    onClick={() => act(() => movePhoto(saleId, p.id, "up"))}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move photo ${i + 1} later`}
                    disabled={pending || i === photos.length - 1}
                    onClick={() => act(() => movePhoto(saleId, p.id, "down"))}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() => {
                      if (confirm("Remove this photo?")) act(() => deleteSalePhoto(saleId, p.id));
                    }}
                  >
                    <Trash2 aria-hidden /> Remove
                  </Button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
