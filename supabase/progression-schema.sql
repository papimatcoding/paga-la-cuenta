-- 8.0: server-owned progression, earned currency, cosmetic collection and weekly league.
alter table public.ronda_match_results add column restaurant text not null default 'izakaya' check(restaurant ~ '^[a-z][a-z0-9_]{1,30}$');
create index ronda_results_week_idx on public.ronda_match_results(finished_at) where human_count>=2;
create table public.ronda_cosmetics (
 id text primary key, name text not null, kind text not null check(kind in ('frame','back','title')),
 rarity integer not null check(rarity between 0 and 5), price integer check(price>0),
 unlock_type text not null default 'shop' check(unlock_type in ('shop','level','mastery','wins')),
 requirement integer not null default 0 check(requirement>=0),
 check((unlock_type='shop')=(price is not null))
);
insert into public.ronda_cosmetics(id,name,kind,rarity,price,unlock_type,requirement) values
 ('frame_plain','Marco de madera','frame',0,null,'level',1),
 ('back_classic','Sello del Izakaya','back',0,null,'level',1),
 ('title_guest','Comensal','title',0,null,'level',1),
 ('frame_bamboo','Bambú','frame',1,70,'shop',0),
 ('back_indigo','Olas índigo','back',1,80,'shop',0),
 ('title_regular','Cliente habitual','title',1,null,'level',3),
 ('frame_ceramic','Porcelana azul','frame',2,130,'shop',0),
 ('back_sakura','Sakura','back',2,150,'shop',0),
 ('title_night','Espíritu nocturno','title',2,120,'shop',0),
 ('frame_lantern','Farol de medianoche','frame',3,230,'shop',0),
 ('back_koi','Carpa koi','back',3,250,'shop',0),
 ('title_chef','Maestro del Izakaya','title',3,null,'mastery',5),
 ('frame_gold','Kintsugi','frame',4,420,'shop',0),
 ('back_dragon','Dragón dorado','back',4,450,'shop',0),
 ('title_legend','Leyenda de la mesa','title',4,null,'wins',25),
 ('frame_celestial','Sello extraordinario','frame',5,null,'level',30),
 ('title_emperor','Última leyenda','title',5,null,'wins',50);
create table public.ronda_reward_events(
 user_id uuid not null references public.ronda_profiles(user_id) on delete cascade,
 event_key text not null, delta integer not null check(delta<>0),
 item_id text references public.ronda_cosmetics(id), created_at timestamptz not null default now(),
 primary key(user_id,event_key)
);
create table public.ronda_inventory(
 user_id uuid not null references public.ronda_profiles(user_id) on delete cascade,
 item_id text not null references public.ronda_cosmetics(id), acquired_at timestamptz not null default now(),
 primary key(user_id,item_id)
);
create table public.ronda_loadout(
 user_id uuid not null references public.ronda_profiles(user_id) on delete cascade,
 kind text not null check(kind in ('frame','back','title')),
 item_id text not null references public.ronda_cosmetics(id),
 primary key(user_id,kind)
);
alter table public.ronda_cosmetics enable row level security;
alter table public.ronda_reward_events enable row level security;
alter table public.ronda_inventory enable row level security;
alter table public.ronda_loadout enable row level security;
revoke all on public.ronda_cosmetics,public.ronda_reward_events,public.ronda_inventory,public.ronda_loadout from public,anon,authenticated;
grant select on public.ronda_cosmetics to service_role;
grant select,insert,update,delete on public.ronda_reward_events,public.ronda_inventory,public.ronda_loadout to service_role;

