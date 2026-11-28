begin;

alter table public.direct_messages add column read_at timestamptz;

-- Existing conversations begin with a clean notification count.
update public.direct_messages set read_at = statement_timestamp();

create index direct_messages_unread_recipient_idx
  on public.direct_messages (recipient_id, sender_id, id)
  where read_at is null;

create function public.my_unread_dm_count()
returns bigint
language sql stable security invoker set search_path = ''
as $$
  select count(*) from public.direct_messages
  where recipient_id = (select auth.uid()) and read_at is null;
$$;

create function public.mark_dm_thread_read(p_sender uuid, p_through bigint)
returns void
language sql security definer set search_path = ''
as $$
  update public.direct_messages set read_at = statement_timestamp()
  where recipient_id = (select auth.uid()) and sender_id = p_sender
    and id <= p_through and read_at is null;
$$;

revoke all on function public.my_unread_dm_count() from public, anon;
revoke all on function public.mark_dm_thread_read(uuid, bigint) from public, anon;
grant execute on function public.my_unread_dm_count() to authenticated;
grant execute on function public.mark_dm_thread_read(uuid, bigint) to authenticated;

commit;
