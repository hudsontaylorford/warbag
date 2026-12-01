import "server-only";
import { lookup } from "node:dns";
import { isIP } from "node:net";
import http from "node:http";
import https from "node:https";
import type { Readable } from "node:stream";

/**
 * Finds the picture a shop page offers for sharing (its og:image), for
 * "Show pictures from links". Server-side and defensive: only public
 * http(s) hosts (every address is checked as it's connected to, so a name
 * can't point at the server's own network), a few redirects, a short
 * timeout, and only the first part of the page is read. The picture is
 * fetched the same way and streamed from our own address (openPicture),
 * since many shops refuse pictures loaded from someone else's page.
 */

const MAX_BYTES = 512 * 1024;
/** Largest picture we pass on; bigger ones are skipped, never cut short. */
export const MAX_PICTURE_BYTES = 3 * 1024 * 1024;
const TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;

/** Loopback, private, link-local, carrier NAT, multicast and other non-public addresses. */
export function isPrivateAddress(address: string): boolean {
  const v = isIP(address);
  if (v === 4) {
    const [a, b] = address.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (v === 6) {
    const x = address.toLowerCase();
    if (x === "::" || x === "::1") return true;
    const mapped = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return /^(fc|fd|fe[89ab]|ff)/.test(x);
  }
  return true;
}

/** A link we're willing to fetch or show: http(s), default ports, a public-looking host. */
export function publicUrl(raw: string, base?: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.port && url.port !== "443" && url.port !== "80") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) return null;
  if (isIP(host) && isPrivateAddress(host)) return null;
  if (!isIP(host) && !host.includes(".")) return null;
  return url;
}

// Connects only to public addresses, whatever the name resolves to at connect time.
const safeLookup: typeof lookup = ((hostname: string, options: unknown, callback: unknown) => {
  const cb = (typeof options === "function" ? options : callback) as (err: NodeJS.ErrnoException | null, address?: unknown, family?: number) => void;
  const opts = typeof options === "object" && options ? (options as object) : {};
  lookup(hostname, { ...opts, all: true }, (err, addresses) => {
    if (err) return cb(err);
    const list = addresses as { address: string; family: number }[];
    if (list.length === 0 || list.some((a) => isPrivateAddress(a.address))) {
      return cb(Object.assign(new Error("Refused: not a public address"), { code: "EREFUSED" }));
    }
    if ((opts as { all?: boolean }).all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
}) as typeof lookup;

type Fetched = { status: number; location?: string; type: string; body: Buffer; tooBig: boolean };

function get(
  url: URL,
  opts: { accept: string; wanted: RegExp; maxBytes: number; referer?: string },
): Promise<Fetched> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const headers: Record<string, string> = {
      "user-agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)",
      accept: opts.accept,
      "accept-language": "en-US,en;q=0.8",
    };
    if (opts.referer) headers.referer = opts.referer;
    const req = mod.get(url, { lookup: safeLookup, timeout: TIMEOUT_MS, headers }, (res) => {
      const status = res.statusCode ?? 0;
      const type = String(res.headers["content-type"] ?? "");
      if (status >= 300 && status < 400) {
        res.resume();
        return resolve({ status, location: res.headers.location, type, body: Buffer.alloc(0), tooBig: false });
      }
      if (!opts.wanted.test(type)) {
        res.resume();
        return resolve({ status, type, body: Buffer.alloc(0), tooBig: false });
      }
      let size = 0;
      let tooBig = false;
      let settled = false;
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => {
        size += c.length;
        chunks.push(c);
        if (size >= opts.maxBytes) {
          tooBig = true;
          res.destroy();
        }
      });
      const done = () => {
        if (settled) return;
        settled = true;
        resolve({ status, type, body: Buffer.concat(chunks), tooBig });
      };
      res.on("end", done);
      res.on("close", done);
      res.on("error", done);
    });
    const timer = setTimeout(() => req.destroy(new Error("timeout")), TIMEOUT_MS);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.on("close", () => clearTimeout(timer));
  });
}

/** Follows up to MAX_REDIRECTS redirects, each to a public address. */
async function getFollowing(start: URL, opts: Parameters<typeof get>[1]): Promise<(Fetched & { url: URL }) | null> {
  let url: URL | null = start;
  for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
    let res: Fetched;
    try {
      res = await get(url, opts);
    } catch {
      return null;
    }
    if (res.location) {
      url = publicUrl(res.location, url.toString());
      continue;
    }
    return { ...res, url };
  }
  return null;
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** The share picture named in a page's HTML: og:image, then twitter:image, then image_src. */
export function pictureInHtml(html: string, pageUrl: string): string | null {
  const head = html.slice(0, MAX_BYTES);
  const metas = head.match(/<meta\b[^>]*>/gi) ?? [];
  const attr = (tag: string, name: string) => {
    const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
    return m ? decode(m[2] ?? m[3] ?? m[4] ?? "") : "";
  };
  const find = (keys: string[]) => {
    for (const key of keys) {
      for (const tag of metas) {
        const k = (attr(tag, "property") || attr(tag, "name")).toLowerCase();
        if (k === key) {
          const v = attr(tag, "content").trim();
          if (v) return v;
        }
      }
    }
    return "";
  };
  let found = find(["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"]);
  if (!found) {
    const link = (head.match(/<link\b[^>]*>/gi) ?? []).find((t) => attr(t, "rel").toLowerCase() === "image_src");
    if (link) found = attr(link, "href");
  }
  if (!found) return null;
  const url = publicUrl(found, pageUrl);
  if (!url) return null;
  // Pages are https; a picture must be too, or browsers won't show it.
  if (url.protocol === "http:") url.protocol = "https:";
  const out = url.toString();
  return out.length <= 2000 ? out : null;
}

