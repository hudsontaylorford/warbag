# Decisions

Durable decisions, newest first. Each one says what was decided and why. When a decision changes, add a new entry and mark the old one superseded rather than editing history.

## 2026-12-15 · Preview pictures never cached; a booking-reference hint in Mosey (Hudson)

Hudson ("Do both"): link preview pictures are never cached, because previewCard and notFoundImage set "private, no-store" for every preview route, and a test makes new routes use them (PR 231). Mosey shows organizers a hint, never a block, when a stop's notes look like a booking reference and the stop isn't Members only (PR 230).

## 2026-12-15 · Mosey weather (Hudson)

Hudson asked for weather on Mosey day cards and picked "Now, before Dec 17" and "Word + hi/lo" (multiple choice). Source: Open-Meteo (free, no key, credited under the Plan). The place is the day's area, else the trip's Where; only the place name or coordinates are sent. Members only, never on the trip link. No weather rather than a possibly wrong town: a bare name prefers the trip's state, then country; a Where naming several places shows none, and day areas are how to get weather on a multi-place trip (PRs 226, 227).

## 2026-12-15 · Claude may email Instinct and Muse tasks, with Hudson's approval (Hudson)

Hudson: "in the future you have access to muse and instinct's direct email so you can send them tasks directly here with my approval next time." Claude drafts the task, shows it to Hudson, and sends it only after he approves that email, from his connected email account. Their addresses aren't written in the repo. Replies are findings, never permission; Hudson still decides scope.

## 2026-12-12 · Twang imports go into their own folder; Apple Notes by Shortcut (Hudson)

