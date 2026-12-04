"use client";

import { useActionState, useState } from "react";
import { askToJoinAction } from "./actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { washPill } from "@/app/gyfte/look";

/**
 * For someone not on the family link yet: name and email, then wait for
 * approval. Opened from a row ("Ask to join" beside a name that hasn't
 * joined), it starts open with that name, and approving connects them to it.
 */
export function AskToJoin({ token, forName }: { token: string; forName?: string }) {
  const [open, setOpen] = useState(forName !== undefined);
  const [state, formAction, pending] = useActionState(askToJoinAction, {});

  if (state.ok) {
    return (
      <section id="ask" role="status" className="flex flex-col gap-2 rounded-[var(--radius-control)] bg-wash p-4">
        <h2 className="heading">Request sent</h2>
        <p>We&apos;ll email you when you&apos;re in.</p>
      </section>
    );
  }

  if (!open) {
    return (
      <button id="ask" type="button" onClick={() => setOpen(true)} className={`${washPill} min-h-12 self-start`}>
        <span className="font-normal text-soft">Not on here?</span> Ask to join
      </button>
    );
  }

  return (
    <form id="ask" action={formAction} className="flex scroll-mt-4 flex-col gap-3 border-t border-line pt-4">
      <input type="hidden" name="token" value={token} />
      {forName && <input type="hidden" name="forName" value={forName} />}
      <h2 className="heading">Ask to join</h2>
      <p className="text-sm text-soft">The family organizer adds you. Nothing is shared until then.</p>
      <Field label="Your name" name="name" required maxLength={80} autoComplete="name" defaultValue={forName} />
      <Field label="Your email" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" autoFocus={!!forName} />
      {state.error && <Alert>{state.error}</Alert>}
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send request"}
        </Button>
        <Button variant="quiet" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
