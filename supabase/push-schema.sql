-- Web Push storage and schedule for La Ultima Ronda.
-- Apply on the game Supabase project; no secrets are committed.
create table if not exists public.ronda_push_config (
 id boolean primary key default true check(id),
 cron_token text not null default encode(extensions.gen_random_bytes(32),'hex'),
 public_key text, private_key text,
 check ((public_key is null)=(private_key is null))
);
insert into public.ronda_push_config(id) values (true) on conflict do nothing;
create table if not exists public.ronda_push_devices (
 endpoint text primary key check(length(endpoint) between 20 and 2048),
 user_id uuid not null references auth.users(id) on delete cascade,
 p256dh text not null check(length(p256dh) between 80 and 100),
 auth_key text not null check(length(auth_key) between 20 and 30),
 last_day text not null default '', last_build text not null default '',
 next_attempt timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.ronda_push_devices add column if not exists last_test_at timestamptz not null default '1970-01-01T00:00:00Z';
create index if not exists ronda_push_devices_user_idx on public.ronda_push_devices(user_id);
create index if not exists ronda_push_devices_attempt_idx on public.ronda_push_devices(next_attempt);
alter table public.ronda_push_config enable row level security;
alter table public.ronda_push_devices enable row level security;
revoke all on public.ronda_push_config,public.ronda_push_devices from public,anon,authenticated;
grant select,insert,update,delete on public.ronda_push_config,public.ronda_push_devices to service_role;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
-- Set the URL to the target project when deploying to another environment.
select cron.schedule('ronda-push-sweep','*/15 * * * *',$job$
select net.http_post(
 url:='https://hinqucxatuohkdzxcwjj.supabase.co/functions/v1/ronda-push',
 headers:=jsonb_build_object('Content-Type','application/json','x-ronda-cron',(select cron_token from public.ronda_push_config where id)),
 body:='{"action":"sweep"}'::jsonb,
 timeout_milliseconds:=55000
);
$job$);

-- Only review claims when a day rolls over, a release changes, or a match finishes.
alter table public.ronda_push_devices add column if not exists reward_checked_at timestamptz not null default '1970-01-01T00:00:00Z';
alter table public.ronda_push_devices add column if not exists notified_claims text[] not null default '{}';
create or replace function public.ronda_push_due_devices(p_day text,p_build text,p_cutoff timestamptz)
returns setof public.ronda_push_devices
language sql stable security invoker set search_path='' as $$
 select d.* from public.ronda_push_devices d
 where d.next_attempt<=p_cutoff and (
  d.last_day<>p_day or (p_build is not null and d.last_build<>p_build)
  or d.reward_checked_at < date_trunc('day',p_cutoff at time zone 'UTC') at time zone 'UTC'
  or exists(select 1 from public.ronda_match_results r where r.user_id=d.user_id and r.human_count>=2 and r.finished_at>d.reward_checked_at)
 )
 order by d.next_attempt asc limit 40
$$;
revoke execute on function public.ronda_push_due_devices(text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.ronda_push_due_devices(text,text,timestamptz) to service_role;
