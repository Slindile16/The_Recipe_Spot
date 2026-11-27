begin;
create table public.ingredient_swap_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  usage_day date not null,
  requests integer not null check (requests between 1 and 15)
);
alter table public.ingredient_swap_usage enable row level security;
revoke all on public.ingredient_swap_usage from public, anon, authenticated;

create function public.reserve_ingredient_swap()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  today date := (now() at time zone 'UTC')::date;
begin
  if caller is null then return false; end if;
  insert into public.ingredient_swap_usage as usage (user_id, usage_day, requests)
  values (caller, today, 1)
  on conflict (user_id) do update
    set usage_day = today, requests = case when usage.usage_day = today then usage.requests + 1 else 1 end
    where usage.usage_day <> today or usage.requests < 15;
  return found;
end;
$$;
revoke all on function public.reserve_ingredient_swap() from public, anon, authenticated;
grant execute on function public.reserve_ingredient_swap() to authenticated;
commit;
