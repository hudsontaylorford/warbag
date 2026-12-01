"use client";

import { useActionState, useState } from "react";
import {
  addKidAction,
  addKidParentAction,
  addPlaceholderParentAction,
  deleteKidAction,
  removeKidParentAction,
  removePlaceholderParentAction,
  startKidListAction,
} from "../../actions";
import { ConfirmForm } from "@/components/ui/forms";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";

const small =
  "min-h-11 rounded-[var(--radius-control)] border border-ink px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50";

/** "Start list" on a kid's row, for their parents. */
export function StartKidList({ groupId, kidIds, year, label = "Start list" }: { groupId: string; kidIds: string[]; year: string; label?: string }) {
  const [state, formAction, pending] = useActionState(startKidListAction, {});
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="year" value={year} />
      {kidIds.map((k) => (
        <input key={k} type="hidden" name="kidId" value={k} />
      ))}
      <button type="submit" disabled={pending} className={small}>
        {pending ? "Starting…" : label}
      </button>
      {state.error && <Alert>{state.error}</Alert>}
    </form>
  );
}

type MyKid = { id: string; name: string; parents: { id: string; name: string }[]; placeholders: { id: string; name: string }[] };

/** Your kids in this group: add a kid, add another parent, start a joint list. */
export function YourKids({
  groupId,
  year,
  kids,
  members,
  canStartJoint,
}: {
  groupId: string;
  year: string;
  kids: MyKid[];
  members: { id: string; name: string }[];
  canStartJoint: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [state, formAction, pending] = useActionState(async (prev: Parameters<typeof addKidAction>[0], form: FormData) => {
    const next = await addKidAction(prev, form);
    if (next.ok) setAdding(false);
    return next;
  }, {});

  return (
    <section className="flex flex-col gap-3">
      <h2 className="heading">Your kids</h2>
      <p className="text-sm text-soft">
        Kids don&apos;t need an account. Their parents manage their lists and see what&apos;s been claimed.
      </p>
      {kids.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {kids.map((k) => (
            <li key={k.id} className="flex flex-col gap-2 py-3">
              <span className="font-semibold">{k.name}</span>
              <span className="text-sm text-soft">
                Parents: {[...k.parents.map((p) => p.name), ...k.placeholders.map((p) => `${p.name} (no account yet)`)].join(", ")}
              </span>
              <AddParent kidId={k.id} options={members.filter((m) => !k.parents.some((p) => p.id === m.id))} />
              <details>
                <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Change parents or delete</summary>
                <div className="flex flex-col gap-3 py-2">
                  {k.parents.length > 1 ? (
                    k.parents.map((p) => {
                      const next = k.parents.find((o) => o.id !== p.id)!;
                      return (
                        <ConfirmForm
                          key={p.id}
                          action={removeKidParentAction}
                          id={k.id}
                          hidden={{ userId: p.id }}
                          label={`Remove ${p.name}`}
                          confirm={`Yes, remove ${p.name}`}
                          consequence={`${p.name} will no longer be ${k.name}'s parent. Any of ${k.name}'s lists they started move to ${next.name}. You can add them back later.`}
                        />
                      );
                    })
                  ) : (
                    <p className="text-sm text-soft">
                      {k.name} keeps at least one parent with an account, who manages their lists. To change that, add the
                      right parent first, then remove {k.parents[0]?.name}.
                    </p>
                  )}
                  {k.placeholders.map((p) => (
                    <ConfirmForm
                      key={p.id}
                      action={removePlaceholderParentAction}
                      id={k.id}
                      hidden={{ placeholderId: p.id }}
                      label={`Remove ${p.name}`}
                      confirm={`Yes, remove ${p.name}`}
                      consequence={`${k.name} will no longer show under ${p.name}. Their lists don't change.`}
                    />
                  ))}
                  <AddPlaceholder groupId={groupId} kidId={k.id} kidName={k.name} />
                  <ConfirmForm
                    action={deleteKidAction}
                    id={k.id}
                    label={`Delete ${k.name}`}
                    confirm={`Yes, delete ${k.name}`}
                    consequence={`${k.name} will be removed from Gyfte. Only a kid with no lists can be deleted; delete their lists first.`}
                  />
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {canStartJoint && (
        <div className="flex flex-col gap-1">
          <StartKidList groupId={groupId} kidIds={kids.map((k) => k.id)} year={year} label={`Start a joint list for ${kids.map((k) => k.name).join(" & ")}`} />
          <span className="text-sm text-soft">For gifts meant for them together, so each is claimed once.</span>
        </div>
      )}
      {adding ? (
        <form action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="groupId" value={groupId} />
          <Field label="Kid's name" name="name" required maxLength={80} autoComplete="off" />
          {state.error && <Alert>{state.error}</Alert>}
          <div className="flex gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add kid"}
            </Button>
            <Button variant="quiet" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="min-h-11 self-start text-button">
          Add a kid
        </button>
      )}
    </section>
  );
}

function AddParent({ kidId, options }: { kidId: string; options: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState(addKidParentAction, {});
  if (options.length === 0) return null;
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="kidId" value={kidId} />
      <label className="sr-only" htmlFor={`parent-${kidId}`}>
        Add a parent
      </label>
      <select id={`parent-${kidId}`} name="userId" required defaultValue="" className="min-h-11 rounded-[var(--radius-control)] border border-line bg-field px-3 text-sm">
        <option value="" disabled>
          Add a parent…
        </option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className="min-h-11 px-1 text-sm text-button disabled:opacity-50">
        {pending ? "Adding…" : "Add"}
      </button>
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && !pending && <span className="text-sm text-soft">Added ✓</span>}
    </form>
  );
}

/** A parent without an account yet: the kid shows under them here until they join. */
function AddPlaceholder({ groupId, kidId, kidName }: { groupId: string; kidId: string; kidName: string }) {
  const [state, formAction, pending] = useActionState(addPlaceholderParentAction, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="kidId" value={kidId} />
      <Field
        label="Parent without an account"
        hint={`${kidName} shows under them in this group. When they join, connect them under Parents without an account.`}
        name="name"
        required
        maxLength={80}
        autoComplete="off"
      />
      <button type="submit" disabled={pending} className={`${small} self-start`}>
        {pending ? "Adding…" : "Add parent"}
      </button>
      {state.error && <Alert>{state.error}</Alert>}
    </form>
  );
}
