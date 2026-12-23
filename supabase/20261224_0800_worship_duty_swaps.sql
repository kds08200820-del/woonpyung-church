-- ============================================================
--  나의 봉사: 연간 봉사 일정 · 봉사 교체 요청 (2026-12-24 담임목사 지시)
--
--  · 대시보드 「나의 봉사」가 쓰는 함수: my_worship_duties() · worship_choices(역할, 날짜) · worship_exchange(동작, 내용)
--  · 명단은 church_settings 의 committees(설정 → 연간 봉사위원) 하나뿐이다. 수락되면 그 명단을 고쳐 주보 · 예배 매니저가 그대로 따른다.
--  · 헌금 · 안내 = 한 달 전체 교체, 마감은 전달 셋째 주일(2월 봉사 → 1월 셋째 주일)까지
--    대표기도 = 그 주일만, 14일 전까지 / 주차 · 사찰 = 그 주일만(months[].parkingDates), 다음 두 주 안의 봉사를 하루 전까지
--  · 사유와 요청은 보낸 분 · 받은 분만 본다(worship_private 는 API 로 열리지 않는다).
--  · 처음 판은 12/24 아침 Codex 가 편집기에서 먼저 실행했다. 이 파일은 그 내용을 저장소에 남기고 아래를 고친 것이다.
--      1) 자동 기도문이 미리 저장된 주일도 대표기도를 바꿀 수 있다 — 기도문은 그 주일에 남고 기도자만 바뀐다(20261220_0550 과 같은 원칙)
--      2) 목사님이 그 주일 기도자를 따로 바꾼 주일은 바뀐 분의 일정으로 보이고, 교체 대상에서는 빠진다
--  · 비파괴: 새 스키마 · 새 표 · 함수만. 여러 번 실행해도 된다.
--
--  되돌리기:
--    revoke execute on function public.worship_exchange(text,jsonb), public.worship_choices(text,date), public.my_worship_duties() from authenticated;
--    (화면은 조용히 칸을 숨긴다. 표 · 함수는 남겨 둔다. 이미 수락된 교체는 설정 → 연간 봉사위원에서 고친다)
-- ============================================================
create schema if not exists worship_private;
revoke all on schema worship_private from public,anon,authenticated;
create table if not exists worship_private.swaps(
 id uuid primary key default gen_random_uuid(), sender uuid not null, recipient uuid not null,
 kind text not null, a date not null,b date not null, who text not null, other_name text not null,
 reason text not null check(length(reason) between 1 and 300), deadline date not null,
 state text not null default 'pending', created timestamptz default now(), changed timestamptz default now(),
 check(sender<>recipient and a<b)
);
alter table worship_private.swaps enable row level security;
create or replace function worship_private.cutoff(k text,d date) returns date language sql immutable set search_path='' as $$
 with t as (select (date_trunc('month',d::timestamp)-interval '1 month')::date f)
 select case when k in ('offering','guide') then f+14+(7-extract(dow from f)::int)%7
 when k='prayer' then d-14 else d-1 end from t
$$;
create or replace function worship_private.slots(data jsonb)
returns table(kind text,dt date,label text,person text,uid uuid,deadline date,slot int)
language sql stable set search_path='' as $$
with months as (
 select m, ((m->>'month')||'-01')::date firstday
 from jsonb_array_elements(data->'months') m where m->>'month' ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
), days as (
 select m, firstday+i d,i/7+1 wk from months cross join generate_series(0,30) i
 where extract(dow from firstday+i)=0 and extract(month from firstday+i)=extract(month from firstday)
), raw as (
 select k,firstday as dt,n as label,ord::int slot from months cross join (values ('offering'),('guide')) t(k)
 cross join lateral regexp_split_to_table(btrim(m->>k),'[[:space:],·]+') with ordinality q(n,ord)
 union all
 select 'parking',d,n,ord::int from days cross join lateral regexp_split_to_table(btrim(coalesce(m->'parkingDates'->>to_char(d,'YYYY-MM-DD'),m->>'parking')),'[[:space:],·]+') with ordinality q(n,ord)
 union all
 select 'prayer',d,btrim(p->>'person'),ord::int from days cross join lateral jsonb_array_elements(case when jsonb_typeof(m->'prayer')='array' then m->'prayer' else '[]' end) with ordinality q(p,ord)
 where substring(p->>'week' from '([1-5])[[:space:]]*주')::int=wk
), people as (
 select btrim(g.name) n, (array_agg(l.user_id))[1] u
 from public.gyojeok g left join public.member_links l on g.member_key=l.member_key and l.member_status='정회원'
 where nullif(btrim(g.member_key),'') is not null and not exists(select 1 from public.gyojeok x where x.id<>g.id and (x.member_key=g.member_key or btrim(x.name)=btrim(g.name)))
 group by btrim(g.name) having count(*)=1
)
select k,r.dt,r.label,e.who,
 case when nullif(btrim(w.person_key),'') is not null
  then (select l.user_id from public.member_links l where l.member_key=btrim(w.person_key) and l.member_status='정회원' limit 1)
  else u end,
 worship_private.cutoff(k,r.dt),r.slot
