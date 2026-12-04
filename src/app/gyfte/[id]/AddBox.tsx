"use client";

import { useActionState, useRef, useState } from "react";
import { BulkAdd } from "./BulkAdd";
import { addItemAction } from "../actions";
import type { FormState } from "@/components/ui/form-state";
import { Alert } from "@/components/ui/Alert";

/** The one Add box: type a gift or paste a link, then Add. */
export function AddBox({ listId, history = false }: { listId: string; history?: boolean }) {
  const [bulk, setBulk] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // "Gift added" is said once the server confirms (the box empties for the next one).
  const [said, setSaid] = useState("");
  const [state, formAction, pending] = useActionState(async (prev: FormState, form: FormData) => {
    setSaid("");
    const next = await addItemAction(prev, form);
    if (next.ok) {
      setSaid("Gift added.");
      formRef.current?.reset();
      inputRef.current?.focus();
    }
    return next;
  }, {});

  if (bulk) return <BulkAdd listId={listId} history={history} onDone={() => setBulk(false)} />;

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={listId} />
      {history && <input type="hidden" name="history" value="1" />}
      <label htmlFor="add-gift" className="text-sm font-semibold">
        Add a gift
      </label>
      <div className="flex gap-2.5">
        <input
          ref={inputRef}
          id="add-gift"
          name="text"
          required
          maxLength={2000}
          autoComplete="off"
          placeholder="Type a gift or paste a link"
          className="min-h-13 min-w-0 flex-1 rounded-pill border border-line bg-field px-5 text-[17px] shadow-card placeholder:text-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        />
        <button
          type="submit"
          disabled={pending}
          className="min-h-13 shrink-0 rounded-pill bg-ink px-6 text-[17px] font-extrabold text-page hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
        >
          {pending ? "Adding…" : "Add"}
        </button>
      </div>
      <p role="status" className="sr-only">
        {said}
      </p>
      {state.error && <Alert>{state.error}</Alert>}
      <button
        type="button"
        onClick={() => setBulk(true)}
        className="min-h-11 self-start px-1 text-[15px] text-button"
      >
        Add several at once
      </button>
    </form>
  );
}
