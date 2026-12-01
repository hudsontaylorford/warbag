-- Optional pictures for gifts, read from the gift's first link (the page's
-- og:image), only for people who turn "Show pictures from links" on.
-- The picture's address is cached on the gift; image_checked_at records
-- that we looked, so a link without a picture isn't fetched again.

alter table gyfte_items
  add column image_url text,
  add column image_checked_at timestamptz;

create table gyfte_prefs (
  user_id text primary key references "user" ("id") on delete cascade,
  link_pictures boolean not null default false,
  updated_at timestamptz not null default now()
);
