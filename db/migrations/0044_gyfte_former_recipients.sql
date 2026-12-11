-- People a list used to be for, before "Move to someone else". Claims stay
-- hidden from them, as from the person the list is for now. Safe to run twice.
alter table gyfte_lists add column if not exists former_recipient_ids text[] not null default '{}';
