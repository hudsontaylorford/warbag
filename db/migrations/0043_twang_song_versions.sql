-- Twang: earlier drafts of a song (Hudson, 2026-12-10). Before a save
-- overwrites a song's title or lyrics, the server keeps the text it had
-- as a version, at most once every 10 minutes per song. Restoring a
-- version first keeps the current text as a version (kind 'restore').
-- Private to the song's owner; deleted with the song. Safe to run twice.

create table if not exists twang_song_versions (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references twang_songs ("id") on delete cascade,
  owner_id text not null references "user" ("id") on delete cascade,
  title text not null default '' check (length(title) <= 200),
  lyrics text not null default '' check (length(lyrics) <= 50000),
  kind text not null default 'edit' check (kind in ('edit', 'restore')),
  -- When the song had this text (its last save before the change).
  saved_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists twang_song_versions_song_idx on twang_song_versions (song_id, created_at desc);
