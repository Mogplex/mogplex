-- Plan mode for Control sessions.
--
-- control_mode is the session's Plan/Build switch ('run' is shown as Build).
-- NULL means the session never chose, which reads as Build, so existing rows
-- and older app releases that never write the column keep their meaning.
--
-- plan is the session plan the operator reviews and edits: an object with a
-- title and ordered steps, each with an id, text, and state. The app validates
-- its shape (lib/control/session-plan.ts); the database only insists on an
-- object so a stray scalar never reaches the prompt.
alter table public.control_sessions
  add column if not exists control_mode text,
  add column if not exists plan jsonb;

alter table public.control_sessions
  drop constraint if exists control_sessions_control_mode_valid;
alter table public.control_sessions
  add constraint control_sessions_control_mode_valid
  check (control_mode is null or control_mode in ('plan', 'run'));

alter table public.control_sessions
  drop constraint if exists control_sessions_plan_object;
alter table public.control_sessions
  add constraint control_sessions_plan_object
  check (plan is null or jsonb_typeof(plan) = 'object');
