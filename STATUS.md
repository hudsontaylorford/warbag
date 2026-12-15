# Status

**2026-12-13.** Everything below is live at https://warbag.rodeo.
- **Mosey:** the family trial is under way. The family has had the Ford Christmas Trip link since Dec 1; the trip is Dec 17 to 24.
- **Gyfte:** in use by the family since about late November (Hudson, 2026-12-12).
- **Twang, Jot and Room Tuner:** Hudson only. Twang is the most active; it imports Apple Notes and text files since PR 223.
- **Room Tuner** is paused (Hudson, 2026-12-01).

(last change: PR 231)

**Where things are:** next and later in ROADMAP.md. Why in docs/DECISIONS.md (newest first). Words in docs/LANGUAGE.md. Look in docs/DESIGN.md. Per app: docs/TWANG.md, docs/JOT.md, docs/ROOMTUNE.md, docs/GYFTE-UX-PLAN.md. Starting a new chat: CLAUDE.md.

## Platform

- **Sign-in:** invite only, email code or link; says so plainly when no code arrives. "Send code" waits for the page (2026-12-03). Sign-in invites for existing accounts, 3 an hour (PR 145). Save with your email for link-only members (PR 116). Safe redirects, no tabs or line breaks (PRs 201, 210).
- **Family-link sign-ins:** open Gyfte for one family only. This is me always emails a sign-in link (first tap wins is off, PR 144). Personal links with Text link and Replace.
- **Access:** People with groups, app access, **people managers** and **admins** (never yourself, a guest or sample person; always one admin). Admins never open anyone's lists, notes or trips. App first: people with one app see only that app (2026-11-27).
- **Launcher:** the text-only Masthead (PR 67); bare letters per page (G, M, R, J, T, P, A; W is warbag). Link previews in each app's look, never naming warbag. Every page has a "‹" link back.
- **Email from warbag.rodeo** (PR 151): SPF, DKIM and DMARC pass; sender name per app. One branded layout for all emails (PR 142). This is me email uses a short warbag.rodeo/in/… link (PR 148).
- **Assistant account** (Instinct): its own non-admin account, a people manager, co-organizer on trips Hudson picks. Marked **Assistant account**, so it can't be made admin (PR 201, done 2026-12-11).
- **Database retry** (PR 186): Neon waking or dropped connections are retried instead of an error page. A connection that drops mid-query can't crash the server (PR 210). Neon Free sleeps after 5 idle minutes; Hudson keeps the free plan.
- **Security fixes:** the full audit (PR 201), its follow-ups (PR 210), the overnight audit fixes in every app (PRs 212 to 216), and editors that can't be typed in until the page is live (Jot PR 219, Twang PR 220).
- **Link preview pictures** are never cached: every preview (Gyfte, Mosey, Room Tuner) is sent private, no-store from the shared card, and a test makes new ones follow (PR 231).
- **Error pages:** a root error page (Try again) and a not-found page (PR 201).
- **Deploys:** the build's database step uses `DATABASE_URL_UNPOOLED` and releases the migration lock (PR 115).
- **How we work** (2026-12-04): one main chat (`warbag · main`) and lane chats per app; lanes open PRs, the main chat tests and merges. CLAUDE.md "Working in several chats", `docs/WORKING-MODEL.md`.

**Left (Hudson):**
- Email checks (check): a sign-in code reads from "warbag" with preview "It works for 10 minutes."; Resend click and open tracking off; send one sign-in invite from a "Not signed in yet" account and check Resend and the inbox; the real-address test of the branded emails (light and dark on iPhone).

**Known issues:**
- The database retry hasn't been seen against a real cold Neon compute; Vercel runtime errors will show whether "Could not validate the database schema" stops.
- Preview deployments can't send sign-in codes and sit behind Vercel's login, so previews can't be tested signed in. Hudson to decide.
- Reviews by a person: PRs 66 to 99 haven't been read by hand (each passed lint, types, build and tests).
- Old app sources are in Drive "Warbag — Project Archive"; app data exports come when each app is rebuilt (check).

