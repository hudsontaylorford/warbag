"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/components/ui/form-state";
import type { ItemClaim } from "@/lib/gyfte/data";
import { claimAction, unclaimAction } from "../actions";
import { Alert } from "@/components/ui/Alert";

const small =
  "min-h-12 rounded-[var(--radius-control)] px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "focus-visible:outline-accent disabled:opacity-50";

/**
 * The claim line under a gift, for people who may see claims. Never
 * rendered for the person the list is for: the server sends them no
 * claim data at all.
 */
export function ClaimButton({
  itemId,
  itemName,
  claim,
  canClaim,
  readOnly = false,
}: {
  itemId: string;
  /** For the screen-reader announcement once the server confirms. */
  itemName: string;
  claim: ItemClaim;
  canClaim: boolean;
  /** "View as" preview: show the state, no buttons. */
  readOnly?: boolean;
}) {
  // Said once the server confirms, never before. The live region is always there so it's read out.
  const [said, setSaid] = useState("");
  const [claimState, claimFormAction, claiming] = useActionState(async (prev: FormState, form: FormData) => {
    setSaid("");
    const next = await claimAction(prev, form);
    if (next.ok) setSaid(`You're getting ${itemName}.`);
    return next;
  }, {});
  const [undoState, undoFormAction, undoing] = useActionState(async (prev: FormState, form: FormData) => {
    setSaid("");
    const next = await unclaimAction(prev, form);
    if (next.ok) setSaid(`Undone. ${itemName} is open again.`);
    return next;
  }, {});
  const error = claimState.error ?? undoState.error;

  // Three states that look different at a glance: open (filled berry),
  // yours (pale berry with Undo), someone else's (dashed, not a button).
  const mineCls = "inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-gyfte bg-gyfte-wash px-3 text-sm font-semibold text-gyfte";
  const takenCls = "inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-dashed border-line px-3 text-sm text-soft";
  const taken = claim && !claim.mine ? (claim.by ? `Claimed by ${claim.by}` : "Claimed") : "";

  let body: React.ReactNode;
  if (readOnly) {
    if (!claim && !canClaim) return null;
    body = claim?.mine ? (
      <span className={`${mineCls} self-start`}>✓ You&apos;re getting this</span>
    ) : claim ? (
      <span className={`${takenCls} self-start`}>{taken}</span>
    ) : (
      <span className="text-sm text-soft">Not claimed yet</span>
    );
  } else if (claim?.mine) {
    body = (
      <form action={undoFormAction} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="id" value={itemId} />
        <span className={mineCls}>✓ You&apos;re getting this</span>
        <button type="submit" disabled={undoing} className="min-h-12 px-1 text-sm text-button">
          {undoing ? "Undoing…" : "Undo"}
        </button>
      </form>
    );
  } else if (claim) {
    body = <span className={`${takenCls} self-start`}>{taken}</span>;
  } else if (canClaim) {
    body = (
      <form action={claimFormAction}>
        <input type="hidden" name="id" value={itemId} />
        <button type="submit" disabled={claiming} className={`${small} bg-gyfte text-white hover:opacity-90`}>
          {claiming ? "Claiming…" : "I'll get this"}
        </button>
      </form>
    );
  } else {
    return null;
  }

  return (
    <div className="flex flex-col gap-2">
      {body}
      <p role="status" className="sr-only">
        {said}
      </p>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
