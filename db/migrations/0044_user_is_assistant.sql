-- Marks an assistant (AI agent) account, e.g. Instinct (CLAUDE.md: the
-- assistant never gets admin). An admin sets it on the person's page; the
-- server then refuses to make that account an admin. No account is marked
-- here. Additive; safe to run twice.

alter table "user" add column if not exists "isAssistant" boolean not null default false;
