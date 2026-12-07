import "server-only";
import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_EDGE = 1600;

export interface ProcessedPhoto {
  data: Buffer;
  width: number;
  height: number;
  contentType: "image/jpeg";
}

/**
 * Re-encodes an uploaded photo: applies the camera's rotation, resizes to fit 1600 px,
 * and writes a fresh JPEG. sharp drops all metadata (EXIF incl. GPS, XMP, IPTC) unless
 * asked to keep it, so nothing from the original file survives except the pixels.
 */
export async function processPhoto(input: Buffer | Uint8Array): Promise<ProcessedPhoto> {
  const { data, info } = await sharp(input, { failOn: "error", limitInputPixels: 80_000_000 })
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });

  return { data, width: info.width, height: info.height, contentType: "image/jpeg" };
}
