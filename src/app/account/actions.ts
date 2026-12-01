"use server";

import { runAction } from "@/lib/run-action";
import { setMyName } from "@/lib/account";
import { setShowLinkPictures } from "@/lib/gyfte/pictures";
import type { FormState } from "@/components/ui/form-state";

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
