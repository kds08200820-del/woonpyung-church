-- ============================================================
--  가족의 범위: 영수증 합산은 신청하는 분이 고른 대로, 자녀 헌금은 부모만 (2026-12-26 담임목사)
--   "가족의 범위를 세대주와 세대원으로만" · "성인의 헌금 계정을 부모가 보는 것은 문제가 있습니다"
--   "영수증을 신청 할 때 선택을 하면 그대로 반영" (부모 → 자녀, 자녀 → 부모, 남편 ↔ 아내)
--
--  · tax_family(매칭키)        — 배우자 · 자녀 · 부모. 같은 세대 안에서만(분가하면 나오지 않는다).
--      세대는 세대주 이름으로 묶이므로, 같은 이름의 세대주가 둘 이상이면 배우자만 돌려준다(남의 가족이 섞이지 않게).
--  · finance_tax_requests()    — 고른 사람만 합친다. 고른 기록이 없는 옛 신청은 전처럼 배우자 · 자녀. 나머지는 1600 과 같다.
--  · ss_child_offerings(키)    — 그 세대의 세대주와 배우자만, 만 19세가 안 된 자녀의 것만. (전에는 같은 세대면 누구나)
--  · 비파괴(함수만 바꿈) · 여러 번 실행해도 된다. 먼저 있어야 하는 파일: 20261224_1600 · 20260918_0100
--
--  되돌리기: 20261224_1600_tax_family_children.sql 을 다시 실행하고, sunday_school_guardian.sql 의 4) 블록을 다시 실행
-- ============================================================
create or replace function public.tax_family(p_key text)
returns table (key text, name text, rel text) language sql stable security definer set search_path = '' as $$
  with me as (select g.id, g.name, g.spouse, nullif(g.spouse_key, '') as skey, coalesce(nullif(g.head, ''), g.name) as h, coalesce(g.relation, '') as r
                from public.gyojeok g where g.member_key = p_key and coalesce(p_key, '') <> '' order by g.id limit 1),
  kid as (select array['장남','차남','삼남','사남','아들','장녀','차녀','삼녀','사녀','딸','자녀'] as a),
  mine as (select me.*, case when me.h in (me.name, coalesce(me.spouse, '')) then 'top' when me.r = any (kid.a) then 'child' when me.r in ('부','모') then 'parent' end as pos from me, kid),
  house as (select c.id, c.member_key, c.name, c.birth, coalesce(c.relation, '') as r, c.name = mine.h as is_head
              from mine join public.gyojeok c on coalesce(nullif(c.head, ''), c.name) = mine.h
             where coalesce(c.member_key, '') <> '' and c.member_key <> p_key and c.member_key is distinct from mine.skey
               and (select count(*) from public.gyojeok d where d.name = mine.h and coalesce(nullif(d.head, ''), d.name) = mine.h) = 1),
  pick as (select house.*, case when mine.pos = 'top' and house.r = any (kid.a) then '자녀'
                                when mine.pos = 'top' and house.r in ('부','모') then '부모'
                                when mine.pos = 'child' and (house.is_head or house.r = '배우자') then '부모'
                                when mine.pos = 'parent' and house.is_head then '자녀' end as rel from mine, house, kid)
  select me.skey, coalesce(nullif(me.spouse, ''), split_part(me.skey, '|', 1)), '배우자' from me where me.skey is not null
  union all
  (select pick.member_key, pick.name, pick.rel from pick where pick.rel is not null order by pick.rel = '부모', pick.birth nulls last, pick.id)
$$;
revoke all on function public.tax_family(text) from public, anon, authenticated;

create or replace function public.finance_tax_requests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_finance() then raise exception '재정 권한이 필요합니다'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', k.id, 'at', k.created_at, 'name', k.name, 'phone', k.phone, 'birth', k.birth, 'rrn', k.rrn_front, 'addr', k.address, 'email', coalesce(k.email, ''),
        'fy', coalesce(k.fy, extract(year from k.ts)::int - case when extract(month from k.ts) <= 6 then 1 else 0 end),
        'scope', k.scope, 'spouseName', k.spouse_name, 'linked', k.lkey is not null, 'key', k.rkey,
        'same', k.lkey is not null and (k.name = k.lname or k.name = coalesce(k.sname, '')),
        'family', case when k.scope = 'family' then coalesce((
            select jsonb_agg(jsonb_build_object('key', f.key, 'name', f.name, 'rel', f.rel))
              from public.tax_family(k.rkey) f where (k.family_keys is null and f.rel in ('배우자','자녀')) or f.key = any (k.family_keys) or f.key = k.lkey), '[]') else '[]' end) order by k.created_at desc)
      from (select q.*, case when q.lkey is null then (select max(g.member_key) from public.gyojeok g where g.member_key = q.name || '|' || regexp_replace(q.birth, '\D', '', 'g'))
                             when q.name <> q.lname and q.name = q.sname then q.skey else q.lkey end as rkey
              from (select t.*, u.email, t.created_at at time zone 'Asia/Seoul' as ts, nullif(l.member_key, '') as lkey, coalesce(g.name, l.member_name, '') as lname, g.spouse as sname, nullif(g.spouse_key, '') as skey
                      from public.tax_requests t
                      left join auth.users u on u.id = t.user_id
                      left join public.member_links l on l.user_id = t.user_id
                      left join lateral (select g0.name, g0.spouse, g0.spouse_key from public.gyojeok g0 where g0.member_key = nullif(l.member_key, '') limit 1) g on true) q) k), '[]');
end $$;
revoke all on function public.finance_tax_requests() from public, anon;
grant execute on function public.finance_tax_requests() to authenticated;

create or replace function public.ss_child_offerings(p_key text)
returns json language sql security definer stable set search_path = public as $$
  select coalesce(json_agg(json_build_object(
           'date', o.offer_date, 'account', o.category, 'service', o.service, 'amount', o.amount)
         order by o.offer_date desc), '[]'::json)
  from public.offerings o
  where o.member_key = p_key
    and p_key in (select c.member_key from public.ss_my_children() c)
    and exists (
      select 1 from public.gyojeok k join public.gyojeok p on coalesce(nullif(p.head, ''), p.name) = coalesce(nullif(k.head, ''), k.name)
       where k.member_key = p_key and p.member_key in (select public.my_member_keys())
         and (p.name = coalesce(nullif(k.head, ''), k.name) or p.relation = '배우자')
         and (k.birth is null or k.birth > ((now() at time zone 'Asia/Seoul')::date - interval '19 years'))
         and (select count(*) from public.gyojeok d where d.name = coalesce(nullif(k.head, ''), k.name) and coalesce(nullif(d.head, ''), d.name) = d.name) = 1)
$$;
revoke all on function public.ss_child_offerings(text) from public, anon;
grant execute on function public.ss_child_offerings(text) to authenticated;

insert into public.schema_log(file) values ('20261226_2000_family_scope.sql') on conflict (file) do update set applied_at = now();
