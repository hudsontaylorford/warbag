# Status

**2026-12-12.** The Mosey family trial is under way: the family has had the Ford Christmas Trip link since Dec 1 (trip Dec 17 to 24). Gyfte has been in the family's hands since about late November (Hudson, 2026-12-12), so its fixes since then went straight to real use. Twang was rebuilt toward Hudson's Song Writer on Dec 9 (four-pane workspace, written dates, Datamuse-first word help, starred words; PRs 171 to 182); version history is live (PR 185), and its Datamuse key is live (PR 207). Room Tuner and Jot are live for Hudson. Emails send from warbag.rodeo (PR 151). Everything below is live at https://warbag.rodeo (last change: PR 223).

- **Database retry** (PR 186, 2026-12-10): connection failures (Neon waking, dropped connections) are retried instead of showing an error page (45 such errors since Nov 20, on Mosey, Gyfte and sign-in pages); the pg SSL warning is gone. Not yet seen against a real cold Neon compute; Vercel runtime errors will show whether "Could not validate the database schema" stops.
- **Security batch** (PR 201, 2026-12-11, from a full audit): safe sign-in redirect (no `/\host`), a warbag group that backs a Gyfte family can't be deleted from People, people manager has the same guards as admin, an **Assistant account** flag that blocks admin (done by Hudson, 2026-12-11), guests kept out of People and Gyfte sharing, the sign-in page names only apps with public links, a root error page (Try again) and not-found page, and removing a person says it deletes their notes, songs and setups (and now deletes Twang audio).
- **Audit follow-ups** (PR 210, 2026-12-12): a database connection that drops mid-query can no longer crash the server (the retry still applies); sign-in redirects refuse tabs and line breaks.
- **Overnight audit fixes** (2026-12-12, Hudson approved all four batches; PRs 212 to 216, tested together): Twang keeps every edit when switching songs (held, unsaved new, mid-save), checks a new song's first save and notes imported songs cut to fit (216); Jot's "‹ Notes" waits for the save, checks a new note's first save, and claims reminders one at a time so none is sent twice or lost (212, migration 0045_jot_reminder_claims); Mosey asks before recording a repeat payment, treats impossible receipt dates as no date, keeps typed dates past midnight, locks the trip when reordering, and after a trip defaults dates to its last day (214); Gyfte personal links work across two families, sign-in link emails hold to 3 per person under parallel taps, a move to a kid with no account-holding parent leaves the admin as owner, I received this uses the phone's day (215); Room Tuner saves before leaving the Tuner and its view-link preview isn't cached (213).
- **Early-typing fixes** (2026-12-12): on a slow load, text typed before the page was live could be mixed with a Jot note's text and saved (PR 219), or vanish unsaved in Twang (PR 220). Both editors now can't be typed in until the page is live. PR 220 also fixed a reopened new-song draft going blank once saved.
- **How we work (2026-12-04):** one main chat (`warbag · main`) and lane chats per app; lanes open PRs, the main chat tests and merges them. CLAUDE.md "Working in several chats", `docs/WORKING-MODEL.md`.
- **Next and later:** ROADMAP.md. **Why:** docs/DECISIONS.md (newest first). **Words:** docs/LANGUAGE.md. **Look:** docs/DESIGN.md. **Starting a new chat:** CLAUDE.md, "Starting a new chat".
- **Drive, "Warbag — AI Handoffs":** latest Claude note **WRB-20261130-03** (this status and the full roadmap, replacing WRB-20261124-01 v2); Jot: **WRB-20261201-02** (the board toward the old Stickies, snooze, texting on hold; PRs 98 to 112); latest Instinct note WRB-20261130-02 (Gyfte item look and 8 bugs, all handled in PRs 92 to 94); earlier Instinct notes WRB-20261123-02 (newcomer field test), WRB-20261127-01 (People cleanup brief), WRB-20261127-02 (agenda view). WRB-20261130-01 is reserved for an unpublished addendum (see "00 — AI Projects Handoff Index" in the AI Projects folder, which also says the next free ID). Screenshots of every Mosey page, made-up data: "Mosey · All pages · current (after PR 90, 2026-11-28)".

## Mosey trial (started Dec 1; family has the trip link)

