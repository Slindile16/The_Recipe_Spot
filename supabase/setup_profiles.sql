-- The Recipe Spot: run ONLY in a dedicated Recipe Spot Supabase project.
-- Do NOT apply this to an unrelated store's database.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  bio text not null default '',
  avatar_path text,
  updated_at timestamptz not null default now(),
  constraint name_length check (char_length(full_name) <= 120),
  constraint bio_length check (char_length(bio) <= 600)
);

alter table public.profiles enable row level security;
grant select on public.profiles to anon, authenticated;
grant update on public.profiles to authenticated;

create policy "Anyone may view cook profiles"
on public.profiles for select to anon, authenticated using (true);

create policy "Cook edits own profile"
on public.profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

-- Non-exposed function for automatic profile creation at signup.
create schema if not exists private;
create or replace function private.create_cook_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end;
$$;

revoke all on function private.create_cook_profile() from public, anon, authenticated;

create trigger recipe_spot_auth_user_created
after insert on auth.users
for each row execute function private.create_cook_profile();

-- Publicly displayed avatars. Never store private photos here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Public may see avatar photos"
on storage.objects for select to anon, authenticated
using (bucket_id = 'avatars');

create policy "Cook may upload within own avatar folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Upload uses unique file paths, so no overwrite policy is needed.
