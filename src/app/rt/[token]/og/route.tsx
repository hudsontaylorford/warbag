import { setupByLink } from "@/lib/roomtune/setups";
import { notFoundImage, previewCard } from "@/lib/preview";

/**
 * A Room Tuner view link's preview picture: the setup's name. Never cached
 * (the image library's default is a year): a link that's turned off, or
 * whose owner lost access, stops showing it on the next request.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const setup = await setupByLink((await params).token);
  if (!setup) return notFoundImage();
  const image = await previewCard({ kicker: "Room EQ", title: setup.name, lines: ["View the setup"], app: "Room Tuner", letter: "R" });
  return new Response(image.body, {
    status: image.status,
    headers: { "Content-Type": image.headers.get("Content-Type") ?? "image/png", "Cache-Control": "private, no-store" },
  });
}
