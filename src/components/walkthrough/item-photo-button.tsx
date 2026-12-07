"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { uploadItemPhoto } from "@/app/seller/sales/walkthrough-actions";
import { PHOTO_ACCEPT, photoFormData, shrinkPhoto } from "@/lib/photos/shrink";

/**
 * Takes (or picks) one photo of a single thing, then opens the naming screen for it.
 * With itemId it adds another photo to that item instead.
 */
export function ItemPhotoButton({
  saleId,
  roomId,
  itemId,
  label = "Item photo",
  variant = "outline",
  goTo,
}: {
  saleId: string;
  roomId: string;
  itemId?: string;
  label?: string;
  variant?: "default" | "outline" | "secondary";
  /** Where to go after the upload; defaults to the item's naming screen. */
  goTo?: (itemId: string) => string;
}) {
  const router = useRouter();
  const id = useId();
  const [busy, setBusy] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    const extra: Record<string, string> = { room_id: roomId };
    if (itemId) extra.item_id = itemId;
    const result = await uploadItemPhoto(saleId, photoFormData("photo", await shrinkPhoto(file), file.name, extra));
    setBusy(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    const target = goTo ? goTo(result.itemId) : `/seller/sales/${saleId}/rooms/${roomId}/items/${result.itemId}`;
    router.push(target);
    router.refresh();
  };

  return (
    <div>
      <input
        id={id}
        type="file"
        accept={PHOTO_ACCEPT}
        capture="environment"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Button asChild variant={variant} className="w-full sm:w-auto">
        <label htmlFor={id} className="cursor-pointer">
          <Camera aria-hidden />
          {busy ? "Uploading…" : label}
        </label>
      </Button>
    </div>
  );
}
