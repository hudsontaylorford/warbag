import "server-only";
import { appendFile } from "node:fs/promises";

import { GYFTE, renderEmail, WARBAG } from "./email-layout";

/** One email: always a plain-text part, and the branded HTML part when there is one (src/lib/email-layout.ts). */
export type Email = { subject: string; text: string; html?: string };
type Message = Email & { to: string };

/**
 * Sends one email through Resend.
 *
 * Without RESEND_API_KEY: in development the message is printed to the
 * server console (so sign-in works locally); in production it throws,
 * because silently dropping a sign-in code is worse than an error.
 */
export async function sendEmail({ to, subject, text, html }: Message): Promise<void> {
  // Made-up addresses (sample people, Mosey guests) never get email.
  if (to.trim().toLowerCase().endsWith(".invalid")) return;
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!key || !from) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Email is not configured: set RESEND_API_KEY and EMAIL_FROM.");
    }
    console.log(`\n[email to ${to}] ${subject}\n${text}\n`);
    // Automated tests read sign-in codes from this file. Dev and test only.
    if (process.env.EMAIL_OUTBOX_FILE) {
      await appendFile(process.env.EMAIL_OUTBOX_FILE, JSON.stringify({ to, subject, text, html }) + "\n");
    }
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(html ? { from, to, subject, text, html } : { from, to, subject, text }),
  });
  if (!res.ok) {
    throw new Error(`Resend refused the email (${res.status}).`);
  }
}

export function signInCodeEmail(code: string): Email {
  return {
    subject: `${code} is your sign-in code`,
    text: `Your sign-in code is ${code}\n\nIt works for 10 minutes.\n\nIf you didn't ask for it, you can ignore this email.`,
    html: renderEmail({
      mark: WARBAG,
      preview: `${code} is your sign-in code. It works for 10 minutes.`,
      heading: "Your sign-in code",
      blocks: [
        { kind: "code", code },
        { kind: "text", text: "It works for 10 minutes." },
      ],
      footnotes: ["If you didn't ask for it, you can ignore this email."],
    }),
  };
}

/** Approving an Ask to join: their own link to the family's gift lists (it doesn't expire; Hudson can replace it). */
export function personalLinkEmail(url: string, group: string): Email {
  return {
    subject: `You're in: ${group} gift lists`,
    text:
      `Tap to open ${group}'s gift lists on your phone:\n\n${url}\n\n` +
      "It's your own link, so keep it and don't pass it on. It opens the gift lists only; " +
      "to use anything else on warbag, sign in with this email.",
    html: renderEmail({
      mark: GYFTE,
      preview: `Your own link to ${group}'s gift lists.`,
      heading: "You're in",
      blocks: [
        { kind: "text", text: `Tap to open ${group}'s gift lists on your phone.` },
        { kind: "button", label: "Open my gift lists", url },
      ],
      footnotes: [
        "It's your own link, so keep this email and don't pass it on. It opens the gift lists only; to use anything else on warbag, sign in with this email.",
      ],
    }),
  };
}

/** "This is me" on a family link (Gyfte's letter), or a plain sign-in link (warbag's). */
export function signInLinkEmail(url: string, group: string): Email {
  return {
    subject: group ? `Your sign-in link for ${group}` : "Your sign-in link",
    text:
      `Tap to sign in${group ? ` and see ${group}` : ""}:\n\n${url}\n\n` +
      "It works once, for the next hour, and keeps you signed in on that phone. " +
      "If you didn't ask for it, you can ignore this email.",
    html: renderEmail({
      mark: group ? GYFTE : WARBAG,
      preview: "It works once, for the next hour.",
      heading: group ? `Sign in to see ${group}` : "Your sign-in link",
      blocks: [
        { kind: "text", text: "Tap the button to sign in. It works once, for the next hour, and keeps you signed in on that phone." },
        { kind: "button", label: "Sign in", url },
      ],
      footnotes: ["If you didn't ask for it, you can ignore this email."],
    }),
  };
}
