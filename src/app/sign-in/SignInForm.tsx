"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";

type Step = "email" | "code";

/** Nothing to subscribe to: useSyncExternalStore just tells the page from the server render apart. */
const noSubscribe = () => () => {};

export function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  // Until the page's scripts run, a tap on Send code would submit the form the
  // browser's way: the page reloads with the email in its address and no code
  // is sent. So Send code waits until the form can handle it.
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false);

  // A dropped connection throws instead of returning an error: say so and let them try again.
  const OFFLINE = "Couldn't reach warbag. Check your connection and try again.";
  const TOO_MANY = "Too many tries. Wait a minute, then send a new code.";

  async function requestCode(address: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({ email: address, type: "sign-in" });
      if (error) {
        setError(error.status === 429 ? TOO_MANY : "Couldn't send a code. Check the email address and try again.");
        return false;
      }
      return true;
    } catch {
      setError(OFFLINE);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function sendCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Read the box itself, not a copy: what someone typed before the page's scripts ran is only there.
    const address = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    setEmail(address);
    if (await requestCode(address)) setStep("code");
  }

  async function sendNewCode() {
    setResent(false);
    setCode("");
    if (await requestCode(email)) setResent(true);
  }

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResent(false);
    try {
      const { error } = await authClient.signIn.emailOtp({ email: email.trim(), otp: code.trim() });
      if (error) {
        setBusy(false);
        setError(error.status === 429 ? TOO_MANY : "That code didn't work. Check it, or send a new one.");
        return;
      }
    } catch {
      setBusy(false);
      setError(OFFLINE);
      return;
    }
    // Refresh so server components render with the new session.
    router.replace(next);
    router.refresh();
  }

  if (step === "email") {
    return (
      <form onSubmit={sendCode} className="flex flex-col gap-4">
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={email}
        />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" disabled={busy || !ready}>
          {busy ? "Sending…" : "Send code"}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={signIn} className="flex flex-col gap-4">
      <Alert tone="info">
        If {email.trim()} has access, a 6-digit code is on its way. It works for 10 minutes.
      </Alert>
      <p className="text-sm text-soft">
        No code after a couple of minutes? Check spam. Sign-in is by invite only, so if nobody has invited this email yet, ask the person who sent you here to add it.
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
      {error && <Alert>{error}</Alert>}
      {resent && !error && (
        <p role="status" className="text-sm text-soft">
          New code sent. Use the newest email.
        </p>
      )}
      <Button type="submit" disabled={busy || code.length !== 6}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
      <div className="flex flex-wrap justify-center gap-x-6">
        <button type="button" className="min-h-11 text-button disabled:opacity-50" disabled={busy} onClick={sendNewCode}>
          Send a new code
        </button>
        <button
          type="button"
          className="min-h-11 text-button"
          onClick={() => {
            setStep("email");
            setCode("");
            setError(null);
            setResent(false);
          }}
        >
          Use a different email
        </button>
      </div>
    </form>
  );
}
