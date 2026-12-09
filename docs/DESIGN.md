# Design

**Direction: "Editorial OS"** (adopted 2026-11-21). Warm paper, navy ink, a display serif for titles, plain system sans for everything you read or tap. Bold on the launcher, calm inside apps. The illustrated logo is paused; one-letter marks (a bare serif letter, never in a tile) carry identity for now. The launcher is the text-only "Masthead" (2026-11-24, PR 67).

## Rules that hold regardless of the look

- Phone first: designed at 390px wide, then desktop. No horizontal scroll, nothing hover-only.
- Tap targets at least 44px (48px for primary buttons and list rows).
- Text-first and high contrast. Information over decoration.
- Links (accent color, never a fill) look different from buttons (solid ink, or outlined for quiet ones). A small action inside a page (More, Reorder, Show all) is a **text button**: the `text-button` utility, ink and semibold, never the accent color.
- Notes read as short paragraphs and bullet lists (a line starting with "- "), and long notes fold to three lines with "Show all" (`Notes`, `src/lib/notes.ts`). On the Plan's day cards a note shows only its first line until "Show all": the day card tells you the plan, the research sits one tap away.
- Visible focus on everything interactive. Respect `prefers-reduced-motion`.
- One shared component for each pattern. Before making a new one, check whether an existing one fits.
- **Sheets** (`src/components/ui/Sheet.tsx`, 2026-12-08): a focused task over the page, on the native `<dialog>`: slides up from the bottom on a phone (rounded top, a small grab bar, up to 90% of the screen, scrolls inside), a centered panel from tablet up. Title in the serif with Close on the right; Esc, Close or a tap on the dimmed page closes it and focus goes back to what opened it; the page behind doesn't scroll while it's open. A short slide-in only when motion is welcome. Its content stays mounted after the first open, so a half-typed edit survives closing. First used by Gyfte's Edit gift.
- Every action shows it worked, after the server confirms.

## Reviewing a visual change

1. **Phone first:** look at 390px wide, then desktop.
2. **Side by side with what's live:** screenshots or a local mockup of the current page next to each idea. Hudson picks from the comparison.
3. **Write it down:** a rule that changes goes in this file and in DECISIONS.md the same day, with what it replaces.
4. **Polish passes report, they don't edit.** A critique (for example against pbakaus/impeccable's checklist) lists findings; tokens and shared styles change only after Hudson approves.
5. **Before any family trial:** check contrast and tap-target sizes on the pages people will use.

## Tokens

All colors and fonts come from the `@theme` block in `src/app/globals.css`. Components use token names (`text-ink`, `bg-wash`, `border-line`, `text-accent`), never raw hex values.

| Token | Value | Use |
|---|---|---|
| page | #f6f0e4 | background (warm paper) |
| field | #fffcf5 | inputs, raised surfaces |
| wash | #ede4d3 | quiet panels |
| line | #d9cfbc | borders, dividers |
| ink | #14293a | text, primary buttons, the launcher field |
| soft | #5b6270 | secondary text, hints |
| accent | #00508f | links only |
| ember | #b4461a | app monograms, rare emphasis |
| gyfte | #8c2f39 | Gyfte gift actions only: the claim button, price chips, received checks |
| gyfte-wash | #f3e1dc | behind "You're getting this" |
| cream | #ffcd82 | headline on navy, text selection |
| mist | #c9d3dc | secondary text on navy |
| measured | #b4461a | chart line: what was recorded (Room Tuner) |
| target | #00508f | chart line: the target curve, dashed |
| predicted | #2e7d4f | chart line: predicted with the suggested EQ |

"Cards and pills" tokens (look B): Gyfte (Hudson 2026-12-04; its pages, the family link `/j/…`, personal links `/j/me/…` and share links `/g/…`) and Twang (Hudson 2026-12-09). Still not warbag-wide: other apps keep their look. No colour changes, except that Twang wears its own day and night colours (Twang, below).

