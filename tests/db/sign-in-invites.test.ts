import { afterAll, beforeEach, expect, it } from "vitest";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, type Actor } from "@/lib/access";
import { getPerson, INVITE_EMAIL_LIMIT, invitePerson, listPeople, sendSignInInvite, setPeopleManager } from "@/lib/people";
import { InputError } from "@/lib/errors";
import { createGyfteGroup } from "@/lib/gyfte/groups";
import { pool } from "@/lib/db";

// Emails go to a throwaway outbox file: no email key in tests, so nothing is sent.
const dir = mkdtempSync(path.join(tmpdir(), "warbag-invites-"));
const outbox = path.join(dir, "outbox.jsonl");
process.env.EMAIL_OUTBOX_FILE = outbox;
delete process.env.RESEND_API_KEY;
const sentTo = (to: string) =>
  existsSync(outbox)
    ? readFileSync(outbox, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { to: string; subject: string }).filter((m) => m.to === to)
    : [];

let hudson: Actor, molly: Actor;
const fresh = () => `p-${crypto.randomUUID().slice(0, 8)}@example.test`;

describeDb("sign-in invites for people already on warbag", () => {
  beforeEach(async () => {
    process.env.EMAIL_OUTBOX_FILE = outbox;
    hudson = await makeUser({ isAdmin: true });
    molly = await makeUser();
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("Invite with an existing address and the box ticked emails them and records it", async () => {
    const email = fresh();
    const first = await invitePerson(hudson, { email, sendEmail: false });
    expect(first).toMatchObject({ created: true, emailed: false, why: "the email box was unticked." });
    expect(sentTo(email)).toHaveLength(0);
    expect((await getPerson(hudson, first.id))!.invitedAt).toBeNull();

    const again = await invitePerson(hudson, { email, sendEmail: true });
    expect(again).toMatchObject({ id: first.id, created: false, emailed: true });
    expect(sentTo(email).map((m) => m.subject)).toEqual([expect.stringContaining("invited you to warbag")]);
    const p = (await getPerson(hudson, first.id))!;
    expect(p.invitedAt).toBeInstanceOf(Date);
    expect(p.signedInAt).toBeNull();
    const row = (await listPeople(hudson)).find((r) => r.id === first.id)!;
    expect(row.invitedAt).toBeInstanceOf(Date);
  });

  it("Send sign-in invite: admins and people managers, at most 3 an hour per person", async () => {
    const email = fresh();
    const { id } = await invitePerson(hudson, { email, sendEmail: false });
    await expect(sendSignInInvite(molly, id)).rejects.toBeInstanceOf(AccessDenied);

    await setPeopleManager(hudson, molly.id, true);
    const pm: Actor = { id: molly.id, isAdmin: false, peopleManager: true };
    for (let i = 0; i < INVITE_EMAIL_LIMIT.perPersonPerHour; i++) {
      expect(await sendSignInInvite(i === 0 ? pm : hudson, id)).toMatchObject({ sent: true, email });
    }
    expect(await sendSignInInvite(hudson, id)).toEqual({ sent: false, email, why: "they've had 3 invites in the last hour. Try again later." });
    expect(sentTo(email)).toHaveLength(3);

    // An hour later they can be sent another.
    await admin.query(`update audit_events set created_at = created_at - interval '61 minutes' where target = $1`, [`user/${id}`]);
    expect(await sendSignInInvite(hudson, id)).toMatchObject({ sent: true });
  });

  it("two taps at once send one email each only within the limit", async () => {
    const { id } = await invitePerson(hudson, { email: fresh(), sendEmail: false });
    const results = await Promise.all(Array.from({ length: 6 }, () => sendSignInInvite(hudson, id)));
    expect(results.filter((r) => r.sent)).toHaveLength(INVITE_EMAIL_LIMIT.perPersonPerHour);
  });

  it("a failed email isn't counted or shown as invited", async () => {
    const { id } = await invitePerson(hudson, { email: fresh(), sendEmail: false });
    process.env.EMAIL_OUTBOX_FILE = dir; // a folder: writing the email fails
    expect(await sendSignInInvite(hudson, id)).toMatchObject({ sent: false, why: "the email didn't go through. Try again." });
    expect((await getPerson(hudson, id))!.invitedAt).toBeNull();
  });

  it("never to trip guests, sample people or made-up addresses", async () => {
    const guest = await makeUser();
    await admin.query(`update "user" set "isGuest" = true where id = $1`, [guest.id]);
    await expect(sendSignInInvite(hudson, guest.id)).rejects.toBeInstanceOf(InputError);
    const sample = await makeUser();
    const family = await createGyfteGroup(hudson, "Sample family");
    await admin.query(`insert into sample_people (user_id, gyfte_group_id) values ($1, $2)`, [sample.id, family]);
    await expect(sendSignInInvite(hudson, sample.id)).rejects.toBeInstanceOf(InputError);
    expect((await getPerson(hudson, sample.id))!.noInvites).toBe(true);
    const madeUp = await invitePerson(hudson, { email: `x-${crypto.randomUUID().slice(0, 6)}@nowhere.invalid`, sendEmail: true });
    expect(madeUp).toMatchObject({ emailed: false, why: "that's a made-up address." });
  });

  it("someone who has signed in shows as signed in", async () => {
    const { id } = await invitePerson(hudson, { email: fresh(), sendEmail: true });
    await admin.query(`update "user" set "signedInAt" = now() where id = $1`, [id]);
    expect((await getPerson(hudson, id))!.signedInAt).toBeInstanceOf(Date);
  });
});
