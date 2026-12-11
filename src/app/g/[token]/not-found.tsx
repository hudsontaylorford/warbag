import type { Metadata } from "next";
import { DeadLink } from "@/app/gyfte/DeadLink";

export const metadata: Metadata = { title: "Gyfte", robots: { index: false, follow: false } };

/** A link that was replaced or turned off: still a 404, with a page that says what to do. */
export default function NotFound() {
  return <DeadLink />;
}
