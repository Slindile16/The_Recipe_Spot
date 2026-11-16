-- The Recipe Spot: real community recipes, authored by signed-in cooks.
-- Numeric ids start far above local demo ids so existing saved bookmarks remain valid.
create table public.recipes (
  id bigint generated always as identity (start with 1000000000000000) primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 160),
  author text not null check (char_length(author) between 1 and 120),
  category text not null check (category in ('Baking', 'Meals', 'Traditional', 'Desserts')),
  description text not null check (char_length(description) between 1 and 1500),
  minutes integer not null check (minutes between 1 and 1440),
  servings integer not null check (servings between 1 and 100),
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'array'),
  steps jsonb not null check (jsonb_typeof(steps) = 'array'),
  photo_path text,
  created_at timestamptz not null default now()
);
create index recipes_owner_recent_idx on public.recipes (owner_id, created_at desc);
create index recipes_recent_idx on public.recipes (created_at desc);
alter table public.recipes enable row level security;
grant select on public.recipes to anon, authenticated;
grant insert on public.recipes to authenticated;

create policy "Everyone can discover published recipes"
on public.recipes for select to anon, authenticated using (true);

create policy "Signed in cooks publish only their recipes"
on public.recipes for insert to authenticated
with check ((select auth.uid()) = owner_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', true, 20971520, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "Public may view community recipe photos"
on storage.objects for select to anon, authenticated
using (bucket_id = 'recipe-photos');

create policy "Only owner may upload recipe photos to their folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'recipe-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
