-- Personal links (Hudson, 2026-12-04, like Chirk's texted invites): each
-- family member's own link, which Hudson texts from his phone. Opening it
-- and tapping "Open my gift lists" signs that phone in, Gyfte for this
-- family only. One working link per person per family; Replace stops the
-- old one and signs out phones that got in from the family link as them.
create table if not exists gyfte_personal_links (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references gyfte_groups (id) on delete cascade,
  user_id text not null references "user" ("id") on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{32}$'),
  created_by text references "user" ("id") on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index if not exists gyfte_personal_links_one_working
  on gyfte_personal_links (group_id, user_id) where revoked_at is null;
