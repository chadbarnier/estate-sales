import { blurredCover } from "@/lib/photos/cover";

// The blurred cover shown to guests (and used in share images). Safe to cache publicly:
// it's the same for everyone and contains no detail.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const image = await blurredCover(id);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
