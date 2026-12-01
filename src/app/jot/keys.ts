import type { KeyboardEvent } from "react";
import { toggleMark } from "@/lib/jot/note";

/** Cmd/Ctrl+B and +I in a note: bold and italic around the selection. */
export function markKeys(e: KeyboardEvent<HTMLTextAreaElement>, setBody: (body: string) => void) {
  if (!(e.metaKey || e.ctrlKey) || (e.key !== "b" && e.key !== "i")) return;
  e.preventDefault();
  const el = e.currentTarget;
  const r = toggleMark(el.value, el.selectionStart, el.selectionEnd, e.key === "b" ? "**" : "*");
  setBody(r.text);
  requestAnimationFrame(() => el.setSelectionRange(r.start, r.end));
}
