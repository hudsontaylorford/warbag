import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { pool } from "./db";
import { siteUrl } from "./site";

/**
 * Short sign-in links: warbag.rodeo/in/<id> in place of Better Auth's long
 * /api/auth/magic-link/verify?token=… address (spam filters treat a token
 * address under "sign-in link" as phishing). Only a hash of the id is
 * stored, with the address it opens, until the link's hour is up. Opening
 * it is still one tap: the page sends the browser straight on.
 */

const ID = /^[A-Za-z0-9_-]{22}$/;
const hash = (id: string) => createHash("sha256").update(id).digest("hex");

/** Stores where a sign-in link goes and returns its short address. */
export async function shortSignInLink(target: string, minutes = 60): Promise<string> {
  const site = siteUrl();
  // Only ever our own sign-in addresses.
  if (!target.startsWith(`${site}/api/auth/`)) throw new Error("Short links are for this site's sign-in links only");
  const id = randomBytes(16).toString("base64url");
  await pool.query("delete from sign_in_short_links where expires_at < now() - interval '1 day'");
  await pool.query(
    "insert into sign_in_short_links (id_hash, target, expires_at) values ($1, $2, now() + make_interval(mins => $3))",
    [hash(id), target, minutes],
  );
  return `${site}/in/${id}`;
}

/** Where a short link goes, or null when it's unknown or its hour is up. */
export async function resolveShortSignInLink(id: string): Promise<string | null> {
  if (!ID.test(id)) return null;
  const { rows } = await pool.query<{ target: string }>(
    "select target from sign_in_short_links where id_hash = $1 and expires_at > now()",
    [hash(id)],
  );
  return rows[0]?.target ?? null;
}