| Token | Value | Use |
|---|---|---|
| radius-card | 1rem (16px) | gift cards, the family-rows card, the Received tray |
| radius-pill | 9999px | claim states, Add, Start my list, This is me, year pills, Most wanted and More |
| shadow-card | 0 1px 2px rgba(20,41,58,.08), 0 0 0 1px rgba(20,41,58,.05) | raised cards (field on paper) |
| spacing-card | 1.25rem (20px) | padding inside a card (`p-card`, `px-card`) |
| spacing-cards | 0.75rem (12px) | between cards (`gap-cards`) |
| text-big-title | 3.5rem (56px), line-height .98 | page titles in this look, on phones too (was `text-gyfte-title`, renamed 2026-12-09, same value) |

The shared classes (card, cards, group card, wash, ink, main, choice and danger pills, big title, section label) live in `src/components/ui/look.ts`; Gyfte's own (claim states, gift names, the Received tray) in `src/app/gyfte/look.ts`, which re-exports the shared ones under Gyfte's names. The shared `ConfirmForm` takes `pill` to draw its two taps as a wash pill, then a red 52px pill and a wash Cancel. Card on paper is 1.1:1 and wash on a card 1.2:1 (non-text), so wash pills (Undo, Claimed, Most wanted, More, year pills, Ask to join, the Received tray) carry a 1px `line` edge to read as shapes. Measured 2026-12-04 on 22 Gyfte pages at iPhone size: all text AA (lowest 4.83:1 apart from a disabled button), every tap target at least 44px.

Contrast (WCAG): ink on page 13.1:1, soft on page 5.4:1 (4.9:1 on wash), accent on page 7.3:1, cream on ink 10.2:1, mist on ink 9.8:1, paper letter on ember 4.8:1, white on gyfte 8.2:1, gyfte on page 7.2:1 (6.5:1 on gyfte-wash). Every text pairing passes AA.

- **Type:** `title` (Instrument Serif, 36 to 52px, for page titles), `heading` (the serif at 30px, for section headings: short, a word or two) and `display` (the serif at any size: app names, monograms) and `masthead` (the serif at 56 to 120px, only for the launcher greeting). Body and controls use the system sans. No serif below 20px.
- **Corners:** one radius, `--radius-control` (6px), on buttons, fields and panels. **Exception, Gyfte and Twang only (look B; Gyfte 2026-12-04, Twang 2026-12-09):** their cards use `--radius-card` (16px) and their actions are pills (`--radius-pill`).
- **Dark mode:** not designed yet. The launcher's navy field is a deliberate dark surface, not dark mode.

## Monograms

