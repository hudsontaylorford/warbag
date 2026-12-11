import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { personalLinkEmail, signInCodeEmail, signInLinkEmail, withSenderName, type Email } from "@/lib/email";
import { renderEmail, WARBAG } from "@/lib/email-layout";
import { inviteEmail } from "@/lib/people";
import { tripInviteEmail } from "@/lib/mosey/invites";
import { saveCodeEmail } from "@/lib/guest-save";
import { lateBy, reminderEmail } from "@/lib/jot/reminders";

const SITE = "https://warbag.example";
let saved: string | undefined;
beforeEach(() => {
  saved = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = SITE;
});
afterEach(() => {
  if (saved === undefined) delete process.env.BETTER_AUTH_URL;
  else process.env.BETTER_AUTH_URL = saved;
});

/** Every email: a subject, both parts, no em dash anywhere, one layout. */
function wellFormed(e: Email) {
  expect(e.subject.length).toBeGreaterThan(0);
  expect(e.text.length).toBeGreaterThan(0);
  expect(e.html).toBeDefined();
  const html = e.html!;
  for (const part of [e.subject, e.text, html]) expect(part).not.toContain("—");
  expect(html).toMatch(/^<!doctype html>/);
  expect(html).toContain("max-width:600px");
  expect(html).toContain("#f6f0e4"); // warm paper
  expect(html).not.toMatch(/<img\b/); // nothing to block
  return html;
}

/** The letter in the header and, for an app, its name next to it. */
function markOf(html: string) {
  return html.match(/aria-hidden="true" data-mark="([^"]+)"[^>]*>([A-Z])</)?.slice(1);
}

describe("sign-in code email", () => {
  it("shows the code big, says how long it works, and keeps the subject", () => {
    const e = signInCodeEmail("482913");
    const html = wellFormed(e);
    expect(e.subject).toBe("482913 is your sign-in code");
    expect(e.text).toContain("482913");
    expect(e.text).toContain("It works for 10 minutes.");
    expect(e.text).toContain("If you didn't ask for it, you can ignore this email.");
    // The code is one run of text, so it selects as one string.
    expect(html).toMatch(/>482913<\/td>/);
    expect(html).toContain("letter-spacing:0.18em");
    expect(html).toContain("It works for 10 minutes.");
    expect(html).toContain("If you didn&#39;t ask for it, you can ignore this email.");
    expect(markOf(html)).toEqual(["warbag", "W"]);
  });
});

describe("invite email", () => {
  it("invites to warbag with a Sign in button and the code line", () => {
    const e = inviteEmail("Hudson", "sam@example.test");
    const html = wellFormed(e);
    expect(e.subject).toBe("Hudson invited you to warbag");
    expect(e.text).toContain(`${SITE}/sign-in`);
    expect(e.text).toContain("sam@example.test");
    expect(e.text).toContain("We'll email you a 6-digit code. No password needed.");
    expect(html).toContain(`href="${SITE}/sign-in"`);
    expect(html).toMatch(/>Sign in<\/a>/);
    expect(html).toContain("We&#39;ll email you a 6-digit code. No password needed.");
    expect(markOf(html)).toEqual(["warbag", "W"]);
  });

  it("names the family it adds them to, lowercase warbag", () => {
    expect(inviteEmail("Hudson", "a@example.test", "Ford Family").subject).toBe("Hudson invited you to the Ford Family on warbag");
    expect(inviteEmail("Hudson", "a@example.test", "The Fords").subject).toBe("Hudson invited you to The Fords on warbag");
  });

  it("escapes names in the HTML", () => {
    const html = inviteEmail("<b>Eve</b>", "a@example.test", "Ford & Co").html!;
    expect(html).not.toContain("<b>Eve</b>");
    expect(html).toContain("&lt;b&gt;Eve&lt;/b&gt;");
    expect(html).toContain("Ford &amp; Co");
  });
});

