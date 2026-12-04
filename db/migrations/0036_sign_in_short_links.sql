-- Short sign-in links (2026-12-04): the "This is me" email links to
-- warbag.rodeo/in/<id> instead of Better Auth's /api/auth/magic-link/verify
-- address with its token, which spam filters read as phishing. The row keeps
-- that address server-side, keyed by a hash of the id, for the link's hour.
create table if not exists sign_in_short_links (
  id_hash text primary key,
  target text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists sign_in_short_links_expires_idx on sign_in_short_links (expires_at);
