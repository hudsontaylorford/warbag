import { NextResponse } from "next/server";
import { currentActor } from "@/lib/session";
import { AccessDenied } from "@/lib/access";
import { giftPictureFile } from "@/lib/gyfte/pictures";

/**
 * A gift's picture, for "Show pictures from links": checks the viewer may
 * see the gift's list, then serves the shop's picture from our own address.
 * (Sending the browser to the shop failed: many shops refuse pictures shown
 * on someone else's page.)
 */
export async function GET(_: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  const actor = await currentActor();
  if (!actor) return new NextResponse(null, { status: 404 });
  try {
    const file = await giftPictureFile(actor, itemId);
    if (!file) return new NextResponse(null, { status: 404, headers: { "cache-control": "private, max-age=3600" } });
    return new NextResponse(new Uint8Array(file.body), {
      status: 200,
      headers: {
        "content-type": file.type,
        "content-length": String(file.body.length),
        "cache-control": "private, max-age=86400",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; sandbox",
      },
    });
  } catch (err) {
    if (err instanceof AccessDenied) return new NextResponse(null, { status: 404 });
    throw err;
  }
}
