import { NextResponse } from "next/server";
import { currentActor } from "@/lib/session";
import { AccessDenied } from "@/lib/access";
import { giftPicture } from "@/lib/gyfte/pictures";

/**
 * A gift's picture, for "Show pictures from links": checks the viewer may
 * see the gift's list, then sends the browser to the shop's own picture.
 */
export async function GET(_: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  const actor = await currentActor();
  if (!actor) return new NextResponse(null, { status: 404 });
  try {
    const url = await giftPicture(actor, itemId);
    if (!url) return new NextResponse(null, { status: 404, headers: { "cache-control": "private, max-age=3600" } });
    return NextResponse.redirect(url, { status: 302, headers: { "cache-control": "private, max-age=86400", "referrer-policy": "no-referrer" } });
  } catch (err) {
    if (err instanceof AccessDenied) return new NextResponse(null, { status: 404 });
    throw err;
  }
}
