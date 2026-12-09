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

/** Width of the blurred preview guests see. Small enough that no detail survives, whatever CSS does. */
export const BLUR_WIDTH = 48;

/**
 * A tiny, heavily blurred JPEG for guests. The pixels themselves are blurred on the server, so
 * no sharp version of the photo is ever sent to someone who isn't signed in.
 */
export async function blurPhoto(input: Buffer | Uint8Array): Promise<Buffer> {
  return sharp(input, { failOn: "error" })
    .resize({ width: BLUR_WIDTH, height: BLUR_WIDTH, fit: "inside" })
    .blur(2)
    .jpeg({ quality: 50 })
    .toBuffer();
}

/** Edge of the small copy used in grids (decision 43's follow-up, done for items in M4). */
export const THUMB_EDGE = 480;

export async function thumbPhoto(input: Buffer | Uint8Array): Promise<Buffer> {
  return sharp(input, { failOn: "error" })
    .rotate()
    .resize({ width: THUMB_EDGE, height: THUMB_EDGE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
}
