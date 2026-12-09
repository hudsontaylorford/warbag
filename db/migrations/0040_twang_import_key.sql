-- Twang: importing from Master Writer (Hudson, 2026-12-09). A song brought
-- in from an export remembers where it came from ("mw:<Master Writer id>"),
-- so importing the same export again skips it instead of making a copy.
-- Additive; safe to run twice.

alter table twang_songs add column if not exists import_key text;
create unique index if not exists twang_songs_import_key_idx on twang_songs (owner_id, import_key) where import_key is not null;
