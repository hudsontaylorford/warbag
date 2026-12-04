import { openPersonalLink } from "@/lib/gyfte/personal-links";
import { notFoundImage, previewCard } from "@/lib/preview";

/** Someone's personal link: whose it is and which family. Opening the picture signs nothing in. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const link = await openPersonalLink((await params).token);
  if (!link) return notFoundImage();
  return previewCard({ kicker: `For ${link.name}`, title: link.groupName, lines: ["Your family's gift lists"], app: "Gyfte", letter: "G" });
}
