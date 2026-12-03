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
| gyfte | #8c2f39 | Gyfte gift actions only: the claim button, price chips, Got it checks |
| gyfte-wash | #f3e1dc | behind "You're getting this" |
| cream | #ffcd82 | headline on navy, text selection |
| mist | #c9d3dc | secondary text on navy |
| measured | #b4461a | chart line: what was recorded (Room Tuner) |
| target | #00508f | chart line: the target curve, dashed |
| predicted | #2e7d4f | chart line: predicted with the suggested EQ |

Contrast (WCAG): ink on page 13.1:1, soft on page 5.4:1 (4.9:1 on wash), accent on page 7.3:1, cream on ink 10.2:1, mist on ink 9.8:1, paper letter on ember 4.8:1, white on gyfte 8.2:1, gyfte on page 7.2:1 (6.5:1 on gyfte-wash). Every text pairing passes AA.

- **Type:** `title` (Instrument Serif, 36 to 52px, for page titles), `heading` (the serif at 30px, for section headings: short, a word or two) and `display` (the serif at any size: app names, monograms) and `masthead` (the serif at 56 to 120px, only for the launcher greeting). Body and controls use the system sans. No serif below 20px.
- **Corners:** one radius, `--radius-control` (6px), on buttons, fields and panels.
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

## Per-app stance

- **Launcher and public home:** the bold surface ("Masthead", 2026-11-24, PR 67). Navy field and a big cream serif greeting (`masthead` utility, 56 to 120px): a plain "Hi, Hudson", since warbag is a personal app, not a product with a tagline. The apps are **text only**: each name in the serif at 40px, no monogram and no description, split into "Apps" (warbag's own, ›) and "Other sites" (Chirk, Crewmaxxing, ↗ and a new tab). Small sans labels, no lines under the header or the labels; thin dividers only between rows. No decorative marks and no admin setting for another style. On desktop the launcher is two columns (greeting left, apps right) with the header widened to match.
- **Gyfte:** calm. Paper background, serif page titles, everything else plain sans. Lists are rows divided by hairlines, not cards. A list page leads with the person's name in the serif, the occasion as a small line above (`ListTitle`); screen readers hear the full title once. Family link pages carry a "G · Gyfte" eyebrow so people know where they've landed (no "warbag" since 2026-11-27). Gifts read as things to buy, not plans ("Quiet shop", Hudson 2026-12-01): the price is a small berry-outlined chip and the store is a soft "Target ↗"; "I'll get this" is a filled berry button (48px, like the other two claim states), "You're getting this" a berry-outlined pale button with Undo, "Claimed by Aunt" a dashed soft outline; received gifts sit in a wash "Got it" tray with berry checks. Berry is used for those gift actions only. Pictures from links are off by default; a person can turn on "Show pictures from links" on their Account page (a 64px picture left of the gift, only when the shop offers one).
- **Mosey:** calm, like Gyfte, with the trip one line per day on top (weekday small above a serif date, the line in sans, quiet chips only for what isn't settled), then one bordered card per day; inside a card, small soft Morning / Afternoon / Evening / Any time headings when the day spans more than one. Status chips: Confirmed and Booked filled ink, Tentative and Inquiry sent outlined. Share links preview as a 1200×630 paper card: a small line, the title in the serif, details, and the app's letter in ember with its name (`src/lib/preview.tsx`).
- **Room Tuner:** calm, like Gyfte, and a long page on purpose: steps 1 to 4 top to bottom, then Rounds, Presets and Manage. Instructions are folded into bordered sections ("How the rounds work") so the steps stay short. Numbers use tabular figures. The chart uses the three chart tokens (each at least 3:1 on paper) plus soft for the previous round; the suggested values are drawn as sliders so they're easy to copy into a speaker's app.
- **Jot** (2026-12-01, toward the old Stickies board in a calm look): one column of notes on a phone, 2 from tablet, 3 on desktop (the board widens to `max-w-5xl`). Each note is a pale colour tint (`--color-jot-*` tokens: yellow, pink, blue, green, orange, lilac; each passes AA with ink, soft and accent) with ink text and a soft shadow; its label is a small uppercase tab on the top edge (paper, thin border); in your own order every note has a tab (··· when unlabelled) and the tab is the drag handle, with a 44px hit area; a dragged note lifts (bigger shadow, 1° tilt) and the others make room; × (Move to Trash) top right; the reminder line and six colour dots (44px tap targets) along the bottom. A due note gets a red corner and a red reminder line. No tilt or tape texture. **Style** sets a note's size (Normal; Wide, `sm:col-span-2`; Tall, a 30rem card) and font (Plain, the app sans; Typewriter, Courier Prime; Handwriting, Caveat, set larger because it runs small); notes over 500 and 1,200 characters step down a text size. The fonts come from `src/app/jot/fonts.ts` and load only in Jot (`src/app/jot/layout.tsx`), not in `globals.css`. Under the board: **Tidy up** and **Reorder** (text buttons). Notes are written in place: the text shows formatted until you tap or tab into it, then becomes a box that grows as you type (Esc or leaving it ends writing). Under the text: the reminder line, a quiet save line (Saving…, Saved ✓ while writing, errors with Try again), then **Reminder**, **Label** and **Style** (text buttons that open a panel inside the card; a due note's Reminder starts with the snooze box) and the dots. **New note** adds an empty card on top, focused; left empty, it disappears. The note's own page (`/jot/[id]`) stays, for reminder emails and old links.
