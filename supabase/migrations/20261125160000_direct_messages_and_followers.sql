begin;

create table public.direct_messages (
  id bigint generated always as identity primary key,
  sender_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

alter table public.direct_messages enable row level security;
revoke all on public.direct_messages from public, anon, authenticated;
grant select on public.direct_messages to authenticated;
grant insert (recipient_id, body) on public.direct_messages to authenticated;
create policy "Participants can read messages" on public.direct_messages
  for select to authenticated using ((select auth.uid()) in (sender_id, recipient_id));
create policy "Users can send their own messages" on public.direct_messages
  for insert to authenticated with check (sender_id = (select auth.uid()));

create index direct_messages_sender_recipient_id_idx
  on public.direct_messages (sender_id, recipient_id, id desc);
create index direct_messages_recipient_sender_id_idx
  on public.direct_messages (recipient_id, sender_id, id desc);
create index if not exists cook_follows_cook_follower_idx
  on public.cook_follows (cook_id, follower_id);

create function public.my_recipe_followers()
returns table (cook_id uuid, full_name text)
language sql stable security definer set search_path = ''
as $$
  select f.follower_id, coalesce(nullif(p.full_name, ''), 'Home cook')::text
  from public.cook_follows f
  left join public.profiles p on p.id = f.follower_id
  where f.cook_id = (select auth.uid())
  order by 2, 1;
$$;

create function public.my_recipe_inbox()
returns table (cook_id uuid, full_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select m.id, m.recipient_id as peer, m.body, m.created_at
    from public.direct_messages m where m.sender_id = (select auth.uid())
    union all
    select m.id, m.sender_id as peer, m.body, m.created_at
    from public.direct_messages m where m.recipient_id = (select auth.uid())
  ), latest as (
    select distinct on (mine.peer) * from mine order by mine.peer, mine.id desc
  )
  select l.peer, coalesce(nullif(p.full_name, ''), 'Home cook')::text, l.body, l.created_at
  from latest l left join public.profiles p on p.id = l.peer
  order by l.id desc;
$$;

revoke all on function public.my_recipe_followers(), public.my_recipe_inbox() from public, anon;
grant execute on function public.my_recipe_followers(), public.my_recipe_inbox() to authenticated;

commit;
