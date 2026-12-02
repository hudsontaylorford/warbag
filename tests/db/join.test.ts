import { afterAll, beforeEach, expect, it, vi } from "vitest";

// Before anything imports auth: sign-in links are built from this address.
vi.hoisted(() => {
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
});
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { admin, describeDb, makeUser } from "../support/db";
import { AccessDenied, type Actor } from "@/lib/access";
import { InputError } from "@/lib/errors";
import { addListToGroup, createGyfteGroup, createSampleFamily, groupPage, setFamilyLink } from "@/lib/gyfte/groups";
import { approveJoinRequest, declineJoinRequest, JOIN_LIMIT, joinRequests, requestToJoin } from "@/lib/gyfte/join";
import { pool } from "@/lib/db";
import { addKid, myKids } from "@/lib/gyfte/kids";
import { addPlaceholderParent } from "@/lib/gyfte/placeholders";
import { createList } from "@/lib/gyfte/data";

const outbox = path.join(mkdtempSync(path.join(tmpdir(), "warbag-")), "outbox.jsonl");
process.env.EMAIL_OUTBOX_FILE = outbox;
const sent = (to: string): { subject: string; text: string }[] =>
  existsSync(outbox) ? readFileSync(outbox, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((m) => m.to === to) : [];
const headers = () => new Headers({ host: "localhost:3000", origin: "http://localhost:3000" });

let hudson: Actor, otherAdmin: Actor, member: Actor;
let groupId: string, accessGroupId: string, token: string;

const members = async () =>
  (await admin.query<{ email: string }>(
    `select u.email from group_members m join "user" u on u.id = m.user_id where m.group_id = $1 order by u.email`,
    [accessGroupId],
  )).rows.map((r) => r.email);

describeDb("asking to join from a family link", () => {
  beforeEach(async () => {
    hudson = await makeUser({ isAdmin: true });
    otherAdmin = await makeUser({ isAdmin: true });
    member = await makeUser();
    groupId = await createGyfteGroup(hudson, "Ford Family");
    accessGroupId = (await groupPage(hudson, groupId)).accessGroupId;
    token = (await setFamilyLink(hudson, groupId, true))!;
  });

  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  it("takes a name and email, and only with a working link", async () => {
    await expect(requestToJoin("A".repeat(32), { name: "Avery", email: "avery@example.test" })).rejects.toBeInstanceOf(InputError);
    await expect(requestToJoin(token, { name: " ", email: "avery@example.test" })).rejects.toBeInstanceOf(InputError);
    await expect(requestToJoin(token, { name: "Avery", email: "not-an-email" })).rejects.toBeInstanceOf(InputError);

    await requestToJoin(token, { name: "  Avery   Ford ", email: " Avery@Example.test " });
    expect((await joinRequests(hudson, groupId)).map((r) => [r.name, r.email])).toEqual([["Avery Ford", "avery@example.test"]]);

    // Turned off, the link takes no more requests.
    await setFamilyLink(hudson, groupId, false);
    await expect(requestToJoin(token, { name: "Sam", email: "sam@example.test" })).rejects.toBeInstanceOf(InputError);
  });

  it("gives the same reply for existing accounts and repeats, keeping one request per email", async () => {
    const existing = (await admin.query<{ email: string }>(`select email from "user" where id = $1`, [member.id])).rows[0].email;
    await expect(requestToJoin(token, { name: "Me", email: existing })).resolves.toBeUndefined();
    await expect(requestToJoin(token, { name: "Me again", email: existing })).resolves.toBeUndefined();
    const reqs = await joinRequests(hudson, groupId);
    expect(reqs).toHaveLength(1);
    expect(reqs[0].name).toBe("Me again");
  });

  it("limits how many requests a group takes in an hour", async () => {
    for (let i = 0; i < JOIN_LIMIT.perGroupPerHour; i++) {
      await requestToJoin(token, { name: `P${i}`, email: `p${i}@example.test` });
    }
    await expect(requestToJoin(token, { name: "One more", email: "more@example.test" })).rejects.toBeInstanceOf(InputError);
  });

  it("never takes requests for a sample family", async () => {
    const sample = await createSampleFamily(hudson);
    const { rows } = await admin.query<{ invite_token: string | null }>("select invite_token from gyfte_groups where id = $1", [sample]);
    expect(rows[0].invite_token).toBeNull();
  });

  it("shows requests only to admins in the group", async () => {
    await requestToJoin(token, { name: "Avery", email: "avery@example.test" });
    await expect(joinRequests(member, groupId)).rejects.toBeInstanceOf(AccessDenied);
    expect(await joinRequests(otherAdmin, groupId)).toEqual([]); // admin, but not in this group
  });

  it("approving adds them to warbag and the group; only an admin in the group can", async () => {
    await requestToJoin(token, { name: "Avery", email: "avery@example.test" });
    const [req] = await joinRequests(hudson, groupId);
    await expect(approveJoinRequest(member, req.id, headers())).rejects.toBeInstanceOf(AccessDenied);
    await expect(approveJoinRequest(otherAdmin, req.id, headers())).rejects.toBeInstanceOf(AccessDenied);
    await expect(approveJoinRequest(hudson, "not-a-uuid", headers())).rejects.toBeInstanceOf(AccessDenied);

    expect(await approveJoinRequest(hudson, req.id, headers())).toEqual({ name: "Avery", connected: null, emailFailed: false });
    expect(await members()).toContain("avery@example.test");
    expect(await joinRequests(hudson, groupId)).toEqual([]);
    const { rows } = await admin.query(`select action from audit_events where actor_id = $1 and action like 'gyfte.join.%'`, [hudson.id]);
    expect(rows.map((r) => r.action)).toEqual(["gyfte.join.approve"]);

    // Asking again later with an existing account adds the same account, not a new one.
    await requestToJoin(token, { name: "Avery F", email: "avery@example.test" });
    const [again] = await joinRequests(hudson, groupId);
    await approveJoinRequest(hudson, again.id, headers());
    const count = await admin.query(`select count(*)::int as n from "user" where email = 'avery@example.test'`);
    expect(count.rows[0].n).toBe(1);
  });

  it("declining deletes the request and adds no one", async () => {
    await requestToJoin(token, { name: "Stranger", email: "stranger@example.test" });
    const [req] = await joinRequests(hudson, groupId);
    await expect(declineJoinRequest(member, req.id)).rejects.toBeInstanceOf(AccessDenied);
    await declineJoinRequest(hudson, req.id);
    expect(await joinRequests(hudson, groupId)).toEqual([]);
    expect(await members()).not.toContain("stranger@example.test");
    const u = await admin.query(`select 1 from "user" where email = 'stranger@example.test'`);
    expect(u.rowCount).toBe(0);
  });

  it("approving emails them a sign-in link once, even when Approve is pressed twice", async () => {
    await requestToJoin(token, { name: "Robin", email: "robin@example.test" });
    const [req] = await joinRequests(hudson, groupId);
    const results = await Promise.allSettled([
      approveJoinRequest(hudson, req.id, headers()),
      approveJoinRequest(hudson, req.id, headers()),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const refused = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(refused.reason).toBeInstanceOf(InputError);
    expect(refused.reason.message).toBe("That request was already answered.");
    // And once more, later.
    await expect(approveJoinRequest(hudson, req.id, headers())).rejects.toBeInstanceOf(InputError);

    const mail = sent("robin@example.test");
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toBe("Your sign-in link for Ford Family");
    expect(mail[0].text).toMatch(/https?:\/\/\S+/);
  });

  it("asking from the row of a parent without an account connects them to it when approved", async () => {
    const al = `Allison ${Math.random().toString(36).slice(2, 8)}`; // unique: other tests have an Allison too
    const eleanor = await addKid(hudson, groupId, "Eleanor");
    const genevieve = await addKid(hudson, groupId, "Genevieve");
    await addPlaceholderParent(hudson, groupId, eleanor, al);
    await addPlaceholderParent(hudson, groupId, genevieve, al);
    const year = (await groupPage(hudson, groupId)).year;
    const old = await createList(hudson, { forMe: false, recipientName: al, occasion: "christmas", date: `${Number(year) - 1}-12-25` });
    await addListToGroup(hudson, old, groupId);

    // The row's name is kept only if it's someone who hasn't joined yet.
    await requestToJoin(token, { name: "Allison Ford", email: "allison@example.test", forName: al.toLowerCase() });
    await requestToJoin(token, { name: "Pat", email: "pat@example.test", forName: "Nobody here" });
    const reqs = await joinRequests(hudson, groupId);
    const allison = reqs.find((r) => r.email === "allison@example.test")!;
    expect(allison.forName).toBe(al);
    expect(allison.connects).toEqual({ kids: ["Eleanor", "Genevieve"], years: [String(Number(year) - 1)] });
    expect(reqs.find((r) => r.email === "pat@example.test")!.forName).toBeNull();

    expect(await approveJoinRequest(hudson, allison.id, headers())).toEqual({ name: "Allison Ford", connected: al, emailFailed: false });
    const { rows } = await admin.query<{ id: string }>(`select id from "user" where email = 'allison@example.test'`);
    const allisonActor = { id: rows[0].id, isAdmin: false } as Actor;
    expect((await myKids(allisonActor)).map((k) => k.name).sort()).toEqual(["Eleanor", "Genevieve"]);
    const ph = await admin.query("select 1 from gyfte_placeholder_parents where group_id = $1", [groupId]);
    expect(ph.rowCount).toBe(0); // she's a real parent now
    const lists = await admin.query("select owner_id from gyfte_lists where group_id = $1 and recipient_name = $2", [groupId, al]);
    expect(lists.rows.map((r) => r.owner_id)).toEqual([rows[0].id]);
    expect(await members()).toContain("allison@example.test");
    expect(sent("allison@example.test")).toHaveLength(1);
  });

  it("won't make a second account for a name that already has one; the request stays", async () => {
    const beth = `Bethany ${Math.random().toString(36).slice(2, 8)}`;
    const kid = await addKid(hudson, groupId, "Lennox");
    await addPlaceholderParent(hudson, groupId, kid, beth);
    await admin.query(`insert into "user" ("id", "name", "email", "emailVerified", "updatedAt") values (gen_random_uuid()::text, $1, $2, true, now())`, [beth, `${beth.split(" ")[1]}@mosey.test`]);
    await requestToJoin(token, { name: "Bethany", email: "beth.other@example.test", forName: beth });
    const [req] = await joinRequests(hudson, groupId);
    await expect(approveJoinRequest(hudson, req.id, headers())).rejects.toThrow(`${beth.split(" ")[1]}@mosey.test`);
    expect(await joinRequests(hudson, groupId)).toHaveLength(1); // still there to decline or retry
    expect(sent("beth.other@example.test")).toEqual([]);
    const u = await admin.query(`select 1 from "user" where email = 'beth.other@example.test'`);
    expect(u.rowCount).toBe(0);
  });
});
