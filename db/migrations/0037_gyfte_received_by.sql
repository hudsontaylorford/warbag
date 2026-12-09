-- Who marked a gift received ("I received this"), for the list's managers.
-- Older marks keep received_by null. Safe to run twice.
alter table gyfte_items add column if not exists received_by text references "user" ("id") on delete set null;
