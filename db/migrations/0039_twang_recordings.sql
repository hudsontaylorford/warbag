-- Twang voice memos (approved by Hudson 2026-12-09): recordings on a song.
-- The audio lives in the private Vercel Blob store under twang/<owner>/;
-- it is only served through warbag's own route after an owner check. A
-- recording belongs to one song and goes when the song is deleted for
-- good (the server deletes the files first). Additive; safe to run twice.

create table if not exists twang_recordings (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references twang_songs ("id") on delete cascade,
  owner_id text not null references "user" ("id") on delete cascade,
  name text not null check (length(name) between 1 and 120),
  blob_path text not null,
  content_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  created_at timestamptz not null default now()
);
create index if not exists twang_recordings_song_idx on twang_recordings (song_id, created_at);
create index if not exists twang_recordings_owner_idx on twang_recordings (owner_id);
