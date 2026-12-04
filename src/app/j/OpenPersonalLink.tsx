"use client";

import { useActionState } from "react";
import { openPersonalLinkAction } from "./actions";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";

/** The one button on a personal link. */
export function OpenPersonalLink({ token }: { token: string }) {
  const [state, action, pending] = useActionState(openPersonalLinkAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      {state.error && <Alert>{state.error}</Alert>}
      <div className="max-w-xs">
        <Button type="submit" disabled={pending}>
          {pending ? "Opening…" : "Open my gift lists"}
        </Button>
      </div>
    </form>
  );
}