describe("Gyfte emails carry Gyfte's letter", () => {
  it("personal link: Open my gift lists, the link in both parts", () => {
    const url = `${SITE}/j/me/tok123`;
    const e = personalLinkEmail(url, "Ford Family");
    const html = wellFormed(e);
    expect(e.subject).toBe("You're in: Ford Family gift lists");
    expect(e.text.match(/https?:\/\/\S+/)?.[0]).toBe(url);
    expect(html).toContain(`href="${url}"`);
    expect(html).toMatch(/>Open my gift lists<\/a>/);
    expect(markOf(html)).toEqual(["Gyfte", "G"]);
    expect(html).toContain("#b4461a"); // ember letter
    expect(html).not.toContain("#8c2f39"); // berry is for gift actions, not email buttons
  });

  it("This is me with a family is Gyfte's; without one it's warbag's", () => {
    const url = `${SITE}/in/AbCdEfGhIjKlMnOpQrStUv`;
    const e = signInLinkEmail(url, "Ford Family", "molly@example.test");
    const html = wellFormed(e);
    expect(e.subject).toBe("Your Ford Family gift lists on warbag");
    expect(e.text.match(/https?:\/\/\S+/)?.[0]).toBe(url);
    expect(html).toContain(`href="${url}"`);
    expect(html).toMatch(/>Open my gift lists<\/a>/);
    expect(html).toContain("Open the Ford Family gift lists");
    expect(markOf(html)).toEqual(["Gyfte", "G"]);
    expect(markOf(signInLinkEmail(url, "", "a@example.test").html!)).toEqual(["warbag", "W"]);
  });

  it("never says sign-in link or carries a token address, and offers signing in with a code", () => {
    for (const group of ["Ford Family", ""]) {
      const e = signInLinkEmail(`${SITE}/in/AbCdEfGhIjKlMnOpQrStUv`, group, "molly@example.test");
      for (const part of [e.subject, e.text, e.html!]) {
        expect(part.toLowerCase()).not.toContain("sign-in link");
        expect(part).not.toContain("/api/auth/");
        expect(part).not.toContain("token=");
      }
      expect(e.text).toContain(`Or go to ${SITE}/sign-in and sign in with molly@example.test. We'll email you a 6-digit code.`);
      expect(e.html).toContain(`href="${SITE}/sign-in"`);
      expect(e.text).toContain("It works once, for the next hour");
      expect(e.text).toContain("If you didn't ask for it, you can ignore this email.");
    }
    expect(signInLinkEmail("x", "", "a@example.test").subject).toBe("Your warbag sign-in");
  });
});

describe("Mosey emails carry Mosey's letter", () => {
  it("trip invite: subject, dates, Sign in into the trip", () => {
    const e = tripInviteEmail("Hudson", { id: "t1", name: "Lake weekend", start: "2027-07-01", end: "2027-07-03" }, "sam@example.test");
    const html = wellFormed(e);
    expect(e.subject).toBe("Hudson added you to Lake weekend");
    const link = `${SITE}/sign-in?next=%2Fmosey%2Ft1`;
    expect(e.text).toContain(link);
    expect(html).toContain(`href="${link}"`);
    expect(html).toContain("Jul 1, 2027 to Jul 3, 2027");
    expect(markOf(html)).toEqual(["Mosey", "M"]);
  });

  it("guest save code", () => {
    const e = saveCodeEmail("123456");
    const html = wellFormed(e);
    expect(e.subject).toBe("123456 is your code to save your trip");
    expect(e.text).toContain("123456");
    expect(html).toMatch(/>123456<\/td>/);
    expect(markOf(html)).toEqual(["Mosey", "M"]);
  });
});

describe("Jot reminder", () => {
  it("shows the note, escaped, with Open in Jot", () => {
    const url = `${SITE}/jot/n1`;
    const e = reminderEmail("Call the <plumber>\nabout the sink", url);
    const html = wellFormed(e);
    expect(e.subject).toBe("Reminder: Call the <plumber>");
    expect(e.text).toContain(url);
    expect(html).toContain("Call the &lt;plumber&gt;<br>about the sink");
    expect(html).toContain(`href="${url}"`);
    expect(markOf(html)).toEqual(["Jot", "J"]);
  });

  it("says when it's late, and by how much", () => {
    const url = `${SITE}/jot/n1`;
    expect(reminderEmail("On time", url, 20 * 60_000).subject).toBe("Reminder: On time");
    const e = reminderEmail("Book the dentist", url, 5 * 3_600_000);
    expect(e.subject).toBe("Late reminder: Book the dentist");
    expect(e.text.startsWith("This reminder is late: it was due 5 hours ago.")).toBe(true);
    expect(wellFormed(e)).toContain("This reminder is late: it was due 5 hours ago.");
    expect(lateBy(70 * 60_000)).toBe("about an hour");
    expect(lateBy(30 * 3_600_000)).toBe("30 hours");
    expect(lateBy(3 * 86_400_000)).toBe("3 days");
  });
});

