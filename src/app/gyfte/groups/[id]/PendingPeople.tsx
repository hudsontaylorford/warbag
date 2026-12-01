"use client";

import { useActionState, useState } from "react";
import type { PendingPerson } from "@/lib/gyfte/connect";
import { connectPendingAction } from "../../actions";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";

const and = (names: string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/**
 * Admins: everyone in this family who hasn't joined, one row per name (a
 * parent without an account and lists under just their name are the same
 * person). Connect them to someone in the family, to anyone by email (an
 * account is made if needed and they're added here; nothing is emailed
 * unless you tick it), or, for lists under a kid's name, to the kid. One form
 * for the section, because a connected row leaves the list on refresh.
 */
export function PendingPeople({
  groupId,
  people,
  members,
  kids,
}: {
  groupId: string;
  people: PendingPerson[];
  members: { id: string; name: string }[];
  kids: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(connectPendingAction, {});
  if (people.length === 0 && !state.ok && !state.error) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="heading">People who haven&apos;t joined</h2>
      {state.ok && (
        <p role="status" className="text-sm">
          {state.message} ✓
        </p>
      )}
      {state.error && <Alert>{state.error}</Alert>}
      {people.length > 0 && (
        <>
          <p className="text-sm text-soft">
            Connect each one to the person they are, now or after they join. Their kids and lists become theirs in one step; claims stay hidden from them.
          </p>
          <ul className="divide-y divide-line border-y border-line">
            {people.map((p) => (
              <PendingRow key={p.name.toLowerCase()} groupId={groupId} person={p} members={members} kids={kids} action={action} pending={pending} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function PendingRow({
  groupId,
  person: p,
  members,
  kids,
  action,
  pending,
}: {
  groupId: string;
  person: PendingPerson;
  members: { id: string; name: string }[];
  kids: { id: string; name: string }[];
  action: (form: FormData) => void;
  pending: boolean;
}) {
  // Lists under a kid's exact name (Lennox) start with that kid picked; you still press Connect.
  const sameKid = !p.placeholderId && p.lists > 0 ? kids.find((k) => k.name.toLowerCase() === p.name.toLowerCase()) : undefined;
  const [who, setWho] = useState(sameKid ? `kid:${sameKid.id}` : "");
  const what = [
    p.kids.length ? `Parent of ${and(p.kids)}` : "",
    p.lists ? `${p.lists} ${p.lists === 1 ? "list" : "lists"} · ${p.years.join(", ")}` : "",
  ].filter(Boolean);
  const canBeKid = !p.placeholderId && p.lists > 0;
  // "Allison becomes the parent of Eleanor and Genevieve and gets the list (2025)."
  const outcome = (who: string) => {
    const plural = who === "They";
    const parts = [
      p.kids.length ? `${plural ? "become" : "becomes"} the parent of ${and(p.kids)}` : "",
      p.lists ? `${plural ? "get" : "gets"} ${p.lists === 1 ? "the list" : `the ${p.lists} lists`} (${p.years.join(", ")})` : "",
    ].filter(Boolean);
    return `${who} ${parts.join(" and ")}`;
  };
  const chosen = who.startsWith("user:") ? members.find((m) => `user:${m.id}` === who)?.name : who.startsWith("kid:") ? kids.find((k) => `kid:${k.id}` === who)?.name : who === "email" ? "They" : "";

  return (
    <li className="py-3">
      <form action={action} className="flex flex-col gap-2">
        <input type="hidden" name="id" value={groupId} />
        <input type="hidden" name="name" value={p.name} />
        <span className="font-semibold break-words">{p.name}</span>
        <span className="text-sm text-soft break-words">{what.join(" · ")}</span>
        <label className="flex flex-col gap-1.5">
          <span className="sr-only">Who {p.name} is</span>
          <select
            name="who"
            required
            value={who}
            onChange={(e) => setWho(e.target.value)}
            className="min-h-11 rounded-[var(--radius-control)] border border-line bg-field px-3 text-sm"
          >
            <option value="" disabled>
              Who is this?
            </option>
            {members.length > 0 && (
              <optgroup label="In this family">
                {members.map((m) => (
                  <option key={m.id} value={`user:${m.id}`}>
                    {m.name}
                  </option>
                ))}
              </optgroup>
            )}
            <option value="email">Someone who hasn&apos;t joined (by email)…</option>
            {canBeKid && kids.length > 0 && (
              <optgroup label="A kid in this family">
                {kids.map((k) => (
                  <option key={k.id} value={`kid:${k.id}`}>
                    {k.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        {who === "email" && (
          <>
            <Field label={`${p.name}'s email`} name="email" type="email" inputMode="email" required autoComplete="off" hint="Makes their account if they don't have one and adds them to this family." />
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" name="sendEmail" className="size-5 accent-ink" />
              <span>Email them how to sign in (leave off until you&apos;re ready to invite the family)</span>
            </label>
          </>
        )}
        {chosen && (
          <p className="text-sm">
            {who.startsWith("kid:") ? `${chosen} gets ${p.lists === 1 ? "the list" : `the ${p.lists} lists`} (${p.years.join(", ")}).` : `${outcome(chosen)}.`}
          </p>
        )}
        <button
          type="submit"
          disabled={pending || !who}
          className="min-h-11 self-start rounded-[var(--radius-control)] bg-ink px-4 text-sm font-semibold text-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
        >
          {pending ? "Connecting…" : "Connect"}
        </button>
      </form>
    </li>
  );
}
