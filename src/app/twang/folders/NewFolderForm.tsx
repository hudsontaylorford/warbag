"use client";

import { useActionState, useRef } from "react";
import { MAX_FOLDER_NAME } from "@/lib/twang/song";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Result } from "@/components/ui/forms";
import { createFolderAction } from "../actions";

/** Name a new folder. The field clears once the server has added it. */
export function NewFolderForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (prev: Parameters<typeof createFolderAction>[0], form: FormData) => {
    const next = await createFolderAction(prev, form);
    if (next.ok) ref.current?.reset();
    return next;
  }, {});
  return (
    <form ref={ref} action={action} className="flex flex-col gap-3">
      <Field label="New folder" name="name" required maxLength={MAX_FOLDER_NAME} enterKeyHint="done" placeholder="For example: Demos" />
      <div className="max-w-xs">
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add folder"}
        </Button>
      </div>
      <Result state={state} pending={pending} />
    </form>
  );
}
