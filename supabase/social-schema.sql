create table public.ronda_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 handle text not null unique check(handle ~ '^[a-z0-9_]{3,18}$'),
 display_name text not null check(char_length(display_name) between 1 and 24),
 avatar text not null default 'sake' check(avatar in ('sake','ramen','nigiri','maki','tarta','cafe','premium','tofu')),
 last_seen timestamptz not null default now(), created_at timestamptz not null default now()
);
create table public.ronda_friends (
 a uuid not null references public.ronda_profiles(user_id) on delete cascade,
 b uuid not null references public.ronda_profiles(user_id) on delete cascade,
 requester uuid not null, status text not null default 'pending' check(status in ('pending','accepted')),
 created_at timestamptz not null default now(),
 primary key(a,b), check(a<b and requester in (a,b))
);
create index ronda_friends_b_idx on public.ronda_friends(b);
create table public.ronda_invites (
 id uuid primary key default gen_random_uuid(),
 sender uuid not null references public.ronda_profiles(user_id) on delete cascade,
 recipient uuid not null references public.ronda_profiles(user_id) on delete cascade,
 room_code text not null references public.ronda_rooms(code) on delete cascade,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '20 minutes',
 unique(sender,recipient,room_code), check(sender<>recipient)
);
create index ronda_invites_recipient_idx on public.ronda_invites(recipient,expires_at);
create index ronda_invites_room_idx on public.ronda_invites(room_code);
create table public.ronda_match_results (
 game_id text not null, user_id uuid not null references auth.users(id) on delete cascade,
 finished_at timestamptz not null default now(), won boolean not null, tied boolean not null,
 balance numeric(12,2) not null, rounds integer not null check(rounds>=1),
 human_count integer not null, stats jsonb not null default '{}'::jsonb,
 primary key(game_id,user_id)
);
create index ronda_match_results_user_idx on public.ronda_match_results(user_id,finished_at desc);
alter table public.ronda_profiles enable row level security;
alter table public.ronda_friends enable row level security;
alter table public.ronda_invites enable row level security;
alter table public.ronda_match_results enable row level security;
revoke all on public.ronda_profiles,public.ronda_friends,public.ronda_invites,public.ronda_match_results from public,anon,authenticated;
grant select,insert,update,delete on public.ronda_profiles,public.ronda_friends,public.ronda_invites,public.ronda_match_results to service_role;
create function public.ronda_save_match() returns trigger language plpgsql security invoker set search_path='' as $$
declare g jsonb:=new.state->'game'; p jsonb; m jsonb; i bigint; winner numeric; tie_count integer; humans integer; uid uuid;
begin
 if g is null or g->>'phase' is distinct from 'end' or
   (old.state->'game'->>'phase'='end' and old.state->'game'->>'gameId'=g->>'gameId') then return new; end if;
 select max((v->>'money')::numeric) into winner from jsonb_array_elements(g->'players') v;
 select count(*) into tie_count from jsonb_array_elements(g->'players') v where (v->>'money')::numeric=winner;
 select count(*) into humans from jsonb_array_elements(new.state->'members') v where not coalesce((v->>'bot')::boolean,false);
 for m,i in select value,ordinality from jsonb_array_elements(new.state->'members') with ordinality loop
  if not coalesce((m->>'bot')::boolean,false) and (m->>'userId') ~ '^acct:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
   uid:=substring(m->>'userId' from 6)::uuid;
   if exists(select 1 from auth.users where id=uid) then
    p:=g->'players'->(i::integer-1);
    insert into public.ronda_match_results(game_id,user_id,won,tied,balance,rounds,human_count,stats)
    values(g->>'gameId',uid,(p->>'money')::numeric=winner,tie_count>1 and (p->>'money')::numeric=winner,(p->>'money')::numeric,(g->>'round')::integer,humans,coalesce(p->'stats','{}'::jsonb))
    on conflict do nothing;
   end if;
  end if;
 end loop;
 return new;
end $$;
revoke execute on function public.ronda_save_match() from public,anon,authenticated;
grant execute on function public.ronda_save_match() to service_role;
create trigger ronda_match_completed after update on public.ronda_rooms for each row execute function public.ronda_save_match();

