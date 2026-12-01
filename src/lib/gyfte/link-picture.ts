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
 * timeout, and only the first part of the page is read. The picture itself
 * is never fetched here; the browser loads it from the shop.
 */

const MAX_BYTES = 512 * 1024;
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

function get(url: URL): Promise<{ status: number; location?: string; type: string; body: string }> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.get(
      url,
      {
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)",
          accept: "text/html,application/xhtml+xml",
          "accept-language": "en-US,en;q=0.8",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const type = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location, type, body: "" });
        }
        if (!/html/i.test(type)) {
          res.resume();
          return resolve({ status, type, body: "" });
        }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => {
          size += c.length;
          chunks.push(c);
          if (size >= MAX_BYTES) res.destroy();
        });
        const done = () => resolve({ status, type, body: Buffer.concat(chunks).toString("utf8") });
        res.on("end", done);
        res.on("close", done);
        res.on("error", done);
      },
    );
    const timer = setTimeout(() => req.destroy(new Error("timeout")), TIMEOUT_MS);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.on("close", () => clearTimeout(timer));
  });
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
  let url = publicUrl(link);
  for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
    let res;
    try {
      res = await get(url);
    } catch {
      return null;
    }
    if (res.location) {
      url = publicUrl(res.location, url.toString());
      continue;
    }
    if (res.status !== 200 || !res.body) return null;
    return pictureInHtml(res.body, url.toString());
  }
  return null;
}