Done:
- **Christmas trip tidy-up** (Instinct, read-only on live, Dec 1): Eleanor, Genevieve and Lennox are ticked Kid in the right households, spelled Lennox; Hudson's account is linked to his name. Not re-checked: Staying on the nights the family moves.
- **Sender name** (Instinct, Dec 1): the sign-in code email arrives from "Hudson" (`warbag@chirk.fyi`).
- **Join method** (Hudson, Dec 1): **Ask to join** for the trial. Family open the trip link, tap Join this trip, and Hudson taps Add. It's the only path a tester has verified (Instinct's rerun, Nov 23). "Join and edit, no sign-in" stays off on the trip.
- **Old 2-person "Ford Family" looks unused** (Instinct, Dec 1): the trip's people, Gyfte lists and sharing all point to the 13-person group. Instinct can't see groups it isn't in, so the delete confirm is the final check.

Left (Hudson):
1. **Delete the Gyfte sample family** (Gyfte → Family → Sample family → Delete sample family) and **the old "Ford Family"** (rename it "Ford Family (old)" first, read the delete confirm, then delete).
2. ~~Discard the test receipt photos~~: done (Instinct, 2026-12-10).
3. ~~Keep or remove "Instinct test (newcomer)"~~: done (Instinct, 2026-12-10).
4. ~~iPhone walkthrough~~: dropped, the family has been joining since Dec 1.
5. ~~Go / no-go, then send the trip link~~: done; the family has had it since Dec 1 (Hudson, 2026-12-10).

**Trial check on live** (Instinct, its own account, read-only, 2026-12-10): no unsaved receipt photos (item 2 done), no join requests waiting, "Instinct test (newcomer)" is gone (item 3 done), no errors on Plan, Ideas, Money or People. On the trip: Allison, Claire, Ellen, Elliot, Graham, Greg, Kim, Molly (co-organizer), Hudson, and Bethany (added by Hudson, 2026-12-10). The iPhone walkthrough (item 4) was dropped: the family has been joining since Dec 1.

**Staying** (Instinct, 2026-12-11): set for Dec 17 and Dec 23 from the two overnight stops; Dec 18 to 22 blank (the stops mention the Hillsdale house but not who sleeps where), Dec 24 blank (departures only). Hidden on the signed-out trip link (checked). **Database sleep:** Neon Free puts production to sleep after 5 idle minutes and can't be changed; Hudson keeps the free plan and relies on the retry fix (PR 186).

Item 1 done: neither the sample family nor the old 2-person "Ford Family" exists any more (Hudson, 2026-12-12). Still left (Hudson, later): Staying for Dec 18 to 22 if wanted; nudge Graham and Kim (invited Dec 5, not signed in yet).

