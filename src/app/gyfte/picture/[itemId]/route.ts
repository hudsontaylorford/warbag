import { NextResponse } from "next/server";
import { currentActor } from "@/lib/session";
import { AccessDenied } from "@/lib/access";
import { giftPictureStream } from "@/lib/gyfte/pictures";

/**
 * A gift's picture, for "Show pictures from links": checks the viewer may
 * see the gift's list, then streams the shop's picture from our own address
 * as it arrives.
 * (Sending the browser to the shop failed: many shops refuse pictures shown
 * on someone else's page.)
 */
export async function GET(_: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  const actor = await currentActor({ allow: "gyfte" });
  if (!actor) return new NextResponse(null, { status: 404 });
  try {
    const picture = await giftPictureStream(actor, itemId);
    if (!picture) return new NextResponse(null, { status: 404, headers: { "cache-control": "private, max-age=3600" } });
    const headers: Record<string, string> = {
      "content-type": picture.type,
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    };
    if (picture.length !== null) headers["content-length"] = String(picture.length);
    return new NextResponse(picture.stream, { status: 200, headers });
  } catch (err) {
    if (err instanceof AccessDenied) return new NextResponse(null, { status: 404 });
    throw err;
  }
}
