import "server-only";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { emailOTP, magicLink } from "better-auth/plugins";
import { APIError, createAuthEndpoint, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import type { BetterAuthPlugin } from "better-auth";
import * as z from "zod";
import { pool } from "./db";
import { sendEmail, signInCodeEmail, signInLinkEmail } from "./email";
import { takeMergedSignIn } from "./guest-save";
import { shortSignInLink } from "./short-links";

function baseURL(): string | undefined {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return undefined; // local dev: Better Auth uses the request's origin
}

/**
 * Signs a guest in on this device (a Mosey trip-link joiner; see
 * src/lib/mosey/link-join.ts, which checks their link first). Server only:
 * there is no URL for it. Guest accounts only, never a real one.
 */
const guestSignIn = {
  id: "warbag-guest",
  endpoints: {
    signInGuest: createAuthEndpoint.serverOnly({ method: "POST", body: z.object({ userId: z.string().min(1).max(100) }) }, async (ctx) => {
      const user = await ctx.context.internalAdapter.findUserById(ctx.body.userId);
      if (!user || (user as { isGuest?: boolean }).isGuest !== true) throw new APIError("NOT_FOUND");
      const session = await ctx.context.internalAdapter.createSession(user.id);
      if (!session) throw new APIError("INTERNAL_SERVER_ERROR");
      await setSessionCookie(ctx, { session, user });
      return ctx.json({ ok: true });
    }),
    // After a guest proved an email and was merged into that account: this device signs in as it, once.
    signInSavedGuest: createAuthEndpoint.serverOnly({ method: "POST", body: z.object({ saveId: z.string().min(1).max(100) }) }, async (ctx) => {
      const userId = await takeMergedSignIn(ctx.body.saveId);
      const user = userId ? await ctx.context.internalAdapter.findUserById(userId) : null;
      if (!user || (user as { isGuest?: boolean }).isGuest === true) throw new APIError("NOT_FOUND");
      const session = await ctx.context.internalAdapter.createSession(user.id);
      if (!session) throw new APIError("INTERNAL_SERVER_ERROR");
      await setSessionCookie(ctx, { session, user });
      return ctx.json({ ok: true });
    }),
    /**
     * A family-link sign-in: Gyfte for this family only (session scope
     * 'gyfte:<group id>'). Callers check the personal-link rules first
     * (src/lib/gyfte/personal-links.ts); this checks the person is a
     * real (not guest, not sample) member of that family.
     */
    signInFamily: createAuthEndpoint.serverOnly(
      { method: "POST", body: z.object({ userId: z.string().min(1).max(100), groupId: z.string().uuid() }) },
      async (ctx) => {
        const { rows } = await pool.query(
          `select 1 from gyfte_groups g
           join group_members m on m.group_id = g.access_group_id and m.user_id = $2
           join "user" u on u.id = m.user_id
           where g.id = $1 and not g.is_sample and not coalesce(u."isGuest", false) and u.email not like '%@sample.invalid'`,
          [ctx.body.groupId, ctx.body.userId],
        );
        if (!rows[0]) throw new APIError("NOT_FOUND");
        const user = await ctx.context.internalAdapter.findUserById(ctx.body.userId);
        if (!user) throw new APIError("NOT_FOUND");
        const session = await ctx.context.internalAdapter.createSession(user.id, false, { scope: `gyfte:${ctx.body.groupId}` });
        if (!session) throw new APIError("INTERNAL_SERVER_ERROR");
        await setSessionCookie(ctx, { session, user });
        return ctx.json({ ok: true });
      },
    ),
  },
} satisfies BetterAuthPlugin;

/**
 * A family-link sign-in (session scope 'gyfte:…') may read its session, sign
 * out, or sign in properly; every other auth endpoint (change name, list or
 * revoke sessions, update the session) refuses it. See src/lib/session.ts.
 */
const FAMILY_LINK_MAY = ["/get-session", "/sign-out", "/sign-in/", "/email-otp/", "/magic-link/"];
const familyLinkLimits = createAuthMiddleware(async (ctx) => {
  const path = ctx.path;
  if (!path || FAMILY_LINK_MAY.some((p) => path === p || (p.endsWith("/") && path.startsWith(p)))) return;
  const session = await getSessionFromCtx(ctx).catch(() => null);
  if (session && (session.session as { scope?: string | null }).scope) throw new APIError("FORBIDDEN");
});

export const auth = betterAuth({
  appName: "warbag",
  hooks: { before: familyLinkLimits },
  databaseHooks: {
    session: {
      create: {
        // A normal sign-in marks the person as someone who uses warbag ("signedInAt").
        after: async (session) => {
          if ((session as { scope?: string | null }).scope) return;
          await pool.query(`update "user" set "signedInAt" = now() where id = $1`, [session.userId]);
        },
      },
    },
  },
  baseURL: baseURL(),
  database: pool,
  user: {
    additionalFields: {
      // Admins manage people, groups and access. Never settable by users.
      isAdmin: { type: "boolean", required: false, defaultValue: false, input: false },
      // Invites people and manages groups and app access, never admins or its own access.
      isPeopleManager: { type: "boolean", required: false, defaultValue: false, input: false },
      // Joined a Mosey trip by its link: no email, member of those trips only.
      isGuest: { type: "boolean", required: false, defaultValue: false, input: false },
      // Last normal (not family-link) sign-in. Set by the session hook below.
      signedInAt: { type: "date", required: false, input: false },
    },
  },
  session: {
    additionalFields: {
      // 'gyfte:<group id>': signed in from a family link, Gyfte for that family only (src/lib/session.ts). Never set by users.
      scope: { type: "string", required: false, input: false },
    },
    expiresIn: 60 * 60 * 24 * 60, // 60 days
    updateAge: 60 * 60 * 24, // refresh at most once a day
  },
  rateLimit: {
    // Tests sign in many times a minute; production always limits.
    enabled: process.env.NODE_ENV === "production" || process.env.AUTH_RATE_LIMIT !== "off",
    storage: "database", // memory limits don't survive serverless instances
  },
  plugins: [
    emailOTP({
      // Invite only: unknown emails get the same "code sent" reply and no email.
      disableSignUp: true,
      otpLength: 6,
      expiresIn: 60 * 10,
      allowedAttempts: 5,
      storeOTP: "hashed",
      async sendVerificationOTP({ email, otp, type }) {
        if (type !== "sign-in") return;
        // Made-up sample people can't sign in.
        if (email.toLowerCase().endsWith("@sample.invalid")) return;
        await sendEmail({ to: email, ...signInCodeEmail(otp) });
      },
    }),
    magicLink({
      // One-tap sign-in links, sent only by "This is me" on a family link.
      // Existing accounts only; each link works once, for an hour.
      disableSignUp: true,
      expiresIn: 60 * 60,
      storeToken: "hashed",
      async sendMagicLink({ email, url, metadata }) {
        if (email.toLowerCase().endsWith("@sample.invalid")) return;
        const group = typeof metadata?.group === "string" ? metadata.group : "";
        // The email carries warbag.rodeo/in/<id>, not Better Auth's token address.
        await sendEmail({ to: email, ...signInLinkEmail(await shortSignInLink(url), group, email) });
      },
    }),
    guestSignIn,
    nextCookies(), // must stay last
  ],
});

export type Session = typeof auth.$Infer.Session;
