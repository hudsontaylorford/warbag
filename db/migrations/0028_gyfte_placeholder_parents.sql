-- Placeholder parents: a parent who has no account yet (named in one Gyfte
-- group), so a kid can be shown under the right parent now. A real account
-- claims the placeholder later and becomes the kid's parent in its place.
-- Placeholders manage nothing: the kid's real parents still do.

create table gyfte_placeholder_parents (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references gyfte_groups (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  created_by text references "user" ("id") on delete set null,
  created_at timestamptz not null default now()
);
create unique index gyfte_placeholder_parents_name_idx on gyfte_placeholder_parents (group_id, lower(name));

create table gyfte_kid_placeholder_parents (
  kid_id uuid not null references gyfte_kids (id) on delete cascade,
  placeholder_id uuid not null references gyfte_placeholder_parents (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (kid_id, placeholder_id)
);
create index gyfte_kid_placeholder_parents_ph_idx on gyfte_kid_placeholder_parents (placeholder_id);