/** The picture for a gift's link, or null (none, refused, or the shop didn't answer). */
export async function findLinkPicture(link: string): Promise<string | null> {
  const url = publicUrl(link);
  if (!url) return null;
  const res = await getFollowing(url, { accept: "text/html,application/xhtml+xml", wanted: /html/i, maxBytes: MAX_BYTES });
  if (!res || res.status !== 200 || res.body.length === 0) return null;
  return pictureInHtml(res.body.toString("utf8"), res.url.toString());
}

/**
 * What kind of picture these bytes are, read from the bytes themselves (shops
 * often send the wrong type). Only plain picture formats: never SVG or
 * anything else a browser could run.
 */
export function pictureType(bytes: Buffer): string | null {
  const at = (offset: number, ascii: string) => bytes.subarray(offset, offset + ascii.length).toString("latin1") === ascii;
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (at(0, "GIF87a") || at(0, "GIF89a")) return "image/gif";
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  if (at(4, "ftyp") && (at(8, "avif") || at(8, "avis"))) return "image/avif";
  return null;
}

export type PictureStream = { type: string; length: number | null; stream: ReadableStream<Uint8Array> };

const NOT_PICTURE = /html|svg|xml|json|javascript/i;

function request(url: URL, headers: Record<string, string>): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.get(url, { lookup: safeLookup, timeout: TIMEOUT_MS, headers }, resolve);
    // Stalls (no data for TIMEOUT_MS) end the request, also once it's streaming.
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

/**
 * Opens a picture found by findLinkPicture and passes its bytes on as they
 * arrive, for serving from our own address. Null if it's missing, too big,
 * or not a plain picture (judged by its first bytes, never SVG or a page).
 * The same public-address rules as everything else here.
 */
export async function openPicture(pictureUrl: string, pageUrl?: string): Promise<PictureStream | null> {
  let url = publicUrl(pictureUrl);
  const headers: Record<string, string> = {
    "user-agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)",
    accept: "image/avif,image/webp,image/png,image/jpeg,image/gif;q=0.9,*/*;q=0.5",
    "accept-language": "en-US,en;q=0.8",
  };
  const referer = pageUrl ? publicUrl(pageUrl)?.toString() : undefined;
  if (referer) headers.referer = referer;
  for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
    let res: http.IncomingMessage;
    try {
      res = await request(url, headers);
    } catch {
      return null;
    }
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.resume();
      url = publicUrl(res.headers.location, url.toString());
      continue;
    }
    const length = Number(res.headers["content-length"]) || null;
    if (status !== 200 || NOT_PICTURE.test(String(res.headers["content-type"] ?? "")) || (length !== null && length > MAX_PICTURE_BYTES)) {
      res.destroy();
      return null;
    }
    return pictureStream(res, length);
  }
  return null;
}

/**
 * Reads just enough of a download to know what kind of picture it is, then
 * passes the rest through as it arrives. Past `max` bytes it stops with an
 * error (the browser drops the broken picture, and the row hides it).
 */
export async function pictureStream(source: Readable, length: number | null, max = MAX_PICTURE_BYTES): Promise<PictureStream | null> {
  const chunks = source[Symbol.asyncIterator]() as AsyncIterator<Buffer>;
  let head = Buffer.alloc(0);
  try {
    while (head.length < 16) {
      const next = await chunks.next();
      if (next.done) break;
      head = Buffer.concat([head, Buffer.from(next.value)]);
    }
  } catch {
    source.destroy();
    return null;
  }
  const type = pictureType(head);
  if (!type || head.length > max) {
    source.destroy();
    return null;
  }
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      sent = head.length;
      controller.enqueue(new Uint8Array(head));
    },
    async pull(controller) {
      try {
        const next = await chunks.next();
        if (next.done) return controller.close();
        sent += next.value.length;
        if (sent > max) {
          source.destroy();
          return controller.error(new Error("Picture too big"));
        }
        controller.enqueue(new Uint8Array(next.value));
      } catch (err) {
        controller.error(err);
      }
    },
    cancel() {
      source.destroy();
    },
  });
  return { type, length, stream };
}
