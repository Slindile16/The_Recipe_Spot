begin;

-- Restrict direct access to follow relationships.
revoke all on public.cook_follows from public, anon, authenticated;
grant select, insert, delete on public.cook_follows to authenticated;

-- A block is private to the blocker. Enforcement applies in both directions.
create table public.cook_blocks (
  blocker_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.cook_blocks enable row level security;
revoke all on public.cook_blocks from public, anon, authenticated;
grant select, delete on public.cook_blocks to authenticated;
grant insert (blocked_id) on public.cook_blocks to authenticated;
create policy "Manage own blocks" on public.cook_blocks to authenticated
  using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

create function public.is_cook_blocked(p_cook uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cook_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = p_cook)
       or (b.blocked_id = (select auth.uid()) and b.blocker_id = p_cook));
$$;
revoke all on function public.is_cook_blocked(uuid) from public;
grant execute on function public.is_cook_blocked(uuid) to anon, authenticated;

alter table public.recipes add column is_hidden boolean not null default false;
-- Do not let cooks set moderation state themselves.
revoke insert, update on public.recipes from authenticated;
grant insert (user_id,name,author,category,minutes,servings,description,ingredients,steps,photo_path),
  update (name,author,category,minutes,servings,description,ingredients,steps,photo_path)
  on public.recipes to authenticated;
create policy "Hide moderated or blocked recipes" on public.recipes as restrictive
  for select to anon, authenticated using (not is_hidden and not public.is_cook_blocked(user_id));
create policy "Block message reads" on public.direct_messages as restrictive
  for select to authenticated using (not public.is_cook_blocked(
    case when sender_id = (select auth.uid()) then recipient_id else sender_id end));
create policy "Block message sends" on public.direct_messages as restrictive
  for insert to authenticated with check (not public.is_cook_blocked(recipient_id));
create policy "Block follow creation" on public.cook_follows as restrictive
  for insert to authenticated with check (not public.is_cook_blocked(cook_id));
create policy "Block follow reads" on public.cook_follows as restrictive
  for select to authenticated using (not public.is_cook_blocked(cook_id));

create or replace function public.my_recipe_followers()
returns table (cook_id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select f.follower_id, coalesce(nullif(p.full_name, ''), 'Home cook')::text
  from public.cook_follows f left join public.profiles p on p.id = f.follower_id
  where f.cook_id = (select auth.uid()) and not public.is_cook_blocked(f.follower_id)
  order by 2, 1;
$$;
create or replace function public.my_recipe_inbox()
returns table (cook_id uuid, full_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.id, m.recipient_id as peer, m.body, m.created_at from public.direct_messages m
      where m.sender_id = (select auth.uid())
    union all
    select m.id, m.sender_id as peer, m.body, m.created_at from public.direct_messages m
      where m.recipient_id = (select auth.uid())
  ), latest as (
    select distinct on (mine.peer) * from mine order by mine.peer, mine.id desc
  )
  select l.peer, coalesce(nullif(p.full_name, ''), 'Home cook')::text, l.body, l.created_at
  from latest l left join public.profiles p on p.id = l.peer
  where not public.is_cook_blocked(l.peer) order by l.id desc;
$$;

create table public.content_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references auth.users(id) on delete set null,
  recipe_id bigint references public.recipes(id) on delete set null,
  cook_id uuid references auth.users(id) on delete set null,
  message_id bigint references public.direct_messages(id) on delete set null,
  reason text not null check (char_length(reason) between 5 and 1000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now()
);
alter table public.content_reports enable row level security;
revoke all on public.content_reports from public, anon, authenticated;
create index content_reports_queue_idx on public.content_reports(status, created_at);
create function public.report_content(p_reason text, p_recipe bigint default null,
  p_cook uuid default null, p_message bigint default null) returns void
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid();
begin
  if caller is null then raise exception 'Sign in to report content'; end if;
  if num_nonnulls(p_recipe, p_cook, p_message) <> 1 or char_length(btrim(p_reason)) not between 5 and 1000 then
    raise exception 'Choose one item and provide a reason between 5 and 1000 characters';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 1800));
  if (select count(*) from public.content_reports where reporter_id = caller
      and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Daily report limit reached';
  end if;
  if p_recipe is not null and not exists (select 1 from public.recipes where id = p_recipe) then
    raise exception 'Recipe unavailable';
  end if;
  if p_cook is not null and not exists (select 1 from public.profiles where id = p_cook and id <> caller) then
    raise exception 'Cook unavailable';
  end if;
  if p_message is not null and not exists (select 1 from public.direct_messages
      where id = p_message and recipient_id = caller) then
    raise exception 'Message unavailable';
  end if;
  insert into public.content_reports(reporter_id, recipe_id, cook_id, message_id, reason)
    values (caller, p_recipe, p_cook, p_message, btrim(p_reason));
end;
$$;
revoke all on function public.report_content(text,bigint,uuid,bigint) from public, anon;
grant execute on function public.report_content(text,bigint,uuid,bigint) to authenticated;

-- Durable cleanup: Storage API deletes the bytes, never SQL DELETE on storage.objects.
create table public.photo_cleanup_queue (
  id bigint generated always as identity primary key,
  bucket text not null check (bucket in ('avatars','recipe-photos')),
  path text not null,
  created_at timestamptz not null default now(),
  unique(bucket, path)
);
alter table public.photo_cleanup_queue enable row level security;
revoke all on public.photo_cleanup_queue from public, anon, authenticated;
create function private.queue_replaced_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare old_path text; new_path text; photo_bucket text;
begin
  if tg_table_name = 'recipes' then
    old_path := old.photo_path; photo_bucket := 'recipe-photos';
    if tg_op = 'UPDATE' then new_path := new.photo_path; end if;
  else
    old_path := old.avatar_path; photo_bucket := 'avatars';
    if tg_op = 'UPDATE' then new_path := new.avatar_path; end if;
  end if;
  if old_path is not null and old_path is distinct from new_path then
    insert into public.photo_cleanup_queue(bucket,path) values(photo_bucket,old_path) on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke all on function private.queue_replaced_photo() from public, anon, authenticated;
create trigger recipe_photo_cleanup after update or delete on public.recipes
  for each row execute function private.queue_replaced_photo();
create trigger avatar_photo_cleanup after update or delete on public.profiles
  for each row execute function private.queue_replaced_photo();

create policy "Remove own recipe photos" on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Remove own avatars" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Active cooks upload photos" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id not in ('avatars','recipe-photos') or exists (
    select 1 from public.profiles where id = (select auth.uid())));

