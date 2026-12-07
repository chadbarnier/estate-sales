import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";

vi.mock("server-only", () => ({}));
const { processPhoto } = await import("@/lib/photos/process");

async function jpegWithGps(width: number, height: number, orientation = 1) {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 40 } } })
    .jpeg()
    .withMetadata({
      orientation,
      exif: {
        IFD0: { Make: "TestCam", Model: "Phone", Artist: "Jane Citizen" },
        IFD3: {
          GPSLatitudeRef: "S",
          GPSLatitude: "33/1 54/1 0/1",
          GPSLongitudeRef: "E",
          GPSLongitude: "151/1 9/1 0/1",
        },
      },
    })
    .toBuffer();
}

describe("processPhoto", () => {
  it("strips EXIF, including GPS, from uploads", async () => {
    const input = await jpegWithGps(800, 600);
    const before = await sharp(input).metadata();
    expect(before.exif).toBeDefined(); // the fixture really has GPS data

    const out = await processPhoto(input);
    const after = await sharp(out.data).metadata();
    expect(after.exif).toBeUndefined();
    expect(after.xmp).toBeUndefined();
    expect(after.iptc).toBeUndefined();
    expect(out.data.includes(Buffer.from("Jane Citizen"))).toBe(false);
    expect(out.data.includes(Buffer.from("TestCam"))).toBe(false);
  });

  it("resizes to fit 1600 px without enlarging small photos", async () => {
    const big = await processPhoto(await jpegWithGps(4000, 3000));
    expect([big.width, big.height]).toEqual([1600, 1200]);
    const small = await processPhoto(await jpegWithGps(640, 480));
    expect([small.width, small.height]).toEqual([640, 480]);
  });

  it("applies the camera's rotation before dropping the orientation tag", async () => {
    // Orientation 6 = rotate 90° clockwise: a landscape sensor image displays as portrait.
    const out = await processPhoto(await jpegWithGps(800, 600, 6));
    expect([out.width, out.height]).toEqual([600, 800]);
  });

  it("rejects files that aren't images", async () => {
    await expect(processPhoto(Buffer.from("not an image"))).rejects.toThrow();
  });
});
