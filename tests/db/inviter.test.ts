import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import type { Actor } from "@/lib/access";
import { invitePerson, inviterName, setPeopleManager } from "@/lib/people";
import { connectPending } from "@/lib/gyfte/connect";
import { createGyfteGroup } from "@/lib/gyfte/groups";
import { pool } from "@/lib/db";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Emails go to a throwaway outbox file: no email key in tests, so nothing is sent.
const outbox = path.join(mkdtempSync(path.join(tmpdir(), "warbag-outbox-")), "outbox.jsonl");
process.env.EMAIL_OUTBOX_FILE = outbox;
delete process.env.RESEND_API_KEY;
const sentTo = (to: string) =>
  existsSync(outbox)
    ? readFileSync(outbox, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { to: string; subject: string; text: string; html?: string }).filter((m) => m.to === to)
    : [];

// Whose name an invite shows (Hudson, 2026-12-04): admins their own, a people
// manager the admin who made them one, else the first admin.
let hudson: Actor, molly: Actor, instinct: Actor;

const name = (a: Actor, n: string) => admin.query(`update "user" set name = $2 where id = $1`, [a.id, n]);

describeDb("who an invite is from", () => {
  beforeEach(async () => {
    await admin.query(`update "user" set "isAdmin" = false`);
    hudson = await makeUser({ isAdmin: true });
    molly = await makeUser({ isAdmin: true });
    instinct = await makeUser();
    await name(hudson, "Hudson");
    await name(molly, "Molly");
    await name(instinct, "Instinct");
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("an admin's invites show their own name", async () => {
    expect(await inviterName(hudson.id)).toBe("Hudson");
    expect(await inviterName(molly.id)).toBe("Molly");
  });

  it("Instinct's invites show Hudson, who made it a people manager", async () => {
    await setPeopleManager(hudson, instinct.id, true);
    expect(await inviterName(instinct.id)).toBe("Hudson");
  });

  it("follows whichever admin made them a people manager most recently", async () => {
    await setPeopleManager(hudson, instinct.id, true);
    await setPeopleManager(molly, instinct.id, false);
    await setPeopleManager(molly, instinct.id, true);
    expect(await inviterName(instinct.id)).toBe("Molly");
  });

  it("falls back to the first admin when there's no record (or that admin isn't one anymore)", async () => {
    await admin.query(`update "user" set "isPeopleManager" = true where id = $1`, [instinct.id]);
    await admin.query(`update "user" set "createdAt" = now() - interval '1 day' where id = $1`, [hudson.id]);
    expect(await inviterName(instinct.id)).toBe("Hudson");
    await setPeopleManager(molly, instinct.id, true);
    await admin.query(`update "user" set "isAdmin" = false where id = $1`, [molly.id]);
    expect(await inviterName(instinct.id)).toBe("Hudson");
  });

  it("an invite Instinct sends says Hudson, in the subject and the HTML", async () => {
    await setPeopleManager(hudson, instinct.id, true);
    const to = `new-${crypto.randomUUID().slice(0, 8)}@example.test`;
    await invitePerson({ id: instinct.id, isAdmin: false, peopleManager: true }, { email: to, sendEmail: true });
    const [mail] = sentTo(to);
    expect(mail.subject).toBe("Hudson invited you to warbag");
    expect(mail.text).toContain("Hudson invited you to warbag.");
    expect(mail.html).toContain("Hudson invited you to warbag");
    expect(mail.html).not.toContain("Instinct");
  });

  it("a family invite names the family", async () => {
    const groupId = await createGyfteGroup(hudson, "Ford Family");
    // A name no other test uses, so no existing account claims it.
    const kin = `Kin ${crypto.randomUUID().slice(0, 8)}`;
    await admin.query(
      `insert into gyfte_lists (owner_id, recipient_name, occasion, occasion_date, group_id) values ($1, $2, 'christmas', '2025-12-25', $3)`,
      [hudson.id, kin, groupId],
    );
    const to = `kin-${crypto.randomUUID().slice(0, 8)}@example.test`;
    await connectPending(hudson, groupId, kin, { kind: "email", email: to, sendEmail: true });
    expect(sentTo(to).map((m) => m.subject)).toEqual(["Hudson invited you to the Ford Family on warbag"]);
  });

  it("someone who's neither shows their own name; an empty name shows the email", async () => {
    const sam = await makeUser();
    expect(await inviterName(sam.id)).toBe(`${sam.id}@example.test`);
    await name(sam, "Sam");
    expect(await inviterName(sam.id)).toBe("Sam");
  });
});
