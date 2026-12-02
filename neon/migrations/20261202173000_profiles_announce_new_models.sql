-- "Don't show again" on the new-models popup. When false, the popup never
-- appears for this user; auto_enable_new_models keeps deciding whether new
-- models arrive enabled.
-- Expand-only: NOT NULL with a constant default is a metadata-only change,
-- every existing profile reads true (the popup keeps showing, as today), and
-- older app releases that never select the column are unaffected.

alter table public.profiles
  add column if not exists announce_new_models boolean not null default true;