from raw r
left join public.worship_prayers w on r.k='prayer' and w.sdate=r.dt and w.service='주일 낮 예배'
cross join lateral (select public.rep_person_name(coalesce(nullif(btrim(w.person),''),r.label)) who) e
left join people on n=e.who where r.label<>''
$$;
create or replace function worship_private.available(data jsonb,actor uuid,today date)
returns table(kind text,a date,b date,target uuid,other_name text,pos int,who text,deadline date)
language sql stable set search_path='' as $$
with s as materialized (select * from worship_private.slots(data)),
pairs as (
 select x.kind,x.dt a,y.dt b,y.uid target,y.person other_name,y.slot pos,x.person who,x.deadline
 from s x join s y on y.kind=x.kind and y.dt>x.dt and y.uid<>actor
 where x.uid=actor and x.deadline>=today and (x.kind<>'parking' or x.dt<=today+14)
 and not exists(select 1 from s z where
 ((z.person=x.person and date_trunc('month',z.dt::timestamp)=date_trunc('month',y.dt::timestamp) and (x.kind in ('guide','offering') or z.kind in ('guide','offering') or z.dt=y.dt))
 or (z.person=y.person and date_trunc('month',z.dt::timestamp)=date_trunc('month',x.dt::timestamp) and (x.kind in ('guide','offering') or z.kind in ('guide','offering') or z.dt=x.dt))))
 and (x.kind<>'prayer' or (public.rep_person_name(x.label)=x.person and public.rep_person_name(y.label)=y.person))
)
select * from pairs
$$;
create or replace function worship_private.replace_slot(data jsonb,k text,d date,old_label text,new_label text)
returns jsonb language plpgsql set search_path='' as $$
declare m jsonb; i int; j int; value text; path text[]; tokens text[];
begin
 select obj,ord-1 into strict m,i from jsonb_array_elements(data->'months') with ordinality q(obj,ord) where obj->>'month'=to_char(d,'YYYY-MM');
 if k='prayer' then
  select ord-1 into strict j from jsonb_array_elements(m->'prayer') with ordinality q(obj,ord)
   where btrim(obj->>'person')=old_label and substring(obj->>'week' from '([1-5])[[:space:]]*주')::int=(extract(day from d)::int-1)/7+1;
  m=jsonb_set(m,array['prayer',j::text,'person'],to_jsonb(new_label));
 else
  path=array[k];
  if k='parking' then
   path=array['parkingDates',to_char(d,'YYYY-MM-DD')];
   m=jsonb_set(m,'{parkingDates}',coalesce(m->'parkingDates','{}'::jsonb));
  end if;
  value=coalesce(m#>>path,m->>k);
  tokens=regexp_split_to_array(btrim(value),'[[:space:],·]+');
  if cardinality(array_positions(tokens,old_label))<>1 then raise exception '명단을 다시 확인하세요';end if;
  m=jsonb_set(m,path,to_jsonb(array_to_string(array_replace(tokens,old_label,new_label),' ')));
 end if;
 return jsonb_set(data,array['months',i::text],m);
end $$;
create or replace function public.my_worship_duties() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Seoul')::date; doc jsonb; result jsonb;
begin
 if u is null or not exists(select 1 from public.member_links l join public.gyojeok g on g.member_key=l.member_key where l.user_id=u and l.member_status='정회원' and nullif(btrim(g.member_key),'') is not null) then return jsonb_build_object('linked',false); end if;
 select data into doc from public.church_settings where key='committees';
 with s as materialized(select * from worship_private.slots(doc) where uid=u),
 dates as (
 select kind,dt,dt+i as day from s cross join generate_series(0,30) i
 where case when kind in ('offering','guide') then extract(dow from dt+i)=0 and extract(month from dt+i)=extract(month from dt) else i=0 end
 ), req as (
 select id,kind,a,b,who,other_name,reason,deadline,created,sender=u as sent,case when state='pending' and deadline<t then 'expired' else state end as state
 from worship_private.swaps where sender=u or recipient=u
 )
 select jsonb_build_object('linked',true,'today',t,
 'items',coalesce((select jsonb_agg(jsonb_build_object('date',day,'kind',kind) order by day) from dates where day between t and t+7),'[]'),
 'annual',coalesce((select jsonb_agg(jsonb_build_object('date',dt,'kind',kind,'deadline',deadline) order by dt,kind) from s),'[]'),
 'requests',coalesce((select jsonb_agg(to_jsonb(r) order by created desc) from req r),'[]'))
 into result;
 return result;
end $$;
create or replace function public.worship_choices(p_kind text,p_date date) returns jsonb
language sql stable security definer set search_path='' as $$
 with options as (select v.* from public.church_settings cs cross join lateral worship_private.available(cs.data,auth.uid(),(now() at time zone 'Asia/Seoul')::date) v
 where cs.key='committees' and v.kind=p_kind and v.a=p_date order by v.b,v.pos limit 12)
 select coalesce(jsonb_agg(jsonb_build_object('date',b,'name',other_name,'slot',pos) order by b,pos),'[]') from options
$$;
create or replace function public.worship_exchange(p_action text,p_input jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Seoul')::date;
 r worship_private.swaps%rowtype; doc jsonb; v record; first_label text; second_label text;
begin
 if u is null or not exists(select 1 from public.member_links where user_id=u and member_status='정회원' and member_key is not null) then raise exception '정회원 연결을 확인하세요';end if;
 select data into strict doc from public.church_settings where key='committees' for update;
 if p_action='send' then
  if coalesce(length(btrim(p_input->>'reason')),0) not between 1 and 300 then raise exception '사유를 1~300자로 입력하세요';end if;
  select * into v from worship_private.available(doc,u,t) where kind=p_input->>'kind' and a=(p_input->>'date')::date and b=(p_input->>'targetDate')::date and pos=(p_input->>'slot')::int and other_name=p_input->>'name';
  if not found then raise exception '마감되었거나 명단이 변경되었습니다';end if;
  if exists(select 1 from worship_private.swaps where state='pending' and deadline>=t and kind=v.kind and ((sender=u and a=v.a) or (recipient=u and b=v.a) or (sender=v.target and a=v.b) or (recipient=v.target and b=v.b))) then raise exception '이미 진행 중인 요청이 있습니다';end if;
  insert into worship_private.swaps(sender,recipient,kind,a,b,who,other_name,deadline,reason)
  values(u,v.target,v.kind,v.a,v.b,v.who,v.other_name,v.deadline,btrim(p_input->>'reason'));
  return 'sent';
 end if;
 select * into r from worship_private.swaps where id=(p_input->>'id')::uuid and state='pending' and deadline>=t and
 ((sender=u and p_action='cancel') or (recipient=u and p_action in ('accept','decline'))) for update;
 if not found then raise exception '이 요청을 처리할 수 없습니다';end if;
 if p_action='accept' then
  if not exists(select 1 from worship_private.available(doc,r.sender,t) where kind=r.kind and a=r.a and b=r.b and target=u and who=r.who and other_name=r.other_name)
  then update worship_private.swaps set state='invalid',changed=now() where id=r.id;return 'invalid';end if;
  select label into strict first_label from worship_private.slots(doc) where kind=r.kind and dt=r.a and uid=r.sender;
  select label into strict second_label from worship_private.slots(doc) where kind=r.kind and dt=r.b and uid=r.recipient;
  doc=worship_private.replace_slot(doc,r.kind,r.a,first_label,second_label);
  doc=worship_private.replace_slot(doc,r.kind,r.b,second_label,first_label);
  update public.church_settings set data=doc,updated_at=clock_timestamp() where key='committees';
  if r.kind='prayer' then
   update public.worship_prayers w set
    gen_person=coalesce(nullif(btrim(w.gen_person),''),case when btrim(coalesce(w.body,''))<>'' then w.person end),
    person=case when w.sdate=r.a then second_label else first_label end,person_key=null,updated_at=clock_timestamp()
   where w.service='주일 낮 예배' and w.sdate in(r.a,r.b);
  end if;
 end if;
 update worship_private.swaps set state=p_action,changed=now() where id=r.id;
 return p_action;
end $$;
revoke all on function public.my_worship_duties(),public.worship_choices(text,date),public.worship_exchange(text,jsonb) from public,anon;
grant execute on function public.my_worship_duties(),public.worship_choices(text,date),public.worship_exchange(text,jsonb) to authenticated;
insert into public.schema_log(file) values ('20261224_0800_worship_duty_swaps.sql') on conflict (file) do update set applied_at = now();
notify pgrst,'reload schema';

-- ── 확인(이름 · 건수만) ──
-- select (select count(*) from pg_proc where pronamespace='worship_private'::regnamespace) as private_fns,                       -- 4
--        (select count(*) from pg_proc where proname in ('my_worship_duties','worship_choices','worship_exchange')) as fns,       -- 3
--        has_function_privilege('anon','public.worship_exchange(text,jsonb)','execute') as anon_can;                             -- false
