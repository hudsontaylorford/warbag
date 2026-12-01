"use server";

import { runAction } from "@/lib/run-action";
import { setMyName } from "@/lib/account";
import { setShowLinkPictures } from "@/lib/gyfte/pictures";
import type { FormState } from "@/components/ui/form-state";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { currentActor } from "@/lib/session";
import { AccessDenied } from "@/lib/access";
import { InputError } from "@/lib/errors";
import { finishGuestSave, startGuestSave, type GuestSaveResult } from "@/lib/guest-save";

export async function setMyNameAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await setMyName(actor, String(form.get("name") ?? ""));
  });
}

export async function setLinkPicturesAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await setShowLinkPictures(actor, form.get("on") === "on");
  });
}

/** A trip guest asks for a code to save their place with an email. */
export async function startGuestSaveAction(_: FormState, form: FormData): Promise<FormState> {
  return runAction(async (actor) => {
    await startGuestSave(actor, String(form.get("email") ?? ""));
    return "Code sent";
  });
}

/**
 * The code is right: the guest is now a real account, or merged into the
 * account with that email, and this device signs in as it.
 */
export async function finishGuestSaveAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await currentActor();
  if (!actor) return { error: "You're signed out. Open your trip link again, then retry." };
  let saved: GuestSaveResult;
  try {
    saved = await finishGuestSave(actor, String(form.get("code") ?? ""));
  } catch (err) {
    if (err instanceof InputError) return { error: err.message };
    if (err instanceof AccessDenied) return { error: "This account already has an email." };
    console.error("guest save failed", err);
    return { error: "Something went wrong and nothing changed. Try again." };
  }
  if (saved.merged) {
    try {
      await auth.api.signInSavedGuest({ body: { saveId: saved.saveId }, headers: await headers() });
    } catch (err) {
      console.error("sign-in after guest save failed", err);
      redirect("/sign-in?next=/account");
    }
  }
  // The page now shows the email; say what happened there.
  redirect(`/account?saved=${saved.conflicts ? "both" : "1"}`);
}
