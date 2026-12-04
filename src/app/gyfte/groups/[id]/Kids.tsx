"use client";

import { useActionState, useState } from "react";
import {
  addKidAction,
  addKidParentAction,
  addPlaceholderParentAction,
  deleteKidAction,
  mergeKidAction,
  removeKidParentAction,
  removePlaceholderParentAction,
  startKidListAction,
} from "../../actions";
import { ConfirmForm } from "@/components/ui/forms";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { inkPill } from "../../look";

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
      <button type="submit" disabled={pending} className={inkPill}>
        {pending ? "Starting…" : label}
      </button>
      {state.error && <Alert>{state.error}</Alert>}
    </form>
  );
}

type KidView = {
  id: string;
  name: string;
  parents: { id: string; name: string }[];
  placeholders: { id: string; name: string }[];
  /** Admin view only: how many lists and gifts they have. */
  lists?: number;
  gifts?: number;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const and = (names: string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/**
 * Kids in this group. Parents see their own kids; an admin sees every kid in
 * the family and can also merge a kid entered twice, delete a kid with their
 * lists, and add a kid under a parent who has no account yet.
 */
export function YourKids({
  groupId,
  year,
  kids,
  members,
  canStartJoint,
  myKidIds,
  meId,
  admin = false,
  placeholderNames = [],
}: {
  groupId: string;
  year: string;
  kids: KidView[];
  members: { id: string; name: string }[];
  canStartJoint: boolean;
  /** Your own kids, for the joint list. */
  myKidIds: string[];
  meId: string;
  admin?: boolean;
  /** Parents without an account already named in this family (admin form). */
  placeholderNames?: string[];
}) {
  const [adding, setAdding] = useState(false);
  const [state, formAction, pending] = useActionState(async (prev: Parameters<typeof addKidAction>[0], form: FormData) => {
    const next = await addKidAction(prev, form);
    if (next.ok) setAdding(false);
    return next;
  }, {});
  const mine = kids.filter((k) => myKidIds.includes(k.id));

  return (
    <section className="flex flex-col gap-3">
      <h2 className="heading">{admin ? "Kids" : "Your kids"}</h2>
      <p className="text-sm text-soft">
        {admin
          ? "Every kid in this family. Kids don't need an account. Their parents manage their lists; while a kid's parents have no account yet, an admin does."
          : "Kids don't need an account. Their parents manage their lists and see what's been claimed."}
      </p>
      {kids.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {kids.map((k) => (
            <KidRow key={k.id} kid={k} groupId={groupId} members={members} meId={meId} admin={admin} others={kids.filter((o) => o.id !== k.id)} />
          ))}
        </ul>
      )}
      {canStartJoint && mine.length > 1 && (
        <div className="flex flex-col gap-1">
          <StartKidList groupId={groupId} kidIds={mine.map((k) => k.id)} year={year} label={`Start a joint list for ${mine.map((k) => k.name).join(" & ")}`} />
          <span className="text-sm text-soft">For gifts meant for them together, so each is claimed once.</span>
        </div>
      )}
      {adding ? (
        <form action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="groupId" value={groupId} />
          <Field
            label="Kid's name"
            name="name"
            required
            maxLength={80}
            autoComplete="off"
            hint={admin ? undefined : "You'll be this kid's parent. Not your kid? Ask an admin to add them."}
          />
          {admin && (
            <>
              <Field
                label="Under a parent without an account"
                name="underParent"
                maxLength={80}
                autoComplete="off"
                list={`ph-${groupId}`}
                hint="Optional. Leave empty to add them as your kid. With a name, you're not their parent; you keep their lists until that parent joins."
              />
              <datalist id={`ph-${groupId}`}>
                {placeholderNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </>
          )}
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

function KidRow({
  kid: k,
  groupId,
  members,
  meId,
  admin,
  others,
}: {
  kid: KidView;
  groupId: string;
  members: { id: string; name: string }[];
  meId: string;
  admin: boolean;
  others: KidView[];
}) {
  const total = k.parents.length + k.placeholders.length;
  const parentWords = [...k.parents.map((p) => (p.id === meId ? `${p.name} (you)` : p.name)), ...k.placeholders.map((p) => `${p.name} (no account yet)`)];
  const removeParentText = (p: { id: string; name: string }) => {
    const next = k.parents.find((o) => o.id !== p.id);
    const who = p.id === meId ? "You" : p.name;
    if (next) return `${who} will no longer be ${k.name}'s parent. Any of ${k.name}'s lists ${p.id === meId ? "you" : "they"} started move to ${next.name}. You can add ${p.id === meId ? "yourself" : "them"} back later.`;
    return `${who} will no longer be ${k.name}'s parent. ${k.name} shows under ${and(k.placeholders.map((x) => x.name))}, and until one of them joins, ${admin ? "you keep" : "an admin keeps"} ${k.name}'s lists.`;
  };
  return (
    <li className="flex flex-col gap-2 py-3">
      <span className="font-semibold">{k.name}</span>
      <span className="text-sm text-soft">
        Parents: {parentWords.join(", ") || "none"}
        {admin && k.lists !== undefined && ` · ${plural(k.lists, "list", "lists")}`}
      </span>
      <AddParent kidId={k.id} options={members.filter((m) => !k.parents.some((p) => p.id === m.id))} />
      <details>
        <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Change parents{admin ? ", merge or delete" : " or delete"}</summary>
        <div className="flex flex-col gap-3 py-2">
          {total > 1 ? (
            <>
              {k.parents.map((p) => (
                <ConfirmForm
                  key={p.id}
                  action={removeKidParentAction}
                  id={k.id}
                  hidden={{ userId: p.id }}
                  label={p.id === meId ? "Remove yourself as parent" : `Remove ${p.name}`}
                  confirm={p.id === meId ? "Yes, remove me" : `Yes, remove ${p.name}`}
                  consequence={removeParentText(p)}
                />
              ))}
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
            </>
          ) : (
            <p className="text-sm text-soft">
              {k.name} keeps at least one parent. To change who that is, add the right parent first (with or without an account), then remove{" "}
              {k.parents[0]?.name ?? k.placeholders[0]?.name}.
            </p>
          )}
          <AddPlaceholder groupId={groupId} kidId={k.id} kidName={k.name} />
          {admin && others.length > 0 && <MergeKid kid={k} others={others} />}
          <ConfirmForm
            action={deleteKidAction}
            id={k.id}
            label={`Delete ${k.name}`}
            confirm={`Yes, delete ${k.name}`}
            consequence={
              admin && k.lists
                ? `${k.name} and ${plural(k.lists, "list", "lists")} (${plural(k.gifts ?? 0, "gift", "gifts")}) will be deleted. Joint lists stay, for the other kids. This can't be undone. To keep the lists, merge ${k.name} into another kid instead.`
                : `${k.name} will be removed from Gyfte. Only a kid with no lists can be deleted; delete their lists first.`
            }
          />
        </div>
      </details>
    </li>
  );
}

/** Admins: a kid entered twice moves into the other one, lists and parents included. */
function MergeKid({ kid, others }: { kid: KidView; others: KidView[] }) {
  const [into, setInto] = useState("");
  const target = others.find((o) => o.id === into);
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Merge into another kid</span>
        <select value={into} onChange={(e) => setInto(e.target.value)} className="min-h-11 rounded-[var(--radius-control)] border border-line bg-field px-3 text-sm">
          <option value="">Pick a kid…</option>
          {others.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <span className="text-sm text-soft">For a kid entered twice. Their lists and parents move to the kid you pick.</span>
      </label>
      {target && (
        <ConfirmForm
          key={target.id}
          action={mergeKidAction}
          id={kid.id}
          hidden={{ intoId: target.id }}
          label={`Merge ${kid.name} into ${target.name}`}
          confirm="Yes, merge"
          consequence={`${kid.name}'s lists and parents move to ${target.name}, and ${kid.name} is removed. If both have their own list for the same Christmas, nothing changes until you move or delete one.`}
        />
      )}
    </div>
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
      <button type="submit" disabled={pending} className="min-h-11 min-w-11 px-1 text-sm text-button disabled:opacity-50">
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