Not yet checked anywhere: a real iPhone (except Reorder, tried on Hudson's iPhone, 2026-12-11); the "No code?" wording after Send code; the "you've been added" email arriving; PRs 66 to 99 by a person (each passed lint, types, build and automated tests before merging).

## Mosey (trip planner)

### Live
- **Pre-trip fixes** (PR 199, 2026-12-11): expense and payment dates default to the phone's date; change log and statement times in the phone's zone; a receipt photo is saved before the AI reads it (40s cap; a slow read says "Couldn't read it. Enter it by hand."; orphan images swept); a kid can't start a household and settle-up refuses a kids-only share; Today's card shows tonight's Staying; the settle check shows the real amount unaccounted for. **People not linked** (Instinct, live, 2026-12-11): only Hudson is linked to his account on the Ford Christmas Trip, so other members get no I'm going, no You owe and a blank Paid by. Instinct linked all nine adults by hand (Greg, Kim, Bethany, Molly, Graham, Ellen, Elliot, Allison, Claire; verified after reload, 2026-12-11); the kids stay names only. **Linking on join** (PR 202): joining (invite, Ask to join, added in Manage) links the account to the one unlinked adult with the same name; unlinked members see "Which name is you?", organizers see "Not linked yet" on Money → People and households. Not covered: members added through a whole group. The two overnight stops are Members only (checked).
- **Before-the-trial fixes** (Hudson, 2026-12-10, "Now, before the trial"): TBD meals sort at their meal's usual hour, so lunch comes before dinner, and still move freely (PR 192); from 1024px, Plan, Ideas, Money and the trip link are wider (phones unchanged), day notes show up to 3 lines on wide screens, a stop's More is now **Edit** and "More for this day" is **Day options** (PR 193). **One Reorder** (PR 194): a Reorder button above the day cards for organizers puts arrows on every day at once, with a sticky Reordering bar and Done; the moved stop stays under your finger, and the new order shows only once saved. Hudson tried it on his iPhone (2026-12-11): it works. Later, for Hudson to decide: a hydration warning on Manage's `<details id="manage">` (from PR 90, seen in dev).
- **Plan:** the trip one line per day on top (the day's stops in plan order with short times; flags only for Tentative, Inquiry sent and Pick one; the day's area and tag; "Staying" where it changes; tap a row to jump to its card). Then one card per day: optional area, tag and members-only **Staying**; Morning / Afternoon / Evening / Any time headings when a day spans more than one; Today marked; days already over collapsed; one "+ Add to this day"; organizers can **Reorder** (times set the order; untimed stops go anywhere) and **Add options**.
- **Stops:** typed "When" the Crewmaxxing way (7pm, 9:30a, Morning, TBD); status (Tentative, Inquiry sent, Confirmed, Booked); meals (Breakfast, Lunch, Dinner, Food & drink) with "Who's handling it"; notes fold to one line on the Plan with "Show all"; members-only details hidden on the trip link.
- **Who's going:** only on stops that ask ("Ask who's going"), from the trip's people list; one tap "I'm going" / "Maybe".
- **Options:** "Monday afternoon: ski, hike or spa" as one block; each person picks one; "Who picked what".
- **Ideas:** Food & drink filter; "Move to a day" opens the days as buttons; pasting a link files it as the link.
- **Money:** expenses, payments already made, people and households, settle-up (Direct or through one person), frozen versions, change log. **Kids** are on the trip but left out of splits unless ticked in (their share goes to their household); they never pay.
- **Receipts:** photo → AI draft → a person checks and saves. Paper rules (handwritten tips, card slips), asks when unsure, never guesses a date, warns about IDs or cards, unsaved photos can be discarded. 7 of Hudson's 8 real receipts read right (the miss: a handwritten 4 read as a 9; the form asks).
- **Getting people in:**
  - **Invite by email** from Manage (a sign-in and the trip in one step, as Member or Co-organizer; the email names the trip).
  - The **trip link** (`/m/…`): anyone sees the plan and ideas, never money or members-only details, and can **Join this trip** with a name and email; the owner taps Add. Its link preview: "You're invited: <trip>", dates and place, and a card.
  - **Join and edit, no sign-in** (off by default per trip; Manage → Trip link): people pick their name and become members without an account, each with their own link; Money is a separate switch; receipt photos need a sign-in.
  - Someone signed in who opens a trip's own address without being on it gets **Ask to join** right there (same answer whether or not the trip exists). Signed out, the sign-in page says "Sign in to Mosey" and points at the trip link.
  - When someone asks, the owner sees "N asking to join · Review" at the top of the trip; Manage opens with the request first.
- **Roles:** Member (sees everything, adds ideas and expenses, suggests a day); **Co-organizer** (everything except sharing or deleting the trip); the owner.
- **Manage:** organizers get **Manage** beside Plan / Ideas / Money; the trip link sits at its top with **Share link** (phone share sheet) and Copy.
- **Editing:** one editor open at a time, named ("Editing: Van pickup"); unsaved changes kept until Save or Cancel. Settings (Manage, People, Account) save themselves.
- **Readability:** every Mosey page and sign-in measured at iPhone size (2026-11-28): all text passes WCAG AA; tap targets at least 44px.

### Field tests so far
- **Hudson's Christmas trip entry, 2026-11-22** (WRB-20261122-02): drove PRs 33 to 50.
- **Instinct newcomer test, 2026-11-23** (WRB-20261123-02): a dead end on the trip's app address, fixed in PR 65; the rerun verified Ask to join, the trip link signed out, member controls, edits that persist, Who's going and Delete. Its follow-ups were fixed in PR 66.
- **Instinct agenda proposal, 2026-11-27** (WRB-20261127-02): parts 1 to 3 shipped (PRs 87 to 89); a swipe-between-days screen is held until after the trial.

### Known gaps
- Inviting new people from a trip needs an admin or people manager (by design; today Hudson and his agent).
- Nobody is emailed when someone asks to join a trip; the owner sees "N asking to join" at the top of the trip.
- Flooding a trip's page with join requests reveals that the trip exists ("try again in an hour"); the address is a random id nobody can guess, so this is accepted.
- Test trips Maine and North Shore match their sheets, except the Maine cabins (paid directly).

## warbag (the hub) and accounts

### Live
- **Email from warbag.rodeo** (2026-12-08, PR 151): new Resend account, SPF/DKIM/DMARC pass; sender name per app (warbag, Gyfte from Hudson, Mosey from Hudson, Jot); previews no longer repeat the code. Old account's "warbag" key revoked; codes still arrive (Hudson, 2026-12-08). **Hudson's check:** a sign-in code reads from "warbag" with preview "It works for 10 minutes."
- **This is me email** (PR 148, 2026-12-04): links to a short warbag.rodeo/in/… address and reads like the invite ("Your Ford Family gift lists on warbag"), so it's less likely to be flagged as spam. **Hudson's steps:** Gmail "Show original" SPF/DKIM/DMARC on one email; Resend click and open tracking off; consider sending from a warbag.rodeo address.
- **Sign-in invites for existing accounts** (PR 145, 2026-12-04): People shows Signed in / Invited <time> / Not signed in yet; each person's page has "Send sign-in invite" (3 an hour). **Hudson's step:** send one from a "Not signed in yet" account's page and check Resend and the inbox.
- **Branded emails** (PR 142, 2026-12-04): one layout for all 8 emails (paper, ink, serif, the app's letter as text), and invites always show Hudson's name. **Hudson's step before the family gets anything:** the real-address test (invite a throwaway address, check light and dark on iPhone, sign in with it for the code email, then remove it).
- **Gift edit sheet** (PR 156, 2026-12-09): More opens an "Edit gift" sheet; Save pinned, closes once saved. Not yet tried on a real iPhone with the keyboard up.
- **"I received this"** (PR 157, 2026-12-09): replaces Got it; only from the list's day; tray "Received (N)"; managers see who marked it. **Molly:** her current mark can be undone (Received (1) → the gift → More → Undo received).
- **Claims line** (PR 153, 2026-12-08): shoppers see "Sam can't see what's claimed or by whom." under the name on someone else's list.
- **Gyfte look B "cards and pills"** (PR 140, 2026-12-04): gifts on cards, claim states as 52px pills, price chip kept, bigger titles, family rows in one card, personal link button pinned at the bottom. Gyfte only. Not yet checked on a real iPhone (the pinned button clearing the home bar).
- **Family-link sign-ins** (2026-12-04, Chirk-like invite): a sign-in that opens Gyfte for one family only, and nothing else in warbag (part 1). **First tap wins is off** (PR 144, Hudson): This is me always emails a sign-in link. **Personal links** (part 3): Family → Manage → Personal links, Text link opens Messages with their own link; Replace signs out phones that got in as them. Approving Ask to join emails the personal link.
- **Sign-in on a slow phone** (2026-12-03): "Send code" waits until the page is ready, and reads the email box itself. Before, a tap before the page's scripts loaded reloaded the page with the email in its address and sent nothing, and an email typed that early was wiped. This was also the CI sign-in flake.
- **Deploys** (PR 115): production builds took 25 to 40 minutes, waiting on the database lock held through Neon's pooled connection (PR 109's log: 39m41s before `migrate: owner account ok`, 14s of build). The build's database step now uses `DATABASE_URL_UNPOOLED` on Vercel and releases the lock. PR 115's own deploy still took 28 minutes (merged 17:03:53 UTC, live 17:31:45), waiting once for the lock the old script left; the next deploy is the test.
- **Launcher, "Masthead"** (PR 67): navy field, a big cream "Hi, Hudson", app names only under **Apps** and **Other sites** (Chirk, Crewmaxxing ↗). Two columns on desktop.
- **App first** (2026-11-27): only admins, people managers and people with two or more apps see warbag (the header link, the launcher). Everyone else sees just their app: signing in lands there; tab titles, tab icons (M, G, R, J, T), share pages, the sign-in page and emails name the app. Emails come from warbag.rodeo, with the sender name set per app (PR 151).
- **Letters:** each page's header shows its place's letter, bare, in ember (G Gyfte, M Mosey, R Room Tuner, J Jot, T Twang, P People, A Account); W is warbag itself.
- **Link previews** (2026-11-27): Mosey trip and guest links, Gyfte list and family links, Room Tuner view links preview like Chirk's, in the app's look, never naming warbag.
- **Sign-in:** invite only, email code or link; it says so plainly when no code arrives.
- **Save with your email** (2026-12-01, PR 116): someone who joined a trip by link (no email) can add one on Account, checked with a code. A new email makes their account real; an email that has an account merges them into it and signs this device in. Their old link then says the place was saved.
- **People:** invite, groups, app access per person or group, **people managers** (invite, groups, app access; never their own access or an admin's), and **admins** (People → a person → Admin → Make admin, after a confirm; never yourself, never a guest or sample person, always at least one admin, logged). Admins never open anyone's lists, notes or trips.
- **A way back:** People and Account remember the page you came from ("‹ Back to Ford Christmas Trip"); every page has a "‹" link up.
- **Assistant (Instinct):** its own non-admin account, a people manager, co-organizer on the trips Hudson picks; never admin. Its account is marked **Assistant account**, so it can't be made admin (PR 201, done 2026-12-11). It joins the Drive handoff protocol (only when Hudson asks). Its browser starts fresh each run, so it signs in by email code each time; a trip link needs no sign-in.

### Next (each needs Hudson's go)
- Launcher: show, hide and reorder your own apps; personal bookmarks.
- Sign-in: signed-in devices on Account, passkeys, a dedicated assistant identity (see ROADMAP.md).
- Kept for later, not approved: "press and arrive" motion from a launcher row into the app's header.

## Room Tuner (room EQ)

- **Fixes** (PR 198, 2026-12-11): a view link stops working when the setup's owner loses Room Tuner access or is removed (back when access is back); an older copy of a setup can't overwrite a newer one without asking (Save this one instead replaces it; no versions kept).

### Live
- **Native app at /roomtune** (PR 57; docs PRs 58 and 59), for Hudson and anyone he ticks it for under People → Apps. One setup per speaker and room; each is private to its owner.
- **The same tool as the old page, in warbag's look:** play pink noise, record rounds at 3 spots, upload, see the room against the target, copy the suggested slider values, save presets, measure band width. Recordings are analyzed in the browser (Lossless included); only 55 numbers per recording are saved.
- **Saved to your account** after each change, confirmed by the server. **Import setups** reads the old page's export file. **View link** per setup for anyone without an account.
- **Fill from a screenshot** on a new setup reads the speaker app's EQ screen, using Mosey's Anthropic key.
- **Record on this phone** (step 2): open the setup on Phone B and record each spot on the page instead of in Voice Memos; then **Save as Round N** in step 3. It asks the browser to turn voice processing off and says if it didn't. Same accuracy as Voice Memos, one less step. Spots wait on that phone (numbers only) until saved or discarded.

### Left (Hudson)
1. **Try it on your phone in Safari**, including a Voice Memos upload, Fill from a screenshot and **Record on this phone** (automated tests use Chromium with a simulated mic; screenshot reading has no automated test because it calls Claude). For the recorder: does Safari ask for the mic, does it say voice processing is off, and does a round recorded here look like one from Voice Memos at the same spots? Done on 2026-11-25: imported the old setups, made the old claude.ai page private.

### Next (needs Hudson's go)
- **Paused** (Hudson, 2026-12-01). The native iPhone recorder (measurement mode, the real accuracy win) is on hold: no Swift for now. When Room Tuner resumes: your Safari try above, then the quick test or the native recorder. Roadmap in docs/ROOMTUNE.md.

## Jot (sticky notes)

### Live
- **Native app at /jot** (PR 76, 2026-11-25): the old Stickies, renamed. Notes with colours and labels (Important, Urgent, Later), your own order or By label, a 30-day Trash, Import from Stickies. For Hudson and anyone he ticks it for under People → Apps; notes are private to their owner.
- **The board, rebuilt toward the old Stickies** (Hudson's screenshot and four steps, 2026-12-01; old layout in warbag's calm look):
  - **The card** (PR 102): the label as a tab on the top edge, × to move to the Trash, colour dots, a red corner when due; one column on a phone, 2 on tablet, 3 on desktop.
  - **Writing on the card** (PR 108): tap the text to write; Reminder and Label open inside the card; New note adds an empty card on top (dropped if left empty). The note's own page stays for reminder emails and old links.
  - **Sizes and fonts** (PR 111): Style sets Normal, Wide or Tall and Plain, Typewriter or Handwriting. Migration `0030_jot_style.sql` (existing notes are Normal and Plain).
  - **Drag to reorder** (PR 112): drag a note by its tab (··· when unlabelled); **Tidy up** closes gaps left by wide notes; Reorder stays for tap and keyboard.
- **Reminders by email** from a GitHub Actions schedule (`CRON_SECRET` in Vercel and GitHub; first good run 2026-11-25, PR 78). It asks for every 5 minutes but GitHub runs it every 5 to 9 hours, so emails can be hours late (Hudson, 2026-12-01: fine for now; an outside scheduler is the fix if that changes).
- **Snooze** (PR 98): a due note offers In an hour, Tomorrow at 9 AM or No reminder (on the card under Reminder, and on the note's page, where the email links).
- **Texting** on hold until it's built once for all of Hudson's projects (2026-12-01).

### Fixes (PR 197, 2026-12-11)
- An older copy can't overwrite newer text (Load the newer copy / Save this one instead; Jot keeps no versions, so saving replaces the newer copy). Reminders that run late are sent marked "Late reminder", never dropped.

### Left (Hudson)
1. **Try it on your phone in Safari:** write on a card with the keyboard up, drag a note by its tab with a finger, set Wide or Handwriting, and set a reminder a few minutes ahead (expect the email hours late, see above). There are no old Stickies notes to import.

### Next (needs Hudson's go)
- The board steps are done. The rest of Jot's roadmap is in docs/JOT.md: share a note or a set with a person or group, search, and (parked) notes that run an action at a time. Texting waits for shared texting.
- **For the main Warbag chat** (shared code, not changed here): the shared header is `max-w-2xl`, narrower than the Jot board on desktop.

## Twang (songwriting)

- **Live for Hudson** at /twang (PR 159, 2026-12-09): songs, folders, Trash with Delete forever, section buttons and syllables per line. Uses Gyfte's "cards and pills" look (PR 162). **Word help** (PR 161): Look up a word for its syllables, rhymes, close rhymes, meanings and synonyms, from bundled lists (CMUdict, Open English WordNet); only the one word goes to warbag's server, lyrics never leave the page. **Voice memos** (PR 165): recordings on each song (MP3, M4A or WAV up to 4 MB, private Blob, owner-only playback). **Master Writer import** (PR 167): Songs → Import opens the export zip on the device and imports song by song (no folder; re-import skips songs already imported). Hudson ran his import on 2026-12-09 and it looks good. **Workspace** (PR 171, step 1 of 4 of the Song Writer rebuild, WRB-20261209-01 v2): Folders | Songs | song | Words panes on wide screens (phone keeps stacked screens), an always-on Words panel with search that keeps its last result, a Rhymes button at the picked word, short section buttons (V1 V2 PRE CH BR OUT), and day and night following the device. **Written dates** (PR 173): a written year and optional month per song, set on the song or many at once (/twang/dates); rows show Written or Added dates and an audio mark with the recording count; sort (Recently edited, Written date, Title) and a Has audio filter (now under the Show menu, PR 190). The workspace fills the window on desktop; only the panes scroll (PR 176). Flaky Gyfte and admin end-to-end tests fixed (PR 174). **Datamuse word help** (PR 178): look-ups ask Datamuse first (only the looked-up word, from the server, 2.5s timeout, nothing stored), with labelled fallbacks to warbag's lists, Datamuse's sound guess rhymed locally, a compound split and a spelling guess; Rhymes / Synonyms / Definition tabs, a syllable filter and "This line: N". Datamuse key: Hudson added it in Vercel Production as DATAMUSE_API_KEY (2026-12-11); Twang sends it as `k` on every request (PR 207), so Datamuse keeps working after 2027-02-01. Refusals are logged with status and query type only. **More word tools** (PR 180): starred words (per person, a Starred only filter and list), a Phrases tab (phrases, rhyming phrases, a spelling word family) and Rhymes / Wider / Widest reach. The Song Writer rebuild's four steps are done. Datamuse rhymes keep only real words, dropping names and Roman numerals (PR 182). **Versions** (PR 185): earlier drafts kept about every 10 minutes while editing, readable and restorable from the song pane; a restore keeps the current text first. **Once-over** (PR 190, Hudson asked for a full bug and UX pass): no stale copies (the server refuses a save from an older copy and offers Load the newer copy or Save this one instead), failed saves are kept and offered back, songs in a deleted folder save into no folder, one Show menu for order and audio. Ask AI waits on Hudson. Twang may break the warbag rules listed in DECISIONS. Recording playback works in iPhone Safari on live (Hudson, 2026-12-12). **Notes import** (PR 223): Import also takes Apple Notes (through an iPhone Shortcut, steps on the Import page) and text files; every import goes into its own folder ("Master Writer", the zip's name, or "Imported"). Not yet tried: the Shortcut on Hudson's iPhone. Ideas to confirm with Hudson: adjustable column widths on desktop, a Google Drive import. Docs: docs/TWANG.md.

## Gyfte

**Paused from 2026-11-22 for Christmas; reopened 2026-11-30 for one review round** (Instinct's WRB-20261130-02: 8 bugs and 5 look suggestions, all Gyfte). **In use by the family since about late November** (Hudson, 2026-12-12; earlier notes here that it wasn't open yet were wrong). Since the pause it has also picked up the hub's changes: app-first branding (family see "Gyfte", not warbag), share-link previews, its own tab letter.

### What's live

- **Gyfte before family** (PR 200, 2026-12-11): family-link sign-ins can't import, delete gifts or Add to a year; Start my list from a family link offers "Email me a sign-in link" instead of an error; dead family and share links show a plain page; Copy says when it fails (one shared CopyButton); a moved list keeps claims hidden from its old recipient.
- **Gyfte, everyday:** three tabs: My list (yours and your kids'), Family (opens your family group), I'm getting (your claims). Lists for Christmas and birthdays; one add box, bulk add, star, I received this, History (read-only after the date plus 14 days, "Edit history" to change), reuse gifts across years: "Add gifts from 2025" on a current list, "Add to 2026" on a past one (owner or a co-parent; 2026-12-02).
- **Manage list** (PR 125, live 2026-12-02): on your own list, everything for changing it (sharing, who it's for and date, Add to {year}, Move to someone else, Delete) is in one closed **Manage list**; the "Shared with …" line stays visible above it. Viewing someone else's list is unchanged (admins find Move inside Manage list).
- **Words** (PR 7 of the plan): "Undo received" on a received gift; an empty list reads "No gifts yet." everywhere.
- **The claim moment** (audit round 3): claim buttons are 48px, and a screen reader hears the claim, Undo and "Gift added" once the server confirms.
- **Family page rows** (PR 5 of the plan): one link and at most one button per person, statuses outside links, other people's empty lists read "No gifts yet", earlier years under one "Past years" (also on the family link).
- **A gift's form** (PR 4 of the plan): More on a gift shows Name, Link and Notes; size, color and price are under one "Size, color, price" that opens by itself when one has a value.
- **Gyfte, family:** family groups (year › people › lists, kids nested under parents, joint kids' lists); names open their list, or their latest earlier one; rows show every gift and how many are received ("15 gifts · 11 received", PR 96); a joint "(together)" row stays when only an earlier joint list exists. Claims are never shown to the person a list is for. Organizer tools are under Manage on each page.
- **Kids' parents** (PRs 92, 93, 96): **Change parents** removes a parent, yourself included, as long as one parent of either kind stays; lists they started move to the next parent with an account, or, if none has one, an admin keeps them until a parent without an account joins and is connected. **Admins** see every kid in the family (Manage → Kids) and can also add a kid under a parent without an account (without becoming their parent), merge a kid entered twice, and delete a kid with their lists. **Parent without an account:** name a parent who hasn't joined, and the kid shows under them ("No account yet"); an admin connects them, before or after they join, under **People who haven't joined** (PR 110, live: one Connect per person, by family member, by email, or for a kid's name-only lists, by kid); a kid's parent who isn't an admin can connect them once they've joined. Placeholders manage nothing.
- **Move to someone else** (PR 93, admins only, Hudson's call): on a list, move it to a member, a kid, kids together or a name. Gifts, claims and date stay; edit rights follow the new person; a second list for the same day is refused.
- **"Quiet shop" look** (PR 94, Hudson picked option A): a berry Gyfte colour for gift actions only; "I'll get this" filled, "You're getting this" outlined with Undo, "Claimed by …" dashed; price chips; store as "Target ↗"; received gifts in a "Received" tray. **Show pictures from links** on Account, off by default: a small picture from the shop's page beside each linked gift, served from warbag's own address (PR 99; before that shops refused it and nothing showed). Hudson saw J.Crew pictures on live (2026-12-01); a shop that blocks servers shows no picture.
- **Getting people in:** a family link for the group chat (all years, names and wanted gifts, never claims). "This is me" emails that person a one-tap sign-in link back to the list they had open. After the tap the page becomes one "Check your email" step with Send it again (warbag PR for round 1 of the audit, 2026-12-03). "Ask to join" takes a name and email; Hudson taps Add or Decline under Manage (a count shows beside Manage). **PR 123 (live 2026-12-02):** Add now emails them (since PR 136, their personal link) ("We'll email you when you're in"); names on the family link that haven't joined (a parent without an account, lists under just a name) get their own "Ask to join", and adding that request connects them to everything under the name in the same step.
- **Import:** upload the gift sheet (.xlsx), review per tab (me, someone in the group, a kid, kids together with split rows, just a name, skip), pick the group, import. The review checks existing lists for whoever each tab is mapped to, and (PR 96) skips any gift already in the family for the same people that year whatever the mapping, reusing kids already there by name; rows with no year heading start unticked; the importer keeps "Can edit" on kids' lists it makes for another parent (PR 92). Afterwards, name-only lists show under "People who haven't joined" (PR 110) with one Connect for every year at once.
- **Sample family** with View as, for trying things without real data (Hudson deleted it; gone as of 2026-12-12).

### Left (Hudson)

Member-experience plan: `docs/GYFTE-UX-PLAN.md`. All of it is live (L3, "Send sign-in emails", is replaced by texting personal links): PR 1 (123), PR 2 (125), PR 3 (121), PR 4 (127), PR 5 (129), PR 6 (122), PR 7 (131). Also live 2026-12-03 from the audit (WRB-20261202-01): "Check your email" after This is me and "Send a new code" (PR 128), 48px claim states read out to screen readers (PR 130), and sign-in that waits for the page (PR 132). Still open: the production count of lists saved as Named or Off.

1. **Look at the new gift rows on your phone** and try "Show pictures from links" on your own lists (Account). Mockups and screenshots, made-up data: project files `gyfte-review-fixes-2026-12-01/` (also sent with WRB-20261130-03).
2. **Fix the kids imported under you** (PR 96 is live, merged 2026-12-01): for Eleanor and Genevieve, add Allison and Elliot as parents without an account, then "Remove yourself as parent" (you keep their lists until one of them joins). Add Lennox under Bethany with "Under a parent without an account". Then, once PR 110 is merged, under **People who haven't joined**: connect Allison and Elliot to the accounts they already have from Mosey (in the picker under "Has an account, not in this family yet"; nothing is emailed), and connect the name-only "Lennox" row to the kid Lennox.
3. **Check it on your phone in Safari** (Hudson, 2026-12-03: "the iPhone steps need to be done later"). Nothing from PRs 121 to 132 has been tried on a real iPhone; automated tests only emulate one in Chromium. Steps, each with a check:
   1. **Sign in, slow and fast.** Signed out, open warbag.rodeo/sign-in, type your email straight away and tap Send code. You should land on the code step, and the address bar should never show your email. Tap **Send a new code**: "New code sent" shows and only the newest code works.
   2. **This is me.** Signed out, open the family link, tap This is me on your own name. You should see **Check your email** (your address isn't shown). Open the email in Mail, tap the link, and you should land on the family page in Safari. Try it once from the Gmail app too: note whether the link opens in Gmail's own browser.
   3. **Family page.** Each person is one tap; your row says Start my list if you have none; "No account yet" isn't a link; someone else's empty list reads "No gifts yet"; earlier years are under Past years (only once there are more than two).
   4. **A gift.** On your list, More: Name, Link, Notes, with Size, color, price folded (open by itself when one is filled). Save keeps everything. I received this, then **Undo received**.
   5. **Claim.** On someone else's list: I'll get this, then You're getting this with Undo; the row shouldn't jump.
   6. **VoiceOver** (Settings, Accessibility, VoiceOver): claim a gift and add one; it should say "You're getting …" and "Gift added."
   7. **Personal links** (PRs 134 to 136), on a test family, not the real one (opening someone's link or tapping their name takes it for that phone; Replace undoes it). Family → Manage → Personal links → **Text link**: Messages opens with the note and their link, nobody picked. Open that link in a private Safari tab: "Hi, {name}", tap **Open my gift lists**, you should see "You're in…"; warbag.rodeo/home should ask you to sign in. Then **Replace** their link: that tab is signed out and the old link says it isn't working.
   8. **First tap** on the test family's link, private tab: This is me on someone who has never signed in lets you straight in; the same tap from another browser shows Check your email.
   Earlier check (2026-12-01, 22 pages at iPhone size in Chromium, made-up data): all text passes; five kinds of tap target under 44px were fixed in PR 109.
4. **Run, or finish, the real import** of "2025 Ford Family Christmas Gifting": pick the family group and go tab by tab. Then connect any name-only lists under "People who haven't joined".
5. ~~Go / no-go, then share the family link~~: the family has been using it since about late November.

### Known issues

1. **No email to Hudson for join requests:** only the count beside Manage on the family page.
2. **Admin group page** lists everyone on warbag with a checkbox; needs search once the family is all in.
3. The Connect button has no browser test (its rules are covered by database tests).
4. Link pictures depend on each shop's page: J.Crew confirmed on live (2026-12-01); others, Amazon especially, not yet tried. Reported 2026-12-01: no pictures showing on a list. The picture route streams (PR 118), a "no picture" answer is checked again after a day instead of forever, and Vercel's logs say per gift whether the page offered no picture or the shop refused the picture (`gyfte picture:` lines, shop host only).
5. Non-admins who add a kid always become that kid's parent; only admins see "Under a parent without an account". Hudson chose to keep it (2026-12-01, option A); Add a kid now says so and points to an admin (PR 104).
6. Preview deployments can't send sign-in codes and sit behind Vercel's own login, so a preview can't be tested signed in. Hudson to decide (2026-12-01).

### Later (parked)

- Turn off the family link once everyone has an account.
- Request-a-group for non-admins; uploaded photos; list/grid view; drag to reorder; per-person monograms (WRB-20261130-02, not picked); Chirk gift-exchange link; screenshot import.

## Waiting on

- App packages kept somewhere permanent (Hudson); old app data exports when each app is rebuilt.
- **Reviews by a person:** PRs 66 to 99 haven't been read by hand.
