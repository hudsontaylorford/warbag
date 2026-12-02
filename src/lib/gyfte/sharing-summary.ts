import type { Sharing } from "./sharing";

/** "Shared with Ford Family, Molly (can edit) · plus a view-only link", the same on the page and in Manage list. */
export function sharingSummary(sharing: Pick<Sharing, "shared" | "links">): string {
  const who = sharing.shared.map((s) => (s.canEdit ? `${s.name} (can edit)` : s.name)).join(", ");
  return (sharing.shared.length > 0 ? `Shared with ${who}` : "Only you can see this list") + (sharing.links.length > 0 ? " · plus a view-only link" : "");
}
