-- Hourly shared chat counter (Asia/Ho_Chi_Minh calendar hour).
-- Applied via Supabase migration `agent_chat_hour_quota`.
create table if not exists public.agent_chat_hour_quota (
  hour_key text primary key,
  used integer not null default 0 check (used >= 0),
  updated_at timestamptz not null default now()
);

alter table public.agent_chat_hour_quota enable row level security;

revoke all on table public.agent_chat_hour_quota from anon, authenticated;
grant select, insert, update on table public.agent_chat_hour_quota to service_role;

create or replace function public.current_agent_chat_hour_key()
returns text
language sql
stable
set search_path = public
as $$
  select to_char((now() at time zone 'Asia/Ho_Chi_Minh'), 'YYYY-MM-DD"T"HH24');
$$;

create or replace function public.agent_chat_hour_resets_at()
returns timestamptz
language sql
stable
set search_path = public
as $$
  select (
    date_trunc('hour', now() at time zone 'Asia/Ho_Chi_Minh')
    + interval '1 hour'
  ) at time zone 'Asia/Ho_Chi_Minh';
$$;

create or replace function public.get_agent_chat_quota(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  hk text := public.current_agent_chat_hour_key();
  u integer;
begin
  if p_limit is null or p_limit < 1 then
    p_limit := 50;
  end if;
  select used into u from public.agent_chat_hour_quota where hour_key = hk;
  u := coalesce(u, 0);
  return jsonb_build_object(
    'used', u,
    'limit', p_limit,
    'remaining', greatest(p_limit - u, 0),
    'hourKey', hk,
    'resetsAt', public.agent_chat_hour_resets_at(),
    'allowed', u < p_limit
  );
end;
$$;

create or replace function public.consume_agent_chat_quota(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  hk text := public.current_agent_chat_hour_key();
  u integer;
begin
  if p_limit is null or p_limit < 1 then
    p_limit := 50;
  end if;

  insert into public.agent_chat_hour_quota as q (hour_key, used, updated_at)
  values (hk, 1, now())
  on conflict (hour_key) do update
    set used = q.used + 1,
        updated_at = now()
    where q.used < p_limit
  returning q.used into u;

  if u is null then
    select used into u from public.agent_chat_hour_quota where hour_key = hk;
    u := coalesce(u, p_limit);
    return jsonb_build_object(
      'allowed', false,
      'used', u,
      'limit', p_limit,
      'remaining', 0,
      'hourKey', hk,
      'resetsAt', public.agent_chat_hour_resets_at()
    );
  end if;

  return jsonb_build_object(
    'allowed', true,
    'used', u,
    'limit', p_limit,
    'remaining', greatest(p_limit - u, 0),
    'hourKey', hk,
    'resetsAt', public.agent_chat_hour_resets_at()
  );
end;
$$;

revoke all on function public.current_agent_chat_hour_key() from public;
revoke all on function public.agent_chat_hour_resets_at() from public;
revoke all on function public.get_agent_chat_quota(integer) from public;
revoke all on function public.consume_agent_chat_quota(integer) from public;

grant execute on function public.current_agent_chat_hour_key() to service_role;
grant execute on function public.agent_chat_hour_resets_at() to service_role;
grant execute on function public.get_agent_chat_quota(integer) to service_role;
grant execute on function public.consume_agent_chat_quota(integer) to service_role;
