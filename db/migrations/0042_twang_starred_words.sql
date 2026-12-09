-- Twang: starred words (Hudson, 2026-12-09, plan WRB-20261209-01 v2 step D).
-- Each person's own list of words they star in Words; nobody else sees it.
-- Additive; safe to run twice.

create table if not exists twang_starred_words (
  owner_id text not null references "user" ("id") on delete cascade,
  word text not null check (length(word) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (owner_id, word)
);
