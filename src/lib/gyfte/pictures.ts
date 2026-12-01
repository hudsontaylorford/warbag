import "server-only";
import { pool } from "../db";
import type { Actor } from "../access";
import { itemWithRole } from "./data";
import { findLinkPicture } from "./link-picture";

/** "Show pictures from links": off unless the person turns it on. */
export async function showsLinkPictures(actor: Actor): Promise<boolean> {
  const { rows } = await pool.query<{ link_pictures: boolean }>("select link_pictures from gyfte_prefs where user_id = $1", [actor.id]);
  return rows[0]?.link_pictures === true;
}

export async function setShowLinkPictures(actor: Actor, on: boolean): Promise<void> {
  await pool.query(
    `insert into gyfte_prefs (user_id, link_pictures) values ($1, $2)
     on conflict (user_id) do update set link_pictures = $2, updated_at = now()`,
    [actor.id, on],
  );
}

/**
 * The picture for a gift, for someone who may see its list: cached on the
 * gift, looked up from its first link the first time. Null when there's no
 * link or the page offers no picture.
 */
export async function giftPicture(
  actor: Actor,
  itemId: string,
  find: (link: string) => Promise<string | null> = findLinkPicture,
): Promise<string | null> {
  await itemWithRole(actor, itemId, "view");
  const { rows } = await pool.query<{ links: string[]; image_url: string | null; image_checked_at: Date | null }>(
    "select links, image_url, image_checked_at from gyfte_items where id = $1",
    [itemId],
  );
  const item = rows[0];
  if (!item || !item.links[0]) return null;
  if (item.image_checked_at) return item.image_url;
  const url = await find(item.links[0]);
  // Only cache if the link hasn't changed meanwhile.
  await pool.query(
    "update gyfte_items set image_url = $2, image_checked_at = now() where id = $1 and links[1] = $3",
    [itemId, url, item.links[0]],
  );
  return url;
}
