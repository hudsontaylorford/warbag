"use client";

import { useActionState } from "react";
import type { Placeholder } from "@/lib/gyfte/placeholders";
import { claimPlaceholderAction } from "../../actions";
import { Alert } from "@/components/ui/Alert";

/**
 * Parents named without an account, connected to the person once they've
 * joined the group. Like "Lists under just a name", one form for the
 * section, because a connected parent leaves the list on refresh.
 */
export function Placeholders({ placeholders, members }: { placeholders: Placeholder[]; members: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(claimPlaceholderAction, {});
  if (placeholders.length === 0 && !state.ok && !state.error) return null;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="heading">Parents without an account</h2>
      {state.ok && (
        <p role="status" className="text-sm">
          {state.message} ✓
        </p>
      )}
      {state.error && <Alert>{state.error}</Alert>}
      {placeholders.length > 0 && (
        <>
          <p className="text-sm text-soft">
            Once they&apos;ve joined this group, connect them. They become a parent of these kids and can edit their lists.
          </p>
          <ul className="divide-y divide-line border-y border-line">
            {placeholders.map((p) => (
              <li key={p.id} className="py-3">
                <form action={action} className="flex flex-wrap items-end justify-between gap-3">
                  <input type="hidden" name="id" value={p.id} />
                  <div className="flex min-w-0 flex-col">
                    <span className="font-semibold break-words">{p.name}</span>
                    <span className="text-sm text-soft break-words">Parent of {p.kids.join(", ")}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="sr-only" htmlFor={`claim-${p.id}`}>
                      Who {p.name} is
                    </label>
                    <select
                      id={`claim-${p.id}`}
                      name="userId"
                      required
                      defaultValue=""
                      className="min-h-11 rounded-[var(--radius-control)] border border-line bg-field px-3 text-sm"
                    >
                      <option value="" disabled>
                        This is…
                      </option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <button type="submit" disabled={pending} className="min-h-11 px-1 text-sm text-button disabled:opacity-50">
                      {pending ? "Connecting…" : "Connect"}
                    </button>
                  </div>
                </form>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
