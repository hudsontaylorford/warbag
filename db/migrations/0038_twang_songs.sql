-- Twang: songwriting (Hudson, 2026-12-01; first version approved 2026-12-09).
-- Songs and folders are private to their owner. A song in the Trash has
-- trashed_at set and stays there until its owner restores it or deletes
-- it for good (Trash never empties itself). Deleting a folder keeps its
-- songs; they move to All songs (folder_id becomes null). The server
-- checks a song's folder belongs to the same owner.
-- Safe to run twice.

create table if not exists twang_folders (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null references "user" ("id") on delete cascade,
  name text not null check (length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
create index if not exists twang_folders_owner_idx on twang_folders (owner_id, name);

create table if not exists twang_songs (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null references "user" ("id") on delete cascade,
  folder_id uuid references twang_folders ("id") on delete set null,
  title text not null default '' check (length(title) <= 200),
  lyrics text not null default '' check (length(lyrics) <= 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  trashed_at timestamptz
);
create index if not exists twang_songs_owner_idx on twang_songs (owner_id, trashed_at, updated_at desc);
create index if not exists twang_songs_folder_idx on twang_songs (folder_id);
