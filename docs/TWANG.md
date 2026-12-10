# Twang

Songwriting. Write songs (a title and lyrics), file them in folders, add section labels with one tap, see roughly how many syllables each line has, look up rhymes, meanings and synonyms for a word, keep voice memos with each song, and import songs from Master Writer. Deleted songs wait in the Trash until you restore them or delete them for good.

Twang replaces the old Song Writer app (lovewillwin, November 2026; `song_writer.zip` in Drive "Warbag — Project Archive"). Named by Hudson on 2026-12-01; the first version was approved 2026-12-09, in three PRs: songs, word help, voice memos. The Master Writer import followed the same day, at Hudson's request. This file is Twang's README and roadmap; warbag's ROADMAP.md only points here.

## Where the code is

| File | What it is |
|---|---|
| `src/lib/twang/song.ts` | Shapes, `cleanFields` (the server's check on every save), section labels, folder names. Pure; runs in the browser and tests. |
| `src/lib/twang/syllables.ts` | The syllable estimate. Pure; runs in the browser only. |
| `src/lib/twang/songs.ts` | Server: who may see, write, file, trash, restore and delete songs and folders. |
| `src/lib/twang/recordings.ts`, `src/lib/twang/range.ts` | Server: voice memos (add, list, rename, delete, open) and the byte ranges Safari asks for. |
| `src/app/twang/recordings/[id]/route.ts` | Plays a recording, for its owner only. |
| `src/lib/twang/master-writer.ts` | Reads a Master Writer export (its folders and RTF lyrics). Pure; runs in the browser and tests. |
| `src/lib/twang/words.ts` | Server: word help (rhymes, syllables, meanings, synonyms) from the bundled word lists. |
| `data/twang/` | The word lists (gzipped) and their licences. Built by `scripts/twang-words.mjs`. |
| `src/app/twang/` | The pages. `layout.tsx` puts Twang's own day and night colours on every Twang page. `(desk)/` is the workspace: `/twang` (songs, or one folder's with `?folder=`), `/twang/new` and `/twang/[id]` (one song) share `(desk)/layout.tsx` and `Workspace.tsx` (the panes, the song list and Words). `/twang/folders`, `/twang/trash` and `/twang/import` are pages of their own. |
| `db/migrations/0038_twang_songs.sql`, `0039_twang_recordings.sql`, `0040_twang_import_key.sql` | `twang_songs`, `twang_folders`, `twang_recordings`, and the import key on songs. |
| `tests/unit/twang-song.test.ts`, `tests/unit/twang-words.test.ts`, `tests/unit/twang-recordings.test.ts`, `tests/unit/twang-master-writer.test.ts`, `tests/db/twang.test.ts`, `tests/db/twang-recordings.test.ts`, `e2e/twang.spec.ts` | Tests. |

## Who can use it

Anyone Hudson turns it on for (People → a person → Apps → **Twang**); admins always have it. For now that's just Hudson (2026-12-01). Each song and folder is private to its owner: admins don't see other people's songs, and there's no sharing yet. App access and ownership are checked on every read and save; a song or folder that isn't yours, or doesn't exist, is "not found".

## Data

- `twang_songs`: title (up to 200 characters), lyrics (up to 50,000), folder (or none), created, changed, when it was written (`written_year`, `written_month`: a year from 1950 to next year, and a month only with a year; migration 0041), and `trashed_at` for the Trash. Up to 5,000 songs per person, counting the Trash.
- `twang_folders`: a name (up to 80 characters, unique per person ignoring case). Up to 200. A song is in one folder or none; every song is under **All songs**. Deleting a folder keeps its songs (they move to All songs, including ones in the Trash).
- **Saving:** the song page saves a moment after typing stops, one save at a time, and says "Saved ✓" only after the server confirms. A new song isn't made until it has a title or some lyrics, so an abandoned New song leaves nothing behind. Leaving with unsaved changes asks first.
- **Versions** (Hudson 2026-12-10): earlier drafts of a song, in `twang_song_versions` (migration 0043). The rule, all on the server: before a save changes a song's title or lyrics, the text it had is kept as a version, at most once every 10 minutes per song. So a long writing session leaves one about every 10 minutes, and the text a song had when you left it (or switched songs) is kept the next time you change it, with nothing for the page to call and never one per keystroke. Blank text, and text the same as the newest version (ignoring spaces at line ends), isn't kept; changing only the folder or the written date keeps nothing. An imported song's starting text becomes its first version at its first change. **Versions** under the recordings: **Show versions** lists them newest first (time in your own time zone, title and first line), one opens read-only, and **Restore this version** puts its title and lyrics back. Unsaved typing is saved first, then the server keeps the current text as a version (labelled "before a restore") before restoring, so a restore never loses anything; the page changes only once the server confirms. Up to 200 per song: past that the oldest go, except the very first. Only the owner, with Twang access; versions stay with a song in the Trash (readable, not restorable) and are deleted forever with it. No deleting single versions. Audited as `twang.song.version_restore`.
- **Trash:** never empties itself (Hudson, 2026-12-01). A song in the Trash can't be edited until it's restored. **Delete forever** (two taps) works only on a song in the Trash.

