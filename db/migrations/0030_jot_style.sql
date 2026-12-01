-- Jot: a note's size on the board and its font (Hudson, 2026-12-01).
-- Fixed sizes, not free resizing: normal (one cell), wide (two columns
-- from tablet up), tall (a taller card). Fonts: plain (the app's sans),
-- typewriter, handwriting. Existing notes keep today's look.
alter table jot_notes
  add column size text not null default 'normal' check (size in ('normal', 'wide', 'tall')),
  add column font text not null default 'plain' check (font in ('plain', 'typewriter', 'handwriting'));
