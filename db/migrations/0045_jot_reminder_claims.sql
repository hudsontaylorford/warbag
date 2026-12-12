-- Jot reminders: a claim that expires (2026-12-12 audit). A run claims one
-- reminder at a time (reminder_claimed_at), sends it, and only then marks
-- it sent (reminded_at). If the run dies between the two, the claim runs
-- out after 10 minutes and a later run sends it, so nothing is dropped.
-- Additive and safe to run twice.
alter table jot_notes add column if not exists reminder_claimed_at timestamptz;
