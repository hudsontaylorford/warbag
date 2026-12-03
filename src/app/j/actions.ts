"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { InputError } from "@/lib/errors";
import { sendThisIsMe } from "@/lib/gyfte/groups";
import { requestToJoin } from "@/lib/gyfte/join";
import type { FormState } from "@/components/ui/form-state";

/**
 * "This is me" on a family link. No sign-in needed; it only sends an email.
 * Then the page becomes one focused "Check your email" step (?sent=). From
 * that step, "Send it again" stays on the page and says so.
 */
export async function thisIsMeAction(_: FormState, form: FormData): Promise<FormState> {
  const token = String(form.get("token") ?? "");
  const userId = String(form.get("userId") ?? "");
  const from = String(form.get("from") ?? "");
  try {
    await sendThisIsMe(token, userId, await headers(), from);
  } catch (err) {
    if (err instanceof InputError) return { error: err.message };
    console.error("this-is-me failed", err);
    return { error: "Couldn't send the email. Try again in a minute." };
  }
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
