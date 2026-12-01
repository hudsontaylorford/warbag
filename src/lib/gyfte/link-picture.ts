import "server-only";
import { lookup } from "node:dns";
import { isIP } from "node:net";
import http from "node:http";
import https from "node:https";

/**
 * Finds the picture a shop page offers for sharing (its og:image), for
 * "Show pictures from links". Server-side and defensive: only public
 * http(s) hosts (every address is checked as it's connected to, so a name
 * can't point at the server's own network), a few redirects, a short
 * timeout, and only the first part of the page is read. The picture is
 * fetched the same way and served from our own address (fetchPicture), since
 * many shops refuse pictures loaded from someone else's page.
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

/**
 * Fetches a picture found by findLinkPicture, for serving from our own
 * address. Null if it's missing, too big, or not a plain picture.
 */
export async function fetchPicture(pictureUrl: string, pageUrl?: string): Promise<{ type: string; body: Buffer } | null> {
  const url = publicUrl(pictureUrl);
  if (!url) return null;
  const referer = pageUrl ? publicUrl(pageUrl)?.toString() : undefined;
  const res = await getFollowing(url, {
    accept: "image/avif,image/webp,image/png,image/jpeg,image/gif;q=0.9,*/*;q=0.5",
    // Judge by the bytes, not the header; still skip pages and SVG outright.
    wanted: /^(?!.*(html|svg|xml|json|javascript))/i,
    maxBytes: MAX_PICTURE_BYTES + 1,
    referer,
  });
  if (!res || res.status !== 200 || res.tooBig || res.body.length === 0 || res.body.length > MAX_PICTURE_BYTES) return null;
  const type = pictureType(res.body);
  return type ? { type, body: res.body } : null;
}