## Sections and syllables

- **Section buttons** above the lyrics, short like Master Writer's and Song Writer's (Hudson 2026-12-09): **V1**, **V2**, **PRE**, **CH**, **BR**, **OUT** put `[V1]` and so on on its own line at the cursor (a screen reader hears "Add Verse 1 [V1]"). A label is plain text, so you can type your own (`[Chorus]`, `[Hook]`): any line that is only `[something]` counts as a label, so songs written with the longer labels still work.
- **Syllables per line** sit quietly beside the lyrics, one per line, lined up with the line's first row when it wraps; blank lines and labels get none, and the total is under the box. They're estimated from spelling **on the device**: no word list is downloaded and lyrics are never sent anywhere for this. Expect it to be right for most words and off by one now and then (English spelling is irregular, and singing stretches words). Word help shows the exact count for one word from the pronunciation list; the per-line counts stay on the device.

## Word help

Datamuse first (Hudson 2026-12-09, after asking how to get rhymes for words missing from the lists, like "facetime"; he wants Twang to "lean on Datamuse more heavily"). The lists bundled with warbag are the fallback. This is one of the rules Twang breaks (WRB-20261209-01 v2 section 5): a looked-up word leaves warbag.

- **Using it:** the **Words** pane is always there, with a search box that works with nothing picked. Or pick a word in the lyrics (select it, or put the cursor in it by tapping, clicking or with the arrow keys) and a **Rhymes: word** button appears at the word: above it with a mouse, below it on a touch screen so the selection handles don't cover it. Tab reaches it, Escape puts it away, and typing hides it. A word picked in the lyrics also shows **This line: N syllables** for its line. The last result, the tab and the syllable filter stay until changed, even while you move between songs. On a phone Words is under the song and the page scrolls to it.
- **What it shows:** the word and its syllables, a **Star** button, then four tabs (arrow keys move between them): **Rhymes** (rhymes; **Wider** adds **Near rhymes**, the default; **Widest** also adds **Sounds like**, Datamuse's sound-alikes kept to real words from the lists; **Rhymes** shows exact rhymes only), **Phrases** (phrases that start with the word, rhyming phrases, and the **Word family**: words spelled the same at the start, labelled as a spelling family, not true word roots, as in Song Writer), **Synonyms**, and **Definition**. Results are grouped by syllables; the **Syllables** filter (Any, 1, 2, 3, 4+) and **★ Starred only** narrow every list but the definition.
- **Starred words** (Hudson 2026-12-09, plan step D): **Star** on a looked-up word saves it to your own list (`twang_starred_words`, migration 0042; up to 1,000 per person, private like songs). A star shows only once the server has saved it. Starred words wear a ★ in results, **★ Starred only** keeps just them, and **Starred words (n)** under the search box lists them; tap one to look it up, then **Starred** to unstar it.
- **Datamuse first:** the server asks (8 queries at once, one word in each) the [Datamuse API](https://www.datamuse.com/api/) for the word's sound, syllables and definitions (`sp=word&qe=sp&md=rsd`), rhymes (`rel_rhy`) and near rhymes (`rel_nry`, both no longer on Datamuse's page, so used when they answer and never depended on), and synonyms (`rel_syn`, topped up with `ml`), sound-alikes (`sl`), phrases (`sp="word *"`) and the spelling family (`sp="word*"`), each with syllables (`md=s`). Phrases keep only answers of two or more words; everything else keeps single words. Up to 2.5 seconds; nothing is stored.
- **Rhymes are real words (Hudson 2026-12-10):** Datamuse's rhymes and near rhymes (asked with frequencies, `md=sf`) keep a word only if warbag's lists know it as a word (WordNet, or the everyday and sung words like "gonna" and "y'all") or Datamuse says it's used at least once per million words (slang). That drops names ("labov", "deneuve") and Roman numerals ("lxxiv", which WordNet lists as numbers). Sounds like keeps only real words from the lists, numerals left out. Multiword answers stay as phrases. If nothing is left, the lists answer.
- **Privacy:** only the one looked-up word is sent, from warbag's server (never from your browser, never lyrics). Datamuse keeps a temporary query log that it discards at the end of the day and no long-term usage data (its API page, 2026-12-09). The panel says so under the results.
- **Fallbacks, labelled:** when Datamuse is slow, down, refuses (401, 403, 429) or has nothing, the bundled lists answer ("From warbag's own word lists."). A word neither knows gets rhymes another way: Datamuse's guess at its sound, rhymed against the lists ("Sound guessed by Datamuse."), then the end of a compound ("Rhymes for "time", the end of "facetime"."), then the rhyme sound most words ending in the same letters share ("Guessed from the spelling."). Results from Datamuse itself carry no label. The syllable numbers beside each lyric line are still worked out on your device and never sent.
- **Datamuse's terms (its API page, read by Hudson 2026-12-09):** free with no key up to 100,000 requests a day until 2027-02-01; from then on every request needs a key (100,000 a day per key, asked for through Datamuse's feedback form). Twang reads an optional server-only `DATAMUSE_API_KEY`; Datamuse hasn't said how a key is sent, so it isn't sent yet (a TODO in `src/lib/twang/datamuse.ts`). From 2027-02-01 without a key, Twang skips Datamuse and uses its own lists. Credit: Datamuse asks to be acknowledged in an app's documentation: this section, and the credit line under the panel.
- **The bundled lists:** the [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict) (BSD-style licence) for sounds and syllables, and [Open English WordNet](https://en-word.net/) 2024 (CC BY 4.0, based on Princeton WordNet) for meanings and synonyms, trimmed to 6 meanings and 8 synonyms each; full licences are in `data/twang/`. Rhymes from the lists only come from words in WordNet or a short list of everyday words (which keeps most names and odd spellings out), at most 60 rhymes and 40 near rhymes, everyday words first ("everyday" is judged by how many meanings WordNet gives a word). About 7.4 MB of gzipped files, read once per server instance (under a second), then a look-up takes a few milliseconds. `next.config.ts` ships them with the `/twang` pages. To refresh them: `node scripts/twang-words.mjs`.
- **Tests:** `TWANG_DATAMUSE=off` (set in `vitest.config.mts` and `playwright.config.ts`) keeps every test off Datamuse; the Datamuse tests use made-up answers.

## Recordings (voice memos)

Approved by Hudson 2026-12-09 (4 MB each). Under the lyrics on a song's page: **Add a recording** takes an MP3, M4A or WAV file from the phone or computer; each recording is a card with its name (tap to rename, saves on Enter or leaving the field), a player, its kind, size and date, and **Delete forever** (two taps). Nothing shows as added, renamed or deleted until the server confirms, and each of those is announced.

- **Checks:** the type comes from the file's first bytes, not its name or what the browser says (WAV `RIFF…WAVE`, M4A an MP4 `ftyp` with an audio brand, MP3 `ID3` or an MPEG audio frame). 4 MB at most (Vercel takes 4.5 MB per request); up to 50 per song and 2,000 per person. The name starts as the file name without its extension (up to 120 characters).
- **Storage:** the private Vercel Blob store (the same one as Mosey receipts, `BLOB_READ_WRITE_TOKEN`), at `twang/<owner id>/<recording id>.<ext>`. No Blob address reaches a browser: `/twang/recordings/[id]` checks app access and ownership on every request, says "Not found" to anyone else, sends `no-store` and `nosniff`, and answers byte ranges (Safari won't play audio without them). Development and tests use a folder instead (`TWANG_STORE_DIR`, refused in production).
- **Privacy:** like songs, only the owner; admins don't hear other people's recordings. Losing app access ends playback on the next request.
- **Trash:** a song's recordings stay with it in the Trash (none can be added there) and come back when it's restored. **Delete forever** on the song deletes its recordings and their files too.
- **Later:** recording in the browser.

## Import from Master Writer

Asked for by Hudson 2026-12-09: imported songs go under **All songs** with no folder, and importing the same export again skips songs already here.

- **Using it:** Songs → **Import** → **Choose the export zip**. The page lists what it found (each song with its recordings, or "Lyrics"), then **Import N songs**. It ends with what came in, what was skipped and any problems, and **See your songs**.
- **How it works:** the zip is opened **on the device** (exports are bigger than Vercel's 4.5 MB request limit), then each song is sent on its own, and each recording goes through the same checks as **Add a recording**. Keep the page open until it's done; leaving asks first.
- **What it reads:** one folder per song, named `<title>_<Master Writer id>`, with `Lyrics/<title>_Version<n>.rtf` (the highest version is used) and any `Audio/` files (MP3, M4A, WAV). The RTF's first line is the title; a "Version n" line under it is dropped; bold and fonts are dropped, text and line breaks kept. Recordings over 4 MB are left out with a note.
- **Re-importing:** each song remembers its Master Writer id (`import_key`, `mw:<id>`, unique per person). A song already imported is skipped and keeps any edits made in Twang; its missing recordings (by name) are added, unless it's in the Trash. A song deleted forever can be imported again.
- **Checks:** the same as any song (app access, title and lyrics limits, 5,000 songs) plus a numeric id. Audited as `twang.song.import`.

## The workspace

Hudson, 2026-12-09: Twang should feel like the Song Writer he built on Love Will Win (plan: WRB-20261209-01 v2, Drive "Warbag — AI Handoffs"). The song pages are one workspace:

- **From 80rem (desktop):** four panes side by side, each scrolling on its own: **Folders** (All songs and each folder with its count, **+ Folder** to add one in place, then Trash, Import, and Rename or delete folders), **Songs** (newest change first, the open song marked, **New song**), the song, and **Words**.
- **From 64rem (tablet landscape):** Songs (with the folders as pills), the song and Words.
- **Phone:** one screen at a time, as before: the songs, or one song with Words under it.
- From 64rem the workspace fills the window exactly: the page never scrolls and the header stays put; each pane scrolls on its own. (Each pane is a positioning box, so hidden pieces inside it, like the file input behind Add a recording, can't stretch the page. Fixed 2026-12-09 after Hudson saw the page scroll past the panes.) A phone scrolls the page as usual.
- **Songs list:** each row shows the title, first line, one date and, when the song has recordings, a small audio mark with the count. The date is **Written Mar 2024** (or **Written 2024**) when you've set it, else **Added Dec 9** (the year too when it isn't this year). **Sort** orders by Recently edited (the default), Written date (newest first; a year with no month after that year's months; songs with no date last) or Title (A to Z, numbers in order, Untitled last). **Has audio** shows only songs with recordings. Sort and the filter live in the address (`?sort=title&audio=1`), so they survive a reload and a folder change.
- **Written dates** (Hudson 2026-12-09, step 2 of the plan): a song's page has **Written**, a month (optional) and a year that save the moment you pick them ("Saved ✓" after the server confirms; picking a month first fills in this year). Setting it doesn't change the song's "edited" time. Master Writer's export has no dates, so imported songs start without one; **Written dates** (`/twang/dates`, from the Folders pane or the More links) sets many at once: tick songs (or **Tick all**), pick the date, **Set N songs**, or **Clear date**; **Only songs without a date** narrows the list. Only your own songs outside the Trash can be changed; if any of the ticked songs isn't, nothing changes.
- The shared warbag header is a slim full-width bar here. A song's row in the list updates as soon as the server confirms a save. Moving to another song sends any change still waiting first.

## Look

"Cards and pills", shared with Gyfte (Hudson 2026-12-09), in Twang's own day and night colours that follow the device setting (Chirk's warm stone and slate blue): see Twang in `docs/DESIGN.md`, which also lists the warbag rules Twang breaks. The classes come from `src/components/ui/look.ts`; the colours are the `.twang` block in `src/app/globals.css`.

## Roadmap

1. Later, each needing Hudson's go: version history, sharing a song, co-writing (one editor at a time), Ask AI (word suggestions only), recording in the browser.
