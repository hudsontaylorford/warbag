# Roadmap

Order of work. Each step is approved by Hudson before it starts.

**Now (2026-12-13):** Mosey and Gyfte are live with the family (Mosey's trip is Dec 17 to 24). The next priority is after-trip Mosey work, in an order set by what the family hits. Twang, Jot and Room Tuner are Hudson only; Room Tuner is paused. Where each app stands: STATUS.md.

1. **Foundation** (done: sign-in, access rules, launcher, people and access screens; launcher redone as the text-only Masthead with bare page letters in PR 67, 2026-11-24; app-first branding, link previews and more than one admin, 2026-11-27): Vercel project + Neon, Better Auth sign-in, users / groups / grants / share links, app registry (one list of every app: name, icon, URL, native or external, who can see it), public homepage, signed-in launcher, admin for invites and access, shared UI primitives.
2. **Gyfte** (gift lists): **in use by the family** since about late November (Hudson, 2026-12-12). Paused 2026-11-22, feature-complete for Christmas 2026; reopened 2026-11-30 for one review round (WRB-20261130-02, PRs 92 to 94); later fixes PRs 200 and 215. See STATUS.md. Done: lists and items, sharing and claims, bulk add, spreadsheet import into a group with who-is-who and kid splitting, family groups with a sample family and View as, kids under parents with joint lists, family link with "This is me", ask to join (Hudson approves), connecting name-only lists to people, My list / Family / I'm getting; changing a kid's parents and deleting a kid, parents without an account (claimable when they join), admin-only "Move to someone else", the "Quiet shop" gift rows and optional pictures from links. Next: Hudson's decision on lists still set to Named or Off claims (after a read-only count), his iPhone checks and tidying the imported kids (STATUS.md); turn off the family link once everyone has an account. Later: request-a-group for non-admins, uploaded photos, list/grid view, drag to reorder, per-person monograms, Chirk gift-exchange link, screenshot import.
3. **Mosey** (trip planner): **current priority** (Hudson, 2026-11-22). **Family trial under way** since Dec 1 (Ford Christmas Trip, Dec 17 to 24); see STATUS.md.
   - **Done (PRs 28 to 214):** trips, Plan and Ideas; money math, expenses and settle-up; receipts with AI drafts and paper-receipt rules; day cards; typed "When"; Ideas layout; stop status; who's going (opt-in per stop); kids (adults-only splits); meals; competing options; reordering; co-organizers and people managers; settings that save themselves; one editor at a time; getting people in (invite by email, trip link with Join this trip, join and edit without signing in, Ask to join from a trip's page, requests at the top of the trip); a way back from every page; the trip one line per day (replacing the calendar), Morning / Afternoon / Evening headings, a per-day "Staying" line; link previews; Manage beside the tabs; a contrast and tap-target check; one Reorder for the Plan, wider desktop pages, pre-trip fixes, linking people on join, audit fixes (PR 214).
   - **After the trial, candidates (each needs Hudson's go; order to be set from what the family hits):**
     - Place search (reuse Crewmaxxing's Google Places autocomplete, with typed text always allowed).
     - AI quick capture ("Dinner Friday at 7 near the rental") and "build a trip" from pasted notes, screenshots or sheets: Describe → Preview → Confirm, nothing saved until a person approves.
     - Hard commitments and deadlines on the plan (van return at noon), later reminders.
     - A shareable day or whole-trip schedule: printable view, copyable update, optional calendar (.ics) feed. Nothing sent automatically.
     - "What's changed" since you last looked.
     - Lodging by night: done as a per-day "Staying" line (2026-11-27); room-by-room assignments only if real use needs them.
     - A swipe-between-days screen (from WRB-20261127-02), only if the one-line-per-day list isn't enough.
     - Saving a "join without signing in" member by email, so they can sign in on another phone: done (2026-12-01, PR 116).
     - Meal duties and a short shopping list on a group meal (opt-in, never required).
     - An estimated cost on a stop, kept apart from real expenses (never double counted).
     - Suggestions from people without an account (reviewed by an organizer; never Money access).
     - Same-named groups told apart in pickers (member counts), and a deliberate cleanup of the duplicate "Ford Family" group.
     - Email the owner when someone asks to join (today: the notice on the trip).
4. **Room Tuner** (room EQ from phone recordings): **live** at /roomtune since 2026-11-23 (PRs 57 to 59; see STATUS.md). Recording on the page itself ("Record on this phone") shipped 2026-12-01. Hudson still tries it in Safari (STATUS.md). **Paused** after that (Hudson, 2026-12-01); the native iPhone recorder is on hold (no Swift for now). When it resumes: the quick test (a guided measurement track) or the native recorder, per docs/ROOMTUNE.md. Each needs Hudson's go.
5. **Microsites and presentations:** hosted pages at stable URLs, private, group-shared or public link, listed in the launcher.
6. **Jot** (sticky notes; the old Stickies, renamed by Hudson 2026-11-25): **live** at /jot since 2026-11-25 (PR 76) with notes, colours, labels, reminders by email, Trash and import from the old app. On 2026-12-01: snooze, and the board rebuilt toward the old Stickies (label tabs, writing on the card, sizes and fonts, drag to reorder; PRs 98 to 112). Hudson still tries it on his phone (STATUS.md). Its own next steps are in docs/JOT.md (sharing, search); texting is on hold until shared texting exists. Each needs Hudson's go.
7. **Twang** (songwriting; named by Hudson 2026-12-01): **live** at /twang since 2026-12-09 (PRs 159 to 223), private to Hudson: songs, folders, a Trash with a guarded Delete forever, section buttons, syllables per line, word help (Datamuse first, warbag's bundled lists as the fallback), starred words, voice memos (up to 4 MB each), imports from Master Writer, Apple Notes (an iPhone Shortcut) and text files, a four-pane workspace, written dates and version history. Next, per docs/TWANG.md: ideas to confirm with Hudson, adjustable column widths on desktop and a Google Drive import; later, sharing a song, co-writing, Ask AI (word suggestions only) and recording in the browser. Each needs Hudson's go.
8. **Fitness** and **nutrition:** replace Fitbod and calorie tracking. Private by default, exportable.
9. **Apartment watcher:** rebuild with a separate scheduled worker.

External links in the launcher from day one: **Chirk** (chirk.fyi) and **Crewmaxxing / CMX**.

**Launcher and look, next round** (each needs Hudson's go):
- Each person can show, hide and reorder their own apps.
- Personal bookmarks: anyone can add any site or URL to their launcher.
- The look is settled (see docs/DESIGN.md): the text-only Masthead, bare letters with no tiles, no slogans or decorative marks.
- **Polish pass** (2026-11-24): done, including the Manage link beside Plan / Ideas / Money (2026-11-28).
- **Contrast and tap-target check:** done for Mosey and sign-in (2026-11-28); Gyfte done 2026-12-01 (all text passed; tap targets fixed in PR 109).
- Back pocket: "press and arrive" motion (a tapped launcher row settles into the app's header), off under reduced motion.

**Sign-in and accounts** (Hudson, 2026-11-23; each needs Hudson's go):
- **Signed-in devices** on Account: every active sign-in (browser or app, started, last used) with Sign out for each. Shows where sign-ins come from and ends ones you don't recognize.
- **Passkeys:** Face ID / Touch ID sign-in alongside email codes; no passwords (Better Auth passkey plugin).
- **Assistant access** (Instinct, agent browsers): today an agent can have its own non-admin account and be a trip's co-organizer (Hudson, 2026-11-23); the account is marked **Assistant account** and can't be made admin (PR 201). Later: a dedicated assistant identity with revocable tokens and an audit trail, so it needn't sign in by email code on every run (an agent's browser starts from a fresh profile each run). For read-only review, a Mosey trip link (`/m/…`) needs no sign-in.

Later: Chirk integration. (Email from warbag.rodeo is live since PR 151.)
