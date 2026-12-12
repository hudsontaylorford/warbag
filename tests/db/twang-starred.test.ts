import { afterAll, expect, it } from "vitest";
import { admin, describeDb, makeUser } from "../support/db";
import { pool } from "@/lib/db";
import { AccessDenied, grantApp, revokeApp } from "@/lib/access";
import { InputError } from "@/lib/errors";
import { MAX_STARRED, setStarred, starredFor } from "@/lib/twang/starred";

describeDb("Twang starred words", () => {
  afterAll(async () => {
    await pool.end();
    await admin.end();
  });

  async function people() {
    const hudson = await makeUser({ isAdmin: true });
    const writer = await makeUser();
    const other = await makeUser();
    await grantApp(hudson, "twang", { userId: writer.id });
    await grantApp(hudson, "twang", { userId: other.id });
    return { hudson, writer, other };
  }

  it("stars and unstars words for one person only, A to Z, once each", async () => {
    const { writer, other } = await people();
    expect(await starredFor(writer)).toEqual([]);
    expect(await setStarred(writer, "Ember", true)).toEqual(["ember"]);
    expect(await setStarred(writer, "ember", true)).toEqual(["ember"]); // twice is still once
    expect(await setStarred(writer, "ashes", true)).toEqual(["ashes", "ember"]);
    expect(await starredFor(other)).toEqual([]);
    expect(await setStarred(other, "ember", true)).toEqual(["ember"]);
    expect(await setStarred(writer, "ember", false)).toEqual(["ashes"]);
    expect(await setStarred(writer, "ember", false)).toEqual(["ashes"]);
    expect(await starredFor(other)).toEqual(["ember"]); // another person's star stays
    await expect(setStarred(writer, "two words", true)).rejects.toBeInstanceOf(InputError);
  });

  it("needs Twang access, and stops the moment it's turned off", async () => {
    const { hudson, writer } = await people();
    const nobody = await makeUser();
    await expect(starredFor(nobody)).rejects.toBeInstanceOf(AccessDenied);
    await expect(setStarred(nobody, "ember", true)).rejects.toBeInstanceOf(AccessDenied);
    await setStarred(writer, "ember", true);
    await revokeApp(hudson, "twang", { userId: writer.id });
    await expect(starredFor(writer)).rejects.toBeInstanceOf(AccessDenied);
    await expect(setStarred(writer, "ember", false)).rejects.toBeInstanceOf(AccessDenied);
  });

  it(`keeps at most ${MAX_STARRED} per person`, async () => {
    const { writer } = await people();
    await admin.query(
      "insert into twang_starred_words (owner_id, word) select $1, 'w' || translate(g::text, '0123456789', 'abcdefghij') from generate_series(1, $2::int) g",
      [writer.id, MAX_STARRED],
    );
    await expect(setStarred(writer, "ember", true)).rejects.toThrow(`You can star up to ${MAX_STARRED.toLocaleString("en-US")} words.`);
    // Starring one that's already starred, at the limit, changes nothing and isn't refused.
    expect((await setStarred(writer, "wb", true)).length).toBe(MAX_STARRED);
    expect((await setStarred(writer, "wb", false)).length).toBe(MAX_STARRED - 1);
    expect(await setStarred(writer, "ember", true)).toContain("ember");
  });
});
