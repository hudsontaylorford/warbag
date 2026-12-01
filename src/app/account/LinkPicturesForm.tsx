"use client";

import { useActionState, useRef } from "react";
import { setLinkPicturesAction } from "./actions";
import { SaveStatus } from "@/components/ui/forms";

/** Gyfte: show a small picture from each gift's link. Saves when ticked or unticked. */
export function LinkPicturesForm({ on }: { on: boolean }) {
  const [state, formAction, pending] = useActionState(setLinkPicturesAction, {});
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={formAction} className="flex flex-col gap-1">
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          name="on"
          defaultChecked={on}
          onChange={() => ref.current?.requestSubmit()}
          className="mt-0.5 size-5 shrink-0 accent-ink"
        />
        <span className="flex flex-col">
          <span>Show pictures from links</span>
          <span className="text-sm text-soft">
            A small picture beside each gift that has a link, taken from the shop&apos;s page. Some shops don&apos;t offer one.
          </span>
        </span>
      </label>
      <SaveStatus state={state} pending={pending} />
    </form>
  );
}