**Next (needs Hudson's go):** show, hide and reorder your own apps; personal bookmarks; signed-in devices; passkeys; a dedicated assistant identity. Parked: "press and arrive" motion. See ROADMAP.md.

## Mosey

**Live:**
- **Plan:** the trip one line per day, then one card per day with area, tag, members-only **Staying**, Morning / Afternoon / Evening headings, Today marked, past days collapsed. One **Reorder** for the whole Plan (PR 194; works on Hudson's iPhone). TBD meals sort at their meal's usual hour (PR 192). Wider pages from 1024px; a stop's More is **Edit**, "More for this day" is **Day options** (PR 193).
- **Weather** (PRs 226, 227, 2026-12-15): each day card shows "Clear · 43° / 32°" for members (Open-Meteo, free, no key), for the day's area, else the trip's Where. "Hillsdale, NY" matches the right town; a Where naming several places isn't looked up; a travel-day area "A → B" uses B. Nothing shows on any doubt or failure, and never on the trip link. Failures log as "mosey weather:" lines (no place names). On the Ford Christmas Trip, Instinct set areas (New York Dec 17 and 24, Hillsdale Dec 19 to 22; Dec 18 and 23 travel days left blank) and ticked the van pickup stop Members only (2026-12-15). Trip-link preview images are no longer cached (PR 227). Organizers editing a stop whose notes look like a booking reference see "Notes are on the trip link. Tick Members only to keep them private." (a hint only, PR 230).
- **Stops:** typed "When" (7pm, Morning, TBD); status (Tentative, Inquiry sent, Confirmed, Booked); meals with "Who's handling it"; **Who's going** on stops that ask; **Options** ("ski, hike or spa"), each person picks one.
- **Ideas:** Food & drink filter; "Move to a day"; a pasted link is filed as a link.
- **Money:** expenses, payments already made, households, settle-up, frozen versions, change log. Kids are left out of splits unless ticked in, and never pay. Pre-trip fixes (PR 199) and audit fixes (PR 214): phone's date by default, a repeat payment asks first, impossible receipt dates treated as no date.
- **Receipts:** photo, then an AI draft, then a person checks and saves. Never guesses a date. The photo is saved before the AI reads it (PR 199).
- **Getting people in:** invite by email from Manage; the trip link (`/m/…`) with **Join this trip**; Ask to join from a trip's own address; requests at the top of the trip. "Join and edit, no sign-in" exists but is off on this trip: the trial uses **Ask to join**.
- **Linking people:** joining links the account to the one unlinked adult with the same name (PR 202). Instinct linked all nine adults on the trip by hand (2026-12-11); kids stay names only.
- **Roles and editing:** Member, Co-organizer, owner. One editor open at a time; Manage and Account save themselves. All text passes WCAG AA; tap targets at least 44px (2026-11-28).
- **The trip now:** Allison, Bethany, Claire, Ellen, Elliot, Graham, Greg, Kim, Molly (co-organizer) and Hudson. Staying is set for Dec 17 and Dec 23; the two overnight stops are Members only.

**Left (Hudson):**
- Optional: Staying for Dec 18 to 22 (the stops mention the Hillsdale house but not who sleeps where).
- Nudge Graham and Kim (invited Dec 5, not signed in yet) (check).
- Not yet checked anywhere: a real iPhone beyond Reorder; the "No code?" wording after Send code; the "you've been added" email arriving.

**Known issues:**
- Members added through a whole group aren't linked on join.
- Nobody is emailed when someone asks to join; the owner sees "N asking to join".
- Inviting new people needs an admin or people manager (by design).
- Flooding a trip's page with join requests shows the trip exists; accepted, since the address can't be guessed.
- A hydration warning on Manage's `<details id="manage">` (from PR 90, seen in dev). Hudson to decide.

**Next (needs Hudson's go):** after-trip candidates in ROADMAP.md, in an order set by what the family hits.

## Gyfte

**Live:**
- **Everyday:** My list, Family, I'm getting. One add box, bulk add, star, **I received this** (PR 157) with Undo received, History, "Add gifts from 2025" and "Add to 2026". **Manage list** holds sharing, date, Move and Delete (PR 125). Edit gift sheet (PR 156).
- **Look:** "cards and pills" (PR 140) and the "Quiet shop" claim states (PR 94). Show pictures from links, off by default (PR 99). On someone else's list: "Sam can't see what's claimed or by whom." (PR 153).
- **Family:** year, people and lists, kids under parents, joint lists, Past years. Claims are never shown to the person a list is for.
- **Kids' parents:** Change parents, parents without an account (claimable, connected under **People who haven't joined**, PR 110), admin tools to add, merge and delete kids. Admin-only **Move to someone else** (PR 93).
- **Getting people in:** the family link, This is me, Ask to join (Add emails their personal link), personal links.
- **Import:** the gift sheet (.xlsx), tab by tab, skipping gifts already there (PR 96).
- **Before family** (PR 200) and audit fixes (PR 215): family-link sign-ins can't import or delete; dead links show a plain page; personal links work across two families.
- The member-experience plan is all live (docs/GYFTE-UX-PLAN.md). The sample family is deleted.

**Left (Hudson):**
1. **iPhone checks in Safari** (nothing from PRs 121 to 132, 140 or 156 tried on a real iPhone):
   1. Sign in, typing straight away: lands on the code step, the address bar never shows your email. **Send a new code** works.
   2. This is me from the family link: **Check your email**; the link opens the family page (try Mail and Gmail).
   3. Family page: one tap per person, "No account yet" isn't a link, "No gifts yet", Past years.
   4. A gift: More opens Edit gift with the keyboard up; Size, color, price folds; I received this, then Undo received.
   5. Claim: I'll get this, then You're getting this with Undo; the row doesn't jump. The pinned personal link button clears the home bar.
   6. VoiceOver says "You're getting …" and "Gift added."
   7. Personal links on a test family: Text link opens Messages; the link signs in; Replace signs that phone out.
   8. Show pictures from links on your own lists (Account).
2. **Tidy the imported kids:** for Eleanor and Genevieve, add Allison and Elliot as parents without an account, then Remove yourself as parent. Add Lennox under Bethany. Then under **People who haven't joined**, connect Allison and Elliot to their Mosey accounts and the name-only "Lennox" to the kid.
3. **Claims set to Named or Off:** decide whether to move them to Anonymous after a read-only count on production (docs/DECISIONS.md).
4. Finish the real import of "2025 Ford Family Christmas Gifting" and connect name-only lists (check).
5. Molly's earlier Received mark can be undone if it was a mistake (check).

**Known issues:**
- No email to Hudson for join requests; only the count beside Manage.
- The admin group page lists everyone with a checkbox; needs search once the family is all in.
- The Connect button has no browser test (database tests cover its rules).
- Link pictures depend on each shop; J.Crew works, Amazon not tried. Vercel logs say why a gift has none (`gyfte picture:`).
- Non-admins who add a kid become its parent (Hudson kept this, 2026-12-01).

**Next (needs Hudson's go):** turn off the family link once everyone has an account. Parked: request-a-group, uploaded photos, list/grid view, drag to reorder, monograms, Chirk gift-exchange link, screenshot import.

## Twang

**Live** (private to Hudson, PRs 159 to 223; docs/TWANG.md):
- **Songs:** folders, Trash with Delete forever, section buttons (V1 V2 PRE CH BR OUT), syllables per line. "Cards and pills" look (PR 162), day and night follow the device.
- **Workspace** (PRs 171, 176): Folders, Songs, song and Words panes on wide screens; stacked screens on a phone.
- **Written dates** (PR 173): year and month per song, set one by one or at /twang/dates. The **Show** menu sorts and filters With audio (PR 190).
- **Word help:** Datamuse first with warbag's bundled lists as fallback (PR 178); the key is live (PR 207). Rhymes, Synonyms, Definition and Phrases tabs, starred words, Rhymes / Wider / Widest (PR 180). Only the looked-up word leaves the page.
- **Voice memos** (PR 165): MP3, M4A or WAV up to 4 MB, owner-only. Playback works in iPhone Safari (Hudson, 2026-12-12).
- **Versions** (PR 185): drafts kept about every 10 minutes; restore keeps the current text first.
- **Saving:** no stale copies, failed saves offered back (PR 190); no lost edits when switching songs (PR 216); nothing typed before the page is live (PR 220).
- **Import:** Master Writer zip (PR 167; Hudson's import done 2026-12-09); Apple Notes through an iPhone Shortcut and text files (PR 223). Each import goes into its own folder.

**Left (Hudson):**
- Try the Apple Notes Shortcut on your iPhone (steps on the Import page).

- Twang may break some warbag rules; docs/DESIGN.md lists which.

**Known issues:** none known.

**Next (needs Hudson's go):** to confirm: adjustable column widths on desktop, a Google Drive import. Later: Ask AI (word suggestions only), sharing a song, co-writing, recording in the browser.

## Jot

**Live** (Hudson only, PR 76; docs/JOT.md):
- **Notes:** colours, labels (Important, Urgent, Later), your own order or By label, a 30-day Trash, Import from Stickies.
- **The board** (PRs 102 to 112): the label as a tab, writing on the card, Style (Normal, Wide, Tall; Plain, Typewriter, Handwriting), drag to reorder by the tab, Tidy up.
- **Reminders by email** from a GitHub Actions schedule; emails can be hours late (fine for now). Snooze (PR 98). Late ones are marked "Late reminder" (PR 197); each is claimed once, never sent twice (PR 212).
- **Saving:** an older copy can't overwrite newer text (PR 197); nothing typed before the page is live (PR 219).

**Left (Hudson):**
- Try it in Safari on your phone: write with the keyboard up, drag by the tab, set Wide or Handwriting, set a reminder a few minutes ahead.

**Known issues:** the shared header is narrower than the board on desktop (shared code, main chat).

**Next (needs Hudson's go):** share a note or a set, search. Texting waits for shared texting.

## Room Tuner

**Live** (Hudson and anyone he ticks it for; docs/ROOMTUNE.md):
- **/roomtune** (PR 57): pink noise, rounds at 3 spots, the room against the target, slider values, presets. Analyzed in the browser; only numbers are saved.
- **Record on this phone**, Fill from a screenshot, Import setups, a View link per setup.
- **Fixes:** a view link stops when the owner loses access; an older copy can't overwrite a newer one (PR 198); saves before leaving the Tuner (PR 213).

**Left (Hudson):**
- Try it in Safari on your phone: a Voice Memos upload, Fill from a screenshot, and Record on this phone (does it ask for the mic and say voice processing is off?).

**Known issues:** none known.

**Next (needs Hudson's go):** **paused** (2026-12-01). When it resumes: the quick test or the native recorder (no Swift for now).

## Drive, "Warbag — AI Handoffs"

- Latest Claude note: **WRB-20261130-03** (status and full roadmap). Jot: **WRB-20261201-02**. Twang rebuild plan: WRB-20261209-01 v2.
- Instinct: WRB-20261130-02 (Gyfte, handled in PRs 92 to 94); earlier WRB-20261123-02, WRB-20261127-01, WRB-20261127-02.
- WRB-20261130-01 is reserved for an unpublished addendum. The next free ID is in "00 — AI Projects Handoff Index" (AI Projects folder).
- Screenshots of every Mosey page, made-up data: "Mosey · All pages · current (after PR 90, 2026-11-28)".