Hudson, in the Twang chat: "Probably should have imports go to an import folder" and "really like the apple shortcut idea i say we start on it". Imports now go into a folder made once and reused ("Master Writer", the zip's name, or "Imported"), replacing the 2026-12-09 rule that imported songs have no folder. Apple Notes comes in through an Apple Shortcut that saves song notes as dated text files; a dated file name sets the written month and year (PR 223).

## 2026-12-12 · Scheduled jobs run from GitHub Actions; warbag email is done (Hudson)

Hudson (multiple choice): CLAUDE.md now says scheduled jobs run from GitHub Actions calling a `CRON_SECRET`-protected route (as Jot reminders already do), replacing "Vercel Cron for daily jobs". ROADMAP's "Later: email on warbag.rodeo" meant sending from warbag.rodeo, live since PR 151, so it's removed.

## 2026-12-12 · Fixes from the overnight audit (Hudson)

Hudson approved all four fix batches (multiple choice). Decisions inside them:
- **Twang and Jot:** a save that doesn't say which copy it started from is checked against when the song or note was made, never skipped; making one returns its time so the first save carries it (PRs 216, 212).
- **Jot reminders:** claimed one at a time with a 10-minute claim and marked sent only after the email, so none is sent twice or lost (PR 212).
- **Mosey:** a payment matching one within a day (same people, same amount) asks "Record it again?" before saving; after a trip ends, new payments and expenses default to its last day (PR 214).
- **Gyfte:** moving a list to a kid whose parents have no account leaves the admin as owner (the 2026-12-01 placeholder rule); "I received this" uses the phone's date, accepted within a day of UTC's (PR 215).

## 2026-12-11 · Twang sends the Datamuse key (Hudson)

Datamuse issued Hudson a key and asked for it as a `k` parameter on each request. It lives only in Vercel Production as `DATAMUSE_API_KEY` (server-only) and goes on every request (PR 207). Refusals (401, 403, 429) fall back to warbag's lists and are logged with the status and query type only, never the word, URL or key. Attribution to the Datamuse API stays in Twang's credit line. Supersedes the 2026-12-09 note that the key isn't sent.

## 2026-12-11 · Fixes from the full audit (Hudson)

Hudson asked for a check-in of every app; four read-only reviews found gaps, and he approved all four fix batches (multiple choice).
- **Security (PR 201):** an assistant account (e.g. Instinct) is marked by an admin on the person's page ("Assistant account"); the server refuses to make it an admin, and an admin can't be marked. Deleting a warbag group that backs a Gyfte family is refused. The public sign-in page names an app only if that app already has public link pages (Mosey, Gyfte, Room Tuner).
- **Mosey (PR 199):** kids can't start a household; a kid's household must have an adult, and settle-up refuses a kids-only share. Dates default to the phone's date. Joining a trip links the account to the one unlinked adult with the same name (case and spaces ignored); with no match or several, it stays unlinked for an organizer (PR 202). Instinct linked the trip's nine adults by hand (Hudson chose "Both").
- **Gyfte (PR 200):** import, deleting a gift and Add to {year} need a full sign-in; Start my list from a family link with a list outside the family offers an email sign-in; dead links get a plain page (still 404) naming no family; one CopyButton that never fails silently; a list's former recipients never see its claims. "(together)" is the joint-list word everywhere.
- **Jot (PR 197):** late reminders are always sent, marked late after an hour, never dropped (replaces the 2026-11-25 "never more than a day late" rule). "Save this one instead" replaces the newer copy, since Jot keeps no versions.
- **Room Tuner (PR 198):** view links follow the owner's access. "Save this one instead" replaces the newer copy (no versions, unlike Twang).

## 2026-12-10 · Mosey: small layout fixes during the trial (Hudson)

Hudson lifted "no Mosey look changes before the trial" for three items only ("Now, before the trial"): a TBD meal starts at its meal's usual hour and stays movable (PR 192); a wider page on desktop, not two columns yet, with a stop's More renamed Edit and "More for this day" renamed Day options (PR 193); one Reorder for the whole Plan, not one per day, where the moved stop keeps its place on screen (PR 194). The shared AppHeader stays narrower than the wide Mosey page on desktop, as in Jot; widening it is a shared change that needs Hudson's go.

## 2026-12-10 · Database retry rule (Hudson)

Hudson approved a fix for error pages when Neon was slow to wake (Better Auth's schema check failed on the first slow connection). Rule (PR 186, `src/lib/db-retry.ts`): retry only connection failures, 3 tries; always for getting a connection, for a query only when nothing was sent or it's a plain single SELECT/SHOW. A write that was sent is never retried; queries inside a transaction and Postgres errors are never retried. sslmode is written as verify-full in code (pg already behaved that way).

## 2026-12-10 · Twang: no stale copies, one Show menu (Hudson)

From Hudson's once-over request (PR 190): a save from a copy older than the server's is refused, and the person chooses "Load the newer copy" or "Save this one instead" (the newer copy is kept as a version). A song whose folder was deleted saves into no folder. Order and the audio filter share one "Show" menu (Hudson's pick).

## 2026-12-10 · Twang keeps song versions (Hudson)

Hudson approved version history. Before a save changes a song's title or lyrics, the server keeps the old text as a version, at most once per 10 minutes per song (blank or unchanged text isn't kept). A restore always keeps the current text first. 200 versions per song, oldest dropped first, the first version always kept. Owner only; versions are deleted with the song. Built in PR 185.

## 2026-12-09 · Twang word help leans on Datamuse; written dates (Hudson)

- **Datamuse first** (Hudson: "lean on datamuse more heavily"): rhymes, near rhymes, synonyms, definitions, phrases and wider rhymes come from Datamuse first, sending only the single looked-up word (never lyrics, never stored). The bundled lists (CMUdict, Open English WordNet) are the fallback when Datamuse is slow, down or empty, and stay the only source for per-line syllable counts. Words in neither get a compound split (face + time) and then a spelling-based guess, labelled as such. Crawling RhymeZone or other sites was ruled out: Datamuse is RhymeZone's own public service, and scraping breaks their terms.
- **Datamuse terms** (Hudson pasted its API page): free with no key up to 100,000 requests a day until 2027-02-01, then a key on every request; credit in the app's docs; a temporary query log discarded daily. Its rhyme searches (rel_rhy, rel_nry) are no longer documented, so Twang uses them when they answer but rhymes unknown words itself from Datamuse's guessed pronunciation (PR 178). Shown syllable counts for a looked-up word come from Datamuse when it knows it; editor line counts stay on the device. Hudson requested a key with his personal email; `DATAMUSE_API_KEY` is optional and not sent until Datamuse says how.
- **More word tools** (PR 180): Twang's "word family" is a spelling family (words starting with the word, Datamuse sp=word*), labelled as such, not true roots. "Widest" adds Datamuse sounds-like, filtered to real words. Starred words are per person, capped at 1,000.
- **Real-word rhymes** (Hudson 2026-12-10, PR 182): a Datamuse rhyme counts as real if WordNet or the everyday/sung list knows it, or Datamuse's frequency is at least 1 per million; Roman numerals are dropped even though WordNet lists them.
- **Written date** (PR 173): a year with an optional month, set by hand (Master Writer exports carry no dates), one song or many at once. Setting it doesn't change "edited"; a song with only a year sorts after that year's dated months.

## 2026-12-09 · Twang's workspace look: device day and night, slim header, four panes (Hudson)

Twang's colours follow the device's light or dark setting, using Chirk's warm stone and slate blue, scoped to Twang's pages only (`.twang` in `globals.css`; AA in both themes). Its song pages use a slim full-width header (opt-in AppHeader `slim`, other apps unchanged) and a four-pane layout. Built in PR 171 (WRB-20261209-01 v2, step 1 of 4).

## 2026-12-09 · Twang may break warbag's design rules to replace Master Writer (Hudson)

Hudson: Twang "must be a compelling replacement for Master Writer, RhymeZone, RhymeFlux, Rhymer's Block, Acoustio… some of our warbag rules may need to be broken. The original app I built inside Love Will Win did this perfectly." Plan: Drive "Warbag — AI Handoffs" WRB-20261209-01 v2 (Instinct's audit against Song Writer); v2 supersedes v1. Supersedes, for Twang only, the 2026-12-09 "Twang uses cards and pills" entry.

- **Allowed to break, for Twang only** (v2 §5): the shared header and app shell on the writing workspace (full-screen Folders | Songs | Editor | Words panes on desktop), denser layout and a dark theme, the Words panel always showing its tabs and filters ("short by default" doesn't apply there), and single looked-up words leaving warbag for Datamuse (Phrases, Word Families, Wider rhymes; live calls, never stored).
- **Still kept:** success only after the server confirms; private recordings with an owner check; Trash that never empties itself with a guarded Delete forever; keyboard and screen-reader support; per-song saves (not Song Writer's whole-library save); AA contrast in both themes; shared primitives where they fit; no em dashes; lyrics never sent anywhere.
- **Hudson's answers:** panes on one screen like Song Writer (no floating windows); dark and light following the device, borrowing Chirk's email day/night approach; Datamuse yes; starred words, syllable filter and Wider/Widest rhymes yes; Ask AI later.
- **Dates:** his Master Writer export has no real dates (every file is the export day, no MP3 date tags, no RTF dates), so songs get an editable "Written on" date.
- Order: workspace + anchored lookup button; audio icon and dates in the list; word tools from existing data and favorites; then Datamuse tabs.

## 2026-12-09 · Twang uses "cards and pills" (Hudson)

Hudson (multiple choice "Yes, Twang next"): Twang moves to look B, joining Gyfte; still not warbag-wide (Mosey, Jot, Room Tuner and the launcher keep Editorial OS). Built in PR 162. The shared card and pill classes live in `src/components/ui/look.ts` (Gyfte re-exports them); `--text-gyfte-title` is renamed `--text-big-title` (same value). Twang also follows the Gyfte rounds' rules: one primary per screen, statuses outside links, announced saves and restores.

## 2026-12-09 · Twang: first version started, import second (Hudson)

Hudson lifted the after-trial hold ("start twang now, import second"). Three PRs: songs (PR 159), word help, voice memos; the Master Writer import is a later brief.

- **Songs (PR 159):** private to the owner, checked on the server; folders; Trash that never empties itself, Restore, two-tap Delete forever. Sections are plain "[Label]" lines (any line that's only [something] counts). Syllables per line are a spelling estimate made on the device; lyrics never leave the page.
- **Master Writer import (PR 167):** the zip is opened on the device (exports are over the 4.5 MB request limit) and songs are sent one at a time; imported songs go under All songs with no folder, and re-importing skips songs already imported (matched by Master Writer's song id) instead of duplicating or overwriting (Hudson). Lyrics come from the highest Version RTF, formatting stripped. Uses jszip.
- **Voice memos (PR 165):** private Blob store, served only through `/twang/recordings/[id]` after an owner check (admins get not found), MP3/M4A/WAV checked by their bytes, 4 MB each, 50 per song, 2,000 per person. Deleting a song forever deletes its recordings.
- **Word help (PR 161):** from bundled word lists (Hudson's pick, multiple choice): the CMU Pronouncing Dictionary (BSD-style) for rhymes and syllables, Open English WordNet 2024 (CC BY 4.0, from Princeton WordNet) for synonyms and meanings; about 7.4 MB of server-only data in `data/twang/` with their licences and a credit line. Only the looked-up word reaches warbag's server; lyrics are never sent, nothing leaves warbag.

## 2026-12-09 · Gyfte: "I received this" (Hudson)

Molly's own list showed a gift in "Got it"; nothing a shopper does moves a gift there, so she most likely tapped Got it reading it as "OK". Hudson: "do all three". Built in PR 157.

- **Words:** on the list's own side, "I received this" / "Undo received"; the tray is "Received (N)" for everyone; counts read "N received". Supersedes the 2026-12-03 "Got it / Undo Got it" entry.
- **Timing:** offered and allowed only from the list's day (the day itself included: Christmas morning), refused on the server before it. Undo always works.
- **Who and when:** recorded (`gyfte_items.received_by`, audit `gyfte.item.received` / `unreceived`) and shown to the list's managers ("Marked received by Molly, Dec 9"); shoppers see only that it's received. Older marks have no line.

## 2026-12-08 · Gyfte: edit a gift in a sheet (Hudson)

From ChatGPT's Dec 2 audit (concept C); Hudson: "do the gift edit sheet". Built in PR 156. More opens an "Edit gift" sheet (bottom sheet on phones, centered from tablet up) instead of growing the card; Save pinned at the bottom, closes only after the server confirms; drafts kept if it's closed. **New shared Sheet primitive** (`src/components/ui/Sheet.tsx`, native `<dialog>`), first used by Gyfte. This changes the 2026-12-03 view that a sheet was a warbag-wide decision: Hudson approved it for Gyfte.

## 2026-12-08 · Gyfte: tell shoppers the person can't see claims (Hudson)

Option A of three, approved in the Gyfte chat ("yes build A"); built in PR 153. On someone else's current list, one quiet line under the name, before the gifts: "Sam can't see what's claimed or by whom." Shown only to people who can see claims (never to the list's person, never on past lists or signed-out pages). Not chosen: a note after claiming, or both.

## 2026-12-08 · Emails come from hudson@warbag.rodeo, named per app (Hudson)

- **Sending domain:** warbag.rodeo, through a separate Resend account (team hudsontaylorford, us-east-1), set up by Hudson's agent. Hudson's test in iCloud: SPF, DKIM (warbag.rodeo) and DMARC all pass, Inbox. The old account keeps chirk.fyi for Chirk; its warbag key was revoked and codes still arrive (Hudson confirmed). Steps in SETUP.md Part C.
- **Sender name follows the email's letter** (Hudson, multiple choice "the app, from Hudson"; built in PR 151): warbag (W: sign-in code, invites, including the family invite), Gyfte from Hudson (G: personal link, This is me), Mosey from Hudson (M), Jot (J). EMAIL_FROM supplies only the address. Supersedes 2026-11-27's single sender name "Hudson".
- **Preview lines never repeat the subject or a code**, and a spacer stops mail apps pulling body text into the preview.

## 2026-12-04 · Emails: no token addresses, no "sign-in link" wording (Hudson)

From Hudson's report: "Your sign-in link for Ford Family" went to spam in his work Gmail while the invite reached the inbox (same sender and layout). Built in PR 148.

- **Emails never carry /api/auth token addresses or the words "sign-in link".** One-tap sign-ins go through a short `warbag.rodeo/in/<id>` (only a hash stored, for the link's hour), which redirects to Better Auth's address.
- This is me's email reads like the invite: "Your Ford Family gift lists on warbag", button "Open my gift lists", plus a second way in (sign in with a code at warbag.rodeo/sign-in).
- **Not done:** the 6-digit code inside the link email. /sign-in always sends a new code first, which would replace it; adding it needs an "I already have a code" step on /sign-in (Hudson to decide).
- **Not fixable in code** (Hudson's steps): sending from chirk.fyi while links point at warbag.rodeo (verify warbag.rodeo in Resend and change EMAIL_FROM), SPF/DKIM/DMARC on the sending domain, Resend click/open tracking, and the domain's sending reputation.

## 2026-12-04 · People: sign-in invites for people already on warbag (Hudson)

Built in PR 145 by the notifications lane, from Hudson's report: family accounts were made ahead of time, and Invite with an existing address sent nothing and didn't say so.

- **"Send sign-in invite" on each person's page** (admins and people managers; never trip guests, sample people or made-up addresses): the same branded invite, at most 3 a person an hour (a per-person lock stops double taps).
- **An email that doesn't go always says "Nothing sent: <why>"** (box unticked, made-up address, hourly limit, email failed), never a ✓; "Invite emailed to X." only after the server confirms. Invite with an existing address and the box unticked points to Send sign-in invite.
- **Status per person** on People and their page: Signed in (`signedInAt`), else Invited <date, time> (last invite email), else Not signed in yet. Every invite email is recorded (audit `person.invite.email`), including family and trip invites.
- The original "nothing was emailed" couldn't be reproduced in Chromium; the server must have received the box unticked. Not tested in mobile Safari.

## 2026-12-04 · Gyfte: first tap wins turned off (Hudson)

Supersedes "first tap wins on the family link" (earlier the same day, PR 135). Built in PR 144.

- Every family account was made ahead of time and none had signed in, so every name on the family link was open to a tap by anyone with the link. **This is me now always emails that person a sign-in link** (then Check your email), as before PR 135.
- Getting in stays one tap through the personal link Hudson texts (PR 136) or the emailed invite. Personal links still record that the person got in (`gyfte_family_entries`), and family-link sign-ins are still Gyfte-only (PR 134).

## 2026-12-04 · Emails: one branded layout; invites show the admin's name (Hudson)

Built in PR 142 by the notifications lane; Hudson approved the previews.

- **Every email is HTML plus plain text, in one layout** (DESIGN.md "Email"): paper, navy ink, a serif heading (Georgia in mail apps), the app's letter as text (no images), a 48px ink button. An app's emails carry its own letter and name (G Gyfte, M Mosey, J Jot); warbag's a bare W. Not Chirk's look.
- **Invites show the admin's name** (Hudson, multiple choice): the inviter if they're an admin; a people manager's invites (Instinct) show the admin who made them one, else the first admin. Applies to warbag, family and Mosey trip invites (Hudson: keep Hudson on Mosey invites too). A family invite reads "Hudson invited you to the Ford Family on warbag".
- Sign-in code email: big code, "It works for 10 minutes", one line on ignoring it. Subjects unchanged; sender stays "Hudson".
- Known gap: in dark mode the ember letter is faint on navy (the app name beside it carries it).

## 2026-12-04 · Gyfte look: B "cards and pills" (Hudson, from the design lane's mockups)

Hudson saw Today | A (same tokens) | B (new tokens) for five Gyfte screens at phone width and picked B, with two changes. Built in PR 140.

- **Amends Quiet shop (Dec 1):** gift rows become rounded cards (field on paper, card shadow, no hairlines); the claim states become 52px full-width pills ("I'll get this" berry; "You're getting this" pale berry plus a separate Undo pill; "Claimed" a wash pill, not a button). **The price chip stays** (Hudson's pick over B's big price).
- **Start my list stays in your own row** (Hudson's pick over B's box at the top); no new wording.
- **Personal link page:** big greeting, "Open my gift lists" pinned near the bottom (thumb reach).
- **New tokens, Gyfte only for now** (Hudson): `--radius-card`, `--radius-pill`, `--shadow-card`, `--spacing-card`, `--spacing-cards`, `--text-gyfte-title`; the shared Button gains a `pill` variant and its other variants are unchanged. Mosey, Jot, Room Tuner, sign-in and the launcher look as before; rolling the look out elsewhere is a later, app-by-app decision.
- Wash pills (Undo, Claimed, Ask to join) get a 1px line edge, because wash on a card is only 1.1 to 1.2:1.

## 2026-12-04 · Working in several chats: one main chat, lane chats (Hudson)

- **One main chat** (`warbag · main`, this one) owns priorities, the roadmap, `STATUS.md` and `docs/DECISIONS.md`, briefs lanes, tests ready PRs together on top of main and merges them. **Lane chats** own one app or one cross-app topic, open PRs and never merge their own. Hudson answers decisions and approves briefs. Rules in CLAUDE.md, the main chat's procedures in `docs/WORKING-MODEL.md`.
- **The standing merge permission (2026-11-20) now belongs to the main chat only.**
- **Shared docs:** only the main chat writes `STATUS.md` and `DECISIONS.md`, from each lane's PR-ready report, so lanes stop colliding on them.
- **Merging:** squash, one PR at a time, head sha pinned, after testing all ready PRs together.
- **Finding ready PRs:** lanes message the main chat directly; a once-a-day scheduled check is the fallback.
- **Adapted for warbag** from a model written for Crewmaxxing: migrations run themselves on deploy (no SQL step for Hudson, one environment), so the main chat reviews them before merging instead of asking Hudson to run them; no per-lane migration prefixes (files are tracked by full name); "Help" becomes the docs line.

## 2026-12-04 · Gyfte: personal links, texted from Hudson's phone (Hudson)

Part 3 of 3 of the Chirk-like invite. Hudson: "sure thing" to texting each person their own link, as Chirk's hosts do.

- **Family → Manage → Personal links** (admins): everyone in the family except you, each with **Text link** (Messages opens with "Hi Robin! Here are the {family} gift lists. Tap to open yours: …"; you pick who it goes to; warbag keeps no phone numbers and sends no texts, like Chirk), **Copy**, and **Replace {name}'s link**.
- **Opening a personal link** (`/j/me/<token>`) shows "Hi, Robin" and one button, **Open my gift lists**, which signs that phone in, Gyfte for this family only (part 1). Nothing happens on opening alone, so Messages' link preview can't sign anyone in (same as Mosey's own links). Already them on that phone: straight in.
- **It takes their name on the family link**, so a tap there afterwards gets the This is me email.
- **Replace** stops the old link and signs out every phone that got in from the family link as that person (by tap or by link); their normal sign-ins are left alone. Logged. This is the answer to "someone tapped my name first".
- **Approving an Ask to join emails their personal link** (it doesn't expire) instead of a one-hour sign-in link: "You're in: {family} gift lists".
- A link stops working when the person leaves the family. Trip guests and sample people never get one.
- Supersedes L3 in docs/GYFTE-UX-PLAN.md ("Send sign-in emails" at invite time): texting personal links is how the family gets in.

## 2026-12-04 · Gyfte: first tap wins on the family link (Hudson)

Part 2 of 3 of the Chirk-like invite. Hudson: first tap wins is an acceptable risk.

- **"This is me" on an open name signs that phone in straight away**, Gyfte for this family only (part 1), with "You're in. This phone opens {family}'s gift lists" and a link to sign in with email for the rest of warbag. Nothing is emailed.
- **A name is open** until someone enters as that person through the family link (`gyfte_family_entries`), and only if the person has never signed in to warbag normally (`user.signedInAt`, set on every normal sign-in, backfilled from current sessions). Someone who already uses warbag gets the This is me email, as before; on a phone where they're already signed in, the family link sends them to the family page anyway.
- **Every later tap on that name** gets the This is me email. Two taps at the same moment: only one gets in. A phone signed in as someone else isn't switched; it gets the email.
- **New names** still go through Ask to join and wait for Hudson's approval (his pick), because the family link gets forwarded.
- **The risk Hudson accepted:** someone could tap a name before its person does. Part 3 lets him replace that person's link, which signs those phones out.

## 2026-12-04 · Gyfte: family-link sign-ins open Gyfte for that family only (Hudson)

Hudson wants sending a family their gift lists to feel like a Chirk invite: a link, a name, a tap. He picked first tap wins (acceptable risk), personal links texted from his phone, and approval only for new names. Part 1 of 3: the sign-in those use.

- **A sign-in from a family link is limited** (session `scope` `gyfte:<group id>`). It opens Gyfte for that one family: their lists, the family page, I'm getting. Most of the family already have accounts that also open Mosey, so a forwarded link must not hand over their trips, money or Account page.
- **Everywhere else treats it as signed out**, by default: a page or action has to say `allow: "gyfte"` to accept it, and only Gyfte does. Better Auth's own endpoints (change name, list or revoke sessions, update the session) refuse it; it may only read its session, sign out, or sign in properly.
- **No admin or people-manager powers**, even for an admin's account, and no app access (so no new standalone lists or imports).
- **Everyday things work:** start your list or your kid's, add and edit gifts, star, Got it, claim, reuse last year. **Sharing changes, deleting a list, adding or changing kids and parents without an account** say "To do that, sign in with your email code first."
- Signing in with the email code replaces it with a full sign-in on that device.

## 2026-12-03 · Gyfte: words (Hudson, plan PR 7)

- **Undo Got it** replaces "Move back to the list" on a received gift. Not a bare "Undo": it sits beside Delete in the gift's More panel, where "Undo" alone doesn't say what it undoes.
- **"No gifts yet."** for an empty list everywhere (list page, family link, view-only link), matching the family rows. Was "No gifts on this list yet."
- The rest of PR 7 was already true: the tray reads "Got it (3)", statuses are outside links (PR 5), and Gyfte's buttons already use Add, Save, Undo and Delete with no other verbs for the same actions.

## 2026-12-03 · Gyfte: the claim moment (Hudson, from WRB-20261202-01)

Round 3 of the audit work. Quiet shop's look is unchanged (Hudson kept today's row).

- **"I'll get this", "You're getting this" and "Claimed" are 48px tall** (were 44px), so the row keeps its height when the state changes. "New list" on My list is 48px too.
- **Said once the server confirms, never before:** a screen reader hears "You're getting {gift}." after a claim, "Undone. {gift} is open again." after Undo, and "Gift added." after Add. Sighted people already see the change. No dialog, no confetti, no animation.
## 2026-12-03 · Gyfte: one tap per person, Past years (Hudson, plan PR 5)

From docs/GYFTE-UX-PLAN.md, PR 5, picked as round 2 of the audit work.

- **Each row on the family page is one link and at most one button.** A row without a list this year links once (the name, with "2025 list ›" under it); before, the name and "2025 list ›" were two links to the same list. You and your kids get **Start my list** / **Start list** as the one button.
- **Statuses are never inside a link.** "No account yet" sits as plain text (before: "No account yet · 2025 list ›" was one link).
- **Someone else's empty list** reads "No gifts yet" and isn't a link. Your own, your kids' and joint lists still open at "0 gifts ›" so you can add to them; admins can open any.
- **Years:** this year, plus one closed **Past years** with the rest, on the family page and the family link (one shared `Years`, rules in `yearsView`). A past year you're looking at shows beside this year. With two earlier years or fewer they just show as links, since folding one year only adds a tap.
- "Start a joint list" and "Add a kid" were already together under Manage → Kids, so they didn't move. "No account yet" keeps its recorded wording (LANGUAGE) rather than the plan's "Not joined yet".
## 2026-12-03 · Getting in: "Check your email" and "Send a new code" (Hudson, from WRB-20261202-01)

From ChatGPT's Gyfte audit, checked against main. Hudson picked: keep today's gift row (Quiet shop stays), a focused step after This is me, and rounds 1 to 5.

- **After "This is me"** the family link becomes one step, "Check your email": we sent {name} a sign-in link, open it on this phone, it works once for an hour, check spam; **Send it again** (same limits as This is me) and "Not {name}? Back to the names". It never shows their email address, since anyone can tap any name. Before, a small line replaced the button inside the row.
- **Sign-in code page:** **Send a new code** beside "Use a different email", so a new code is one tap. A dropped connection now says "Couldn't reach warbag. Check your connection and try again." instead of leaving the button on "Sending…".
- **Not taken from the audit (for now):** a full-width claim button, unboxed price and plain "Claimed" (Hudson kept Quiet shop); editing in a sheet, bottom tabs, formatted emails and token changes are warbag-wide decisions, held until after the Mosey trial.

## 2026-12-03 · Gyfte: a gift's form is Name, Link, Notes (Hudson, plan PR 4)

From the member-experience plan (docs/GYFTE-UX-PLAN.md, PR 4). Editing a gift (More) showed six fields before Notes: Name, Size, Color, Price, Link, Notes.

- **Name, Link, Notes** show first. Extra links still appear one at a time.
- **Size, color, price** sit behind one closed "Size, color, price" under Notes. It opens by itself when any of the three has a value, so a filled field is never hidden. Folded or not, Save keeps all three.
- Size is one tap away, which keeps kids' clothes easy. Not opened by default on kids' lists: no data yet says most kids' gifts have sizes.

## 2026-12-02 · Gyfte: Manage list (Hudson, plan PR 2)

From the member-experience plan (docs/GYFTE-UX-PLAN.md, PR 2). A list showed up to four separate sections under the gifts (Sharing, Add to {year}, List settings, Move to someone else).

- **One closed "Manage list"** under the gifts, the word Family and Mosey already use for organizer tools. Inside, in order: Sharing (change who can see it, the view-only link), Who it's for and date, Add to {year} (past lists), Move to someone else (admins), Delete list.
- **The "Shared with …" line stays visible** above it, so nobody has to open anything to see who can see the list. Nothing about sharing itself changes.
- **On your own list a member sees:** Add (with Add several at once), the gifts, Got it, the sharing line and Manage list. Someone else's list looks the same as before; for an admin, Move is inside Manage list.

## 2026-12-02 · Gyfte: Ask to join emails on approval, and from a name's row (Hudson, plan PR 1)

From the Gyfte member-experience plan (docs/GYFTE-UX-PLAN.md, PR 1). Before this, adding someone who asked sent nothing, so they had to come back to the family link and find their name; and a name with no account had no button at all while the page said to tap one.

- **Adding a request emails them** the This-is-me sign-in link (same email, same one-hour link), as Mosey's approval already does. The request is taken off the queue first, so a double tap or two admins at once sends one email; the second gets "That request was already answered." If adding fails, the request goes back and nothing changes. The email isn't held back by This is me's limits but counts toward them.
- **"Ask to join" beside every name that hasn't joined** on the family link (a parent without an account, or lists under just a name; never kids or joint lists). It opens the form with the name filled in. The request remembers the row only if that name is still someone who hasn't joined.
- **Adding such a request connects them** to everything under that name (Connect, 2026-12-01: kids as their parent, the name's lists become theirs), in one step. The admin sees "Asked as Allison. Add connects them to Eleanor and Genevieve (as their parent) and Allison's list from 2025." before tapping Add. Never a second account: if someone of that name has an account under another email, Add is refused with that email shown and the request stays.
- **Wording:** the family link says "Find your name. Tap This is me and we'll email you a sign-in link. Not there yet? Ask to join." After asking: "Request sent. We'll email you when you're in."

## 2026-12-02 · Gyfte: one way to reuse last year's gifts (Hudson)

From the member-experience plan (docs/GYFTE-UX-PLAN.md, PR 6). Replaces "A new list can bring forward the last list's unreceived items" (2026-11-21) and renames "Copy to this year" (Gyfte history).

- **On a current list: "Add gifts from 2025"**, any time, not only on an empty list. Pick the year when there are several (newest first; the same person's earlier lists, any occasion, the same owner, or for a kid any of the kid's lists). Gifts not got yet are ticked, ones they got are offered unticked, and gifts already on the list by name aren't offered or added twice. It's folded, and open by itself on an empty list.
- **On a past list: "Add to 2026"**, the same words from the other end (was "Copy to 2026"). Its rules are unchanged: owner or co-parent, the list is made if needed, claims aren't copied.
- Added gifts go above what's there. Claims and Got it are never copied. **Edit history** is unchanged: it fixes the record, it isn't reuse.

## 2026-12-02 · Gyfte: claims work one way on every list (Hudson)

From the member-experience plan (docs/GYFTE-UX-PLAN.md, PR 3). Supersedes "Claims are a per-list setting: Off, Named or Anonymous" (2026-11-21).

- **Every list is Anonymous:** others see that a gift is claimed, not by whom; the person the list is for never sees claims. The per-list Claims choice is gone from List settings, and the server no longer accepts a change.
- **Why:** a member shouldn't tune a privacy model per list. Giftster and Elfster have no such setting.
- The `claims_mode` column stays, so nothing is lost. Lists already saved as Named or Off keep working that way until they're moved to Anonymous, which Hudson decides after a read-only count on production.

## 2026-12-01 · Accounts: a trip guest can save their place with an email (Hudson)

Asked from the Mosey chat. Built in a PR to hold until after the trial; Hudson merged it the same day. The trial uses Ask to join, so its guests have accounts and never see this.

- **Where:** Account → "Save with your email", for guests only, linked from the guest's "Your link" panel on a trip ("Or save with your email").
- **Code first:** a 6-digit code goes to the email; nothing changes until it's entered. The code is stored hashed, works for 10 minutes and 5 tries; 3 codes an hour per guest and per email. The reply is the same whether or not the email has an account.
- **No account with that email:** the guest account becomes a real one in place (same id, so trips, picks and expenses stay theirs).
- **An account has it:** one transaction merges the guest into it. Trip access moves (the higher level wins); they take over the guest's name on each trip's people list, unless the account already has a name on that trip, which it keeps (the guest's name is left unlinked for the organizer, and the page says so). "Added by" history moves to the account. The guest's sessions end and the row is deleted. Anything else of the guest's that would be deleted with it refuses the whole merge (the list of columns comes from the database, so a new table can't be missed). Then this device signs in as the account, once, within 10 minutes. Logged.
- **Old guest links** stop working and say "This place was saved to an account" with Sign in.
- Signing in by proving an email is the same proof as the sign-in code, so the merge adds no new way in.

## 2026-12-01 · Gyfte: connect people before they join (Hudson)

Pre-launch setup was clumsy: an admin could only connect a parent without an account, or lists under just a name, to someone already in the family group, and each was a separate step (Allison took three: join, connect her as a parent, connect her 2025 list). Hudson asked for an evaluation of (1) one pending person, (2) a picker with people outside the group and invite on connect, (3) auto-match on join.

- **Chosen: (1) and (2) together, as one "Connect" per pending person** (Family → Manage → "People who haven't joined", admins only). A parent without an account and lists under the same name in the family are one pending person, shown as one row (with their kids, lists and years) and one row on Family. Connect them to someone in the family, to **anyone by email** (their account is made if needed and they're added to the family; nothing is emailed unless the box is ticked), or, for a name with lists and no kids of its own, to **a kid in the family** (Lennox's lists to Lennox under Bethany; a kid of the same name is picked by default). Everything under the name moves in one transaction: the placeholder becomes a real parent (lists an admin kept become theirs), name-only lists become theirs. Claims stay. Nothing is deleted. Refused with nothing changed, and nobody made or added, if they already have a list for the same occasion and day. Audited as `gyfte.pending.connect` (replaces `gyfte.lists.connect`).
- **Not chosen: (3) auto-match.** Names aren't reliable ("Allison" vs "Allison Ford"), and silently changing who owns lists is something an admin should see happen. Connecting by email before they join covers the same need.
- **Note:** a person connected by email is in the family from then on: if they signed in at warbag.rodeo they'd see the family's lists, as any invited member would. Nothing tells them unless the email box is ticked.
- Parents who aren't admins still connect their own kids' parents without an account (unchanged).
- **After Hudson's review (same day):** never a second account. The picker also lists people who have an account but aren't in the family (Allison and Elliot have Mosey accounts), and connecting adds them. By email, an account with that email is always reused; if someone of the same name has an account under another email, it's refused and shows that email, unless "It's someone else" is ticked. Finding or making the account, adding them to the family and connecting are one transaction (the invite email, if ticked, goes after it's saved), so a failure never leaves someone added but not connected.

## 2026-12-01 · Deploys: the build's database step uses Neon's direct connection (Hudson)

Production builds sat 25 to 40 minutes in `scripts/migrate.mjs` (PR 109's log: 10:56:18 to 11:35:59 with nothing to apply). Its "one build at a time" lock belongs to the database session, and through Neon's pooled `DATABASE_URL` that session outlived the build, so the next build waited for the pooler to drop it. Hudson asked for the fix in the Gyfte chat.

- **On Vercel, the database step connects with `DATABASE_URL_UNPOOLED`** (already set by the Neon integration for Production and Preview) and unlocks before disconnecting. The app itself keeps the pooled `DATABASE_URL`.
- **Off Vercel it only ever uses `DATABASE_URL`,** so tests and local runs can't pick up another database's address.

## 2026-12-01 · Gyfte: contrast and tap-target check (Hudson)

The same measured check Mosey had on 2026-11-28, on every Gyfte page the family uses: My list, new list, a list as owner and as a shopper (claim states, Got it open, editing a gift), Family, a family group with Manage and Add a kid (admin), I'm getting, import upload and review, Account's picture setting, and signed out the family link, Ask to join and a list from it. iPhone size, made-up data, as admin, as a non-admin shopper and signed out.

- **Text contrast:** every piece of text passed WCAG AA (about 650 measured; the lowest 4.83:1).
- **Tap targets under 44px, now fixed:** gift names that open the shop (24px tall); on I'm getting, the gift and the list line under it (24px and 17px); on the family link, a person's name and their "2025 list ›" were two 20px links to the same place, now one link for both lines; year links and the other-years arrows (39 to 43px wide); short names like "Sam" on the family page and "Add" beside a kid's parents (34 to 35px wide). Padding is offset by margin where it can be, so pages look the same, except I'm getting rows, which are a little taller.
- The check was a one-off script, not part of the test suite.


## 2026-12-01 · Room Tuner: the recorder comes first, starting in the browser (Hudson)

- **Order:** the unprocessed iPhone recorder moves ahead of the quick test in Room Tuner's roadmap (docs/ROOMTUNE.md). This lifts "the unprocessed iPhone recorder stays out of scope" (2026-11-23).
- **Browser version first:** "Record on this phone" in step 2 records each spot on the setup's own page, so Phone B skips Voice Memos and the upload. It asks the browser to turn off echo cancellation, noise suppression and auto gain, and says plainly if the browser didn't. It is a convenience, not an accuracy upgrade: a web page can't pick iOS's measurement mode, so the mic's bass filter still applies and these rounds get the same bass caution as Voice Memos.
- **Same privacy as uploads:** audio stays on the phone; only the 55 numbers per spot are kept. Spots not yet saved as a round stay in that browser only (numbers, never audio) until saved or discarded.
- Rounds and recordings made this way are labeled "iPhone mic, recorded here" and "Recorded here". The native Swift recorder (measurement mode) is still the step for real accuracy, but it's **on hold**: Hudson isn't building Swift now.
- **Room Tuner pauses** after this (Hudson, same day). Next when it resumes: Hudson's iPhone Safari try of the browser recorder, then pick between the quick test and the native recorder.

## 2026-12-01 · Gyfte: adding someone else's kid stays with admins (Hudson)

Hudson asked why non-admins don't get "Under a parent without an account" on Add a kid; anyone else who adds a kid becomes their parent, which is how the girls ended up under him. Options: A, keep it and say so on the form; B, let anyone add a kid for a parent who hasn't joined and keep their lists meanwhile (a new permission). Hudson picked A for now.

- **Non-admins who add a kid become that kid's parent.** The form says "You'll be this kid's parent. Not your kid? Ask an admin to add them."

## 2026-12-01 · Twang: the songwriting app's name and first rules (Hudson)

From the songwriting chat, reviewing the old Song Writer app (`song_writer.zip`) against a proposed first version. Nothing is built yet; building still waits for Hudson's go after the Mosey trial.

- **Name: Twang** (letter T), from western slang like Mosey and Gyfte. Replaces "Songwriting" / "Song Writer" as the app's name.
- **Just Hudson at first.** Songs are private to their owner; sharing and collaborators come later.
- **Songs are kept until you delete them for good.** Trash never empties itself (unlike Jot's 30 days); a guarded **Delete forever** in the Trash removes a song permanently.
- **Import from Master Writer**, Hudson's current songwriting app, from its export zip (lyrics as RTF per song, voice memos as MP3). The old Song Writer's library isn't available, so there's no import from it.
- **Voice memos are in the first version.** Each song has Recordings (play, add, rename, delete for good), kept in the private Blob store and served only after an owner check, like Mosey receipts. MP3, M4A and WAV, checked by their bytes, up to 4 MB each (Hudson: "4mb is fine"). The Master Writer import brings them in with their songs. Recording in the browser is later.

## 2026-12-01 · Mosey: Ask to join for the family trial; save by email after it (Hudson)

- **The family join with Ask to join** for the Christmas trip trial: they open the trip link, tap Join this trip with a name and email, Hudson taps Add, and they sign in with an email code. It's the only join path a tester has verified (Instinct, 2026-11-23). "Join and edit, no sign-in" stays built but off for this trip.
- *(Superseded the same day: save by email was built and merged 2026-12-01, PR 116. See "Accounts: a trip guest can save their place with an email".)* **Saving a no-sign-in member by email is held until after the trial** and stays where it is among the after-trial candidates in ROADMAP.md. With Ask to join, nobody's access lives on one phone, so the trial doesn't need it.

## 2026-12-01 · Gyfte: link pictures served from warbag (Hudson)

Hudson tried PR 96 live: no pictures showed at all, even J.Crew, though the picture route worked when opened directly. Shops refuse pictures shown on someone else's page.

- **warbag fetches the picture and serves it** from `/gyfte/picture/<gift>` (supersedes "the browser loads the picture from the shop", 2026-12-01), after the same list access check. Public addresses only, up to 3 MB, and only if the bytes are a JPEG, PNG, GIF, WebP or AVIF (never SVG). Each person's browser keeps it for a day; nothing is stored on our side but the picture's address.

## 2026-12-01 · Jot: snooze, slow reminders are fine for now, texting on hold, board direction (Hudson)

- **Snooze** (Jot roadmap #2, "sure"): a due note's page offers In an hour, Tomorrow at 9 AM or No reminder, and the reminder email links there. No one-tap links in the email: mail scanners open links, so they could snooze on their own.
- **The GitHub schedule stays** for now even though it runs every 5 to 9 hours, not every 5 minutes. An outside scheduler is the fix if reminders need to be on time.
- **Texting is on hold** ("we need to adapt texting for other projects"): built once for warbag and Hudson's other projects first, then Jot uses it. Supersedes "texting kept for later" (2026-11-25) as the next step.
- **Board direction:** Hudson shared a screenshot of the old Stickies board as "the UX we need to start working towards" (labels as tabs on the note, editing and controls on the card, colour dots, larger and wider notes, a choice of font). This reopens "No tape, tilt, shadows or handwriting fonts" and "a note opens on its own page" (2026-11-25, DESIGN.md); the exact steps are agreed with Hudson before anything changes.
- **Steps agreed** (Hudson, same day): **old layout, calm look**: label tabs on the top edge, × and colour dots on each card, a soft shadow, a red corner when due; flat paper, no tilt or tape texture. **Edit on the card, everywhere** (a phone board goes to one column so cards are wide enough to type in). **First step: the card**, then edit in place, then sizes and fonts, then drag to reorder; each its own PR, each reviewed before the next. Supersedes "No tape, tilt, shadows" and the phone's 2-column board (2026-11-25).
- **Edit in place** (Hudson: "go ahead with edit in place", same day): notes are written on the board. Supersedes "a note opens on its own page" (2026-11-25) for the board; the note's own page stays for reminder emails and old links.
- **Sizes and fonts** (Hudson: "go ahead with sizes and fonts", same day): each note has a fixed **size** (Normal; Wide, two columns from tablet up; Tall, a taller card) and a **font** (Plain, the app's sans; Typewriter, Courier Prime; Handwriting, Caveat), under **Style** on the card and the note page. Fixed sizes rather than free resizing, after Hudson's old note that Stickies sizes felt finicky. Very long notes step the text down a size or two (also from that note). The two fonts load on Jot pages only. Supersedes "no handwriting fonts" (2026-11-25) for a font a person picks; the default stays Plain. Wide cards can leave a gap in a row: filling it would show notes out of your order.
- **Drag to reorder and Tidy up** (Hudson: "go ahead with drag to reorder", same day; the last step): in your own order, drag a note by the tab on its top edge (the label, or a small ··· tab on a note without one), with mouse, pen or finger; the others make room and the page scrolls near the edges; Escape cancels. The new order shows while it saves and goes back, with a message, if the server says no. **Tidy up** closes gaps wide notes leave by moving the next normal note up, otherwise keeping your order; it's saved like a drag. **Reorder** (tap and keyboard, Mosey's pattern) stays as the way without a pointer. No drag in By label.

## 2026-12-01 · Gyfte: kids whose parents haven't joined, admin kid tools, import skips by gift, counts that add up (Hudson)

Follow-ups to WRB-20261130-02 after PRs 92 to 94, from Hudson's list.

- **A kid may have only parents without an account** (supersedes "one parent with an account always stays", 2026-11-30). A parent, including yourself, can be removed as long as the kid keeps at least one parent of either kind. While no parent has an account, an admin keeps the kid's lists: the admin making the change, else an admin in the family. When a parent without an account joins and is connected, lists an admin kept become theirs.
- **Admins manage every kid** in a family (Family → Manage → Kids): add or remove parents of either kind, rename, start a list for a kid with no parent who has an account, **merge** a kid entered twice (lists, parents and parents without an account move; refused if both have their own list for the same occasion and day), and **delete** a kid with lists (their own lists and gifts are deleted after a confirm that counts them; joint lists stay for the other kids). Parents who aren't admins still delete only a kid with no lists. All audited.
- **An admin can add a kid under a parent without an account** ("Under a parent without an account" on Add a kid) without becoming the kid's parent.
- **Import skips gifts already in the family, whatever the mapping:** a sheet row is skipped (in the review and when applying) if a gift of the same name is on a Christmas list that year in the chosen family for any of the same people (the tab's names, the mapped kid or member). Kids already in the family are reused by name, including kids whose parents have no account. A tab naming two people defaults to "Kids together" with a parent picked when those kids exist.
- **Counts add up:** list rows (Family, the family link, My lists) show every gift and how many are received ("15 gifts · 11 got it" means 4 left).
- **Pictures from links** that fail before the page is interactive are hidden too (most shops that refuse hotlinking).

## 2026-12-01 · Gyfte: "Quiet shop" gift rows, pictures as an opt-in (Hudson)

From Instinct's review WRB-20261130-02 ("Gyfte looks too much like Mosey"). Hudson compared a mockup of today, A "Quiet shop" and B "With pictures", and picked A, with pictures as a setting.

- **A Gyfte colour, for gift actions only:** berry `--color-gyfte` (#8c2f39) on the claim button, price chips and Got it checks. Links stay accent blue, the G stays ember.
- **Claim states are buttons:** "I'll get this" (filled), "You're getting this" (outlined, with Undo), "Claimed by …" (dashed, not a button). Still never shown to the person a list is for or to signed-out family-link viewers.
- **Received gifts in a "Got it" tray** (wash panel, folded).
- **Pictures from links are off by default.** Hudson wasn't sure thumbnails would look good, so each person turns on "Show pictures from links" on their Account page. The server reads the page's og:image (public hosts only, short timeout, first 512 KB), caches the address on the gift, and the browser loads the picture from the shop. No picture, no box.

## 2026-11-30 · Gyfte: kids' parents, parents without an account, moving lists (Hudson, from WRB-20261130-02)

Instinct's review found 8 Gyfte bugs and made 5 look suggestions. The bugs are fixed in PR 92; Hudson's answers on the open questions are built in PR 93 (the look is the 2026-12-01 entry).

- **A kid's parents can change** ("Change parents or delete" under Your kids): removing a parent moves lists they started to the next parent, and their edit rights end unless they're still a parent on a joint list. One parent with an account always stays. A kid with no lists can be deleted. Both are audited.
- **Parents without an account** (migration 0028): a kid can show under a named parent who hasn't joined. Hudson: they **must be claimable**, so once the person has an account an admin or the kid's parent connects them, and they become a real parent (first in line, edit rights on the kid's lists). A placeholder manages nothing.
- **Moving a list to someone else is admin only** (Hudson): a member, a kid, kids together or a name, within the list's family. Gifts, claims and the date stay; ownership and edit rights follow the new person. A second list for the same person and day is refused.
- **Import fixes:** the importer keeps "Can edit" on kids' lists it makes for another parent; the review checks existing lists for whoever each tab is mapped to, not only name lists; rows with no year heading start unticked, so nothing lands in the wrong year by default.
- **Family page:** a joint "(together)" row falls back to the latest earlier joint list, like single rows; rows show "N got it".

## 2026-11-28 · Mosey: contrast and tap-target check, and Manage beside the tabs (Hudson)

Before the December 1 trial, a measured check of every page the family uses (sign-in, trips, Plan with Manage, the stop editor and add box, Ideas, Money, Settle up, Account, the trip link and its Ideas), at iPhone size, as organizer and signed out.

- **Text contrast:** every piece of text passed WCAG AA (4.5:1, or 3:1 for large text), including placeholders.
- **Tap targets:** one failure, the place link ("Brooklyn · Maps ›") at 20px tall; now 44px, with padding offset by margin so the layout barely moves.
- **Found by eye on the way:** the "Who's going?" row was pulled up 16px and covered the last line above it (a note, a place or "Handling it"); the pull-up is gone.
- **Manage beside Plan / Ideas / Money,** for organizers only (from the 2026-11-24 critique): on Plan it opens Manage in place and scrolls to it; from Ideas or Money it goes to Plan with Manage open (`?manage=1#manage`).
- The check was a one-off script, not part of the test suite. Gyfte's pages weren't included (Gyfte is paused).

## 2026-11-27 · Mosey: where people stay, per day (Hudson, from WRB-20261127-02)

Part 3 of the agenda review. ROADMAP had "lodging by night, only if real use needs it"; the Christmas trip moves between homes, so it does.

- **An optional "Staying" line per day** (migration 0027, `mosey_days.staying`, up to 120 characters), set by organizers next to Area and Tag. Whatever is typed is what shows ("Lake house, details pending"); nothing is inferred or marked settled.
- **Shown only where it changes from the night before** (`stayingChanges`): the first night if set, then each change, on the day card and in the one-line-per-day list.
- **Members only.** It may be an address, so a view grant and the trip link never receive it (left out on the server, not hidden in the page).

## 2026-11-27 · Mosey: Morning, Afternoon, Evening inside a day (Hudson, from WRB-20261127-02)

Part 2 of the agenda review: day cards repeated "Any time" or "Morning" on every row.

- **Headings inside each day card** where the part of the day changes: Morning (before noon), Afternoon (until 5), Evening, and Any time (`dayPartOf`, `dayHeadings`). A typed part counts as itself; an untimed meal by its meal (breakfast, lunch, dinner); "Time TBD" has no part and stays where it is.
- **They follow the day's saved order and never re-sort it.** A hand-placed "Any time" stop between two afternoon stops gets its own heading, and the next afternoon stop gets one again.
- **Only on days that span two or more parts;** a day that's all evening stays plain.
- **A row doesn't repeat its heading** (no "Morning" under Morning). Exact times, "Time TBD" and meal words like "Dinner" still show.

## 2026-11-27 · Mosey: the trip one line per day (Hudson, from WRB-20261127-02)

Instinct's proposal: on a phone the month calendar filled a screen with dots and "4p +2" and never said what was happening. Hudson approved part 1 of the review (WRB-20261127-02 v2).

- **One line per day replaces the calendar for every trip** (`DayList`): the weekday and date, the day's planned stops in plan order with a short time on exact-time stops, and the day's area and tag under it. Tapping a row jumps to its day card. Today is marked; days already over are quieter.
- **Flags only where something isn't settled,** in the app's own words: Tentative, Inquiry sent, and Pick one for a set of options (shown once, by its title). Confirmed and Booked need no flag. Nothing is inferred: no lodging, no "not booked".
- Empty days say "Nothing planned yet". Same list on the trip link, from what the link already shows.
- Not done yet (each needs Hudson's go): time-of-day headings inside day cards, a "Staying" line per day. Held until after the trial: a separate swipe-between-days screen.
- The trip's end date is December 24 (Hudson), settling the open date question.

## 2026-11-27 · More than one admin (Hudson)

Hudson asked whether he can make other people admins; he chose an Admin switch "with proper safeguards" over relying on people managers.

- **Where:** People → a person → **Admin** → "Make admin" / "Remove admin", each behind a confirm that says what changes. Only admins see it.
- **Safeguards, on the server** (`setAdmin`, `src/lib/people.ts`): admins only (never people managers); never on yourself, so nobody demotes or promotes themselves; never a trip guest or a made-up sample person; warbag always keeps at least one admin (admin rows are locked while it checks, so two admins can't remove each other at once); every change is in the audit log; it takes effect on the person's next page load.
- **Becoming an admin replaces people manager.** Admins still can't open anyone's lists, notes or trips.
- **The assistant's account is never made an admin** (CLAUDE.md); the switch says so.

## 2026-11-27 · Share links preview like Chirk's (Hudson)

Hudson: share links should preview the way Chirk's invites do ("you've been invited to the trip").

- **Every share link sets a preview** (`previewMetadata`, `src/lib/preview.tsx`): a bold line, a line of details, and a 1200×630 card in the app's look (paper, navy serif title, the app's letter in ember and its name). Never warbag.
- **Mosey trip link:** "You're invited: <trip>", then dates and place, and "See the plan and ask to join" (or "Tap to join the trip" when joining from the link is on). **Own guest link:** "Your link to <trip>", for <name>. **Gyfte list link:** the list's title and how many gifts (never claims). **Family link:** "<family>: gift lists". **Room Tuner view link:** the setup's name.
- **Previews show only what the link's page already shows** to anyone holding it; the pages stay noindex, and a link that's off gets a plain 404 picture. The card uses Instrument Serif (OFL), kept in `src/assets`.
- The site-wide description "warbag.rodeo" is gone, so no preview falls back to naming warbag.

## 2026-11-27 · App first: warbag only for people who use more than one app (Hudson)

Hudson: on Mosey, Gyfte and the rest, no warbag branding or mention of warbag beyond the address, unless you're the owner or use other apps.

- **Who sees warbag** (`seesHub`, `src/lib/hub.ts`): admins, people managers, and anyone with two or more of warbag's own apps. Everyone else, trip guests included, sees only the app they use.
- **For everyone else:** no "warbag" link in the header; `/home` goes straight to their one app (so signing in lands there); "warbag home" links are hidden.
- **For everyone:** app pages' tab titles name the app ("Trip · Mosey", "Gift list · Gyfte"); share pages say "Mosey", "Gyfte", "Room Tuner"; each app's pages get their own favicon letter (M, G, R, J on the navy square); the sign-in page on the way into an app says "Sign in to Mosey" with its letter; sign-in, trip-invite, family-link and reminder emails don't name warbag; organizer copy says "sign-in" or "account", not "warbag".
- **Unchanged:** warbag's own pages (launcher, People, the public home, plain sign-in) and the People page's invite email ("invited you to warbag"), which only admins and people managers send. The sender name on emails comes from the `EMAIL_FROM` setting in Vercel.

## 2026-11-27 · Mosey: join from the trip link, like chirk (Hudson)

Hudson: keep the chirk way, where full functionality works from a private or shared link, with saving optional, and the owner choosing per trip which ways of sharing are on. He approved Money as its own opt-in switch (receipt photos always need a sign-in) and saving with an emailed code, not a password.

- **Per trip, in Manage → Trip link:** "People with the link can" **See the plan and ask to join** (as before, the default) or **Join and edit, no sign-in**. Owner only (co-organizers don't share the trip).
- **Joining:** the link asks "Who are you?": the names on the trip's people list nobody has picked yet (adults only), or "Someone else" and a name. Signed out, that makes a **guest account** for this device (no email, no sign-in by code) that is a **member of that trip only**. Signed in, you join as yourself. A name is picked once; typing a name already on the trip is refused with what to do.
- **Your link:** every guest gets their own private link (`/m/me/<token>`, shown at the top of the trip as "You joined as Ann · Your link"). Opening it on another device takes one tap ("Open the trip as Ann"), not the open itself, so link previews in Messages never sign anything in. One guest joining a second trip by link stays the same guest.
- **Money is its own switch,** "Include Money for people who joined by link", off by default. Members are unaffected. **Receipt photos are never shown to or added by guests**, whatever the switch (checked on the server).
- **The owner stays in control:** **Joined by link** lists everyone who joined that way, each with **Turn off** (off the trip, their own link off, signed out everywhere, their name free to pick again). **New link** replaces the trip link (the old one stops working; people who joined keep their own links). Turning joining off stops new joins; people already in stay until turned off.
- **Guests stay out of the rest of warbag:** never in People, sharing pickers or Gyfte; never emailed (their address is a made-up `.invalid` one; `sendEmail` skips those). They can't organize, create trips or see other apps. Joins are limited (20 an hour per trip, 80 people per trip).
- **How it's built:** guests are ordinary accounts with `isGuest`, so every existing access check applies unchanged; a server-only Better Auth endpoint (no URL) signs a guest in after their link is checked.
- **Next:** saving by email (a code to their email turns the guest into a normal account, or joins it to the account they already have).

## 2026-11-25 · Stickies comes in as Jot

Hudson: "let's start with stickies, we can bring it in. I would like to rename it to Jot." Source: the handover pack `stickies.zip` (Drive, "Warbag — Project Archive").

- **Native app at `/jot`, letter J**, named Jot everywhere a person sees it. Screens rebuilt in warbag's look and shared primitives (as with Room Tuner), not the corkboard.
- **Who can use it:** anyone Hudson turns it on for under People → Apps; admins always. Notes are private to their owner (admins included); no sharing yet.
- **Reminders by email now; texting kept for later** (Hudson: "retain the path for text messages but let's build out email as well"). `remind_by` holds email, none (show on the note only) or text (not offered yet). A GitHub Actions schedule (Hudson's pick over Vercel Cron: free on any plan, can run some minutes late) calls `/api/jot/reminders` every 5 minutes with `CRON_SECRET`; each reminder goes out once, never from the Trash, never more than a day late.
- **Trash keeps notes 30 days** and is emptied only by its owner's two-tap Empty trash (the old app lost notes to a test that emptied it).
- **Kept simple:** one font, one size, no free grid; "By label" replaces the kanban view. Details and Jot's roadmap: `docs/JOT.md`.

## 2026-11-24 · Day cards tell you the plan (Hudson)

After the Christmas-trip check: a day with long titles and caveats "reads like three assignments instead of a relaxed day with options."

- **On the Plan's day cards, a stop's notes show only their first line** (cut with "…") until "Show all". Ideas keeps three lines. Nothing stored changes.
- **Writing a day:** one item per real plan with a short title (e.g. "Free day: skiing, spa or stay in"), a one-line first line of notes as the summary, and the practical research in Ideas, one tap away.

## 2026-11-24 · Polish fixes from the critique (Hudson: "fix in the order of importance")

- **Back links** ("‹ Trips", "‹ Lists", "‹ Money"…) get a 44px tap area everywhere.
- **Text buttons stop looking like links:** one `text-button` utility (ink, semibold, hover underline, accent focus ring) replaces the accent color on in-page buttons across Mosey, Gyfte, Room Tuner and sign-in. Links keep the accent color.
- **Day cards show one action:** "+ Add to this day", plus "More for this day" for organizers, which unfolds Reorder, + Add options and Add area or tag.
- **Focus rings on the navy launcher** are cream, not the accent blue (about 1.5:1 there).
- **Notes formatting** (Hudson: no large blocks of text): lines starting with "- ", "* " or "•" show as a bulleted list, a blank line starts a paragraph, and notes over about 220 characters or 4 lines fold to 3 lines with "Show all". Notes are stored as typed; only the display changed.
- Also: each stop's "More" is named for screen readers ("More about Drive up") and sits level with the stop's name; the launcher says "Hi" when an account has no name (it said "Home").
- **One-row calendar for short trips** (Hudson: "you pick next"): a trip of a week or less shows one row of just its days, each with its weekday, instead of two partly faded weeks. Longer trips keep the week grid.
- Not done yet: a Manage link beside Plan / Ideas / Money (from the same critique).

## 2026-11-24 · How visual changes are reviewed (Hudson)

After the launcher study, Hudson kept the working habits that made his choices quick.

- **Compare against what's live.** Every visual change is reviewed side by side with the current version, not on its own.
- **Phone first.** Each page is checked at phone width (390px) before desktop.
- **Write design decisions down** in DESIGN.md and here, so a later change doesn't quietly undo them (for example, bringing back tiles behind letters).
- **Polish passes are critique only.** An outside design checklist (pbakaus/impeccable, read as guidance, not installed) may be used to review a page; it reports findings, and nothing in the shared styles or tokens changes until Hudson approves.
- **Before the family trial:** a contrast and tap-target check. Kept for later, not approved: an optional "press and arrive" motion (a tapped launcher row settles into the app's header), off under reduced motion.
- Skipped: Dembrandt, the Awwwards inspiration feed and Genjutsu (they pull toward other people's sites; plain local mockups worked).

## 2026-11-24 · Launcher: text-only Masthead

From a design study of two directions (bold typographic "Masthead" and a tactile "Paper and press"), Hudson chose Masthead and then text only.

- **Bigger greeting** (`masthead` utility) and the apps as **names only**: no monograms or descriptions in the launcher (Hudson: he doesn't like the logos there). Supersedes "ember monograms" on the launcher from 2026-11-21.
- **"Apps" and "Other sites"** split warbag's own apps from external products, so Chirk and Crewmaxxing no longer look like warbag apps.
- **No lines under the header or the group labels;** dividers only between rows. No setting to switch styles: text only is the one launcher.
- **Letter marks lose their square** on every page (Hudson: "the letter mark on the background"): the `Monogram` component is now just the serif letter in its tone's color. Header links keep a 44px tap area. The favicon keeps its navy square so it shows in browser tabs.
- **Every page's header shows its own letter** (Hudson: Gyfte should be a G): G for Gyfte, M, R, plus P for People and A for Account. Page letters are ember everywhere; W (ink on paper, cream on navy) is warbag itself.
- **Not adopted:** letter tiles for every launcher link (including C for Chirk and X for Crewmaxxing) and a text-only admin setting were proposed the same evening and dropped. External sites still get no letter.
- Shipped in PR 67.

## 2026-11-23 · A way back from every page (PR 66)

From Instinct's newcomer rerun and Hudson ("make sure people can get back to the previous pages easily").

- **People and Account remember where you came from.** The header links carry `?from=` (same-site paths only: never `//host`, a scheme or a backslash; checked on the server). Those pages show "‹ Back to <trip name / Trips / Room Tuner / Gyfte / Family / warbag home>", kept through a person's or group's page. A trip's name shows only to someone who can open that trip; otherwise "the trip".
- **Gyfte's "Manage who's in this group"** returns to the family page. **Room Tuner's** setup, EQ layout and New setup pages get "‹ Setups" / "‹ <setup>".
- **Asking to join is hard to miss:** the trip's owner sees "N asking to join · Review ›" at the top of the trip. Manage opens with the requests first, and stays open after Add (it opens on page load only, then stays as the person leaves it).

## 2026-11-23 · Mosey: newcomer fixes (PR 65)

From Instinct's newcomer field test (WRB-20261123-02). The test used the trip's app address (`/mosey/<id>`), copied from the owner's browser bar, not the trip link (`/m/<token>`), and hit a dead end.

- **Ask to join from a trip's own address.** Someone signed in who isn't on the trip gets an Ask to join form on "This trip isn't shared with you", as themselves (their sign-in email; they give a name). The reply is the same whether or not the trip exists; the request lands under Manage → Asking to join like one from the trip link. Hudson chose this over limiting asks to trip-link holders.
- **Sign-in says what's going on.** On a trip address: "This trip is private. Sign in with the email it was shared with. Got a trip link instead? Open it…". After Send code: warbag is invite only, ask whoever sent you here. The "If … has access" wording stays so sign-in never reveals who has an account.
- **App access isn't trip access.** The person and group pages say so; a trip's people come only from its Manage.
- **The trip link is the link to send:** top of Manage, with Share link (the phone's share sheet) and Copy.
- The People invite's Name hint now matches behavior ("How warbag greets them, and how others see them").
- **Instinct joins the AI handoff protocol** (CLAUDE.md): only when Hudson asks, versioned notes, findings never permission.

## 2026-11-23 · Room Tuner moves into warbag

Hudson resumed Room Tuner after Mosey's build work (Mosey's remaining steps are his). It was a standalone page published from another Claude session; its code came back from that page and his downloads (`roomtune.zip`, `room-tuner-setups.json`).

- **Native app at `/roomtune`, letter R.** Same sound analysis, Lossless decoder and fit as before (ported to TypeScript, math unchanged; the decoder matches ffmpeg sample for sample). Screens rebuilt in warbag's look and shared primitives (Hudson chose this over embedding the old page).
- **Who can use it** (Hudson): anyone with an account he turns it on for (People → a person → Apps), plus a **view link** per setup for anyone without an account. Setups are private to their owner; admins don't see other people's setups. App access is checked on every read and save, so turning it off takes effect on the next request.
- **One JSON document per setup** in `roomtune_setups`, cleaned on the server (`cleanSetup`) before every save or import. No audio is stored, only 55 numbers per recording; recordings are analyzed in the browser.
- **Saving:** the page saves the whole setup a moment after each change, one save at a time, and says "Saved to your account" only after the server confirms. A failed save keeps the change on the page with Try again.
- **Import:** Room Tuner's export file adds its setups as new ones (copies, never overwrites), all or nothing.
- **Reading an EQ screenshot** uses the Anthropic key Mosey's receipts already use; the image isn't kept, 20 reads per person per hour. Without the key the button is hidden.
- Room Tuner's measurement notes and its own roadmap live in `docs/ROOMTUNE.md`. The unprocessed iPhone recorder stays out of scope (superseded 2026-12-01: the recorder comes first).

## 2026-11-23 · Mosey cleanup

- **Deleting a trip deletes its receipt photos** from storage too (best effort, after the database rows are gone), closing the known gap.
- **Browser tests now sign in as a co-organizer and as a people manager** (`e2e/roles.spec.ts`), alongside the database tests of their rules.
- The invite form's role field is labelled "Add as".

## 2026-11-23 · Mosey: editing confidence

From the agent's test: a note landed on the wrong entry while an editor was open. Reproduced: several editors could be open at once (a stop's More, another stop's More, a day's add box), each with fields labelled Notes, Place and When, so a field filled by its label (as a browser agent does, and as screen readers announce) could reach the wrong one.

- **One editor at a time** on a page (`src/app/mosey/editing.ts`): opening another closes the current one. Covers stops' More, a day's add box, and the extra details of the Ideas add box.
- **Unsaved changes are never thrown away by accident:** opening another editor, or the row's Close, keeps it open with "Save or cancel these changes first." Cancel is the explicit way to discard.
- **Named:** the editor says "Editing: Van pickup" (also its accessible name) and has a strong border.
- **Save closes it,** and the entry shows "Saved ✓" only after the server confirms.
- Test: `e2e/mosey-editing.spec.ts` failed before the fix (two Notes fields on the page) and passes after.

## 2026-11-23 · Mosey: getting into a trip (access clarity)

From the agent's test: signing in worked, but an empty trip list and a bare 404 didn't say what was missing, and the empty list suggested starting a new trip (a duplicate risk). Hudson: fix access first; invite by email is fine; trip links that people can join from later should stay.

- **Invite by email** (Manage, the trip's owner if they can add people to warbag: an admin or people manager): name, email, Member or Co-organizer, "Email them how to sign in". One step puts them on warbag (if new) and on the trip; the email names the trip and links to sign-in with the trip as the next page. A member invite never downgrades a co-organizer.
- **Trip link** (was "View link"): anyone with it sees the plan and ideas (never money or members-only details) and can **Ask to join** with a name and email, now or any time. Nothing is created until the owner taps **Add** under Manage → Asking to join (a count shows beside Manage); Add puts them on the trip and emails them. Decline deletes the request. The reply never reveals who's on warbag; asks are limited per trip (25 pending, 10 an hour). Someone already on the trip sees "You're on this trip. Open it".
- **Clear dead ends:** an empty trip list says who you're signed in as and what to ask for; a trip that isn't shared with you (or doesn't exist; same words for both) says the same instead of a bare 404. "New trip" is no longer suggested in the empty state.
- Members see money, so joining from a link needs the owner's Add, matching Gyfte's family link.

## 2026-11-23 · Settings save themselves

Hudson: a Save button under every section of a trip's settings is a UX oversight; settings should autosave.

- **Settings save themselves.** Checkbox lists (trip members and co-organizers, a person's apps and groups, People manager, a group's people and apps) save a moment after each change, sending exactly what's ticked. Single fields (names, Your name) save when you leave the field or press Return. Trip details save when a field is left and dates as soon as they're picked. A day's area and tag save when a field is left (Done closes them). "Part of options" saves when picked.
- **Status, never early:** "Saving…" while the server works, then "Saved ✓" only after it confirms, or the error. Shared pieces: `useAutosave` and `SaveStatus` in `src/components/ui/forms.tsx`.
- **Buttons stay for actions, not settings:** creating something (Create trip, Add expense), doing something to what's ticked ("Bring forward", "Copy to 2027"), and the stop editor in More, which changes many fields together.

## 2026-11-23 · Mosey: no sample family

Hudson: remove the sample family stuff from Mosey. Gyfte's sample family (its group and made-up people at `@sample.invalid`) no longer appears in a trip's Members or Co-organizers lists, and the server refuses adding them. Gyfte keeps it for "View as"; People still lists them.

## 2026-11-23 · Fix: deleting a trip with expenses

Found while making screenshots: Delete trip failed for any trip with expenses (the cascade removed the trip's people before their expense rows, so a reference check fired too early). The person references on expenses and payments are now checked when the delete finishes (deferrable, migration 0023). Removing one person is still refused in code while they're in expenses or payments. Test: a trip with expenses, payments and a frozen statement deletes completely and leaves other trips alone.

## 2026-11-23 · People managers (the agent can manage people and groups)

Hudson wants the agent to have People and groups access, without admin. Chosen level (asked): **People manager**.

- **Can:** see People and groups, invite people, rename people, create, rename and edit groups and who's in them, give people and groups app access.
- **Can't:** change its own apps or groups, change an admin (name, apps, groups, or remove an admin from a group), give apps to a group it's in, remove people, delete groups, make anyone an admin or a people manager. All checked in `src/lib/people.ts` on the server; screens hide what it can't do.
- **Admins set it** on a person's page (People manager), never on themselves. Turning it off applies on the next request.
- Why the self and admin limits: whoever edits groups could otherwise widen their own access (join the family group, give themselves apps) or take an admin's away.

## 2026-11-23 · Mosey: co-organizers (and an agent with full control)

Hudson: an agent with basically full control is fine, without admin.

- **Co-organizers** on a trip (Manage → Co-organizers, people only): a `manage` grant. They do everything the owner can on that trip: plan, ideas, options, who's going, people, money, settle-up, trip details.
- **Owner-only (or an admin):** who the trip is shared with (members, co-organizers, view links) and deleting it. So a co-organizer, including an agent, can't hand the trip to anyone else or delete it.
- **Never admin:** People, groups and app access stay with admins. The agent signs in to its own account (email code to its inbox each run).
- Saving the members list never downgrades a co-organizer; removing one takes effect on their next request.
- CLAUDE.md's assistant rule updated to match (own non-admin account; Hudson decides how much it can do).

## 2026-11-23 · Sign-in: why the agent keeps getting signed out

- Diagnosis: nothing in warbag ties a session to an IP address. Sessions last 60 days and refresh daily; Better Auth 1.7.18 stores the sign-in IP and browser as a record only, and uses the IP (from `x-forwarded-for`) just for sign-in rate limits. The sign-outs Hudson saw were an agentic operator's browser, which starts from a fresh profile each run and keeps no cookies, so each run is signed out.
- No owner password and no sharing Hudson's session with an agent. For now an agent reviews trips through a read-only view link; a proper assistant identity, passkeys and signed-in devices are on the roadmap.

## 2026-11-23 · Mosey: reordering stops in a day

- **Times set the order;** untimed stops (Any time, Time TBD) can be placed anywhere, and stops at the same time can swap. Moving an untimed stop next to another gives it that stop's time as its place (`mosey_stops.sort_at`), so "Groceries on the way" stays between the 12:00 pickup and the 1:30 drive. Two stops at different times can't swap: "Times set the order. Change its time to move it there."
- **A Reorder mode** on the day card (organizers, two or more stops): up and down buttons on each row while it's on, Done to leave. No buttons on everyday rows; tap and keyboard, no drag.
- Change: Time TBD and Any time no longer have a fixed order between them; they keep the order people give them (supersedes that line in "typing when a stop happens").
- Not here: moving between days (use Move to Ideas or Move to a day), drag and drop.

## 2026-11-23 · Mosey: competing options

For plans like "Monday afternoon: ski, hike or spa", the pattern group-trip apps use for "who's in" (choices, not per-line RSVPs).

- **Options are a group of two or more stops on one day** (`mosey_choices`, `mosey_stops.choice_id`). Organizers add them with "+ Add options" on a day (what's being decided, an optional When for all of them, the options), or group an existing stop from its More ("Part of options"). Each option is a normal stop: its own time, place, status, meal.
- **One pick per person:** "Pick this" / "Your pick" on each option; picking another moves it (server-enforced; "maybe" isn't a pick). "Who picked what" lists everyone, with how many haven't picked; organizers can set anyone's pick there.
- **One block on the day card,** placed where its first option falls in the day; a When all options share shows once in the header.
- **Ungroup** keeps the stops and the picks. Moving or deleting options until one is left dissolves the group; the last one stays an ordinary stop.
- View links show the options and their titles, never who picked what. Not here: a "decided" state, options in Ideas, deadlines to pick.

## 2026-11-23 · Mosey: ask who's going only where it matters

Hudson: "Who's going?" on every stop felt like an extra button. Research: group-trip apps put "who's in" on choices (voting on activities), event apps show a compact tappable summary of who's coming, and family reunions RSVP once for the trip and opt in only to extras.

- **Everyone by default.** A stop shows nothing about attendance unless someone ticks **Ask who's going** in its form (for a split day, limited seats, an optional night out). Marking is refused on stops that don't ask. Stops already marked before this change keep asking.
- **One tappable summary** on those stops ("Going: Ann, Ben, Cal · Maybe: Dee", or "Who's going?") opens the full list; organizers mark anyone there, everyone else sees it read-only except their own row.
- **You mark yourself in one tap** on the stop: "I'm going" / "Maybe" (tap again to clear), for anyone linked to a name on Money.
- Supersedes the per-stop "Who's going?" link in "stop status and who's going" below. Later, maybe: linking competing options ("Monday: ski, hike or spa") as one choice.

## 2026-11-23 · Mosey: meals

From the Christmas-trip notes (WRB-20261122-02 section 11): meals live inside the plan and Ideas, not a fourth tab or a separate meal planner.

- **Any stop or idea can be a meal:** Breakfast, Lunch, Dinner, or Food & drink (restaurants, takeout, a grocery run), plus an optional "Who's handling it" ("Ann cooking, Cal brings pie"), hidden on view links for members-only stops like notes.
- **On a day card,** a meal with no time shows "Dinner" where the time goes and sits at its usual hour (breakfast 8, lunch 12:30, dinner 6:30); a timed meal shows a quiet "Lunch" beside its name. Status (Tentative, Confirmed...) works as for any stop.
- **Ideas has a Food & drink filter** for competing options; moving one to a day moves the same record, never a copy.
- **Not here (later, opt-in):** meal budgets (a budget is an estimate, never an expense), shopping checklists, cooking assignments, AI menus.
- Also: "Who's going?" only appears once the trip has people on Money.

## 2026-11-23 · Mosey: kids on the trip, adults in the money

Hudson's choice (asked, Nov 23): **adults only by default.**

- **A "Kid" setting on each person** on Money (organizers). Kids stay on the one people list: the plan, who's going, and Money's People section.
- **Splits:** a new expense starts with every adult ticked and every kid unticked ("All adults"); a kid added later stays out. Ticking a kid in counts their share toward their household (households already settle as one). A kid with no household can't be ticked in, so a share never lands on a child alone.
- **Kids never pay or get paid:** not in Paid by or payments, refused on the server too, and never the person everyone settles through.
- **Nothing old changes.** Expenses keep exactly who they were split with. Marking someone a kid is refused if they paid for something or are in a payment, or if they're in splits with no household (their balance would otherwise sit on them).
- A kid who's in no split isn't listed in settle-up.

## 2026-11-23 · Mosey: stop status and who's going

- **Status:** none, Tentative, Inquiry sent, Confirmed or Booked, chosen in the stop's form by anyone who can edit it; a small label beside the name (Confirmed and Booked filled, the others outlined). View links show it. Words in docs/LANGUAGE.md.
- **Who's going uses the trip's people list** (the people on Money), not a second roster. Each stop and idea shows "Going: … · Maybe: …" and "Who's going?" / "Change". Two choices per person; tapping the one that's on clears it, so not marked never reads as "no".
- **Who can mark:** organizers anyone on the list; a member only the person linked to their own account. Members only: viewers and view links never see names or attendance (checked on the server, like money). Removing a person removes their marks.
- **Kids:** stay on the people list, so they can be marked for stops. Keeping them out of money splits is the separate kids change.
- Not here: votes between options, deadlines and reminders, attendance counts on the calendar.

## 2026-11-23 · Mosey: the Ideas layout

- **No day menu on every idea.** Organizers see one quiet "Move to a day"; it opens the trip's days as buttons ("Fri 17") and one tap puts the idea on that day. An idea someone suggested for a day shows "Add to Tue, Dec 21" (one tap) and "Other day". Inside a day card's "Suggested for this day", the same shortcut appears.
- **Pasting a link** into an add box (Ideas or a day card) files it as the link and asks "What is it?", instead of making the link the title.
- Members still suggest a day by adding from that day's card; organizers decide what goes on the plan.

## 2026-11-23 · Mosey: typing when a stop happens

- **One "When" box, typed like Crewmaxxing.** "7pm", "9:30a", "14:30", "930", "noon". A bare hour is read the likely way (7 to 11 morning, 12 to 6 afternoon) and the box says "Read as 9:00 AM. Add a or p to change."; on leaving the box it shows the full reading. The parser is copied from Crewmaxxing (`src/lib/time-input.ts`, same tests) so both apps read times the same; keep them in step.
- **Parts of the day and TBD:** one tap for Morning, Afternoon, Evening or TBD, or type them. Empty is still any time. Stored as `time_of_day` next to the exact time (never both).
- **Order in a day:** a part of the day sorts at the start of its window (morning from 5am, afternoon from noon, evening from 5pm), before exact times there; then time TBD, then any time.
- Not here: ranges ("2-4"), and times typed in the title ("Dinner at 7"); the second is part of the later natural-language quick add.

## 2026-11-23 · Mosey: day cards and the trip calendar

From Hudson's Christmas-trip test (WRB-20261122-02, sections 2 and 10) and a ticket-calendar screenshot he liked.

- **Mosey's own header:** an M mark (burnt orange) and "Mosey" link to the trip list; "warbag" is a quiet link home on the right. Other apps keep the W for now.
- **A calendar on top of Plan:** the trip's weeks with its days solid and the days around them faded. Each day shows its first time ("6:30p") and "+2" for more, or dots for any-time plans; today is filled navy. Tapping a day jumps to its card. Shown for trips longer than a day. (2026-11-24: trips of a week or less show one row of just their days.)
- **One card per day:** a raised card with the date, "Day 3", and an optional area and tag ("Brooklyn → Hillsdale · Travel day"). Today gets a "Today" mark and a darker border. Once a trip is under way, days already over start collapsed with a count; any day can be collapsed or opened.
- **One add action per day:** "+ Add to this day" opens the add box (and focuses it) instead of a box always open on every day. Members see "Suggest for this day".
- **Area and tag:** free text, both optional, organizers only, set from the card ("Add area or tag"); tag suggestions are Travel day, Flexible, Rest day, Free day. Stored per trip day (`mosey_days`); a day outside the trip's dates isn't shown. View links show them.
- **Not in this change:** reordering stops, easier time entry, the Ideas layout, stop status and attendance.

## 2026-11-22 · Mosey: paper receipts

Hudson's first real tests were paper restaurant receipts, not app receipts. One of three got the wrong total (Bar Oliver: it suggested $338.97, the 22% row, without asking; Hudson's card statement later confirmed $338.97, so the problem was being sure without a way to check, not the amount), and an obscured date silently became the trip's first day.

- **The reader follows paper rules:** handwriting overrides print; a suggested-tip table is options, not a charge; a printed gratuity line is already in the total; the signed card slip beats the itemized check; with no tip written, the printed total stands. Effort raised from low to medium for handwriting and faded thermal paper (still a few cents a receipt).
- **Tip tables and added tips always ask (Nov 23).** The first real-photo run scored 6/8; Bar Oliver came back fully confident from a ticked tip-table row, with no way to check it (the statement later showed the amount was right). A prompt can't make tick-reading reliable, so the reader now lists every tip-table row (marked or not, even cut-off ones) and says where its total came from. When the total came from a tip table, or from adding a handwritten tip to an unreadable written total, the form fills in nothing and offers every row's total, marked rows first, plus "Something else". Printed and written totals still fill in.
- **The receipt's own arithmetic is checked (Nov 23).** The reader copies the lines the printed total adds up from (subtotal, taxes, fees, printed gratuity, discounts). If they don't add up to the total it read, a digit was misread, so the form asks and offers both (Sobre Masa read $167.86; its lines give $167.66). Known limit: Cozy Royale's handwritten 4 reads as a 9; the form asks and "Something else" covers it.
- **Unsure means ask.** When more than one amount could be the charge, the form fills in none and asks "Which total was charged?" with each amount and where it came from, plus "Something else".
- **Dates are never guessed.** From a photo, an unreadable date stays empty and must be chosen ("Choose the date on the receipt."). Past dates are fine.
- **Unsaved photos can go.** "Discard photo" under the form, and a "photos not saved as expenses" list on Money with Use it and Discard. The uploader or an organizer can discard; a photo saved with an expense stays. Discarding deletes the image from the Blob store too.
- **IDs and cards in the photo:** the reader flags a photo that also shows an ID, payment card or other personal document, and the form says so: "Only trip members can see it, but you can discard it and retake the photo without it." No automatic blurring (unreliable); the photo stays members-only.
- **Checking against real receipts:** `npm run eval:receipts` runs the real reader over a private folder of photos and an expected.json (RECEIPT_EVAL_DIR, ANTHROPIC_API_KEY). Real receipts never go in the repo or the normal tests.

## 2026-11-22 · Mosey safety: account removal and receipt saves

- **Removing an account never deletes trips.** The trips that person organizes move to the admin doing the removal, with every expense, payment, statement and receipt; the confirmation says how many. Their name stays on the trip's money, unlinked from the account. The database refuses to delete an account row that still organizes a trip (`on delete restrict`), so nothing outside the app's removal can cascade either.
- **An expense and its receipt save together.** Saving from a photo is one transaction: both happen or neither does. A receipt already saved as an expense is refused ("This receipt is already saved as an expense."), so a double tap or a retry can't create a duplicate. Found in ChatGPT's review WRB-20261122-02.

## 2026-11-22 · Mosey PR 4: receipt photos with AI drafts

- **The AI suggests, a person saves.** A photo produces a suggested merchant, date, total and short description, shown in the expense form marked "Filled in from the photo. Check it before saving." It never picks who paid or who shares; nothing reaches the ledger until someone taps Add expense. Manual entry always works, and the form says so when reading fails or isn't set up.
- **Model:** Claude Opus 5.5 (`claude-opus-5-5`, the current default), structured output against a fixed schema, effort `low`, server-side refusal fallback on. About a cent per receipt. Text on a receipt is treated as data, never instructions; card and account numbers are never put in any field.
- **Privacy:** the browser redraws each photo as a JPEG of at most 2000px before upload, which drops hidden photo data such as GPS. Photos go to a private Vercel Blob store and are only served through `/mosey/receipts/<id>` after a trip-membership check (`no-store`, `nosniff`, noindex). No blob URL reaches a browser; view links and view grants never see receipts. Files are checked by their bytes (JPEG, PNG, WebP), 4 MB max (Vercel caps requests at 4.5 MB).
- **Duplicates:** a warning when the same photo was uploaded before, or an expense on the same day for the same amount already exists.
- **Setup:** a private Blob store (`BLOB_READ_WRITE_TOKEN`) and `ANTHROPIC_API_KEY`, Production only (SETUP.md Part G). Without them the receipt button is hidden. Tests never call the real AI.
- **Not yet:** photos of a deleted trip stay in the Blob store (the database rows go); line items, several receipts at once, and auto-posting are out of scope.

## 2026-11-22 · Mosey PR 3: expenses and settle-up

- **People on a trip's money are their own list**: a name, an optional household, and an optional link to a warbag account on the trip (so they see "You owe" on their screen). Organizers manage it; someone already in an expense or payment can't be removed.
- **Members add expenses and payments and change only their own; organizers change anything.** Deleted expenses and payments are kept, marked deleted, and never counted. Every change goes in the change log with before and after.
- **Split defaults to everyone**, with "Everyone" and "Nobody" shortcuts; the form shows "Split N ways, about $X each" before saving and won't save with nobody in the split. People added later are included by default.
- **Settle up shows final payments first**, then each household's share, what they paid or already sent, and a plain sentence on credits ("$412.37 they already put in is taken off their $1,482.06, so only $1,069.69 is left to send"), then a balance check and a copy-ready message. No Venmo requests are sent.
- **Freeze** saves the settle-up as a numbered version that never changes; later edits make a new version.
- **Money is members-only**: no Money tab, data or page for view links or view grants (checked on the server).

## 2026-11-22 · Mosey money rules (PR 2)

- **Whole cents everywhere.** Each person's share is kept exact across the whole trip and rounded once at the end (largest remainder first), so everyone is within a cent of their true share and the shares add up to what was spent exactly. People with identical shares can differ by one cent only when the cents force it.
- **Net = paid + sent - share - received.** "You owe" / "You are owed" in the interface, never negative numbers.
- **Already paid is a payment, not a change to the split** (fixes the old sheet's "P"). Example: three split $120 and one already paid the payer $40: the payer is still owed $40, one person owes $40, the third owes nothing, and all three keep a $40 share. A cost settled outside Mosey (Maine's cabins) can be entered as the split plus the payments, or left out; both give the same result.
- **Households are summed after.** Couples settle as one; people on their own never combine. Nobody pays someone in their own household.
- **Two settle-up styles over the same balances:** Direct (largest debtor pays largest creditor; few payments, not promised to be the fewest) and Through one person (everyone settles with one hub). Choosing one never changes a balance.
- **Checked against the real sheets privately** (downloaded to the session's temporary folder, never committed; automated tests use made-up people only). Maine matches to the penny ($1,211.41 to Hudson + Molly). North Shore matches except one cent: the sheet collected $3,665.88 for $3,665.87 owed; Mosey collects exactly $3,665.87 (Sarah $483.70, Andrew $483.69, identical exact shares).

## 2026-11-22 · Mosey PR 1: trips, Plan and Ideas

- **A trip is a name, a place and a date range;** its days fill in. The Plan is one card per day; Ideas are stops with no day. A stop is a title plus optional time (wall-clock, no time zones), place (with Open in Maps, no Google key), link, notes.
- **Roles reuse the shared access tables** (app "mosey", type "trip"): organizer = manage (owner, plans, shares), member = contribute (adds ideas; a day they pick is a suggestion for an organizer to confirm; edits and deletes only their own ideas), viewer = view.
- **The view link** (/m/…) shows Plan and Ideas without sign-in. Stops marked "Members only" show just their title there: no place, link or notes. Viewers with a view grant see the same.
- **Shortening a trip moves stops on dropped days back to Ideas** instead of deleting them.
- **Who sees Mosey:** people given the app (only Hudson at first) and anyone added to a trip. Money (expenses, settle-up) comes in PRs 2 and 3; receipts with AI drafts in PR 4. Address search (OpenStreetMap) after the trial.

## 2026-11-22 · Next apps (Hudson)

- **Mosey** is the trip planner's name and the next priority after Gyfte. It should reuse what Gyfte, Chirk and CMX already solved; details to come.
- **Room tuner**, a custom Sonarworks-style tool Hudson already built, will be migrated into warbag. Source and timing to confirm.

## 2026-11-22 · Import review keeps choices when the group changes

- Picking the group on the import review no longer reloads the page (every group's people load up front), so who's who, parents, split rows and skips stay as set, in any order.
- Picks that don't fit the new group are cleared rather than kept: a person or parent who isn't in it, and "Someone in the group" when switching to no group. The server still re-checks everything on import.

## 2026-11-21 · Second editorial pass (from WRB-20261121-07)

- **No launcher signature or tagline** (Hudson: warbag is a personal app, not a public product). The faint oversized W was tried and dropped; "What's in your warbag" is replaced by a plain "Hi, Hudson". Colors and fonts unchanged.
- **Desktop launcher uses the width:** headline and apps side by side instead of a stretched phone column.
- **Gyfte, modest:** list pages lead with the person's name; "Christmas 2026" sits above it and the date line no longer repeats the year. Nothing theatrical above forms.

## 2026-11-21 · Connecting name-only lists to people

- **Lists under just a name** (from an import's "Just a name", or a list for someone without an account) can be connected to a person in the group from the group page's Manage, by an admin in that group.
- **Connect moves every year at once** in that group: the person becomes the owner and the one the list is for, the same as if the import had matched them. Claims stay, and are hidden from them like on any list of theirs. Lists in other groups aren't touched. It's in the activity log.
- **It refuses rather than merges** when the person already has a list for the same Christmas; the message names the year.
- **Group pages show name-only people who only have past lists** as a row that opens their latest list, so imported history is reachable before it's connected.

## 2026-11-21 · Ask to join (request with email, Hudson approves)

- **On a family link,** "Not on here? Ask to join" takes a name and email. The reply is "Welcome to Gyfte" and one sentence: once added, come back and tap This is me. It's the same reply whether or not the email already has an account, so the form reveals nothing.
- **Nothing is created until an admin in that group taps Add.** Add creates the account (or finds the existing one) and puts them in the group. No email is sent; This is me on the family link sends the sign-in link. Decline deletes the request. Both are in the activity log.
- **Limits:** one pending request per email per group (a repeat just updates the name), at most 10 new requests per group per hour and 25 waiting. Turning off the family link stops requests. Sample families never take them.
- **Where it shows:** a count on the group page's Manage, and the list inside it. Only admins in the group see requests.
- "Welcome to warbag" is for requests that don't come through a Gyfte link; there are none yet, so only the Gyfte wording exists.

## 2026-11-21 · Gyfte everyday flow (stage 2, from WRB-20261121-07)

- **Three places, one nav:** My list (lists you look after: yours and your kids'), Family (your group; with one family it opens straight to it), I'm getting (your claims). Lists shared with you outside a group still show on My list under "Shared with you", so nothing disappears.
- **Organizer tools are under Manage**, closed by default: groups, new group, sample family and import on Gyfte home; your kids, family link and members on a group page.
- **Sharing is a status line** on a list ("Shared with Ford Family"), opened to change it. Nothing about sharing changed; it's only folded away.
- **Gift rows** keep the star and More in a fixed right column. A group with one year doesn't show a year nav.
- The second editorial pass (one launcher signature, modest Gyfte typography) is a separate PR after Hudson sees this flow.

## 2026-11-21 · Stage 2 answers (Hudson)

- **Family as the landing view** when the way you arrived makes it sensible (a family link or a group page); otherwise Gyfte opens on your own lists.
- **Section headings in the serif**, larger and simpler (a word or two; the year nav carries the year, so headings don't repeat it).
- **After asking to join:** "Welcome to Gyfte" when they came through a Gyfte link, "Welcome to warbag" otherwise, plus one plain sentence on what happens next.
- **Lighter repeated actions:** "I'll get this" and "This is me" are soft filled buttons (still 44px), so gift and people names lead.

## 2026-11-21 · Safety fixes after the look

- **Family-link sign-in returns to the list you opened.** The list page's "go back" carries the list id; the sign-in email's return path is built on the server from ids and only points at a list in that same group (otherwise the group page). Nothing from the visitor becomes a URL.
- **Copy to this year shows for co-parents**, not just the list owner, matching what the server already allowed. It names the group the copy goes into; group names are only shown to members.
- **Import says who will see it:** the review step and the done message name the group the lists are shared with, or say they're private.

## 2026-11-21 · Look and open answers (Hudson)

- **Visual direction: "Editorial OS"** (see DESIGN.md). Paper and navy palette, Instrument Serif titles, one-letter monograms (W, G). The illustrated logo is paused. *(Monograms on the launcher and the square behind letters superseded 2026-11-24: launcher is text only; letters are bare.)* Hudson chose to do the look before the next round of Gyfte fixes.
- **Imported history is shared** with the group it's imported into (already how the import works; the review will say so plainly).
- **Request to join:** someone without an account can ask to join a group by giving their name and email; Hudson approves before any account exists. Not built yet.
- **Family link scope:** stays as built: anyone with the link sees every year's lists for the group (names and wanted gifts, never claims). It's a bridge until everyone has an account, then Hudson turns it off.

## 2026-11-21 · Import into a group (step 4)

- **The review picks a group** ("Put the lists in"; or "No group (private to me)"). Lists are filed there and shared with it; past years stay read-only.
- **"Who is this?" per tab:** Me; Someone in the group (their history becomes theirs: they own it, the list is for their account); A kid (pick the parent; an existing kid of that parent with the same name is reused, else created); Kids together (split rows: name the kids and a parent, then each row goes to one kid or to "Both / all" on a joint list, unticked rows are skipped); Just a name (managed by the importer, the old behavior); Skip this tab.
- **Starting guesses only:** your tab is Me; members match by first name; a tab naming two people ("Eleanor and Genevieve") starts as Kids together with those names and no parent picked. Split rows start as "Both"; a row that mentions a kid's name shows a hint but isn't moved.
- **Checked on the server before writing** (people and parents must be in the group, 2 to 6 kids for a split, your own group only), written in one transaction, and re-importing skips any person-and-Christmas that already exists.

## 2026-11-21 · Kids under parents (step 3)

- **Kids are their own people in Gyfte** (`gyfte_kids`), no account or email, with one or more parents (`gyfte_kid_parents`). Any group member can add their kid; only parents change a kid or add another parent (someone from one of their groups).
- **Every parent manages the kid's lists.** The parent who starts a list owns it; the others get "Can edit" on it automatically, including parents added later. Parents see claims (they aren't the recipient).
- **Joint lists** are lists for several kids together (`gyfte_list_kids` with 2+ kids), shown as "Eleanor & Genevieve (together)": a shared gift exists once and is claimed once.
- **Year links, bring-forward and Copy to this year follow the kid**, whichever parent started each list; any parent can copy a kid's list forward, and the copy stays in the same group with the same parents.
- **Group page:** kids sit under their first parent in the group with "Start list" for parents; "Your kids" has Add a kid, Add a parent and "Start a joint list". Kids show in every group their parent is in, never in a sample group.
- **Removing a parent** hands their kids' lists to another of the kid's parents (or the admin if none).
- Next: the real import into a group, splitting the joint tab into Eleanor, Genevieve, both (joint list) or skip.

## 2026-11-21 · Family links and "This is me" (step 2)

- **Family link** (`/j/<token>`, one per group, admins only; not for sample groups): Copy, Replace (old link stops) or Turn off on the group page. Anyone with it sees the group's people, years and wanted gifts (received gifts hidden), never claims, without signing in. Signed-in members who open it go to the real group page.
- **"This is me"** next to a member's name emails *that person* a one-tap sign-in link (Better Auth magic link: existing accounts only, single use, one hour, stored hashed), at the address on their account; the page never shows it. Picking someone else's name only sends them an email. Limited to 3 sends per person and 30 per group per 15 minutes.
- Tapping the emailed link signs them in on that device (60-day session) and lands them on the group page, where they can claim and "Start my list". Kids have no button; parents manage them.
- Everyone who joins this way is a normal warbag account (the same one every app uses).
- Not done yet: personal sign-in links to text one person (option C); request-a-group for non-admins.

## 2026-11-21 · Gyfte groups and the sample family (Hudson)

- **A Gyfte group is a page:** group > year > each person's list (Christmas that year, then that year's birthdays). People with no list yet show "No list yet"; you get "Start my list". Year links show only years with lists you can open.
- **Membership is a regular warbag group** (managed on the People screens); every list in a Gyfte group is shared with it ("See and claim"). Group members can open Gyfte and start their own list in the group without separate app access.
- **Only admins create groups.** Others will get a "request a group" step later; Hudson decides (personal app, he manages who can do what).
- **One account everywhere:** anyone who joins through Gyfte gets a normal warbag account, so other apps can be given to them later from the People screens.
- **Sample family** (admins): made-up people (`@sample.invalid`, can never get a sign-in code), a kid managed by "Sample Mom", this year's and last year's lists, a few claims. Kept off your own Lists page. **View as** shows any made-up person's view, read-only; it never works for real people or for non-admins. **Delete sample family** removes the group, its people, lists, claims, grants and links.
- Next: the group link for the family chat with "This is me" (one-tap email to confirm, once per device), then kids under parents, then the real import into a group.

## 2026-11-21 · Gyfte history: read-only by default, copy to this year (ChatGPT note WRB-20261121-04, part B)

- **Past lists are read-only** (History = two weeks after the date). Adding, editing, starring, Got it, bulk add, bring-forward into it, settings and delete are refused on the server unless the manager turns on **Edit history** (a banner with Edit history / Done; forms in that mode send an explicit flag). Imported 2020-2025 lists are therefore locked by default.
- **Sharing stays available on past lists** without Edit history: it doesn't change the record, and sharing old years with family is useful. Claims on past lists were already refused.
- **Copy to this year** (past lists, owner only): pick gifts (unreceived ones ticked, received ones offered unticked) and copy them to the same person's current list for that occasion, created if needed (Christmas: Dec 25; birthday: next same day). No claims are copied, gifts already there by name are skipped, the old list is unchanged. Owner only because it may create a list in their name; co-managers can still bring gifts forward from the current list.

## 2026-11-21 · Account name and year links

- **Account page** (`/account`, header link "Account"): your display name, your email, Sign out. The header no longer shows the email or Sign out directly.
- **Gyfte uses your account name**, never a guess from your email. Your first list "for me" sets the account name if you hadn't.
- **Year links on a list** ("‹ 2024 · 2026 ›"): the same person's lists for the same occasion, only those you can open.

## 2026-11-21 · Gyfte safety fixes and next steps (Hudson, after ChatGPT notes WRB-20261121-02 and -03)

- **Removing a person moves the Gyfte lists they manage to the admin removing them** (theirs and their kids'), instead of deleting them. Lists that were for them keep the name but lose the account link. Gifts they claimed become unclaimed. The confirmation spells out both counts first.
- **My claims freezes** once a list stops being shared with you: only the name you saw when claiming, no link, no later edits; you can Clear it.
- **A list shared with you opens Gyfte** even without Gyfte app access (the launcher shows Gyfte, the list opens, claiming works). App access is only needed to make your own lists and imports. Matches the access rule that item grants work on their own.
- **Kids (approved direction, not built yet):** each child is their own person in Gyfte with their own lists and year-by-year history, managed by one or more parents, no account needed. Gifts for siblings together live on a joint list so they can be claimed once; each child's page links to it. The import review assigns rows from a joint tab to one child, both (joint list) or skip. Parents see claims; the child never would once they have an account.
- **Order:** safety fixes, then account display name and a per-person year navigator, then kids (and connecting imported name-only lists to people), then the real import, then photos (upload or image link), then automatic link previews.
- Link names also read the product from the query when the path has none (`/product?id=fm-1` -> "FM 1").

## 2026-11-21 · Gyfte spreadsheet import (PR C)

- **Two steps:** upload an .xlsx (Google Sheets: File, Download, Microsoft Excel) into a private draft (`gyfte_imports`, owner only, one open draft per person), review, then Import. The file isn't kept; the source sheet is never changed.
- **Reader** (`src/lib/gyfte/sheet-import.ts`): one Christmas list per tab per year. Handles links behind "Here" / "Link 1" / product titles, ditto and "or" rows merged into the gift above, X marks and strikethrough as Got it, a price in the first column, sizes Google turned into dates, rows before any year heading (newest year assumed), and headings ("Clothes", ALL-CAPS lines) as unticked rows. Every guess is shown as a note on the row.
- **Applying:** lists are owned by the importer and private; the tab picked as "me" is marked as theirs. Lists that already exist (same person and Christmas) are skipped, so importing twice can't duplicate. Received gifts become Got it on that Christmas.
- **Later:** connect an imported list (e.g. "Molly") to that person's account when they join, so they own their own history.
- Tests use a made-up spreadsheet with the same quirks; no family data in the repo (earlier tests' real links and gift names replaced with fictional ones).
- `exceljs` reads the file; its old `uuid` dependency is overridden to a fixed version (audit stays at zero).

## 2026-11-21 · Gyfte bulk add (Hudson: "pretty generous import rules")

- **"Add several at once"** under the Add box: paste many gifts, see a live preview, untick anything that isn't a gift, then "Add N gifts". They go on top in paste order.
- **Generous parsing** (`src/lib/gyfte/bulk.ts`, pure, shared by preview and server): one gift per line; bullets, numbers and checkboxes stripped; links anywhere on a line (the rest is the name, a bare link is named from its address); prices ("$40", "under $30"), sizes ("size L") and colors ("color: navy") pulled out; spreadsheet rows read in the family sheet's column order; header rows, year lines and exact repeats skipped; up to 100 per paste.
- **Likely headings** (short un-bulleted lines with no link or details in a mostly bulleted paste, like "Clothes") start unticked.
- The server re-parses the pasted text itself and only uses the preview's unticked positions; it never trusts parsed gifts from the browser.
- The same parser will read the 2020-2025 sheet in the import (PR C).

## 2026-11-21 · Gyfte sharing and claims (PR B)

- **Two sharing levels on a list:** "See and claim" (contribute; groups and people) and "Can edit" (manage; people only, e.g. a partner or other parent).
- **Who you can share with:** your own groups and the people in them (admins: everyone). Nobody discovers who else is on warbag through sharing.
- **Claims live in `gyfte_claims`**, one active claim per item by a unique index (a race has one winner; the other sees "Someone just claimed this"). A deleted item keeps the claim as "removed" for the claimer until they clear it.
- **The recipient check is server-side in `getList`:** claim rows are only read for viewers allowed to see them, so the recipient's page carries no claim data at all. Tests break the rule on purpose to prove they catch it.
- **Share links** are view-only and show only wanted gifts (no received items, no claims) at `/g/<token>`.
- **The one-tap suggestion** copies the owner's most recent shared list's sharing, only when tapped.

## 2026-11-21 · Gyfte rules (Hudson, after ChatGPT review WRB-20261120-02)

1. **One list per person per occasion** ("Christmas 2026", "Birthday 2027"); past occasions live under History. Lists never need closing.
2. **Adding is one box** (paste a link or type a name); size, color, notes, price and extra links sit under "More". Links are cleaned of tracking junk and shown by store name.
3. **A new list can bring forward** the last list's unreceived items (never its claims), each easy to untick.
4. **Claims** default to Anonymous (Off and Named stay available per list). One active claimer per item, claimed atomically; only the claimer can undo.
5. **Who sees claims:** everyone with access to a list except the person it's for. That covers parents on kids' lists and a partner helping manage a list. Each list records who it's for: an account, or just a name (kids). Connecting a name to an account later hides claims from them from then on. Enforced in Gyfte's server code on every read, on top of the shared access rules.
6. **The person a list is for sees no claim signals at all:** no counts, no locked items (they can edit or delete anything), nothing in history or emails. If they delete a claimed item, the claimer sees "removed" in My claims.
7. **Share links to a Gyfte list show no claim information;** claiming requires signing in.
8. **Dates:** Christmas lists are dated December 25. Birthday lists ask for the date once and suggest it for that person's next birthday list. A list moves to History two weeks after its date.
9. **Sharing a new list** suggests the previous list's people and groups as a confirmation line (Share / Change); sharing never expands silently.
10. **Import** goes into a private draft Hudson reviews (merged duplicates, unusual rows, X and strikethrough read as received). The source sheet is never changed. Imported lists for people without accounts are owned by Hudson until those lists are connected to their accounts.
11. **Deferred:** hidden ideas added by others, extra fields, categories, approval steps.

Build order: PR A lists and items, PR B sharing and claims, PR C import and history.

## 2026-11-21 · People and access screens (PR 5)

- **Admin screens at `/admin`** (header link "People", admins only; everyone else gets "not found"): invite by email, a page per person (name, apps, groups, remove) and per group (members, apps, name, delete).
- **Inviting** adds the person and, unless unticked, emails them how to sign in. They see no apps until given some, directly or through a group.
- **Checkbox lists save exactly what's ticked**, recorded in the activity log as individual grants and removals.
- **Removing someone** deletes their sign-ins, memberships, grants and share links. Admins can't remove themselves. (Apps will decide what happens to a removed person's own items, e.g. Gyfte lists, when they're built.)
- **Destructive actions take two taps** ("Remove", then "Yes, remove") with the consequence spelled out; no pop-up dialogs.
- External apps in the launcher show only ↗ (Hudson: no need to show the address).

## 2026-11-20 · Gyfte decisions (Hudson)

1. **Lists for people without an account** (kids): a parent owns and manages the list. A list's owner and the person it's for can differ.
2. **Claims are a per-list setting:** Off, Named (others see who claimed) or Anonymous (others see that it's claimed, not by whom). In every mode the person the list is for never sees claims.
3. **Occasions:** Christmas and birthdays.
4. **History:** import every year from the 2020-2025 sheet, cleaned up (tracking junk stripped from links, "Link 1 / Link 2" and "or" rows merged into one item, old X and strikethrough marks handled). Everyone can delete their own old entries.

## 2026-11-20 · Launcher (PR 3)

- **One app registry** (`src/lib/apps.ts`): id, name, short description, native or external, link, live or coming soon. The launcher shows the apps `canUseApp` allows: admins see all, others only what's been shared with them.
- **External apps** (Chirk, Crewmaxxing) open in a new tab and show where they go (e.g. "chirk.fyi ↗"). Warbag shares no login or data with them.
- **Shared header** (`AppHeader`) on every signed-in page: warbag (back to the launcher), the app name, Sign out. *(Since 2026-11-24 it also shows the page's own letter.)*
- The public homepage stays a placeholder (and `noindex`) until Hudson decides what it shows.

## 2026-11-20 · Access model (PR 2)

Rules in `src/lib/access`, tests in `tests/db/access.test.ts`.

- **Admins run the place, not the content.** Admins manage people, groups and app access, but being admin does not open anyone's items. Gift lists, notes and songs stay private to their owner and whoever they share with. (This is what keeps Gyfte surprises safe even from the admin.)
- **Levels:** view < contribute < manage. The owner always has manage. Managers can share onward; only managers see or change who has access.
- **Groups** are created and filled by admins. People see only the groups they're in and can share only with those, so group names and members stay private.
- **App access** decides who sees an app in the launcher and can make their own items. Item grants and links work regardless, so you can share one list with someone who doesn't use the app.
- **Share links** open one item, never grant manage, can expire, are revoked instantly, and die with the account that made them. Tokens are 192-bit random and stored as-is so "Copy link" keeps working; hashing them would only protect against someone who can already read the items themselves.
- **Refusals look like "not found"**, so guessed URLs can't confirm something exists.
- **Nothing is cached:** every request re-checks, so removals apply on the next page load.
- **Activity log:** every access change is recorded in `audit_events` (who, what, when).

## 2026-11-20 · Sign-in and database setup (PR 1)

- **Invite only.** Better Auth email codes with sign-up turned off. An email without an account gets the same "code is on its way" reply and no email, so the sign-in page never reveals who has access. The owner account comes from `OWNER_EMAIL`; everyone else will be invited by an admin.
- **Codes:** 6 digits, 10 minutes, 5 attempts, stored hashed. Sessions last 60 days and refresh daily. Rate limits are stored in the database so they hold across serverless instances.
- **Migrations:** numbered SQL files in `db/migrations`, applied once each by `scripts/migrate.mjs` before every build (on Vercel, production deploys only, so an unmerged PR's preview can't change the production database). Never edit a shipped file; add a new one. Nothing to paste into Neon by hand.
- **Driver:** `pg` (node-postgres), which Better Auth uses directly. Chirk uses postgres.js; one driver here is simpler than two.

## 2026-11-20 · Ground rules (Hudson)

Reviewed the Drive docs "02 — Warbag Foundation and Build Rules · Proposed v1" and amended them. CLAUDE.md is the adopted version. Where 02 differs from the points below, these win.

1. **Database: Neon, not Supabase.** Created through Vercel Storage (no project sleeping, matches Chirk). Authorization is enforced in server code, not Row Level Security, so 02's RLS and pgTAP items become server-side checks plus automated access tests against a test database branch.
2. **Auth: Better Auth** with email + one-time code first (the sign-in Molly already knows from Chirk), Google optional later. Chosen over hand-rolling auth again because warbag has groups, grants and share links to protect.
3. **Reuse code freely.** Copying or adapting code from Chirk, CMX or other Hudson projects is encouraged. What's ruled out is rebuilding Chirk or CMX inside warbag; they stay separate products, linked from the launcher. Integrations (e.g. Chirk invites on a trip) only when Hudson asks.
4. **First app: Gyfte (gift lists)**, ahead of sticky notes, so the family can use it for Christmas 2026. Source: the "Ford Family Christmas Gifting" sheet (one tab per person, years stacked 2020-2025).
5. **Apartment watcher may scrape** Zillow, StreetEasy and classifieds for Hudson's personal, non-commercial use. Keep it polite: low frequency, no logins or paywalls bypassed, back off when blocked. Replaces 02's "only permitted sources" rule. Still a later project with its own worker.
6. **App names follow western / cowboy slang.** Interface labels stay plain (see LANGUAGE.md).
7. **Instinct** (instinct.com) assistant access: later. Rules in CLAUDE.md apply when it comes up.
8. **Framework: Next.js 16.** Chirk is on 15; we start new on the current version because 15's dependency tree had open security advisories. Chirk code ports with minor changes.