describe("layout", () => {
  it("has a dark-mode palette and a bulletproof 48px button", () => {
    const html = renderEmail({ mark: WARBAG, preview: "p", heading: "h", blocks: [{ kind: "button", label: "Go", url: "https://x.example" }] });
    expect(html).toContain("prefers-color-scheme: dark");
    expect(html).toMatch(/bgcolor="#14293a" height="48"/);
    expect(html).toContain("line-height:48px");
  });
});

/** The hidden preview line, without its spacer. */
function previewOf(html: string): { text: string; spacer: boolean } {
  const div = html.match(/<div style="display:none;[^"]*">([\s\S]*?)<\/div>/)![1];
  const at = div.indexOf("&#8199;");
  return { text: at < 0 ? div : div.slice(0, at), spacer: at >= 0 && (div.match(/&#8199;&#65279;&#847;/g)?.length ?? 0) >= 50 };
}

describe("sender names and inbox previews", () => {
  const trip = { id: "t1", name: "Lake weekend", start: "2027-07-01", end: "2027-07-03" };
  const all: [string, Email, string][] = [
    ["sign-in code", signInCodeEmail("008515"), "warbag"],
    ["invite", inviteEmail("Hudson", "sam@example.test"), "warbag"],
    ["family invite", inviteEmail("Hudson", "sam@example.test", "Ford Family"), "warbag"],
    ["personal link", personalLinkEmail(`${SITE}/j/me/x`, "Ford Family"), "Gyfte from Hudson"],
    ["This is me", signInLinkEmail(`${SITE}/in/x`, "Ford Family", "sam@example.test"), "Gyfte from Hudson"],
    ["sign-in link without a family", signInLinkEmail(`${SITE}/in/x`, "", "sam@example.test"), "warbag"],
    ["trip invite", tripInviteEmail("Hudson", trip, "sam@example.test"), "Mosey from Hudson"],
    ["save your trip", saveCodeEmail("615204"), "Mosey from Hudson"],
    ["Jot reminder", reminderEmail("Book the dentist", `${SITE}/jot/n1`), "Jot"],
  ];

  it.each(all)("%s: the app's sender name", (_, e, name) => {
    expect(e.fromName).toBe(name);
  });

  it.each(all)("%s: the preview never repeats the subject or a code, and is padded", (_, e) => {
    const { text, spacer } = previewOf(e.html!);
    expect(text.length).toBeGreaterThan(0);
    expect(spacer).toBe(true);
    expect(text).not.toContain(e.subject);
    for (const code of e.subject.match(/\d{6}/g) ?? []) expect(text).not.toContain(code);
    // The letter on top is hidden from screen readers and previews.
    expect(e.html).toMatch(/aria-hidden="true" data-mark=/);
  });

  it("the code email's preview is just how long it works", () => {
    expect(previewOf(signInCodeEmail("008515").html!).text).toBe("It works for 10 minutes.");
  });

  it("keeps EMAIL_FROM's address and swaps only the name", () => {
    expect(withSenderName("Hudson <hudson@warbag.rodeo>", "Gyfte from Hudson")).toBe("Gyfte from Hudson <hudson@warbag.rodeo>");
    expect(withSenderName('"Hudson Ford" <hudson@warbag.rodeo>', "warbag")).toBe("warbag <hudson@warbag.rodeo>");
    expect(withSenderName("hudson@warbag.rodeo", "Jot")).toBe("Jot <hudson@warbag.rodeo>");
    expect(withSenderName("  hudson@warbag.rodeo  ", "Jot")).toBe("Jot <hudson@warbag.rodeo>");
    // A name that needs quoting gets it.
    expect(withSenderName("hudson@warbag.rodeo", 'Ford, "H"')).toBe('"Ford, \\"H\\"" <hudson@warbag.rodeo>');
    // No address to keep: left as it is.
    expect(withSenderName("warbag", "Jot")).toBe("warbag");
  });
});
