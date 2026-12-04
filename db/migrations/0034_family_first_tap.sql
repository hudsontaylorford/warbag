-- First tap wins on a family link (Hudson, 2026-12-04).
--
-- gyfte_family_entries: someone entered Gyfte as this person through this
-- family's link (a tap on their name, or later their personal link). Once a
-- row exists, a tap on that name sends the This is me email instead.
create table if not exists gyfte_family_entries (
  group_id uuid not null references gyfte_groups (id) on delete cascade,
  user_id text not null references "user" ("id") on delete cascade,
  how text not null check (how in ('tap', 'personal-link')),
  first_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- When this person last signed in normally (not from a family link). A
-- name whose person has ever signed in isn't open to a first tap.
alter table "user" add column if not exists "signedInAt" timestamptz;
update "user" u set "signedInAt" = s.first
from (select "userId", min("createdAt") as first from "session" where scope is null group by "userId") s
where s."userId" = u.id and u."signedInAt" is null;
