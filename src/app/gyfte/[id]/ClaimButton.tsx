"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/components/ui/form-state";
import type { ItemClaim } from "@/lib/gyfte/data";
import { claimAction, unclaimAction } from "../actions";
import { Alert } from "@/components/ui/Alert";
import { claimPill, minePill, takenPill, undoPill } from "../look";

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

  // Three states that look different at a glance, all 52px pills the full
  // width of the card, so the card doesn't change size when you claim:
  // open (filled berry), yours (pale berry, with an Undo pill), someone
  // else's (wash, not a button).
  const taken = claim && !claim.mine ? (claim.by ? `Claimed by ${claim.by}` : "Claimed") : "";

  let body: React.ReactNode;
  if (readOnly) {
    if (!claim && !canClaim) return null;
    body = claim?.mine ? (
      <span className={`${minePill} w-full`}>✓ You&apos;re getting this</span>
    ) : claim ? (
      <span className={takenPill}>{taken}</span>
    ) : (
      <span className="text-sm text-soft">Not claimed yet</span>
    );
  } else if (claim?.mine) {
    body = (
      <form action={undoFormAction} className="flex items-stretch gap-2">
        <input type="hidden" name="id" value={itemId} />
        <span className={minePill}>✓ You&apos;re getting this</span>
        <button type="submit" disabled={undoing} className={undoPill}>
          {undoing ? "Undoing…" : "Undo"}
        </button>
      </form>
    );
  } else if (claim) {
    body = <span className={takenPill}>{taken}</span>;
  } else if (canClaim) {
    body = (
      <form action={claimFormAction}>
        <input type="hidden" name="id" value={itemId} />
        <button type="submit" disabled={claiming} className={claimPill}>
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
