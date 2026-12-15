import { openGuestLink } from "@/lib/mosey/link-join";
import { notFoundImage, previewCard } from "@/lib/preview";

/** Someone's own trip link: whose it is and which trip. Opening the picture signs nothing in. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const link = await openGuestLink((await params).token);
  if (!link) return notFoundImage();
  const image = await previewCard({ kicker: `For ${link.name}`, title: link.tripName, lines: ["Your own link to the trip"], app: "Mosey", letter: "M" });
  // Never cached (the image library's default is a year): an edit shows, and a turned-off link stops, on the next request.
  return new Response(image.body, {
    status: image.status,
    headers: { "Content-Type": image.headers.get("Content-Type") ?? "image/png", "Cache-Control": "private, no-store" },
  });
}
