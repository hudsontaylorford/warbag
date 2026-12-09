# Twang

Songwriting. Write songs (a title and lyrics), file them in folders, add section labels with one tap, and see roughly how many syllables each line has. Deleted songs wait in the Trash until you restore them or delete them for good.

Twang replaces the old Song Writer app (lovewillwin, November 2026; `song_writer.zip` in Drive "Warbag — Project Archive"). Named by Hudson on 2026-12-01; the first version was approved 2026-12-09, in three PRs: songs (this), word help, voice memos. The Master Writer import is a later brief. This file is Twang's README and roadmap; warbag's ROADMAP.md only points here.

## Where the code is

| File | What it is |
|---|---|
| `src/lib/twang/song.ts` | Shapes, `cleanFields` (the server's check on every save), section labels, folder names. Pure; runs in the browser and tests. |
| `src/lib/twang/syllables.ts` | The syllable estimate. Pure; runs in the browser only. |
| `src/lib/twang/songs.ts` | Server: who may see, write, file, trash, restore and delete songs and folders. |
| `src/app/twang/` | The pages: `/twang` (songs, or one folder's with `?folder=`), `/twang/new`, `/twang/[id]` (one song), `/twang/folders`, `/twang/trash`. |
| `db/migrations/0038_twang_songs.sql` | `twang_songs`, `twang_folders`. |
| `tests/unit/twang-song.test.ts`, `tests/db/twang.test.ts`, `e2e/twang.spec.ts` | Tests. |

## Who can use it

Anyone Hudson turns it on for (People → a person → Apps → **Twang**); admins always have it. For now that's just Hudson (2026-12-01). Each song and folder is private to its owner: admins don't see other people's songs, and there's no sharing yet. App access and ownership are checked on every read and save; a song or folder that isn't yours, or doesn't exist, is "not found".

## Data

- `twang_songs`: title (up to 200 characters), lyrics (up to 50,000), folder (or none), created, changed, and `trashed_at` for the Trash. Up to 5,000 songs per person, counting the Trash.
- `twang_folders`: a name (up to 80 characters, unique per person ignoring case). Up to 200. A song is in one folder or none; every song is under **All songs**. Deleting a folder keeps its songs (they move to All songs, including ones in the Trash).
- **Saving:** the song page saves a moment after typing stops, one save at a time, and says "Saved ✓" only after the server confirms. A new song isn't made until it has a title or some lyrics, so an abandoned New song leaves nothing behind. Leaving with unsaved changes asks first.
- **Trash:** never empties itself (Hudson, 2026-12-01). A song in the Trash can't be edited until it's restored. **Delete forever** (two taps) works only on a song in the Trash.

## Sections and syllables

- **Section buttons** above the lyrics (Intro, Verse, Pre-chorus, Chorus, Bridge, Outro) put a label like `[Chorus]` on its own line at the cursor. A label is plain text, so you can type your own (`[Verse 2]`, `[Hook]`): any line that is only `[something]` counts as a label.
- **Syllables per line** sit quietly beside the lyrics, one per line, lined up with the line's first row when it wraps; blank lines and labels get none, and the total is under the box. They're estimated from spelling **on the device**: no word list is downloaded and lyrics are never sent anywhere for this. Expect it to be right for most words and off by one now and then (English spelling is irregular, and singing stretches words). A pronunciation list (CMUdict) could make it exact; that's part of the word-help decision.

## Look

"Cards and pills", shared with Gyfte (Hudson 2026-12-09): see Twang in `docs/DESIGN.md`. The classes come from `src/components/ui/look.ts`.

## Roadmap

1. **Word help** (next PR): rhymes, synonyms and a definition for a selected word. Where the words come from (an outside service that receives single words, never lyrics, or a list bundled with warbag) is Hudson's call before building.
2. **Voice memos** (the PR after): per song, Recordings (upload, play, rename, delete for good), MP3, M4A or WAV up to 4 MB, in the private Blob store, served only after an owner check.
3. **Import from Master Writer** (a later brief): songs and voice memos from its export zip.
4. Later, each needing Hudson's go: version history, sharing a song, co-writing (one editor at a time), Ask AI (word suggestions only), starred words, recording in the browser.
