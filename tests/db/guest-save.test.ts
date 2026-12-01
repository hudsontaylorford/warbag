import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, grantApp, type Actor } from "@/lib/access";
import { InputError } from "@/lib/errors";
import { createTrip, createTripLink, getTrip, setTripMembers, tripSharing } from "@/lib/mosey/trips";
import { addExpense, addPerson } from "@/lib/mosey/ledger";
import { joinableNames, joinByLink, myGuestLink, openGuestLink, setLinkOptions } from "@/lib/mosey/link-join";
import { pool } from "@/lib/db";

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock("@/lib/email", () => ({
  sendEmail: async (m: { to: string; subject: string; text: string }) => {
    sent.push(m);
  },
}));
const { finishGuestSave, startGuestSave, takeMergedSignIn, linkWasSaved, GUEST_SAVE_LIMIT } = await import("@/lib/guest-save");

let owner: Actor;
let tripId: string;
let token: string;
let ann: string, ben: string;

const maine = { name: "Maine", place: "Bar Harbor", start: "2027-06-05", end: "2027-06-08" };
const guest = (id: string): Actor => ({ id, isAdmin: false, guest: true });
const lastCode = () => sent.at(-1)!.text.match(/\b(\d{6})\b/)![1];
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

async function joinAs(name: string) {
  const people = await joinableNames(token);
  const p = people.find((n) => n.name === name);
  const r = await joinByLink(null, token, p ? { personId: p.id } : { name });
  return guest(r.newGuestId!);
}

async function freshEmail() {
  return `new-${Math.random().toString(36).slice(2)}@example.test`;
}

