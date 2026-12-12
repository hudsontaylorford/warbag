import { afterAll, beforeEach, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, grantApp, type Actor } from "@/lib/access";
import { InputError } from "@/lib/errors";
import { createTrip, createTripLink, getTrip, revokeTripLink, setTripOrganizers, tripSharing } from "@/lib/mosey/trips";
import { approveTripJoin, declineTripJoin, inviteToTrip, requestToJoinTrip, requestToJoinTripById, TRIP_JOIN_LIMIT, tripJoinRequests } from "@/lib/mosey/invites";
import { pool } from "@/lib/db";
import { addPerson } from "@/lib/mosey/ledger";
import { tryLinkJoiner } from "@/lib/mosey/people-link";

// Made-up people only.
let hudson: Actor, helper: Actor, outsider: Actor;
let tripId: string;
const maine = { name: "Maine", start: "2027-06-05", end: "2027-06-08" };
const userByEmail = async (email: string) => (await admin.query(`select id from "user" where email = $1`, [email])).rows[0]?.id as string | undefined;

describeDb("Mosey: getting people into a trip", () => {
  beforeEach(async () => {
    hudson = await makeUser({ isAdmin: true });
    helper = await makeUser();
    outsider = await makeUser();
    tripId = await createTrip(hudson, maine);
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("invite by email: on warbag and on the trip in one step, as member or co-organizer", async () => {
    const email = `${crypto.randomUUID()}@example.test`;
    await inviteToTrip(hudson, tripId, { name: "Cousin", email: email.toUpperCase(), role: "contribute", sendEmail: false });
    const cousin = await userByEmail(email);
    expect(cousin).toBeTruthy();
    const seen = await getTrip({ id: cousin!, isAdmin: false }, tripId);
    expect([seen.role, seen.organizer]).toEqual(["contribute", false]);

    const email2 = `${crypto.randomUUID()}@example.test`;
    await inviteToTrip(hudson, tripId, { name: "Co", email: email2, role: "manage", sendEmail: true });
    expect((await getTrip({ id: (await userByEmail(email2))!, isAdmin: false }, tripId)).organizer).toBe(true);
    // A member invite never downgrades a co-organizer.
    await inviteToTrip(hudson, tripId, { name: "Co", email: email2, role: "contribute", sendEmail: false });
    expect((await tripSharing(hudson, tripId)).organizers).toHaveLength(1);

    await expect(inviteToTrip(hudson, tripId, { name: "", email: "x@example.test", role: "contribute", sendEmail: false })).rejects.toBeInstanceOf(InputError);
    await expect(inviteToTrip(hudson, tripId, { name: "X", email: "not an email", role: "contribute", sendEmail: false })).rejects.toBeInstanceOf(InputError);
  });

  it("only the trip's owner invites, and only if they can add people to warbag", async () => {
    await setTripOrganizers(hudson, tripId, [helper.id]);
    const input = { name: "X", email: `${crypto.randomUUID()}@example.test`, role: "contribute", sendEmail: false };
    await expect(inviteToTrip(helper, tripId, input)).rejects.toBeInstanceOf(AccessDenied); // co-organizer
    await expect(inviteToTrip(outsider, tripId, input)).rejects.toBeInstanceOf(AccessDenied);
    // An owner who isn't an admin or people manager can't add new people to warbag.
    await grantApp(hudson, "mosey", { userId: outsider.id });
    const theirs = await createTrip(outsider, maine);
    await expect(inviteToTrip(outsider, theirs, input)).rejects.toBeInstanceOf(AccessDenied);
    expect(await userByEmail(input.email)).toBeUndefined();
  });

  it("ask to join from the trip link: nothing happens until the owner adds them", async () => {
    await createTripLink(hudson, tripId);
    const [link] = (await tripSharing(hudson, tripId)).links;
    const email = `${crypto.randomUUID()}@example.test`;
    await requestToJoinTrip(link.token, { name: "Aunt", email });
    await requestToJoinTrip(link.token, { name: "Aunt May", email }); // again: refreshes the name
    expect(await userByEmail(email)).toBeUndefined();
    const reqs = await tripJoinRequests(hudson, tripId);
    expect(reqs.map((r) => [r.name, r.email])).toEqual([["Aunt May", email]]);

    // Only the owner sees and answers requests.
    await setTripOrganizers(hudson, tripId, [helper.id]);
    await expect(tripJoinRequests(helper, tripId)).rejects.toBeInstanceOf(AccessDenied);
    await expect(approveTripJoin(helper, reqs[0].id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(approveTripJoin(outsider, reqs[0].id)).rejects.toBeInstanceOf(AccessDenied);

    await approveTripJoin(hudson, reqs[0].id);
    const aunt = await userByEmail(email);
    expect((await getTrip({ id: aunt!, isAdmin: false }, tripId)).role).toBe("contribute");
    expect(await tripJoinRequests(hudson, tripId)).toEqual([]);

    const other = `${crypto.randomUUID()}@example.test`;
    await requestToJoinTrip(link.token, { name: "Stranger", email: other });
    await declineTripJoin(hudson, (await tripJoinRequests(hudson, tripId))[0].id);
    expect(await tripJoinRequests(hudson, tripId)).toEqual([]);
    expect(await userByEmail(other)).toBeUndefined();
  });

  it("ask to join from the trip's own address: as yourself, and it reveals nothing", async () => {
    const emailOf = async (id: string) => (await admin.query(`select email from "user" where id = $1`, [id])).rows[0].email as string;
    // A made-up or malformed id answers the same as a real one, and saves nothing.
    await requestToJoinTripById(outsider, crypto.randomUUID(), { name: "Someone" });
    await requestToJoinTripById(outsider, "not-a-trip", { name: "Someone" });
    await expect(requestToJoinTripById(outsider, tripId, { name: "" })).rejects.toBeInstanceOf(InputError);
    expect(await tripJoinRequests(hudson, tripId)).toHaveLength(0);

    // A real trip: the request carries their own sign-in email, not a typed one.
    await requestToJoinTripById(outsider, tripId, { name: "Outsider" });
    await requestToJoinTripById(outsider, tripId, { name: "Outsider again" });
    const asks = await tripJoinRequests(hudson, tripId);
    expect(asks.map((r) => [r.name, r.email])).toEqual([["Outsider again", await emailOf(outsider.id)]]);

    // Someone already on it (or its owner) has nothing to ask.
    await setTripOrganizers(hudson, tripId, [helper.id]);
    await requestToJoinTripById(helper, tripId, { name: "Helper" });
    await requestToJoinTripById(hudson, tripId, { name: "Hudson" });
    expect(await tripJoinRequests(hudson, tripId)).toHaveLength(1);

    // Add works the same as for a trip-link request.
    await approveTripJoin(hudson, asks[0].id);
    expect((await getTrip(outsider, tripId)).role).toBe("contribute");
  });

  it("a turned-off or made-up link can't be used to ask, and asks are limited", async () => {
    await createTripLink(hudson, tripId);
    const [link] = (await tripSharing(hudson, tripId)).links;
    await expect(requestToJoinTrip("x".repeat(32), { name: "A", email: "a@example.test" })).rejects.toThrow(/isn't working/);
    for (let i = 0; i < TRIP_JOIN_LIMIT.perTripPerHour; i++) await requestToJoinTrip(link.token, { name: "A", email: `a${i}@example.test` });
    await expect(requestToJoinTrip(link.token, { name: "B", email: "b@example.test" })).rejects.toThrow(/Try again in an hour/);
    await revokeTripLink(hudson, tripId, link.id);
    await expect(requestToJoinTrip(link.token, { name: "C", email: "c@example.test" })).rejects.toThrow(/isn't working/);
  });

  it("joining links them to the trip's person with the same name, only when it's certain", async () => {
    const linkOf = async (trip: string, name: string) =>
      (await admin.query("select user_id from mosey_people where trip_id = $1 and name = $2", [trip, name])).rows.map((r) => r.user_id as string | null);
    const invite = async (name: string, trip = tripId) => {
      const email = `${crypto.randomUUID()}@example.test`;
      await inviteToTrip(hudson, trip, { name, email, role: "contribute", sendEmail: false });
      return (await userByEmail(email))!;
    };
    const other = await createTrip(hudson, maine);
    await addPerson(hudson, tripId, { name: "greg  FORD" }); // saved as "greg FORD";
    await addPerson(hudson, other, { name: "Greg Ford" });
    await addPerson(hudson, tripId, { name: "Ann" });
    await addPerson(hudson, tripId, { name: "ann" });
    await addPerson(hudson, tripId, { name: "Lily", kid: true });
    await addPerson(hudson, tripId, { name: "Zoe", kid: true });
    await addPerson(hudson, tripId, { name: "zoe" });

    // One match, ignoring case and spaces; never the same name on another trip.
    const greg = await invite("GregFord");
    expect(await linkOf(tripId, "greg FORD")).toEqual([greg]);
    expect(await linkOf(other, "Greg Ford")).toEqual([null]);
    // Already linked on this trip: inviting again (by another name) changes nothing.
    await addPerson(hudson, tripId, { name: "Gregory" });
    await inviteToTrip(hudson, tripId, { name: "Gregory", email: (await admin.query(`select email from "user" where id = $1`, [greg])).rows[0].email, role: "contribute", sendEmail: false });
    expect(await linkOf(tripId, "Gregory")).toEqual([null]);
    // No match, or two: left for an organizer.
    await invite("Bethany");
    await invite("Ann");
    expect([...(await linkOf(tripId, "Ann")), ...(await linkOf(tripId, "ann"))]).toEqual([null, null]);
    // Kids are never linked; an adult with the same name is.
    await invite("Lily");
    expect(await linkOf(tripId, "Lily")).toEqual([null]);
    const zoe = await invite("Zoe");
    expect([...(await linkOf(tripId, "Zoe")), ...(await linkOf(tripId, "zoe"))]).toEqual([null, zoe]);
    expect((await admin.query("select count(*)::int as n from mosey_people where user_id is not null and trip_id = any($1::uuid[])", [[tripId, other]])).rows[0].n).toBe(2);
    // The money log says who linked whom.
    const logged = await admin.query("select actor_id from mosey_money_log where trip_id = $1 and action = 'person.update'", [tripId]);
    expect(logged.rows.map((r) => r.actor_id)).toEqual([hudson.id, hudson.id]);
  });

  it("Ask to join and adding a co-organizer link the same way", async () => {
    await addPerson(hudson, tripId, { name: "Aunt May" });
    await addPerson(hudson, tripId, { name: "Helper Person" });
    await createTripLink(hudson, tripId);
    const [link] = (await tripSharing(hudson, tripId)).links;
    const email = `${crypto.randomUUID()}@example.test`;
    await requestToJoinTrip(link.token, { name: "aunt may", email });
    const [req] = await tripJoinRequests(hudson, tripId);
    await approveTripJoin(hudson, req.id);
    const aunt = await userByEmail(email);
    const linked = async (name: string) => (await admin.query("select user_id from mosey_people where trip_id = $1 and name = $2", [tripId, name])).rows[0].user_id;
    expect(await linked("Aunt May")).toBe(aunt);

    await admin.query(`update "user" set name = 'Helper Person' where id = $1`, [helper.id]);
    await setTripOrganizers(hudson, tripId, [helper.id]);
    expect(await linked("Helper Person")).toBe(helper.id);
  });

  it("linking is best effort: a failure never fails the join", async () => {
    // A broken trip id makes the database refuse; the join goes on unlinked.
    expect(await tryLinkJoiner(hudson, "not-a-trip", helper.id, ["Anyone"])).toBeNull();
  });
});
