-- Twang: when a song was written, as Hudson knows it (a year, and the month if he knows it).
-- Master Writer's export carries no dates, so these are set by hand. Additive; safe to run twice.
alter table twang_songs add column if not exists written_year smallint;
alter table twang_songs add column if not exists written_month smallint;
