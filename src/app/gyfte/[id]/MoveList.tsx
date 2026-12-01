"use client";

import { useActionState, useState } from "react";
import type { MoveTarget } from "@/lib/gyfte/move";
import { moveListAction } from "../actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Result } from "@/components/ui/forms";

const select = "min-h-11 rounded-[var(--radius-control)] border border-line bg-field px-3 text-base";

/** Admin: this list is for someone else (a wrong import mapping, say). */
export function MoveList({ listId, current, targets }: { listId: string; current: string; targets: MoveTarget[] }) {
  const [state, formAction, pending] = useActionState(moveListAction, {});
  const [to, setTo] = useState("");
  const options = targets.filter((t) => t.value !== current);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={listId} />
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Who this list is for</span>
        <select name="to" required value={to} onChange={(e) => setTo(e.target.value)} className={select}>
          <option value="" disabled>
            Pick a person…
          </option>
          {options.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
          <option value="name:">Just a name…</option>
        </select>
      </label>
      {to === "name:" && <Field label="Name" name="name" required maxLength={80} autoComplete="off" />}
      <div className="max-w-xs">
        <Button type="submit" disabled={pending || !to}>
          {pending ? "Moving…" : "Move list"}
        </Button>
      </div>
      <Result state={state} pending={pending} />
    </form>
  );
}
