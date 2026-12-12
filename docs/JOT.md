# Jot

Sticky notes. Write a note, give it a colour and a label (Important, Urgent, Later), set a reminder, and keep notes in your own order or grouped by label. Deleted notes wait in the Trash for 30 days.

Jot is the old **Stickies** app (lovewillwin, November 2026), rebuilt in warbag on 2026-11-25 and renamed by Hudson. The old app's handover pack is `stickies.zip` in Drive ("Warbag — Project Archive"). This file is Jot's README and roadmap; warbag's ROADMAP.md only points here.

## Where the code is

| File | What it is |
|---|---|
| `src/lib/jot/note.ts` | Shapes, `cleanFields` (the server's check on every save), the old Stickies file reader, bold/italic/link formatting. Pure; runs in the browser and tests. |
| `src/lib/jot/notes.ts` | Server: who may see, write, move, trash, restore, empty and import notes. |
| `src/lib/jot/reminders.ts` | Server: sends due reminders by email. |
| `src/app/api/jot/reminders/route.ts` | What the scheduler calls every few minutes (needs `CRON_SECRET`). |
| `.github/workflows/jot-reminders.yml` | The scheduler: a GitHub Actions schedule every 5 minutes (Hudson's choice, 2026-11-25). |
| `src/app/jot/` | The pages: `/jot` (notes), `/jot/new`, `/jot/[id]` (one note), `/jot/trash`. |
| `tests/unit/jot-note.test.ts`, `tests/db/jot.test.ts`, `e2e/jot.spec.ts` | Tests. |

## Who can use it

Anyone Hudson turns it on for (People → a person → Apps → **Jot**); admins always have it. Each note is private to its owner: admins don't see other people's notes, and there's no sharing yet. App access is checked on every read and save, and before each reminder email, so turning it off takes effect on the next request.

## Data

One row per note in `jot_notes`: text (up to 20,000 characters), colour (yellow, pink, blue, green, orange, lilac), label (`importance`: none, important, urgent, later), `size` (normal, wide, tall) and `font` (plain, typewriter, handwriting) since 2026-12-01, reminder time and how (`remind_by`), when the reminder went out (`reminded_at`), board position, and `trashed_at` for the Trash.

- **Order:** new and restored notes go on top. Reorder moves a note up or down (tap or keyboard, the same pattern as Mosey). "By label" only changes the view.
- **Trash:** a trashed note can't be edited until it's restored. Notes over 30 days old are deleted when the Trash is next opened; "Empty trash" (two taps) deletes the rest at once. Nothing else empties it.
- **Saving:** the note page saves a moment after typing stops, one save at a time, and says "Saved ✓" only after the server confirms. A new note isn't made until it has some text, so an abandoned New note leaves nothing behind.
- **An older copy can't overwrite newer text** (2026-12-11, same as Twang): each save says when the note last changed as that page knows it, and the server refuses a save from an older copy (another tab, another device, or a page the browser kept). The card or page then says "This note was changed somewhere else" and offers **Load the newer copy** (drops this page's change) or **Save this one instead** (this page's copy replaces the newer one; Jot keeps no versions). Nothing more is sent until the person chooses. The first save after making a note is checked the same way (2026-12-12), and a page that sends no time is checked against when the note was made.
- **‹ Notes waits for the save** (2026-12-12): it leaves only once the server has the note; a failed or refused save keeps the note open with its message.
- **The note page can't be typed in until it's live** (2026-12-12): the text box is read-only for the moment between the page showing and its scripts running. Before this, typing in that moment (a slow phone) mixed the new text with the note's and saved the mix. Board cards were never affected: they only become a text box after a tap.
- **Formatting:** the same notes format as the rest of warbag (blank line = paragraph, "- " = list), plus `**bold**`, `*italic*` (Cmd/Ctrl+B and +I in the note) and web links, which open in a new tab from the note page's text. On the board, a card is itself a link, so links show as underlined text.

## Reminders

- A note's reminder has a time (in the viewer's own time zone) and a **How**: **Email me** (to the account's email) or **Only show it on the note**. A due note turns red on the board either way.
- Sent once: a GitHub Actions schedule calls `/api/jot/reminders`. A run claims one due reminder at a time, emails it, and only then marks it sent; a failed email is let go at the end of the run and tried again next run, and a claim from a run that died runs out after 10 minutes (migration `0045_jot_reminder_claims.sql`, 2026-12-12), so nothing is dropped and nothing goes twice. A run stops starting new emails after 45 seconds. Changing the time means a new reminder; editing the text doesn't resend.
- **How late:** the schedule asks for every 5 minutes, but GitHub throttles scheduled jobs on small repos. From Nov 26 to Nov 30 it ran 15 times, 5 to 9 hours apart, so an email can arrive hours after its time. Hudson (2026-12-01) is fine with that for now; an outside scheduler (e.g. cron-job.org calling the same endpoint) is the fix when it matters.
- **Snooze** (2026-12-01): once a reminder is due, the note's page opens with a red box: **In an hour**, **Tomorrow at 9 AM** (in the viewer's time zone) or **No reminder**. The email links to that page. A snooze is a new time, so it emails again then. No one-tap snooze in the email itself: email scanners open links, so a link that changes something could fire on its own.
- **Late reminders still go out** (2026-12-11; until then anything over a day late was dropped without a word): a reminder that goes out more than an hour after its time says so, in the subject (**Late reminder:**) and first line ("This reminder is late: it was due 5 hours ago."). Nothing is dropped silently.
- Not sent: notes in the Trash, show-only reminders (they turn the note red), reminders already past when set, imported or restored, and anything for someone whose Jot access was removed.
- **Texting (on hold, Hudson 2026-12-01):** waits until texting is built once for warbag and his other projects, then Jot uses it. The old app texted through lovewillwin's texting service, which warbag doesn't have. `remind_by` already allows `text`, so adding it later is a new sender and a choice in How, not a change to notes.

## Importing from Stickies

Jot → **Import from Stickies** → pick the old app's `data/notes.json` (or `data/trash.json`). Each note is added as a new one above what's there, in the old order, with its text, colour, label (old gold/red/green and true read as Important/Urgent/Later), reminder ("Text my phone" off becomes show-only), and created time. Trashed notes go to the Trash with their days left; ones deleted over 30 days ago are skipped. All or nothing; importing twice makes copies. Fonts, sizes, grid cells and kanban column names don't carry over (imported notes start Normal and Plain). The real files weren't in the handover pack (personal data), so they come from the old box.

## What changed from Stickies, and why

- **Warbag's look** instead of the corkboard: pale colour tints on paper, ink text, no tape texture, tilt or handwriting fonts. Since 2026-12-01 the board moves back toward the old layout in that calm look: label tabs on the top edge, × and colour dots on each card, a red corner when due (docs/DESIGN.md). Colours are tokens in `globals.css` (`--color-jot-*`), each passing AA with ink, soft and the link blue.
- **Editing on the card** (since 2026-12-01; first rebuilt with editing on its own page): tap a note's text to write in it; Reminder and Label open inside the card; the dots change its colour; × moves it to the Trash. Everything saves by itself, and "Saved ✓" shows only once the server confirms. The note's own page (`/jot/[id]`) stays for reminder emails and old links.
- **Left out on purpose:** the 2x2 grid with free cells and free resizing (fixed Normal, Wide and Tall sizes instead, since 2026-12-01), a fourth font, kanban drag and editable column names. "By label" covers the kanban view.
- **Buddy adding notes by text** isn't part of warbag. An assistant could add notes later through its own account (CLAUDE.md, assistant access) if Hudson wants it.

## Roadmap (each needs Hudson's go)

1. **The board, toward the old Stickies feel** (Hudson 2026-12-01, old layout in a calm look; docs/DECISIONS.md). Steps, each its own PR: ~~the card~~, ~~edit in place~~, ~~sizes and fonts~~ and ~~drag to reorder with Tidy up~~ (all done 2026-12-01). The board steps are finished.
2. **Texting reminders:** on hold until shared texting exists (see Reminders).
3. Share a note or a set of notes with a person or group (warbag's grants: view, contribute).
4. Search across notes.
5. ~~Wide notes (a card across two columns) and drag to reorder on desktop~~: done (PRs 111, 112).
6. Parked from Stickies: **notes that run an action at a time** ("email Rich and order 3 peony boxes Monday"). Anything that sends, spends or deletes would be drafted first and need a yes each time.