create function public.ronda_progress(p_user uuid,p_command jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare action text:=coalesce(p_command->>'action','overview'); games integer; wins integer; xp bigint; lev integer; master_xp bigint; master_lev integer; balance bigint; daily integer; wg integer; ww integer; wk timestamptz:=date_trunc('week',now() at time zone 'UTC') at time zone 'UTC'; dy timestamptz:=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'; missions jsonb; mission jsonb; item public.ronda_cosmetics%rowtype; chosen text; key_text text; reward integer; previous_rank bigint; weekly_prize integer; weekly jsonb; global_board jsonb; my_week_rank bigint; my_global_rank bigint; result jsonb; pack_count integer; owned boolean; event_id text; notice text:=null;
begin
 if p_user is null then return jsonb_build_object('error','AUTH_REQUIRED');end if;
 -- Serialize spending/claiming for the same verified account; no client-supplied balances.
 perform 1 from public.ronda_profiles where user_id=p_user for update;
 if not found then return jsonb_build_object('error','PROFILE_REQUIRED');end if;
 select count(*),count(*) filter(where won),count(*) filter(where finished_at>=dy),
 count(*) filter(where finished_at>=wk),count(*) filter(where finished_at>=wk and won),
 count(*) filter(where restaurant='izakaya')*10+count(*) filter(where restaurant='izakaya' and won)*15
 into games,wins,daily,wg,ww,master_xp from public.ronda_match_results where user_id=p_user and human_count>=2;
 xp:=games::bigint*25+wins::bigint*75; lev:=1+(xp/250)::integer; master_lev:=1+(master_xp/100)::integer;
 select games::bigint*15+wins::bigint*25+(lev-1)::bigint*30+coalesce(sum(delta),0) into balance from public.ronda_reward_events where user_id=p_user;
 with scores as (select user_id, count(*)*25+count(*) filter(where won)*75 points from public.ronda_match_results where human_count>=2 and finished_at>=wk-interval '7 days' and finished_at<wk group by user_id), ranks as (select user_id,rank() over(order by points desc) pos from scores) select pos into previous_rank from ranks where user_id=p_user;
 weekly_prize:=case previous_rank when 1 then 150 when 2 then 100 when 3 then 60 else 0 end;
 select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'current',m.current_value,'target',m.target,'reward',m.reward,'period',m.period,'claimed',exists(select 1 from public.ronda_reward_events e where e.user_id=p_user and e.event_key=m.id))) into missions from (values
 ('daily:'||to_char(dy at time zone 'UTC','YYYY-MM-DD'),'Una ronda al día',daily,1,20,'Diaria'),
 ('weekly_games:'||to_char(wk at time zone 'UTC','YYYY-MM-DD'),'Semana de sobremesa',wg,5,80,'Semanal'),
 ('weekly_wins:'||to_char(wk at time zone 'UTC','YYYY-MM-DD'),'Dos cuentas saldadas',ww,2,60,'Semanal'),
 ('career_games:10','Cliente habitual',games,10,100,'Permanente'),
 ('league:'||to_char((wk-interval '7 days') at time zone 'UTC','YYYY-MM-DD'),'Podio de la semana anterior',case when weekly_prize>0 then 1 else 0 end,1,weekly_prize,'Liga semanal')
 ) m(id,name,current_value,target,reward,period) where m.reward>0;
 if action='claim' then
  select value into mission from jsonb_array_elements(missions) where value->>'id'=p_command->>'id';
  if mission is null or (mission->>'current')::integer<(mission->>'target')::integer then return jsonb_build_object('error','MISSION_INCOMPLETE');end if;
  insert into public.ronda_reward_events(user_id,event_key,delta) values(p_user,mission->>'id',(mission->>'reward')::integer) on conflict do nothing;
  notice:='Recompensa recogida';
 elsif action in ('buy','equip') then
  select * into item from public.ronda_cosmetics where id=p_command->>'id';
  if not found then return jsonb_build_object('error','BAD_ITEM');end if;
  owned:=exists(select 1 from public.ronda_inventory where user_id=p_user and item_id=item.id) or
    (item.unlock_type='level' and lev>=item.requirement) or (item.unlock_type='mastery' and master_lev>=item.requirement) or (item.unlock_type='wins' and wins>=item.requirement);
  if action='buy' then
   if owned then return jsonb_build_object('error','ALREADY_OWNED');end if;
   if item.unlock_type<>'shop' then return jsonb_build_object('error','ITEM_LOCKED');end if;
   if balance<item.price then return jsonb_build_object('error','NOT_ENOUGH_COINS');end if;
   insert into public.ronda_inventory(user_id,item_id) values(p_user,item.id);
   insert into public.ronda_reward_events(user_id,event_key,delta,item_id) values(p_user,'buy:'||item.id,-item.price,item.id);
   notice:=item.name||' desbloqueado';
  else
   if not owned then return jsonb_build_object('error','ITEM_LOCKED');end if;
   insert into public.ronda_loadout(user_id,kind,item_id) values(p_user,item.kind,item.id) on conflict(user_id,kind) do update set item_id=excluded.item_id;
   notice:=item.name||' equipado';
  end if;
 elsif action='pack' then
  event_id:=coalesce(p_command->>'request_id','');
  if event_id !~ '^[a-f0-9-]{36}$' then return jsonb_build_object('error','BAD_REQUEST');end if;
  select item_id into chosen from public.ronda_reward_events where user_id=p_user and event_key='pack:'||event_id;
  if chosen is null then
   if balance<120 then return jsonb_build_object('error','NOT_ENOUGH_COINS');end if;
   select c.id into chosen from public.ronda_cosmetics c where c.unlock_type='shop' and not exists(select 1 from public.ronda_inventory i where i.user_id=p_user and i.item_id=c.id) order by random() limit 1;
   if chosen is null then return jsonb_build_object('error','PACK_EMPTY');end if;
   insert into public.ronda_inventory(user_id,item_id) values(p_user,chosen);
   insert into public.ronda_reward_events(user_id,event_key,delta,item_id) values(p_user,'pack:'||event_id,-120,chosen);
  end if;
  select name||' desbloqueado' into notice from public.ronda_cosmetics where id=chosen;
 elsif action<>'overview' then return jsonb_build_object('error','UNKNOWN_COMMAND');end if;
 -- Recalculate after the transaction; claimed IDs make all rewards idempotent.
 select games::bigint*15+wins::bigint*25+(lev-1)::bigint*30+coalesce(sum(delta),0) into balance from public.ronda_reward_events where user_id=p_user;
 select jsonb_agg(m.value||jsonb_build_object('claimed',exists(select 1 from public.ronda_reward_events e where e.user_id=p_user and e.event_key=m.value->>'id'))) into missions from jsonb_array_elements(missions) m(value);
 with scores as (select r.user_id,count(*) games,count(*) filter(where won) wins,count(*)*25+count(*) filter(where won)*75 points from public.ronda_match_results r where r.human_count>=2 and r.finished_at>=wk group by r.user_id),
 ranked as (select s.*,rank() over(order by points desc) pos from scores s join public.ronda_profiles p on p.user_id=s.user_id)
 select coalesce((select jsonb_agg(jsonb_build_object('name',q.display_name,'handle',q.handle,'avatar',q.avatar,'rank',q.pos,'points',q.points,'games',q.games,'wins',q.wins,'self',q.user_id=p_user) order by q.pos,q.handle) from (select r.*,p.display_name,p.handle,p.avatar from ranked r join public.ronda_profiles p on p.user_id=r.user_id order by r.pos,p.handle limit 20) q),'[]'::jsonb),(select pos from ranked where user_id=p_user) into weekly,my_week_rank;
 with scores as (select r.user_id,count(*) games,count(*) filter(where won) wins,count(*)*25+count(*) filter(where won)*75 points from public.ronda_match_results r where r.human_count>=2 group by r.user_id),
 ranked as (select s.*,rank() over(order by points desc) pos from scores s join public.ronda_profiles p on p.user_id=s.user_id)
 select coalesce((select jsonb_agg(jsonb_build_object('name',q.display_name,'handle',q.handle,'avatar',q.avatar,'rank',q.pos,'points',q.points,'games',q.games,'wins',q.wins,'self',q.user_id=p_user) order by q.pos,q.handle) from (select r.*,p.display_name,p.handle,p.avatar from ranked r join public.ronda_profiles p on p.user_id=r.user_id order by r.pos,p.handle limit 20) q),'[]'::jsonb),(select pos from ranked where user_id=p_user) into global_board,my_global_rank;
 select count(*) into pack_count from public.ronda_cosmetics c where c.unlock_type='shop' and not exists(select 1 from public.ronda_inventory i where i.user_id=p_user and i.item_id=c.id);
 select jsonb_build_object('balance',balance,'level',lev,'xp',xp,'mastery',jsonb_build_object('restaurant','izakaya','level',master_lev,'xp',master_xp),'missions',missions,'weekly',weekly,'global',global_board,'weekly_rank',my_week_rank,'global_rank',my_global_rank,'weekly_points',wg*25+ww*75,'week_ends',wk+interval '7 days','pack_count',pack_count,'pack_price',120,'notice',notice,'reward_item',chosen,
 'cosmetics',(select jsonb_agg(to_jsonb(c)||jsonb_build_object('owned',exists(select 1 from public.ronda_inventory i where i.user_id=p_user and i.item_id=c.id) or (c.unlock_type='level' and lev>=c.requirement) or (c.unlock_type='mastery' and master_lev>=c.requirement) or (c.unlock_type='wins' and wins>=c.requirement),'equipped',coalesce((select l.item_id=c.id from public.ronda_loadout l where l.user_id=p_user and l.kind=c.kind),c.id in ('frame_plain','back_classic','title_guest'))) order by c.rarity,c.kind,c.id) from public.ronda_cosmetics c),
 'loadout',coalesce((select jsonb_object_agg(kind,item_id) from public.ronda_loadout where user_id=p_user),'{}'::jsonb)) into result;
 return result;
end $$;
revoke execute on function public.ronda_progress(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.ronda_progress(uuid,jsonb) to service_role;

alter function public.ronda_social(uuid,jsonb) rename to ronda_social_v7;
create function public.ronda_social(p_user uuid,p_command jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_command->>'type'='progression' then return public.ronda_progress(p_user,p_command); end if;
 return public.ronda_social_v7(p_user,p_command);
end $$;
revoke execute on function public.ronda_social(uuid,jsonb),public.ronda_social_v7(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.ronda_social(uuid,jsonb),public.ronda_social_v7(uuid,jsonb) to service_role;
notify pgrst,'reload schema';
