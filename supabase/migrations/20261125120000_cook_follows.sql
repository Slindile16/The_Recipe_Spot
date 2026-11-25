create table public.cook_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  cook_id uuid not null references auth.users(id) on delete cascade,
  primary key (follower_id, cook_id),
  check (follower_id <> cook_id)
);

alter table public.cook_follows enable row level security;
grant select, insert, delete on public.cook_follows to authenticated;

create policy "Read own follows" on public.cook_follows
  for select to authenticated using ((select auth.uid()) = follower_id);
create policy "Create own follows" on public.cook_follows
  for insert to authenticated with check ((select auth.uid()) = follower_id);
create policy "Delete own follows" on public.cook_follows
  for delete to authenticated using ((select auth.uid()) = follower_id);
