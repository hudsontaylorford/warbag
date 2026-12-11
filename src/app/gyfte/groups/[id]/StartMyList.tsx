"use client";

import { useActionState } from "react";
import { emailMeSignInAction, startMyGroupListAction } from "../../actions";
import { Alert } from "@/components/ui/Alert";
import { inkPill } from "../../look";

/**
 * "Start my list" in your own row. Signed in from the family's link with
 * a list for that Christmas outside the family, it can't share that list
 * (a sharing change), so it says so and offers the way through: an email
 * sign-in, after which Start my list puts the list in the family.
 */
export function StartMyList({ groupId, year }: { groupId: string; year: string }) {
  const [state, formAction, pending] = useActionState(startMyGroupListAction, {});
  const [sent, emailAction, sending] = useActionState(emailMeSignInAction, {});
  return (
    <div className="flex flex-col items-end gap-2">
      <form action={formAction}>
        <input type="hidden" name="id" value={groupId} />
        <input type="hidden" name="year" value={year} />
        <button
          type="submit"
          disabled={pending}
          className="min-h-13 rounded-pill bg-ink px-6 text-[17px] font-extrabold text-page hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
        >
          {pending ? "Starting…" : "Start my list"}
        </button>
      </form>
      {state.error && <Alert>{state.error}</Alert>}
      {state.signIn &&
        (sent.ok ? (
          <p role="status" className="max-w-xs text-right text-sm">
            {sent.message}
          </p>
        ) : (
          <form action={emailAction} className="flex flex-col items-end gap-1">
            <input type="hidden" name="id" value={groupId} />
            <button type="submit" disabled={sending} className={inkPill}>
              {sending ? "Sending…" : "Email me a sign-in link"}
            </button>
            {sent.error && <Alert>{sent.error}</Alert>}
          </form>
        ))}
    </div>
  );
}
