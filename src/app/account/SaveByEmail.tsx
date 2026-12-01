"use client";

import { useActionState, useState } from "react";
import { finishGuestSaveAction, startGuestSaveAction } from "./actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";

/**
 * For a trip guest: add an email so they can sign in anywhere. Nothing
 * changes until the code from that email is entered.
 */
export function SaveByEmail() {
  const [sent, sendAction, sending] = useActionState(startGuestSaveAction, {});
  const [done, finishAction, finishing] = useActionState(finishGuestSaveAction, {});
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [again, setAgain] = useState(false);

  if (!sent.ok || again) {
    return (
      <form
        action={(form) => {
          setAgain(false);
          setCode("");
          return sendAction(form);
        }}
        className="flex flex-col gap-4"
      >
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          maxLength={320}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          hint="We'll send a code to check it's yours."
        />
        {sent.error && <Alert>{sent.error}</Alert>}
        <Button type="submit" disabled={sending}>
          {sending ? "Sending…" : "Send code"}
        </Button>
      </form>
    );
  }

  return (
    <form action={finishAction} className="flex flex-col gap-4">
      <Alert tone="info">A 6-digit code is on its way to {email.trim()}. It works for 10 minutes.</Alert>
      <p className="text-sm text-soft">
        If this email already has an account, your trips move into it and this device signs in as it.
      </p>
      <Field
        label="Code"
        name="code"
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
      />
      {done.error && <Alert>{done.error}</Alert>}
      <Button type="submit" disabled={finishing || code.length !== 6}>
        {finishing ? "Saving…" : "Save"}
      </Button>
      <button type="button" className="min-h-11 text-button" onClick={() => setAgain(true)}>
        Use a different email
      </button>
    </form>
  );
}
