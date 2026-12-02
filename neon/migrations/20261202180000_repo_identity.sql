-- Project identity: an operator-chosen colour and icon shown wherever the
-- project is named (sessions sidebar, project picker, task header).
-- Expand-only: nullable columns and a constant default, so existing repos
-- keep their hashed palette dot and older app releases that never read or
-- write the columns keep working unchanged.
--
-- accent_color is a palette key (theme-aware --project-<key> token) or a
-- #rrggbb hex value; icon_url is an absolute https URL rendered as <img>.
-- A repo with no icon_url gets its favicon resolved once and stored here;
-- icon_cleared records that the operator removed the icon, so it is never
-- resolved again.

alter table public.repos
  add column if not exists accent_color text,
  add column if not exists icon_url text,
  add column if not exists icon_cleared boolean not null default false;

alter table public.repos
  drop constraint if exists repos_accent_color_check,
  add constraint repos_accent_color_check check (
    accent_color is null
    or accent_color in ('blue', 'amber', 'green', 'red', 'teal', 'purple', 'pink')
    or accent_color ~ '^#[0-9a-f]{6}$'
  );

alter table public.repos
  drop constraint if exists repos_icon_url_check,
  add constraint repos_icon_url_check check (
    icon_url is null or icon_url ~ '^https://'
  );