create function public.ronda_social(p_user uuid,p_command jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare kind text:=p_command->>'type'; target uuid; low uuid; high uuid; profile jsonb; result jsonb; code text; handle_value text; n text; av text; rel public.ronda_friends%rowtype; invite public.ronda_invites%rowtype;
begin
 if p_user is null or not exists(select 1 from auth.users where id=p_user) then return jsonb_build_object('error','AUTH_REQUIRED'); end if;
 if kind='profile' then
  handle_value:=lower(trim(coalesce(p_command->>'handle',''))); n:=trim(coalesce(p_command->>'name','')); av:=coalesce(p_command->>'avatar','sake');
  if handle_value !~ '^[a-z0-9_]{3,18}$' or char_length(n) not between 1 and 24 or av not in ('sake','ramen','nigiri','maki','tarta','cafe','premium','tofu') then return jsonb_build_object('error','BAD_PROFILE'); end if;
  begin
   insert into public.ronda_profiles(user_id,handle,display_name,avatar) values(p_user,handle_value,n,av)
   on conflict(user_id) do update set handle=excluded.handle,display_name=excluded.display_name,avatar=excluded.avatar,last_seen=now();
  exception when unique_violation then return jsonb_build_object('error','HANDLE_TAKEN'); end;
 elsif kind='overview' then
  update public.ronda_profiles set last_seen=now() where user_id=p_user and last_seen<now()-interval '30 seconds';
 else
  if not exists(select 1 from public.ronda_profiles where user_id=p_user) then return jsonb_build_object('error','PROFILE_REQUIRED'); end if;
  if kind='search' then
   select to_jsonb(p)-'created_at'-'last_seen' into profile from public.ronda_profiles p where handle=lower(trim(coalesce(p_command->>'handle',''))) and user_id<>p_user;
   return jsonb_build_object('profile',profile);
  elsif kind in ('request','accept','remove','invite') then
   if coalesce(p_command->>'target','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('error','BAD_TARGET'); end if;
   target:=(p_command->>'target')::uuid;
   if target=p_user or not exists(select 1 from public.ronda_profiles where user_id=target) then return jsonb_build_object('error','BAD_TARGET'); end if;
   low:=least(p_user,target);high:=greatest(p_user,target);
   if kind='request' then
    if (select count(*) from public.ronda_friends where a=p_user or b=p_user)>=100 then return jsonb_build_object('error','FRIEND_LIMIT'); end if;
    insert into public.ronda_friends(a,b,requester) values(low,high,p_user) on conflict do nothing;
   elsif kind='accept' then
    update public.ronda_friends set status='accepted' where a=low and b=high and requester=target and status='pending';
    if not found then return jsonb_build_object('error','BAD_REQUEST'); end if;
   elsif kind='remove' then
    delete from public.ronda_friends where a=low and b=high;
    delete from public.ronda_invites where (sender=p_user and recipient=target) or (sender=target and recipient=p_user);
   elsif kind='invite' then
    if not exists(select 1 from public.ronda_friends where a=low and b=high and status='accepted') then return jsonb_build_object('error','NOT_FRIENDS'); end if;
    code:=coalesce(p_command->>'room','');
    if not exists(select 1 from public.ronda_rooms r where r.code=code and not coalesce((r.state->>'closed')::boolean,false) and (r.state->'game' is null or r.state->'game'='null'::jsonb) and exists(select 1 from jsonb_array_elements(r.state->'members') m where m->>'userId'='acct:'||p_user::text)) then return jsonb_build_object('error','ROOM_UNAVAILABLE'); end if;
    insert into public.ronda_invites(sender,recipient,room_code) values(p_user,target,code)
    on conflict(sender,recipient,room_code) do update set expires_at=now()+interval '20 minutes',created_at=now();
   end if;
  elsif kind='dismiss' then
   delete from public.ronda_invites where id::text=p_command->>'id' and recipient=p_user;
  else return jsonb_build_object('error','UNKNOWN_COMMAND'); end if;
 end if;
 select to_jsonb(p)-'created_at' into profile from public.ronda_profiles p where user_id=p_user;
 select jsonb_build_object(
 'profile',profile,
 'friends',coalesce((select jsonb_agg(x order by x->>'display_name') from (select jsonb_build_object('user_id',p.user_id,'handle',p.handle,'display_name',p.display_name,'avatar',p.avatar,'online',p.last_seen>now()-interval '90 seconds','status',f.status,'incoming',f.requester<>p_user) x from public.ronda_friends f join public.ronda_profiles p on p.user_id=case when f.a=p_user then f.b else f.a end where f.a=p_user or f.b=p_user) q),'[]'::jsonb),
 'invites',coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (select jsonb_build_object('id',i.id,'room',i.room_code,'sender',p.display_name,'created_at',i.created_at) x from public.ronda_invites i join public.ronda_profiles p on p.user_id=i.sender join public.ronda_rooms r on r.code=i.room_code where i.recipient=p_user and i.expires_at>now() and not coalesce((r.state->>'closed')::boolean,false) and r.state->'game'='null'::jsonb order by i.created_at desc limit 30) q),'[]'::jsonb),
 'stats',(select jsonb_build_object('games',count(*),'wins',count(*) filter(where won),'best',max(balance),'cards',coalesce(sum((stats->>'cards')::integer),0),'tips',coalesce(sum((stats->>'tips')::integer),0),'premiums',coalesce(sum((stats->>'premiums')::integer),0),'burns',coalesce(sum((stats->>'burns')::integer),0),'xp',count(*)*25+count(*) filter(where won)*75) from public.ronda_match_results where user_id=p_user and human_count>=2),
 'recent',coalesce((select jsonb_agg(to_jsonb(x) order by x.finished_at desc) from (select finished_at,won,tied,balance,rounds from public.ronda_match_results where user_id=p_user and human_count>=2 order by finished_at desc limit 10) x),'[]'::jsonb)
 ) into result;
 return result;
end $$;
revoke execute on function public.ronda_social(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.ronda_social(uuid,jsonb) to service_role;