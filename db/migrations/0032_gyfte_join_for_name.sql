-- "Ask to join" from a row on the family link: the name on that row (a
-- parent without an account, or lists under just a name). Approving such a
-- request connects the new person to everything under that name.
alter table gyfte_join_requests add column for_name text check (for_name is null or length(btrim(for_name)) between 1 and 80);
