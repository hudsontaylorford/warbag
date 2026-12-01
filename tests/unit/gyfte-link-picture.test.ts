import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { findLinkPicture, openPicture, pictureStream, isPrivateAddress, pictureInHtml, pictureType, publicUrl } from "@/lib/gyfte/link-picture";

describe("link pictures", () => {
  it("knows private and loopback addresses", () => {
    for (const a of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
      expect(isPrivateAddress(a), a).toBe(true);
    }
    for (const a of ["93.184.216.34", "8.8.8.8", "2606:4700::1111"]) expect(isPrivateAddress(a), a).toBe(false);
  });

  it("only accepts public http(s) links on normal ports", () => {
    expect(publicUrl("https://www.target.com/p/train")?.hostname).toBe("www.target.com");
    for (const bad of ["ftp://x.com/a", "http://localhost/a", "http://127.0.0.1/a", "http://[::1]/", "https://x.com:8443/", "http://user:pw@x.com/", "http://intranet/", "file:///etc/passwd", "http://169.254.169.254/latest"]) {
      expect(publicUrl(bad), bad).toBeNull();
    }
  });

  it("reads og:image, then twitter:image, and makes it absolute and https", () => {
    expect(pictureInHtml(`<head><meta content="/img/a.jpg" property="og:image"></head>`, "https://shop.com/p/1")).toBe("https://shop.com/img/a.jpg");
    expect(pictureInHtml(`<meta name="twitter:image" content='http://cdn.shop.com/b.png?x=1&amp;y=2'>`, "https://shop.com/")).toBe("https://cdn.shop.com/b.png?x=1&y=2");
    expect(pictureInHtml(`<meta property="og:image" content="http://127.0.0.1/x.png">`, "https://shop.com/")).toBeNull();
    expect(pictureInHtml(`<title>No picture</title>`, "https://shop.com/")).toBeNull();
  });

  it("refuses to fetch pages on the server's own network", async () => {
    let hits = 0;
    const server = createServer((_, res) => {
      hits += 1;
      res.setHeader("content-type", "text/html");
      res.end(`<meta property="og:image" content="https://cdn.example.com/a.jpg">`);
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as { port: number }).port;
    expect(await findLinkPicture(`http://127.0.0.1:${port}/`)).toBeNull();
    expect(await findLinkPicture(`http://localhost/`)).toBeNull();
    expect(hits).toBe(0);
    server.close();
  });

  it("knows a picture by its bytes, and refuses SVG, pages and anything else", () => {
    expect(pictureType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(pictureType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("image/png");
    expect(pictureType(Buffer.from("GIF89a..."))).toBe("image/gif");
    expect(pictureType(Buffer.from("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(pictureType(Buffer.from("\0\0\0\x1cftypavif"))).toBe("image/avif");
    expect(pictureType(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`))).toBeNull();
    expect(pictureType(Buffer.from("<!doctype html><title>x</title>"))).toBeNull();
    expect(pictureType(Buffer.alloc(0))).toBeNull();
  });

  it("refuses to fetch pictures on the server's own network", async () => {
    let hits = 0;
    const server = createServer((_, res) => {
      hits += 1;
      res.setHeader("content-type", "image/png");
      res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as { port: number }).port;
    expect(await openPicture(`http://127.0.0.1:${port}/a.png`)).toBeNull();
    expect(await openPicture(`http://localhost/a.png`)).toBeNull();
    expect(await openPicture(`file:///etc/passwd`)).toBeNull();
    expect(hits).toBe(0);
    server.close();
  });

  it("streams a picture through as it arrives, judged by its first bytes", async () => {
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    // The first bytes arrive in small pieces; everything is passed on unchanged.
    const parts = [Buffer.from(png.slice(0, 3)), Buffer.from(png.slice(3)), Buffer.alloc(20, 1), Buffer.alloc(5, 2)];
    const pic = await pictureStream(Readable.from(parts), 36);
    expect(pic).toMatchObject({ type: "image/png", length: 36 });
    const out = Buffer.from(await new Response(pic!.stream).arrayBuffer());
    expect(out.equals(Buffer.concat(parts))).toBe(true);

    expect(await pictureStream(Readable.from([Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>")]), null)).toBeNull();
    expect(await pictureStream(Readable.from([Buffer.from("<!doctype html><title>Blocked</title>")]), null)).toBeNull();
    expect(await pictureStream(Readable.from([]), null)).toBeNull();
  });

  it("stops a picture that turns out bigger than the limit", async () => {
    const big = [Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array(12).fill(0)]), Buffer.alloc(64), Buffer.alloc(64)];
    const pic = await pictureStream(Readable.from(big), null, 100);
    expect(pic?.type).toBe("image/jpeg");
    await expect(new Response(pic!.stream).arrayBuffer()).rejects.toThrow();
  });
});
