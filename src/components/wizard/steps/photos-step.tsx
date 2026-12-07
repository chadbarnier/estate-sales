import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PhotoManager } from "@/components/wizard/photo-manager";
import { signedPhotoUrls } from "@/lib/photos/storage";
import { isEditable } from "@/lib/seller/data";
import { sellerCopy } from "@/lib/seller/copy";
import type { StepProps } from "./types";

export function PhotosStep(props: StepProps) {
  return <PhotosStepInner {...props} />;
}

async function PhotosStepInner({ data: { sale, photos }, mode }: StepProps) {
  const urls = await signedPhotoUrls(photos.map((p) => p.storage_path));
  const coverId = sale.cover_photo_id ?? photos[0]?.id ?? null;

  return (
    <div className="flex flex-col gap-6">
      <p>{sellerCopy("photosIntro", mode)}</p>
      <PhotoManager
        saleId={sale.id}
        editable={isEditable(sale.status)}
        coverId={coverId}
        photos={photos.map((p) => ({ id: p.id, url: urls.get(p.storage_path) ?? "", alt: p.alt_text ?? "" }))}
      />
      <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row-reverse sm:justify-start">
        <Button asChild>
          <Link href={`/seller/sales/${sale.id}/edit/buyer-info`}>Continue</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/seller">Finish later</Link>
        </Button>
      </div>
    </div>
  );
}
