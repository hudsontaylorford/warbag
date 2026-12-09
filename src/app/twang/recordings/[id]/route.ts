import { currentActor } from "@/lib/session";
import { AccessDenied } from "@/lib/access";
import { openRecording } from "@/lib/twang/recordings";
import { byteRange } from "@/lib/twang/range";

const HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'self'",
  "Content-Disposition": "inline",
  "X-Robots-Tag": "noindex",
  "Accept-Ranges": "bytes",
};

/**
 * A recording's audio, for the song's owner only; anyone else gets "Not
 * found". Answers byte ranges, which Safari needs to play audio.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let file;
  try {
    file = await openRecording(await currentActor(), id);
  } catch (err) {
    if (err instanceof AccessDenied) return new Response("Not found", { status: 404 });
    throw err;
  }
  const { body, contentType } = file;
  const size = body.length;
  const range = byteRange(req.headers.get("range"), size);
  if (range === "unsatisfiable") return new Response(null, { status: 416, headers: { ...HEADERS, "Content-Range": `bytes */${size}` } });
  if (range) {
    const [start, end] = range;
    return new Response(new Uint8Array(body.subarray(start, end + 1)), {
      status: 206,
      headers: { ...HEADERS, "Content-Type": contentType, "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${size}` },
    });
  }
  return new Response(new Uint8Array(body), { headers: { ...HEADERS, "Content-Type": contentType, "Content-Length": String(size) } });
}