describeDb("Saving a trip guest by email", () => {
  beforeEach(async () => {
    sent.length = 0;
    owner = await makeUser({ isAdmin: true });
    await grantApp(owner, "mosey", { userId: owner.id });
    tripId = await createTrip(owner, maine);
    await createTripLink(owner, tripId);
    token = (await tripSharing(owner, tripId)).links[0].token;
    ann = await addPerson(owner, tripId, { name: "Ann", household: "Ann & Ben" });
    ben = await addPerson(owner, tripId, { name: "Ben", household: "Ann & Ben" });
    await setLinkOptions(owner, tripId, { join: true, money: true });
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("only guests can, and nothing changes until the code is right", async () => {
    const someone = await makeUser();
    await expect(startGuestSave(someone, "x@example.test")).rejects.toBeInstanceOf(AccessDenied);
    await expect(startGuestSave(null, "x@example.test")).rejects.toBeInstanceOf(AccessDenied);

    const g = await joinAs("Ann");
    await expect(finishGuestSave(g, "123456")).rejects.toThrow("Ask for a code first.");
    await expect(startGuestSave(g, "someone@guest.invalid")).rejects.toBeInstanceOf(InputError);
    const email = await freshEmail();
    await startGuestSave(g, email.toUpperCase());
    expect(sent.at(-1)!.to).toBe(email);
    // The code is stored hashed, never as sent.
    const stored = await admin.query("select code_hash from guest_saves where guest_id = $1", [g.id]);
    expect(stored.rows[0].code_hash).not.toContain(lastCode());

    await expect(finishGuestSave(g, wrong(lastCode()))).rejects.toThrow("isn't right");
    await expect(finishGuestSave(g, "12")).rejects.toBeInstanceOf(InputError);
    const row = await admin.query(`select email, "isGuest" from "user" where id = $1`, [g.id]);
    expect(row.rows[0].isGuest).toBe(true);
    expect(row.rows[0].email).toMatch(/\.invalid$/);
  });

  it("no account with that email: the guest becomes a real account and keeps everything", async () => {
    const g = await joinAs("Ann");
    const link = (await myGuestLink(g, tripId))!;
    const email = await freshEmail();
    await startGuestSave(g, email);
    const r = await finishGuestSave(g, lastCode());
    expect(r).toMatchObject({ merged: false, email, conflicts: 0 });

    const row = await admin.query(`select email, "isGuest", "emailVerified" from "user" where id = $1`, [g.id]);
    expect(row.rows[0]).toEqual({ email, isGuest: false, emailVerified: true });
    const me = { id: g.id, isAdmin: false };
    expect((await getTrip(me, tripId)).people!.find((p) => p.me)!.id).toBe(ann);
    // Their own link stops and says it was saved.
    expect(await openGuestLink(link)).toBeNull();
    expect(await linkWasSaved(link)).toBe(true);
    // Not a merge: no one-time sign-in to take.
    expect(await takeMergedSignIn(r.saveId)).toBeNull();
    // The code works once.
    await expect(finishGuestSave(me, lastCode())).rejects.toBeInstanceOf(AccessDenied);
    await expect(finishGuestSave(g, lastCode())).rejects.toBeInstanceOf(InputError);
  });

  it("an account has that email: merges into it, moves access and history, and ends the guest", async () => {
    const account = await makeUser();
    const accountEmail = (await admin.query(`select email from "user" where id = $1`, [account.id])).rows[0].email;
    const g = await joinAs("Ann");
    const link = (await myGuestLink(g, tripId))!;
    const expenseId = await addExpense(g, tripId, { description: "Groceries", amount: "90", spentOn: "2027-06-05", paidBy: ann, participants: [ann, ben] });
    await admin.query(`insert into "session" (id, token, "userId", "expiresAt", "createdAt", "updatedAt") values ($1, $1, $2, now() + interval '1 day', now(), now())`, [
      `s-${g.id}`,
      g.id,
    ]);

    await startGuestSave(g, accountEmail);
    const r = await finishGuestSave(g, lastCode());
    expect(r).toMatchObject({ merged: true, conflicts: 0 });

    expect((await admin.query(`select 1 from "user" where id = $1`, [g.id])).rowCount).toBe(0);
    expect((await admin.query(`select 1 from "session" where "userId" = $1`, [g.id])).rowCount).toBe(0);
    const trip = await getTrip(account, tripId);
    expect(trip.people!.find((p) => p.me)!.id).toBe(ann);
    const grant = await admin.query("select role from item_grants where item_id = $1 and user_id = $2", [tripId, account.id]);
    expect(grant.rows[0].role).toBe("contribute");
    const expense = await admin.query("select created_by from mosey_expenses where id = $1", [expenseId]);
    expect(expense.rows[0].created_by).toBe(account.id);
    const log = await admin.query("select detail from audit_events where action = 'account.guest.merge' and actor_id = $1", [account.id]);
    expect(log.rows[0].detail).toMatchObject({ guestId: g.id, conflicts: 0 });

    expect(await openGuestLink(link)).toBeNull();
    expect(await linkWasSaved(link)).toBe(true);
    // This device signs in as the account once, and only once.
    expect(await takeMergedSignIn(r.saveId)).toBe(account.id);
    expect(await takeMergedSignIn(r.saveId)).toBeNull();
    expect(await takeMergedSignIn("not-an-id")).toBeNull();
  });

  it("the higher access wins, and an account already on the trip keeps its own name", async () => {
    const account = await makeUser();
    const accountEmail = (await admin.query(`select email from "user" where id = $1`, [account.id])).rows[0].email;
    await setTripMembers(owner, tripId, { groupIds: [], userIds: [account.id] });
    const g = await joinAs("Ann");
    // The account picks Ben for itself.
    await admin.query("update mosey_people set user_id = $2 where id = $1", [ben, account.id]);
    await admin.query("update item_grants set role = 'view' where item_id = $1 and user_id = $2", [tripId, account.id]);

    await startGuestSave(g, accountEmail);
    const r = await finishGuestSave(g, lastCode());
    expect(r.conflicts).toBe(1);
    const people = await admin.query("select id, user_id from mosey_people where trip_id = $1 order by position", [tripId]);
    expect(people.rows.find((p) => p.id === ben).user_id).toBe(account.id);
    expect(people.rows.find((p) => p.id === ann).user_id).toBeNull();
    const grant = await admin.query("select role from item_grants where item_id = $1 and user_id = $2", [tripId, account.id]);
    expect(grant.rows[0].role).toBe("contribute");
  });

  it("refuses and changes nothing when the guest has something that can't move", async () => {
    const account = await makeUser();
    const accountEmail = (await admin.query(`select email from "user" where id = $1`, [account.id])).rows[0].email;
    const g = await joinAs("Ann");
    await admin.query(`insert into jot_notes (owner_id, body) values ($1, 'x')`, [g.id]);
    await startGuestSave(g, accountEmail);
    await expect(finishGuestSave(g, lastCode())).rejects.toThrow("can't be moved");
    expect((await admin.query(`select "isGuest" from "user" where id = $1`, [g.id])).rows[0].isGuest).toBe(true);
    expect((await admin.query("select verified_at from guest_saves where guest_id = $1", [g.id])).rows[0].verified_at).toBeNull();
  });

  it("limits codes, tries and time", async () => {
    const g = await joinAs("Ann");
    const email = await freshEmail();
    for (let i = 0; i < GUEST_SAVE_LIMIT.codesPerHour; i++) await startGuestSave(g, email);
    await expect(startGuestSave(g, await freshEmail())).rejects.toThrow("Try again in an hour");

    const h = await joinAs("Cal");
    await expect(startGuestSave(h, email)).rejects.toThrow("Try again in an hour");

    const k = await joinAs("Dee");
    await startGuestSave(k, await freshEmail());
    const code = lastCode();
    for (let i = 0; i < GUEST_SAVE_LIMIT.attempts; i++) await expect(finishGuestSave(k, wrong(code))).rejects.toThrow("isn't right");
    await expect(finishGuestSave(k, code)).rejects.toThrow("Too many tries");

    const m = await joinAs("Eve");
    await startGuestSave(m, await freshEmail());
    await admin.query("update guest_saves set expires_at = now() - interval '1 minute' where guest_id = $1", [m.id]);
    await expect(finishGuestSave(m, lastCode())).rejects.toThrow("expired");
  });
});
