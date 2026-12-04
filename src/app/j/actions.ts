"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { InputError } from "@/lib/errors";
import { sendThisIsMe } from "@/lib/gyfte/groups";
import { enterByTap } from "@/lib/gyfte/family-entry";
import { enterByPersonalLink } from "@/lib/gyfte/personal-links";
import { currentUser } from "@/lib/session";
import { requestToJoin } from "@/lib/gyfte/join";
import type { FormState } from "@/components/ui/form-state";

/**
 * "This is me" on a family link. First tap wins (src/lib/gyfte/family-entry.ts):
 * an open name signs this phone in straight away, Gyfte for this family only.
 * Otherwise it emails that person a sign-in link and the page becomes one
 * focused "Check your email" step (?sent=). From that step, "Send it again"
 * stays on the page and says so.
 */
export async function thisIsMeAction(_: FormState, form: FormData): Promise<FormState> {
  const token = String(form.get("token") ?? "");
  const userId = String(form.get("userId") ?? "");
  const from = String(form.get("from") ?? "");
  let enteredPath: string | null = null;
  try {
    if (!form.get("again")) {
      const me = await currentUser({ allow: "gyfte" });
      const tap = await enterByTap(token, userId, await headers(), { from, signedInAs: me?.id ?? null });
      if (tap.entered) enteredPath = tap.path;
    }
    if (!enteredPath) await sendThisIsMe(token, userId, await headers(), from);
  } catch (err) {
    if (err instanceof InputError) return { error: err.message };
    console.error("this-is-me failed", err);
    return { error: "Couldn't send the email. Try again in a minute." };
  }
  if (enteredPath) redirect(`${enteredPath}${enteredPath.includes("?") ? "&" : "?"}welcome=1`);
  if (form.get("again")) return { ok: true, message: "Sent again." };
  const q = new URLSearchParams({ sent: userId });
  if (from) q.set("from", from);
  redirect(`/j/${encodeURIComponent(token)}?${q.toString()}`);
}

/** "Ask to join" on a family link. No sign-in; an admin approves before anything is created. */
export async function askToJoinAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    await requestToJoin(String(form.get("token") ?? ""), {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      forName: String(form.get("forName") ?? "") || undefined,
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof InputError) return { error: err.message };
    console.error("ask-to-join failed", err);
    return { error: "Couldn't send your request. Try again in a minute." };
  }
}

/** "Open my gift lists" on a personal link: this phone, Gyfte for this family only. */
export async function openPersonalLinkAction(_: FormState, form: FormData): Promise<FormState> {
  let path: string | null = null;
  try {
    const me = await currentUser({ allow: "gyfte" });
    path = await enterByPersonalLink(String(form.get("token") ?? ""), await headers(), me?.id ?? null);
  } catch (err) {
    console.error("personal link failed", err);
    return { error: "Couldn't open your lists. Try again in a minute." };
  }
  if (!path) return { error: "This link isn't working anymore. Ask whoever sent it for a new one." };
  redirect(`${path}${path.includes("?") ? "&" : "?"}welcome=1`);
}
