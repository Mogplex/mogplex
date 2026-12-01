-- Parallel sessions: one prompt started as N sibling Control sessions so the
-- operator can compare independent attempts and keep one. Siblings share a
-- parallel_group_id; lane order is creation order within the group.
-- Expand-only: nullable, no default, so existing sessions and older app
-- releases that never read or write the column keep their meaning.

alter table public.control_sessions
  add column if not exists parallel_group_id uuid;

-- The compare view and lane chip load a whole group (archived lanes included)
-- for one owner in lane order.
create index if not exists control_sessions_user_parallel_group_idx
  on public.control_sessions (user_id, parallel_group_id, created_at, id)
  where parallel_group_id is not null;
