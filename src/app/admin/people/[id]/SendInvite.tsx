"use client";

import { useActionState } from "react";
import { sendSignInInviteAction } from "../../actions";
import { Button } from "@/components/ui/Button";
import { Result } from "@/components/ui/forms";

/** "Send sign-in invite": the invite email again, for someone who's already on warbag. */
export function SendInvite({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(sendSignInInviteAction, {});
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <div className="max-w-xs">
        <Button type="submit" variant="quiet" disabled={pending}>
          {pending ? "Sending…" : "Send sign-in invite"}
        </Button>
      </div>
      <Result state={state} pending={pending} />
    </form>
  );
}
