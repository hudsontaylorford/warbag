import type { Metadata } from "next";
import { requireTwang } from "@/lib/twang/page";
import { songsFor } from "@/lib/twang/songs";
import { Dates } from "../../Dates";

export const metadata: Metadata = { title: "Written dates · Twang", robots: { index: false, follow: false } };

/** Set when songs were written, many at once. */
export default async function DatesPage() {
  const { actor } = await requireTwang("/twang/dates");
  const songs = await songsFor(actor);
  return <Dates songs={songs} />;
}
