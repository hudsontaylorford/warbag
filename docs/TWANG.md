# Twang

Songwriting. Write songs (a title and lyrics), file them in folders, add section labels with one tap, see roughly how many syllables each line has, and look up rhymes, meanings and synonyms for a word. Deleted songs wait in the Trash until you restore them or delete them for good.

Twang replaces the old Song Writer app (lovewillwin, November 2026; `song_writer.zip` in Drive "Warbag — Project Archive"). Named by Hudson on 2026-12-01; the first version was approved 2026-12-09, in three PRs: songs, word help, voice memos. The Master Writer import is a later brief. This file is Twang's README and roadmap; warbag's ROADMAP.md only points here.

## Where the code is

| File | What it is |
|---|---|
| `src/lib/twang/song.ts` | Shapes, `cleanFields` (the server's check on every save), section labels, folder names. Pure; runs in the browser and tests. |
| `src/lib/twang/syllables.ts` | The syllable estimate. Pure; runs in the browser only. |
| `src/lib/twang/songs.ts` | Server: who may see, write, file, trash, restore and delete songs and folders. |
| `src/lib/twang/words.ts` | Server: word help (rhymes, syllables, meanings, synonyms) from the bundled word lists. |
| `data/twang/` | The word lists (gzipped) and their licences. Built by `scripts/twang-words.mjs`. |
| `src/app/twang/` | The pages: `/twang` (songs, or one folder's with `?folder=`), `/twang/new`, `/twang/[id]` (one song), `/twang/folders`, `/twang/trash`. |
| `db/migrations/0038_twang_songs.sql` | `twang_songs`, `twang_folders`. |
| `tests/unit/twang-song.test.ts`, `tests/unit/twang-words.test.ts`, `tests/db/twang.test.ts`, `e2e/twang.spec.ts` | Tests. |

## Who can use it

Anyone Hudson turns it on for (People → a person → Apps → **Twang**); admins always have it. For now that's just Hudson (2026-12-01). Each song and folder is private to its owner: admins don't see other people's songs, and there's no sharing yet. App access and ownership are checked on every read and save; a song or folder that isn't yours, or doesn't exist, is "not found".

## Data

- `twang_songs`: title (up to 200 characters), lyrics (up to 50,000), folder (or none), created, changed, and `trashed_at` for the Trash. Up to 5,000 songs per person, counting the Trash.
- `twang_folders`: a name (up to 80 characters, unique per person ignoring case). Up to 200. A song is in one folder or none; every song is under **All songs**. Deleting a folder keeps its songs (they move to All songs, including ones in the Trash).
- **Saving:** the song page saves a moment after typing stops, one save at a time, and says "Saved ✓" only after the server confirms. A new song isn't made until it has a title or some lyrics, so an abandoned New song leaves nothing behind. Leaving with unsaved changes asks first.
- **Trash:** never empties itself (Hudson, 2026-12-01). A song in the Trash can't be edited until it's restored. **Delete forever** (two taps) works only on a song in the Trash.

## Sections and syllables

- **Section buttons** above the lyrics (Intro, Verse, Pre-chorus, Chorus, Bridge, Outro) put a label like `[Chorus]` on its own line at the cursor. A label is plain text, so you can type your own (`[Verse 2]`, `[Hook]`): any line that is only `[something]` counts as a label.
- **Syllables per line** sit quietly beside the lyrics, one per line, lined up with the line's first row when it wraps; blank lines and labels get none, and the total is under the box. They're estimated from spelling **on the device**: no word list is downloaded and lyrics are never sent anywhere for this. Expect it to be right for most words and off by one now and then (English spelling is irregular, and singing stretches words). Word help shows the exact count for one word from the pronunciation list; the per-line counts stay on the device.

## Word help

Hudson chose bundled lists (2026-12-09): nothing leaves warbag, and lyrics are never sent anywhere.

- **Using it:** put the cursor in a word (or select one) and tap **Look up "word"** under the section buttons. Only that word goes to warbag's server. The **Words** panel is below the lyrics on a phone (the page scrolls to it) and a column beside them on a wide screen.
- **What it shows:** the word's syllables; **Rhymes** (the same sounds from the last stressed vowel on: heart, start, apart); **Close rhymes** (the same stressed vowel with one sound swapped after it: heart, dark, charm); **Meanings**, each with its synonyms. Rhymes are grouped by syllables, everyday words first, at most 60 rhymes and 40 close rhymes.
- **Where the words come from:** the [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict) (BSD-style licence) for sounds and syllables, and [Open English WordNet](https://en-word.net/) 2024 (CC BY 4.0, based on Princeton WordNet) for meanings and synonyms, trimmed to 6 meanings and 8 synonyms each. Credit is under the panel; full licences are in `data/twang/`. Rhymes only come from words in WordNet or a short list of everyday words, which keeps most names and odd spellings out. "Everyday" is judged by how many meanings WordNet gives a word.
- **Size and speed:** about 7.4 MB of gzipped files, read once per server instance (under a second), then a look-up takes a few milliseconds. `next.config.ts` ships them with the `/twang` pages. To refresh them: `node scripts/twang-words.mjs`.

## Look

"Cards and pills", shared with Gyfte (Hudson 2026-12-09): see Twang in `docs/DESIGN.md`. The classes come from `src/components/ui/look.ts`.

## Roadmap

1. **Voice memos** (next PR): per song, Recordings (upload, play, rename, delete for good), MP3, M4A or WAV up to 4 MB, in the private Blob store, served only after an owner check.
2. **Import from Master Writer** (a later brief): songs and voice memos from its export zip.
3. Later, each needing Hudson's go: version history, sharing a song, co-writing (one editor at a time), Ask AI (word suggestions only), starred words, recording in the browser.
