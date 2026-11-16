-- Community recipes. Existing locally stored test recipes remain on each device.
create table public.recipes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 150),
  author text not null check (char_length(author) between 2 and 120),
  category text not null check (category in ('Baking','Meals','Traditional','Desserts')),
  minutes integer not null check (minutes between 1 and 1440),
  servings integer not null check (servings between 1 and 100),
  description text not null check (char_length(description) between 1 and 3000),
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'array'),
  steps jsonb not null check (jsonb_typeof(steps) = 'array'),
  photo_path text,
  created_at timestamptz not null default now()
);

alter table public.recipes enable row level security;
grant select on public.recipes to anon, authenticated;
grant insert, update, delete on public.recipes to authenticated;
create policy "Everyone can browse published recipes" on public.recipes
  for select to anon, authenticated using (true);
create policy "Signed in cooks publish own recipes" on public.recipes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Cooks edit only their own recipes" on public.recipes
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Cooks delete only their own recipes" on public.recipes
  for delete to authenticated using (user_id = (select auth.uid()));

create index recipes_created_at_idx on public.recipes(created_at desc);
create index recipes_user_id_idx on public.recipes(user_id, created_at desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', true, 26214400, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "Anyone may see recipe photos" on storage.objects
  for select to anon, authenticated using (bucket_id = 'recipe-photos');
create policy "Users may upload recipe photos only to their own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
