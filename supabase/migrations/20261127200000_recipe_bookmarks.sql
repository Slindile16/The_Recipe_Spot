begin;
create table public.recipe_bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  recipe_id bigint not null check (recipe_id <> 0),
  primary key (user_id, recipe_id)
);
alter table public.recipe_bookmarks enable row level security;
revoke all on public.recipe_bookmarks from public, anon, authenticated;
grant select, insert, delete on public.recipe_bookmarks to authenticated;
create policy "Read own bookmarks" on public.recipe_bookmarks for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Insert own bookmarks" on public.recipe_bookmarks for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Delete own bookmarks" on public.recipe_bookmarks for delete to authenticated
  using (user_id = (select auth.uid()));
commit;
