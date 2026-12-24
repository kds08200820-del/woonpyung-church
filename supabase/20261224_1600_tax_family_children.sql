-- ============================================================
--  기부금영수증 가족 합산에 자녀 넣기 (2026-12-24 담임목사: "가족 합산에 자녀들도 들어가야 합니다")
--
--  · tax_family(매칭키)  — 그 사람의 배우자와, 그 부부가 세대주인 세대의 자녀. 안에서만 쓴다(직접 부르지 못함).
--      부모 세대와 따로 세대를 이룬(분가한) 자녀 · 손주는 들어가지 않는다.
--  · my_tax_family()     — 로그인한 본인의 것(신청 화면에서 합칠 사람을 고를 때).
--  · tax_requests.family_keys — 신청하면서 고른 가족의 매칭키. 비어 있으면(옛 신청) 가족 모두로 본다.
--  · finance_tax_requests() 에 family — 합칠 사람들. 신청서에 적힌 키라도 그 집 식구가 아니면 버린다. 나머지는 1500 과 같다.
--  · spouse_name 에는 이제 합칠 가족 이름들을 적는다(목록에 보이는 글).
--  · 비파괴 · 여러 번 실행해도 된다. 먼저 있어야 하는 파일: 20261224_1300 · 1500 · offerings.sql(my_member_keys)
--
--  되돌리기: 20261224_1500 파일을 다시 실행하고, alter table public.tax_requests rename column family_keys to family_keys_archived;
-- ============================================================
alter table public.tax_requests add column if not exists family_keys text[] check (cardinality(family_keys) <= 15);

create or replace function public.tax_family(p_key text)
returns table (key text, name text, rel text) language sql stable security definer set search_path = '' as $$
  with me as (select g.name, g.spouse, nullif(g.spouse_key, '') as skey, coalesce(nullif(g.head, ''), g.name) as h
                from public.gyojeok g where g.member_key = p_key and coalesce(p_key, '') <> '' order by g.id limit 1)
  select me.skey, coalesce(nullif(me.spouse, ''), split_part(me.skey, '|', 1)), '배우자' from me where me.skey is not null
  union all
  (select c.member_key, c.name, '자녀' from me join public.gyojeok c on c.head = me.h
    where me.h in (me.name, coalesce(me.spouse, '')) and coalesce(c.member_key, '') <> '' and c.member_key <> p_key and c.member_key is distinct from me.skey
      and c.relation = any (array['장남','차남','삼남','사남','아들','장녀','차녀','삼녀','사녀','딸','자녀'])
    order by c.birth nulls last, c.id)
$$;
revoke all on function public.tax_family(text) from public, anon, authenticated;

create or replace function public.my_tax_family()
returns table (key text, name text, rel text) language sql stable security definer set search_path = '' as $$
  select f.key, f.name, f.rel from public.member_links l cross join lateral public.tax_family(l.member_key) f
   where l.user_id = auth.uid() and l.member_key in (select public.my_member_keys())
$$;
revoke all on function public.my_tax_family() from public, anon;
grant execute on function public.my_tax_family() to authenticated;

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
              from public.tax_family(k.rkey) f where k.family_keys is null or f.key = any (k.family_keys) or f.key = k.lkey), '[]') else '[]' end) order by k.created_at desc)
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

insert into public.schema_log(file) values ('20261224_1600_tax_family_children.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