One serif letter straight on the background, with no tile, square or frame (`src/components/ui/Monogram.tsx`; Hudson 2026-11-24, on every page). Letters are assigned in `src/lib/apps.ts`, so no two apps share one. Every signed-in page's header shows the letter of the place it's in (its name's first letter) in ember, linking to that place's start, with "warbag" as a quiet link home for people who see warbag (admins, people managers, anyone with two or more apps; app first, 2026-11-27); only the launcher shows the W. W is ink on paper and cream on navy; every other letter is ember, on every page.

| Letter | For | Tone |
|---|---|---|
| W | warbag (header, sign-in, favicon) | ink on paper, cream on navy |
| G | Gyfte | ember |
| M | Mosey | ember |
| R | Room Tuner | ember |
| J | Jot | ember |
| P | People (admin pages) | ember |
| A | Account | ember |

External apps (Chirk, Crewmaxxing) get no monogram: they aren't ours to brand, and the ↗ says they leave warbag. The launcher shows no monograms at all (text only, Hudson 2026-11-24); letters still mark the header, sign-in and share pages.

- **No tile, square or frame behind a letter, anywhere.** This replaces the squares from 2026-11-21. Don't bring them back without Hudson.
- **The one exception is the favicon** (`src/app/icon.svg`): a cream W on a navy square, so it reads in a browser tab. Each app's pages use its own letter the same way (`icon.svg` in `mosey`, `m`, `gyfte`, `g`, `j`, `roomtune`, `rt`, `jot`), so a tab says Mosey, not warbag (2026-11-27).
- Letter tiles in the launcher (C for Chirk, X for Crewmaxxing) and a text-only setting were considered on 2026-11-24 and not adopted.

## Email

Every email warbag sends uses one layout, `src/lib/email-layout.ts` (2026-12-04), with a plain-text part written next to it. Tables and inline styles, 600px at most, phone first; no images, so nothing breaks when a mail app blocks them.

- **Look:** warm paper (page), navy ink text, the heading in the serif (`Instrument Serif`, which most mail apps can't load, then Georgia), body in the system sans at 17px, small notes in soft at 14px under a hairline.
- **Letter on top, as text:** a bare W in ink for warbag (invites, sign-in codes, a plain sign-in link). An app's own emails carry its letter in ember with its name beside it, as on the link-preview cards: G Gyfte (personal link, This is me with a family), M Mosey (trip invite, the code to save a trip), J Jot (reminders). Never in a tile.
- **One button per email:** an ink cell, full width, 48px tall, paper label, 6px corners, built from a table cell so Outlook shows it. Berry stays for Gyfte gift actions and is never an email button. The button's address is also written out as a link (accent, underlined) or sits in the text part, so a link always looks like a link.
- **Codes:** large, monospaced, letter-spaced, on a field panel, as one run of text so it selects as one string.
- **Dark mode** (Apple Mail and others that honour it): navy page, paper text, a cream W, a paper button with ink label. Gmail and Outlook apply their own colours instead.
- **Invites show the admin's name** (Hudson, 2026-12-04): a people manager's invites (Instinct) show the admin who made them one, else the first admin (`inviterName`, `src/lib/people.ts`).
- **Sender name follows the letter** (Hudson, 2026-12-08, "the app, from Hudson"; replaces "Hudson" for every email): W emails are from **warbag**, G from **Gyfte from Hudson**, M from **Mosey from Hudson**, J from **Jot**. The address is always EMAIL_FROM's (`hudson@warbag.rodeo`); only the name changes (`withSenderName`, `src/lib/email.ts`).
- **Inbox preview:** the hidden preview line never repeats the subject or a code in it (the code email's is "It works for 10 minutes."), and is padded with invisible characters so mail apps don't pull the letter, heading or code in after it. The letter on top is `aria-hidden`.
- **Links stay on warbag.rodeo and read plainly** (2026-12-04, after a This is me email went to spam): an email never carries Better Auth's `/api/auth/…?token=` address or the words "sign-in link". A one-tap sign-in uses a short `warbag.rodeo/in/<id>` that goes straight on (`src/lib/short-links.ts`, the hour it works), and says what it opens ("Open the Ford Family gift lists"), with "Or go to …/sign-in and sign in with <email>" as a second way in.
- Copy follows LANGUAGE.md and has no em dashes. Tests write emails to the outbox file (`EMAIL_OUTBOX_FILE`), never to a real address.

## Per-app stance

- **Launcher and public home:** the bold surface ("Masthead", 2026-11-24, PR 67). Navy field and a big cream serif greeting (`masthead` utility, 56 to 120px): a plain "Hi, Hudson", since warbag is a personal app, not a product with a tagline. The apps are **text only**: each name in the serif at 40px, no monogram and no description, split into "Apps" (warbag's own, ›) and "Other sites" (Chirk, Crewmaxxing, ↗ and a new tab). Small sans labels, no lines under the header or the labels; thin dividers only between rows. No decorative marks and no admin setting for another style. On desktop the launcher is two columns (greeting left, apps right) with the header widened to match.
- **Gyfte:** "cards and pills" (look B, Hudson 2026-12-04; amends "Quiet shop"). Paper background, a bigger serif title (56px, on phones too), everything else plain sans. **Gifts sit on rounded cards** (field on paper, card shadow, 20px padding, 12px apart; no hairlines): the name at 20px bold, then a 15px soft line with ★ Most wanted, the price as the Quiet shop chip (small berry outline, kept by Hudson), details and the store as "Target ↗". **Claim states are 52px full-width pills:** "I'll get this" berry with an 800-weight white label; "You're getting this" pale berry with a separate wash Undo pill; "Claimed" a wash pill that isn't a button. The card keeps its size and place when you claim. On your own list, Most wanted and More are 44px wash pills under the name; More opens the **Edit gift** sheet (Name, Link, Notes, then Size, color, price; Save is an ink pill pinned at the bottom while the form scrolls; I received this (from the list's day) and Delete under it), which closes once the server confirms a save and the card says "Saved ✓". Received gifts sit in a rounded wash "Received" tray, as plain rows. **A list page** leads with the occasion as a wash pill ("Christmas 2026 · Dec 25") above the person's name; the add box is a pill field with an ink Add pill. **Family and the family link:** years as pills (ink for the one you're on, wash for the rest, Past years folds the older ones), a small uppercase "CHRISTMAS" label, and the rows grouped in one rounded card (76px rows, hairlines between): the name at 19px bold; on Family the count is a big accent number over "gifts · 2 received ›", the whole row one link; your own row keeps "2025 list ›" and a 52px ink **Start my list** pill; on the family link, This is me is a 44px ink pill and "Not on here? Ask to join" a wash pill under the card. **A personal link** fills the screen: the eyebrow on top, "Hi," and the name in a 72px serif, centered, and one 56px ink "Open my gift lists" pill at the bottom in thumb reach, above the iPhone home bar. Berry is still for gift actions only. Pictures from links stay off by default (Account → "Show pictures from links": a 64px picture left of the gift).
- **Mosey:** calm, like Gyfte, with the trip one line per day on top (weekday small above a serif date, the line in sans, quiet chips only for what isn't settled), then one bordered card per day; inside a card, small soft Morning / Afternoon / Evening / Any time headings when the day spans more than one. Status chips: Confirmed and Booked filled ink, Tentative and Inquiry sent outlined. Share links preview as a 1200×630 paper card: a small line, the title in the serif, details, and the app's letter in ember with its name (`src/lib/preview.tsx`).
- **Room Tuner:** calm, like Gyfte, and a long page on purpose: steps 1 to 4 top to bottom, then Rounds, Presets and Manage. Instructions are folded into bordered sections ("How the rounds work") so the steps stay short. Numbers use tabular figures. The chart uses the three chart tokens (each at least 3:1 on paper) plus soft for the previous round; the suggested values are drawn as sliders so they're easy to copy into a speaker's app.
- **Jot** (2026-12-01, toward the old Stickies board in a calm look): one column of notes on a phone, 2 from tablet, 3 on desktop (the board widens to `max-w-5xl`). Each note is a pale colour tint (`--color-jot-*` tokens: yellow, pink, blue, green, orange, lilac; each passes AA with ink, soft and accent) with ink text and a soft shadow; its label is a small uppercase tab on the top edge (paper, thin border); in your own order every note has a tab (··· when unlabelled) and the tab is the drag handle, with a 44px hit area; a dragged note lifts (bigger shadow, 1° tilt) and the others make room; × (Move to Trash) top right; the reminder line and six colour dots (44px tap targets) along the bottom. A due note gets a red corner and a red reminder line. No tilt or tape texture. **Style** sets a note's size (Normal; Wide, `sm:col-span-2`; Tall, a 30rem card) and font (Plain, the app sans; Typewriter, Courier Prime; Handwriting, Caveat, set larger because it runs small); notes over 500 and 1,200 characters step down a text size. The fonts come from `src/app/jot/fonts.ts` and load only in Jot (`src/app/jot/layout.tsx`), not in `globals.css`. Under the board: **Tidy up** and **Reorder** (text buttons). Notes are written in place: the text shows formatted until you tap or tab into it, then becomes a box that grows as you type (Esc or leaving it ends writing). Under the text: the reminder line, a quiet save line (Saving…, Saved ✓ while writing, errors with Try again), then **Reminder**, **Label** and **Style** (text buttons that open a panel inside the card; a due note's Reminder starts with the snooze box) and the dots. **New note** adds an empty card on top, focused; left empty, it disappears. The note's own page (`/jot/[id]`) stays, for reminder emails and old links.
- **Twang:** "cards and pills", like Gyfte (Hudson 2026-12-09), in its own colours and laid out as a workspace like Hudson's Song Writer (Hudson 2026-12-09, plan WRB-20261209-01 v2). **Colours:** the `.twang` block in `globals.css` redefines the tokens on Twang's pages only, following the device's light or dark setting (`prefers-color-scheme`), the way Chirk's emails do, in Chirk's warm stone and slate blue. Day: page #fafaf9, field #ffffff, wash #f0eeec, line #e2dfdc, ink #1c1917, soft #6b645f, links #3d5a99. Night: page #1c1917, field #262220, wash #332e2b, line #46403c, ink #f5f3f0, soft #a8a29e, links #a9bde8. All text pairs pass AA in both: the lowest is soft on wash (5.02:1 by day, 5.32:1 at night); ink on page is 16.7:1 and 15.8:1. Ink pills invert at night (light pill, dark text). **Workspace** (`/twang`, `/twang/new`, `/twang/[id]`): the shared header as a slim full-width bar (`AppHeader slim`), then panes split by hairlines that scroll on their own: from 80rem Folders (13rem: small uppercase label, rows as pills with counts, the one you're on ink, **+ Folder** as a wash pill that opens a name field in place, then Trash, Import and Rename or delete folders at the foot), Songs (17rem: small uppercase label with an ink **New song** pill, rows of title 16px bold, first line and "Changed" date in soft, the open song raised on a field card), the song, and Words (22rem); from 64rem Songs (with folder pills), the song and Words (20rem). On a phone, one screen at a time: the songs (56px serif "Songs", a full-width ink **New song**, folder pills, rows in one rounded card, then Folders, Import and Trash wash pills) or one song with Words under it. **A song:** "‹ Songs" (phone only), the title as a borderless serif field (44px on a phone, 48px wide), Folder as a pill select with "Saved ✓" on the same line, the section buttons as narrow wash pills **V1 V2 PRE CH BR OUT** (one row on a phone), then the lyrics in a card-cornered box that grows with the song (at least 60vh wide) with a 28px column of soft syllable counts. Picking a word shows an ink **Rhymes: word** pill at the word (above it with a mouse, below it on touch). Recordings and Move to Trash follow as before. **Recordings** (under the lyrics): a small uppercase label, one card per recording (the name as a quiet 17px bold field that shows its edge on hover and focus, a soft line with kind, size, date and "Saved ✓", the browser's own audio player full width, Delete forever as a wash pill, then the red pill and Cancel), and **Add a recording** as a wash pill with a soft line on what it takes. **Words:** small uppercase label, a pill search field with a wash **Look up** pill, then the result: the word in the display serif, sections split by hairlines, rhymes as plain comma lists under soft syllable labels, and the credit line. **Warbag rules Twang breaks** (Hudson said he is fine with it, 2026-12-09; WRB-20261209-01 v2 section 5): the full-size shared header becomes a slim bar on the workspace; denser panes instead of one centered column; its own day and night colours instead of warbag's paper; Words always showing (and, later, its tabs and filters) instead of "short by default". Kept: success only after the server confirms, private recordings, the Trash with a guarded Delete forever, keyboard and screen-reader support, shared primitives and look classes, AA contrast in both themes, stacked screens on a phone. **Folders:** the add form on a card with an ink **Add folder** pill, then one card per folder (Name field, Open · n songs and Delete folder as wash pills). **Trash:** one card per song with Restore and Delete forever (wash pills; the second tap is a red pill with a wash Cancel), and a status line above the cards that says what was restored or deleted. **Folders** and **Trash (n)** sit beside an **Import** wash pill. **Import:** the page title, a soft paragraph, an ink **Choose the export zip** pill (full width on a phone) with a soft note under it; then the count in bold, an ink **Import N songs** pill, a wash **Choose another file** pill, and the songs in one rounded card (title bold, recordings or "Lyrics" in soft on the right); while it runs, one bold progress line; at the end a card with "Imported … ✓" and what was skipped, any problems in a red alert list, and an ink **See your songs** pill. No app colour yet.
