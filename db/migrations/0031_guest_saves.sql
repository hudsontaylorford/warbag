-- Saving a trip guest by email (accounts): a guest who joined a Mosey trip by
-- its link proves an email with a 6-digit code; then their guest account
-- becomes a real one (no account had that email) or is merged into the
-- account that has it. One row per code sent; codes are stored hashed.
create table guest_saves (
  id uuid primary key default gen_random_uuid(),
  guest_id text references "user" ("id") on delete set null,
  email text not null check (char_length(email) between 3 and 320),
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  -- Set when the code is right: who the guest became, and whether that was a merge.
  verified_at timestamptz,
  target_user_id text references "user" ("id") on delete cascade,
  merged boolean not null default false,
  -- The one sign-in a merge allows on this device, used once.
  signed_in_at timestamptz
);
create index guest_saves_guest_idx on guest_saves (guest_id, created_at desc);
create index guest_saves_email_idx on guest_saves (lower(email), created_at desc);
