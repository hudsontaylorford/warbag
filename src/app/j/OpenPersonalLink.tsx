"use client";

import { useActionState } from "react";
import { openPersonalLinkAction } from "./actions";
import { Alert } from "@/components/ui/Alert";

/** The one button on a personal link. */
export function OpenPersonalLink({ token }: { token: string }) {
  const [state, action, pending] = useActionState(openPersonalLinkAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      {state.error && <Alert>{state.error}</Alert>}
      {/* The one action, 56px and full width, in thumb reach. */}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-14 w-full items-center justify-center rounded-pill bg-ink px-6 text-lg font-extrabold text-page hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
      >
        {pending ? "Opening…" : "Open my gift lists"}
      </button>
    </form>
  );
}