create function public.queue_uploaded_photo(p_bucket text, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_bucket not in ('avatars','recipe-photos')
    or split_part(p_path, '/', 1) <> auth.uid()::text
    or not exists (select 1 from storage.objects where bucket_id = p_bucket and name = p_path) then
    raise exception 'Photo unavailable';
  end if;
  insert into public.photo_cleanup_queue(bucket,path) values(p_bucket,p_path) on conflict do nothing;
end;
$$;
revoke all on function public.queue_uploaded_photo(text,text) from public, anon;
grant execute on function public.queue_uploaded_photo(text,text) to authenticated;

-- Validate arrays and prevent referencing another cook's uploaded photo.
alter table public.profiles add constraint profile_photo_owned_path check (
  avatar_path is null or (char_length(avatar_path) <= 500 and split_part(avatar_path, '/', 1) = id::text)
) not valid;
create function private.validate_recipe_content() returns trigger
language plpgsql set search_path = '' as $$
begin
  if jsonb_array_length(new.ingredients) not between 1 and 100
    or jsonb_array_length(new.steps) not between 1 and 100
    or exists (select 1 from jsonb_array_elements(new.ingredients) v
      where jsonb_typeof(v) <> 'string' or char_length(btrim(v #>> '{}')) not between 1 and 500)
    or exists (select 1 from jsonb_array_elements(new.steps) v
      where jsonb_typeof(v) <> 'string' or char_length(btrim(v #>> '{}')) not between 1 and 2000) then
    raise exception 'Provide 1–100 non-empty ingredients and steps within the text limits';
  end if;
  if new.photo_path is not null and (char_length(new.photo_path) > 500
    or split_part(new.photo_path, '/', 1) <> new.user_id::text) then
    raise exception 'Recipe photos must belong to the recipe owner';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_recipe_content() from public, anon, authenticated;
create trigger validate_recipe_content before insert or update on public.recipes
  for each row execute function private.validate_recipe_content();

create function private.remove_deleted_recipe_bookmarks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.recipe_bookmarks where recipe_id = -old.id;
  return null;
end;
$$;
revoke all on function private.remove_deleted_recipe_bookmarks() from public, anon, authenticated;
create trigger deleted_recipe_bookmarks after delete on public.recipes
  for each row execute function private.remove_deleted_recipe_bookmarks();
grant all on public.cook_blocks, public.content_reports, public.photo_cleanup_queue to service_role;
grant usage, select on sequence public.content_reports_id_seq, public.photo_cleanup_queue_id_seq to service_role;
commit;
