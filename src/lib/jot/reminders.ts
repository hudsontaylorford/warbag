import "server-only";
import { pool } from "../db";
import { audit, canUseApp } from "../access";
import { sendEmail, type Email } from "../email";
import { JOT, renderEmail } from "../email-layout";
import { siteUrl } from "../site";
import { firstLine } from "../notes";

/**
 * Sends Jot reminders that are due. Run by the scheduler (a GitHub Actions
 * schedule that calls `/api/jot/reminders`; GitHub often runs it hours
 * late). Each reminder goes out once: it's marked sent before the email,
 * and unmarked if the email fails so the next run tries again. A reminder
 * that goes out more than an hour after its time still goes out, and the
 * email says it's late and by how much (nothing is dropped silently, Hudson
 * 2026-12-11). Nothing goes out for a note in the Trash, for a show-only
 * reminder, or to someone whose Jot access was removed. Only
 * `remind_by = 'email'` is sent today; texting is for later.
 */

/** Past this, the email says the reminder is late. */
const LATE_AFTER_MINUTES = 60;
const BATCH = 100;

type Due = { id: string; owner_id: string; body: string; email: string; is_admin: boolean; email_it: boolean; remind_at: Date };

/** "3 hours", "1 day", "2 days": how late, in plain words (no time zone needed). */
export function lateBy(ms: number): string {
  const hours = Math.round(ms / 3_600_000);
  if (hours < 48) return hours <= 1 ? "about an hour" : `${hours} hours`;
  const days = Math.round(hours / 24);
  return `${days} days`;
}

/** The reminder email. `lateMs` is how long after its time it's going out (0 if on time). */
export function reminderEmail(body: string, noteUrl: string, lateMs = 0): Email {
  const line = firstLine(body) || "A note in Jot";
  const late = lateMs > LATE_AFTER_MINUTES * 60_000 ? `This reminder is late: it was due ${lateBy(lateMs)} ago.` : null;
  const subject = `${late ? "Late reminder" : "Reminder"}: ${line.length > 70 ? `${line.slice(0, 69)}…` : line}`;
  const note = body.trim() || "(empty note)";
  return {
    subject,
    fromName: JOT.sender,
    text: `${late ? `${late}\n\n` : ""}${note}\n\nOpen it in Jot to snooze it (in an hour or tomorrow at 9 AM) or clear it:\n${noteUrl}\n\nYou set this reminder in Jot.`,
    html: renderEmail({
      mark: JOT,
      preview: late ?? "Open it in Jot to snooze it or clear it.",
      heading: late ? "Late reminder" : "Reminder",
      blocks: [
        ...(late ? [{ kind: "text" as const, text: late }] : []),
        { kind: "quote", text: note },
        { kind: "button", label: "Open in Jot", url: noteUrl },
        { kind: "text", text: "There you can snooze it (in an hour or tomorrow at 9 AM) or clear it." },
      ],
      footnotes: ["You set this reminder in Jot."],
    }),
  };
}

export async function sendDueReminders(now = new Date()): Promise<{ sent: number; skipped: number; failed: number }> {
  const client = await pool.connect();
  let due: Due[];
  try {
    await client.query("begin");
    // Claim due reminders, so two runs at once can't both send one.
    const { rows } = await client.query<Due>(
      `update jot_notes n set reminded_at = $1
       from "user" u
       where n.id in (
         select id from jot_notes
         where reminded_at is null and trashed_at is null and remind_at <= $1
         order by remind_at limit ${BATCH} for update skip locked
       ) and u.id = n.owner_id
       returning n.id, n.owner_id, n.body, n.remind_at, u.email, coalesce(u."isAdmin", false) as is_admin,
         (n.remind_by = 'email') as email_it`,
      [now],
    );
    await client.query("commit");
    due = rows;
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const d of due) {
    // A show-only reminder has turned its note red, which is all it does.
    if (!d.email_it || !(await canUseApp({ id: d.owner_id, isAdmin: d.is_admin }, "jot"))) {
      skipped++;
      continue;
    }
    try {
      await sendEmail({ to: d.email, ...reminderEmail(d.body, `${siteUrl()}/jot/${d.id}`, now.getTime() - d.remind_at.getTime()) });
      await audit(pool, null, "jot.reminder.email", `jot/note/${d.id}`);
      sent++;
    } catch (e) {
      console.error("jot reminder email failed", d.id, e);
      await pool.query("update jot_notes set reminded_at = null where id = $1 and reminded_at = $2", [d.id, now]);
      failed++;
    }
  }
  return { sent, skipped, failed };
}
