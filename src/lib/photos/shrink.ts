/** Browser only. Spec: resize to 2000 px on the phone before upload (the server re-encodes and strips metadata again). */
const CLIENT_MAX_EDGE = 2000;

export async function shrinkPhoto(file: File): Promise<Blob> {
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

export function photoFormData(field: string, blob: Blob, name: string, extra: Record<string, string> = {}): FormData {
  const fd = new FormData();
  fd.append(field, blob, name.replace(/\.\w+$/, "") + ".jpg");
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  return fd;
}

export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif";
