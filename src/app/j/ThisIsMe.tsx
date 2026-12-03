"use client";

import { useActionState } from "react";
import { thisIsMeAction } from "./actions";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";

function Hidden({ token, userId, from }: { token: string; userId: string; from?: string }) {
  return (
    <>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="userId" value={userId} />
      {from && <input type="hidden" name="from" value={from} />}
    </>
  );
}

/** "This is me" on a row. Once the email is sent, the page shows "Check your email". */
export function ThisIsMe({ token, userId, from }: { token: string; userId: string; from?: string }) {
  const [state, formAction, pending] = useActionState(thisIsMeAction, {});
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <Hidden token={token} userId={userId} from={from} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-[var(--radius-control)] bg-wash px-3 text-sm font-semibold hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
      >
        {pending ? "Sending…" : "This is me"}
      </button>
      {state.error && <Alert>{state.error}</Alert>}
    </form>
  );
}

/** "Send it again" on the Check your email step. Same limits as This is me. */
export function SendAgain({ token, userId, from }: { token: string; userId: string; from?: string }) {
  const [state, formAction, pending] = useActionState(thisIsMeAction, {});
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <Hidden token={token} userId={userId} from={from} />
      <input type="hidden" name="again" value="1" />
      <Button type="submit" variant="quiet" disabled={pending}>
        {pending ? "Sending…" : "Send it again"}
      </Button>
      {state.ok && !pending && (
        <p role="status" className="text-sm text-soft">
          {state.message}
        </p>
      )}
      {state.error && <Alert>{state.error}</Alert>}
    </form>
  );
}
