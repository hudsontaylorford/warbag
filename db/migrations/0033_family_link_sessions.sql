-- A sign-in from a Gyfte family link (a tap on your name, or the personal
-- link Hudson texts you) opens Gyfte for that one family and nothing else.
-- "scope" on the session says so: 'gyfte:<gyfte group id>'. Null is a
-- normal, full sign-in. Checked on the server on every request
-- (src/lib/session.ts); anywhere else in warbag treats it as signed out.
alter table "session" add column if not exists "scope" text;
