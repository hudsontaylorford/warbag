"use client";

import { useState } from "react";
import { Button } from "./Button";
import { Alert } from "./Alert";

/**
 * Copies a link and says so ("Copied ✓"). If the clipboard refuses (some
 * browsers and in-app views do), it says so too, never silently: "Couldn't
 * copy. Select the link and copy it." When the link isn't already on the
 * page (`reveal`), it's shown then, selected, so it can be copied by hand.
 *
 * `look`: a full Button (the main action beside a link field), or a small
 * text button inside a row.
 */
export function CopyButton({
  text,
  label = "Copy link",
  look = "button",
  reveal = false,
}: {
  text: string;
  label?: string;
  look?: "button" | "text";
  reveal?: boolean;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(text);
      setState("copied");
      setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("failed");
    }
  };

  const shown = state === "copied" ? "Copied ✓" : label;
  return (
    <>
      {look === "button" ? (
        <Button onClick={copy}>{shown}</Button>
      ) : (
        <button type="button" onClick={copy} className="min-h-11 min-w-11 px-1 text-sm text-button">
          {shown}
        </button>
      )}
      {state === "failed" && (
        <div className="flex w-full basis-full flex-col gap-2">
          <Alert>Couldn&apos;t copy. Select the link and copy it.</Alert>
          {reveal && (
            <input
              readOnly
              value={text}
              aria-label="Link to copy"
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-11 rounded-[var(--radius-control)] border border-line bg-wash px-3 text-sm"
            />
          )}
        </div>
      )}
    </>
  );
}
