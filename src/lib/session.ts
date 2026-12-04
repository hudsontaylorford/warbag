import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import type { Actor } from "./access";

/**
 * A sign-in from a Gyfte family link (a tap on your name, or your personal
 * link) is limited to Gyfte for that one family. Everywhere else treats it
 * as signed out, unless the caller explicitly allows Gyfte: default deny.
 */
export type Allow = { allow?: "gyfte" };

/** 'gyfte:<group id>' from the session, or null for a full sign-in. */
export function familyOnlyOf(scope: unknown): string | null {
  if (typeof scope !== "string" || !scope) return null;
  const m = /^gyfte:([0-9a-f-]{36})$/i.exec(scope);
  // An unknown scope is never treated as a full sign-in.
  return m ? m[1] : "invalid";
}

const sessionNow = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  return { user: session.user, familyOnly: familyOnlyOf((session.session as { scope?: unknown }).scope) };
});

/**
 * The signed-in user, or null. Checked on the server every time. A
 * family-link sign-in counts only where `allow: "gyfte"` is passed.
 */
export async function currentUser(opts: Allow = {}) {
  const s = await sessionNow();
  if (!s) return null;
  if (s.familyOnly && opts.allow !== "gyfte") return null;
  return s.user;
}

/** For signed-in pages: the user, or a redirect to sign in. */
export async function requireUser(next = "/home", opts: Allow = {}) {
  const user = await currentUser(opts);
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  return user;
}

/** The signed-in person in the shape the access rules use, or null. */
export async function currentActor(opts: Allow = {}): Promise<Actor | null> {
  const user = await currentUser(opts);
  if (!user) return null;
  const s = await sessionNow();
  return actorOf(user, s?.familyOnly ?? null);
}

/**
 * The access-rules shape of a signed-in user. A family-link sign-in
 * (`familyOnly`, a Gyfte group id) never has admin or people-manager powers.
 */
export function actorOf(
  user: { id: string; isAdmin?: boolean | null; isPeopleManager?: boolean | null; isGuest?: boolean | null },
  familyOnly: string | null = null,
): Actor {
  if (familyOnly) return { id: user.id, isAdmin: false, peopleManager: false, guest: user.isGuest === true, familyOnly };
  return { id: user.id, isAdmin: user.isAdmin === true, peopleManager: user.isPeopleManager === true, guest: user.isGuest === true };
}
