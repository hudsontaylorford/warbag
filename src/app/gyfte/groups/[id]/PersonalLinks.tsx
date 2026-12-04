"use client";

import { useState } from "react";
import { replacePersonalLinkAction } from "../../actions";
import { ConfirmForm } from "@/components/ui/forms";

export type PersonalLinkView = { userId: string; name: string; url: string };

/** A first name for "Hi Robin!": the name up to the first space. */
const firstName = (name: string) => name.split(/\s+/)[0] || name;

/**
 * Admin: everyone's own link, to text from your phone (like Chirk). Text
 * link opens Messages with a note and their link filled in; you pick who it
 * goes to. warbag keeps no phone numbers and sends no texts.
 */
export function PersonalLinks({ groupId, family, people }: { groupId: string; family: string; people: PersonalLinkView[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  if (people.length === 0) return null;
  const text = (p: PersonalLinkView) => `Hi ${firstName(p.name)}! Here are the ${family} gift lists. Tap to open yours: ${p.url}`;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="heading">Personal links</h2>
      <p className="text-sm text-soft">
        Text each person their own link. It opens the family&apos;s gift lists on their phone in one tap, nothing else in warbag.
      </p>
      <ul className="divide-y divide-line border-y border-line">
        {people.map((p) => (
          <li key={p.userId} className="flex flex-col gap-1 py-2">
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <span className="font-semibold break-words">{p.name}</span>
              <div className="flex gap-4">
                <button
                  type="button"
                  className="min-h-11 text-sm font-semibold text-button"
                  // sms:?&body= opens a new message on iPhone and Android, with nobody picked yet.
                  onClick={() => (location.href = `sms:?&body=${encodeURIComponent(text(p))}`)}
                >
                  Text link
                </button>
                <button
                  type="button"
                  className="min-h-11 min-w-11 px-1 text-sm text-button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(p.url);
                      setCopied(p.userId);
                      setTimeout(() => setCopied(null), 2000);
                    } catch {
                      setCopied(null);
                    }
                  }}
                >
                  {copied === p.userId ? "Copied ✓" : "Copy"}
                </button>
              </div>
            </div>
            <details>
              <summary className="min-h-11 cursor-pointer content-center text-sm text-soft">Replace {firstName(p.name)}&apos;s link</summary>
              <div className="pb-2">
                <ConfirmForm
                  action={replacePersonalLinkAction}
                  id={groupId}
                  hidden={{ userId: p.userId }}
                  label="Replace link"
                  consequence={`${p.name}'s old link stops working, and any phone that got in from the family link as ${p.name} is signed out. Text them the new one.`}
                />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
