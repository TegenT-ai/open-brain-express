-- ============================================================================
-- ALLYOU: private storage for the second page of the app
-- ============================================================================
-- Paste all of this into the Supabase SQL editor and press Run. It is safe to
-- run more than once, and it does not touch your thoughts.
--
-- One table holds everything AllYou saves. "kind" says what a row is (plan,
-- check, workout and so on), so new sections don't need another setup step.
-- Nothing here is sent to an AI model.
-- ============================================================================
create table if not exists allyou_items (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null,
  id         text not null,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

-- The database itself refuses to show or change rows that aren't yours.
alter table allyou_items enable row level security;

drop policy if exists "own_allyou" on allyou_items;
create policy "own_allyou" on allyou_items
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Visitors who aren't signed in get nothing at all.
revoke all on allyou_items from anon;
grant select, insert, update, delete on allyou_items to authenticated, service_role;

select 'AllYou storage is ready' as result;
