import { tripByLink } from "@/lib/mosey/trips";
import { tripPreview } from "@/lib/mosey/preview";
import { notFoundImage, previewCard } from "@/lib/preview";

/** The trip link's preview picture: "You're invited", the trip, its dates and place. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trip = await tripByLink(token);
  if (!trip) return notFoundImage();
  const image = await previewCard({ kicker: "You're invited", title: trip.name, lines: tripPreview(trip, token).lines, app: "Mosey", letter: "M" });
  // Never cached (the image library's default is a year): an edit shows, and a turned-off link stops, on the next request.
  return new Response(image.body, {
    status: image.status,
    headers: { "Content-Type": image.headers.get("Content-Type") ?? "image/png", "Cache-Control": "private, no-store" },
  });
}
