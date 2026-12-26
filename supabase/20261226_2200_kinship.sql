-- ============================================================
--  가계도: 사람 · 부모와 자녀 · 부부 (2026-12-26 담임목사 "가계도는 별개 입니다")
--
--  · 가계도는 가족(같은 세대, 헌금 볼 권한)과 따로다. 여기에 이어져도 다른 자료의 권한은 생기지 않는다.
--  · 교인에게 가는 것은 my_kin_tree() 하나: 뜻 없는 번호 · 이름 · 성별 · 선 · 태어난 차례(숫자)뿐.
--    생년월일 · 연락처 · 직분 · 헌금 · 매칭키 · 교적 번호는 보내지 않는다.
--
--  [표]  kin_people   사람. 교적 한 분과 이어지거나(gyojeok_id = gyojeok.id), 교인이 아닌 분은 이름만
--        kin_parents  부모 → 자녀 (birth 친 · adopted 양 · step 새)
--        kin_couples  부부 (married 혼인 · divorced 이혼 · widowed 사별, 혼인 연도)
--        kin_skips    「확인할 것」에서 넘긴 것
--   · 교적의 이름은 베껴 두지 않고 읽을 때 가져온다. 매칭키도 두지 않아, 매칭키가 바뀌어도(rekey) 그대로 이어진다.
--   · 교적 삭제는 같은 번호로 보관함에 옮기는 것이라 외래키를 걸지 않았다. 지운 분은 이름 없이 선만 남고(끝에 있으면 빠진다), 되살리면 다시 나온다.
--   · 끊기는 줄을 지우지 않고 cut_at 을 적는다. 끊은 짝은 「교적에서 채우기」가 다시 잇지 않는다.
--
--  [교인]    my_kin_tree()                      정회원만. 얼마나 먼 분까지인지는 kin_reach() 의 숫자 하나
--  [사무실]  kin_person · kin_others · kin_save_person · kin_link · kin_cut · kin_fill_preview · kin_fill · kin_skip   (is_finance() = 교적을 고칠 수 있는 분)
--  [바뀜]    my_family()                        자기 세대만. 돌려주는 칸의 꼴은 그대로. 이름이 같은 세대주가 둘이면 본인과 배우자만
--
--  · 이 파일은 자료를 넣지 않는다. 비파괴 · 여러 번 실행해도 된다.
--  · 먼저 있어야 하는 파일: gyojeok.sql · gyojeok_origin_head.sql · 20260817_2330 · 20261201_0900 · finance_migration.sql
--
--  되돌리기
--    1) supabase/my_family.sql 을 다시 실행 (my_family 가 예전 것으로)
--    2) 화면을 옛 것으로:  alter function public.my_kin_tree() rename to my_kin_tree_archived;   (대시보드는 함수가 없으면 옛 화면을 그린다)
--    3) 표까지 치우려면 DROP 대신:  alter table public.kin_people rename to kin_people_archived;  (kin_parents · kin_couples · kin_skips 도 같게)
--    · 「교적에서 채우기」만 되돌리려면:  update public.kin_parents set cut_at = now() where source = 'gyojeok' and cut_at is null;  (kin_couples 도 같게)
-- ============================================================

begin;

-- ── 1) 표 ─────────────────────────────────────────────────────
create table if not exists public.kin_people (
  id          bigint generated always as identity primary key,
  gyojeok_id  bigint unique,                                   -- gyojeok.id. 교인이 아니면 빈칸
  name        text,                                            -- 교인이 아닌 분만
  sex         text check (sex in ('M','F')),                   -- 교적에 성별이 있으면 교적이 먼저
  birth_order smallint check (birth_order between 1 and 30),   -- 형제 순서(쌍둥이, 생일을 모를 때)
  deceased    boolean not null default false,
  hide_name   boolean not null default false,                  -- 이름 가림
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid(),
  constraint kin_people_who check (gyojeok_id is not null or btrim(coalesce(name, '')) <> '')
);
create table if not exists public.kin_parents (
  id         bigint generated always as identity primary key,
  parent_id  bigint not null references public.kin_people(id),
  child_id   bigint not null references public.kin_people(id),
  kind       text not null default 'birth' check (kind in ('birth','adopted','step')),
  source     text not null default 'office' check (source in ('office','gyojeok')),
  cut_at     timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  unique (parent_id, child_id),
  check (parent_id <> child_id)
);
create index if not exists kin_parents_child_idx on public.kin_parents(child_id);
create table if not exists public.kin_couples (
  id           bigint generated always as identity primary key,
  a_id         bigint not null references public.kin_people(id),
  b_id         bigint not null references public.kin_people(id),
  status       text not null default 'married' check (status in ('married','divorced','widowed')),
  married_year smallint check (married_year between 1850 and 2200),
  source       text not null default 'office' check (source in ('office','gyojeok')),
  cut_at       timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  updated_by   uuid default auth.uid(),
  unique (a_id, b_id),
  check (a_id < b_id)
);
create index if not exists kin_couples_b_idx on public.kin_couples(b_id);
create table if not exists public.kin_skips (
  key text primary key, at timestamptz not null default now(), by_uid uuid default auth.uid()
);

-- 직접 읽고 쓰는 것은 교적과 같은 기준(is_finance)
alter table public.kin_people enable row level security;
alter table public.kin_parents enable row level security;
alter table public.kin_couples enable row level security;
alter table public.kin_skips enable row level security;
do $$
declare t text;
begin
  foreach t in array array['kin_people','kin_parents','kin_couples','kin_skips'] loop
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on table public.%I to authenticated', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_office') then
      execute format('create policy %I on public.%I for all to authenticated using (public.is_finance()) with check (public.is_finance())', t || '_office', t);
    end if;
  end loop;
end $$;

-- ── 2) 앞뒤가 맞지 않는 연결은 어디서 넣든 거절 ───────────────────
create or replace function public.kin_guard_tg()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now(); new.updated_by := auth.uid();
  if new.cut_at is not null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('kin_links'));
  if tg_table_name = 'kin_parents' then
    -- 자녀의 자손 가운데 부모가 있으면 자기가 자기의 조상이 된다
    if exists (with recursive d(id) as (select new.child_id union select p.child_id from public.kin_parents p join d on p.parent_id = d.id where p.cut_at is null and p.id is distinct from new.id)
               select 1 from d where d.id = new.parent_id) then
      raise exception '자기가 자기의 조상이 됩니다.' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.kin_couples c where c.cut_at is null and c.a_id = least(new.parent_id, new.child_id) and c.b_id = greatest(new.parent_id, new.child_id)) then
      raise exception '부부로 이어진 두 분입니다.' using errcode = 'P0001';
    end if;
    if new.kind <> 'step' and (select count(*) from public.kin_parents p where p.child_id = new.child_id and p.kind = new.kind and p.cut_at is null and p.id is distinct from new.id and p.parent_id <> new.parent_id) >= 2 then
      raise exception '%', case new.kind when 'birth' then '친부모가 이미 두 분 있습니다.' else '양부모가 이미 두 분 있습니다.' end using errcode = 'P0001';
    end if;
  else
    if exists (with recursive d(r, id) as (select 1, new.a_id union select 2, new.b_id union select d.r, p.child_id from public.kin_parents p join d on p.parent_id = d.id where p.cut_at is null)
               select 1 from d where (d.r = 1 and d.id = new.b_id) or (d.r = 2 and d.id = new.a_id)) then
      raise exception '부모와 자녀로 이어진 두 분입니다.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.kin_guard_tg() from public, anon, authenticated;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'kin_parents_guard') then
    create trigger kin_parents_guard before insert or update on public.kin_parents for each row execute function public.kin_guard_tg(); end if;
  if not exists (select 1 from pg_trigger where tgname = 'kin_couples_guard') then
    create trigger kin_couples_guard before insert or update on public.kin_couples for each row execute function public.kin_guard_tg(); end if;
end $$;

-- ── 3) 속 함수(화면에서는 못 부른다) ─────────────────────────────
-- 몇 촌까지 보내는지: 내 쪽과 배우자 쪽의 혈족 4촌과 그 배우자. 이 숫자 하나만 바꾸면 된다
create or replace function public.kin_reach() returns int language sql immutable set search_path = '' as $$ select 4 $$;

-- 사람: 이름 · 성별 · 생일은 교적에서 그때그때. gone = 교적에서 지운 분(이름은 쓰지 않는다)
create or replace function public.kin_persons()
returns table (id bigint, gid bigint, name text, sex text, born text, ord int, dead boolean, hide boolean, gone boolean, wed boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.gyojeok_id,
         case when p.gyojeok_id is null then p.name else g.name end,
         coalesce(case when btrim(coalesce(g.sex, d.sex)) ~ '^(남|M)' then 'M' when btrim(coalesce(g.sex, d.sex)) ~ '^(여|F)' then 'F' end, p.sex),
         coalesce(substring(coalesce(g.member_key, d.member_key) from '\|((?:18|19|20)[0-9]{6})$'), to_char(coalesce(g.birth, d.birth), 'YYYYMMDD')),
         p.birth_order::int, p.deceased or coalesce(g.member_type = '소천', false), p.hide_name,
         p.gyojeok_id is not null and g.id is null,
         coalesce(g.marriage in ('기혼','사별','이혼','재혼'), false)
           or exists (select 1 from public.kin_couples c where c.cut_at is null and (c.a_id = p.id or c.b_id = p.id))
    from public.kin_people p
    left join public.gyojeok g on g.id = p.gyojeok_id
    left join public.gyojeok_deleted d on d.id = p.gyojeok_id and g.id is null
$$;

-- 지금 이어져 있는 부부: 이혼은 빼고, 사별은 남은 분이 다시 혼인하기 전까지(민법 제775조). js/kinship.js 의 셈과 같다
create or replace function public.kin_live_couples()
returns table (a bigint, b bigint) language sql stable security definer set search_path = '' as $$
  with c as (select k.id, k.a_id, k.b_id, k.married_year as yr, case when k.status = 'married' and (pa.dead or pb.dead) then 'widowed' else k.status end as st
               from public.kin_couples k join public.kin_persons() pa on pa.id = k.a_id join public.kin_persons() pb on pb.id = k.b_id where k.cut_at is null)
  select c.a_id, c.b_id from c
   where c.st = 'married' or (c.st = 'widowed' and not exists (
     select 1 from c f where f.id <> c.id and (f.a_id in (c.a_id, c.b_id) or f.b_id in (c.a_id, c.b_id))
        and case when f.st = 'married' then true when f.yr is not null and c.yr is not null then f.yr > c.yr else f.st = 'widowed' and f.id > c.id end))
$$;

-- 한 분이 보는 가계도 한 묶음
create or replace function public.kin_view(p_me bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare ids bigint[]; keep bigint[]; reach int := public.kin_reach();
begin
  if p_me is null then return null; end if;
  with recursive
    par as materialized (select parent_id as p, child_id as c from public.kin_parents where cut_at is null and kind <> 'step'),
    cpl as materialized (select a, b from public.kin_live_couples() union all select b, a from public.kin_live_couples()),
    -- 새 부모인데 친부모와의 혼인이 적혀 있지 않은 줄만 따로 잇는다(혼인이 있으면 부부 줄로 이어진다)
    stp as materialized (select s.parent_id as p, s.child_id as c from public.kin_parents s where s.cut_at is null and s.kind = 'step'
              and not exists (select 1 from par join public.kin_couples k on k.cut_at is null and k.a_id = least(par.p, s.parent_id) and k.b_id = greatest(par.p, s.parent_id) where par.c = s.child_id)),
    walk(root, id, u, d) as (
      select 1, p_me, 0, 0
      union select 2, b, 0, 0 from cpl where a = p_me
      union select w.root, e.id, w.u + e.du, w.d + e.dd from walk w
        cross join lateral (select par.p as id, 1 as du, 0 as dd from par where par.c = w.id and w.d = 0
                            union all select par.c, 0, 1 from par where par.p = w.id) e
       where w.u + w.d < reach),
    near as (select distinct id from walk),
    mates as (select cpl.b as id from walk w join cpl on cpl.a = w.id where w.id = p_me or w.id not in (select z.b from cpl z where z.a = p_me)),
    in_law as (select par.p as id from walk w join cpl on cpl.a = w.id join par on par.c = cpl.b where w.root = 1 and w.u = 0 and w.d = 1),      -- 사돈(자녀 배우자의 부모)
    in_law_kids as (select par.c as id from in_law join par on par.p = in_law.id),                                                       -- 자녀 배우자의 형제
    step_p as (select p as id from stp where c = p_me union select cpl.b from par join cpl on cpl.a = par.p where par.c = p_me),         -- 새 부모
    step_kids as (select par.c as id from step_p join par on par.p = step_p.id union select c from stp where p = p_me or p in (select b from cpl where a = p_me))
  select array_agg(distinct x.id) into ids
    from (select id from near union select id from mates union select id from in_law union select id from in_law_kids
          union select id from step_p union select id from step_kids) x;
  -- 교적에서 지운 분은 두 사람 이상을 이어 줄 때만 남긴다
  loop
    select array_agg(i.id) into keep from unnest(ids) as i(id) join public.kin_persons() p on p.id = i.id
     where not p.gone or i.id = p_me or ((
       select count(distinct o) from (
         select case when k.parent_id = i.id then k.child_id else k.parent_id end as o from public.kin_parents k where k.cut_at is null and i.id in (k.parent_id, k.child_id)
         union select case when k.a = i.id then k.b else k.a end from public.kin_live_couples() k where i.id in (k.a, k.b)) n where n.o = any (ids)) > 1
       and (exists (select 1 from public.kin_parents k where k.cut_at is null and k.parent_id = i.id and k.child_id = any (ids)) or exists (select 1 from public.kin_live_couples() k where (k.a = i.id and k.b = any (ids)) or (k.b = i.id and k.a = any (ids)))));
    exit when cardinality(keep) = cardinality(ids);
    ids := keep;
  end loop;
  return (
    with who as materialized (select p.*, row_number() over (order by md5(p.id::text || '/' || p_me::text)) as n,
                    case when p.born is not null then dense_rank() over (order by p.born nulls last) end as r
               from public.kin_persons() p where p.id = any (ids)),
      cpl as materialized (select k.a, k.b from public.kin_live_couples() k where k.a = any (ids) and k.b = any (ids)),
      par as materialized (select k.parent_id as p, k.child_id as c, k.kind, count(*) filter (where k.kind <> 'step') over (partition by k.child_id) as many
                from public.kin_parents k where k.cut_at is null and k.parent_id = any (ids) and k.child_id = any (ids)),
      lines as (select par.p, par.c, case when par.kind = 'step' then 's' when par.kind = 'adopted' and par.many > 2 then 'a' end as k from par
                 where par.kind <> 'step' or not exists (
                   select 1 from public.kin_parents q join public.kin_couples k on k.cut_at is null and k.a_id = least(q.parent_id, par.p) and k.b_id = greatest(q.parent_id, par.p)
                    where q.cut_at is null and q.kind <> 'step' and q.child_id = par.c))
    select jsonb_build_object(
      'me', (select n from who where id = p_me),
      'people', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('n', w.n, 'name', case when w.gone or (w.hide and w.id <> p_me) then '' else coalesce(w.name, '') end,
                   'sex', w.sex, 'r', w.r, 'o', w.ord, 'm', case when w.wed and not exists (select 1 from cpl where w.id in (cpl.a, cpl.b)) then true end)) order by w.n) from who w),
      'parents', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', a.n, 'c', b.n, 'k', l.k)) order by a.n, b.n) from lines l join who a on a.id = l.p join who b on b.id = l.c), '[]'),
      'couples', coalesce((select jsonb_agg(jsonb_build_object('a', a.n, 'b', b.n) order by a.n, b.n) from cpl l join who a on a.id = l.a join who b on b.id = l.b), '[]')));
end $$;

-- 사무실 화면이 쓰는 표시: 'g12' 교적 12번 · 'k3' 가계도 사람 3번
create or replace function public.kin_find(p_ref text)
returns bigint language sql stable security definer set search_path = '' as $$
  select case when p_ref ~ '^k[0-9]{1,18}$' then (select id from public.kin_people where id = substr(p_ref, 2)::bigint)
              when p_ref ~ '^g[0-9]{1,18}$' then (select id from public.kin_people where gyojeok_id = substr(p_ref, 2)::bigint) end
$$;
create or replace function public.kin_need(p_ref text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint := public.kin_find(p_ref);
begin
  if v is not null then return v; end if;
  if p_ref ~ '^g[0-9]{1,18}$' and exists (select 1 from public.gyojeok where id = substr(p_ref, 2)::bigint) then
    insert into public.kin_people(gyojeok_id) values (substr(p_ref, 2)::bigint) on conflict (gyojeok_id) do nothing;
    return public.kin_find(p_ref);
  end if;
  raise exception '사람을 찾을 수 없습니다.' using errcode = 'P0001';
end $$;
create or replace function public.kin_office()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.is_finance(), false) then raise exception '교적을 고칠 수 있는 분만 쓸 수 있습니다.' using errcode = '42501'; end if;
end $$;
create or replace function public.kin_put(p_what text, p_a bigint, p_b bigint, p_kind text, p_year int, p_source text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if p_a = p_b then raise exception '같은 분입니다.' using errcode = 'P0001'; end if;
  if p_what = 'parent' then
    if p_kind is null or p_kind not in ('birth','adopted','step') then raise exception '부모의 갈래를 고르세요.' using errcode = 'P0001'; end if;
    insert into public.kin_parents(parent_id, child_id, kind, source) values (p_a, p_b, p_kind, p_source)
      on conflict (parent_id, child_id) do update set kind = excluded.kind, source = excluded.source, cut_at = null returning id into v;
  else
    if p_kind is null or p_kind not in ('married','divorced','widowed') then raise exception '부부의 상태를 고르세요.' using errcode = 'P0001'; end if;
    if p_year is not null and p_year not between 1850 and 2200 then raise exception '혼인 연도를 확인해 주세요.' using errcode = 'P0001'; end if;
    insert into public.kin_couples(a_id, b_id, status, married_year, source) values (least(p_a, p_b), greatest(p_a, p_b), p_kind, p_year, p_source)
      on conflict (a_id, b_id) do update set status = excluded.status, married_year = excluded.married_year, source = excluded.source, cut_at = null returning id into v;
  end if;
  return v;
end $$;

-- ── 4) 교인: 내 가계도 ─────────────────────────────────────────
create or replace function public.my_kin_tree()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_key text; v_g bigint[]; v jsonb;
begin
  select nullif(l.member_key, '') into v_key from public.member_links l where l.user_id = auth.uid() and l.member_status = '정회원' limit 1;
  if v_key is null then return null; end if;
  select array_agg(g.id) into v_g from public.gyojeok g where g.member_key = v_key;
  if cardinality(v_g) = 1 then v := public.kin_view(public.kin_find('g' || v_g[1])); end if;   -- 매칭키가 겹치면 누구인지 알 수 없으므로 보내지 않는다
  return coalesce(v, '{"me":null,"people":[],"parents":[],"couples":[]}'::jsonb);
end $$;

-- ── 5) 사무실 ─────────────────────────────────────────────────
create or replace function public.kin_person(p_ref text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint; r jsonb;
begin
  perform public.kin_office();
  v := public.kin_find(p_ref);
  if v is null then
    select jsonb_build_object('ref', 'g' || g.id, 'g', g.id, 'name', g.name, 'parents', '[]'::jsonb, 'couples', '[]'::jsonb, 'kids', '[]'::jsonb) into r
      from public.gyojeok g where p_ref ~ '^g[0-9]{1,18}$' and g.id = substr(p_ref, 2)::bigint;
    if r is null then raise exception '사람을 찾을 수 없습니다.' using errcode = 'P0001'; end if;
    return r;
  end if;
  with p as materialized (select k.*, jsonb_build_object('ref', coalesce('g' || k.gid, 'k' || k.id), 'name', coalesce(k.name, ''), 'gone', k.gone, 'outside', k.gid is null, 'born', left(k.born, 4)) as j from public.kin_persons() k)
  select me.j || jsonb_build_object('g', me.gid, 'sex', me.sex, 'ord', me.ord, 'dead', me.dead, 'hide', me.hide,
    'parents', coalesce((select jsonb_agg(p.j || jsonb_build_object('link', l.id, 'kind', l.kind) order by l.kind = 'step', p.sex desc nulls last, l.id) from public.kin_parents l join p on p.id = l.parent_id where l.child_id = v and l.cut_at is null), '[]'),
    'couples', coalesce((select jsonb_agg(p.j || jsonb_build_object('link', l.id, 'kind', l.status, 'year', l.married_year) order by l.married_year nulls last, l.id) from public.kin_couples l join p on p.id = case when l.a_id = v then l.b_id else l.a_id end where v in (l.a_id, l.b_id) and l.cut_at is null), '[]'),
    'kids', coalesce((select jsonb_agg(p.j || jsonb_build_object('link', l.id, 'kind', l.kind) order by p.born nulls last, p.ord nulls last, l.id) from public.kin_parents l join p on p.id = l.child_id where l.parent_id = v and l.cut_at is null), '[]'),
    'tree', public.kin_view(v)) into r from p me where me.id = v;
  return r;
end $$;

create or replace function public.kin_others()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.kin_office();
  return coalesce((select jsonb_agg(jsonb_build_object('ref', 'k' || id, 'name', name) order by name, id) from public.kin_people where gyojeok_id is null), '[]');
end $$;

-- p_ref 가 비면 교인이 아닌 분을 더한다. p: name · sex · ord · dead · hide · g(뒤에 교인이 되면 교적 번호)
create or replace function public.kin_save_person(p_ref text, p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare v bigint; k public.kin_people%rowtype; v_g bigint := nullif(p ->> 'g', '')::bigint;
begin
  perform public.kin_office();
  if coalesce(p_ref, '') = '' then
    if btrim(coalesce(p ->> 'name', '')) = '' then raise exception '이름을 적어 주세요.' using errcode = 'P0001'; end if;
    insert into public.kin_people(name) values (left(btrim(p ->> 'name'), 40)) returning id into v;
  else v := public.kin_need(p_ref); end if;
  select * into k from public.kin_people where id = v for update;
  if v_g is not null and k.gyojeok_id is distinct from v_g then
    if k.gyojeok_id is not null then raise exception '이미 교적과 이어진 분입니다.' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.gyojeok where id = v_g) then raise exception '교적을 찾을 수 없습니다.' using errcode = 'P0001'; end if;
    if exists (select 1 from public.kin_people where gyojeok_id = v_g) then raise exception '그 교적은 가계도에 이미 있습니다.' using errcode = 'P0001'; end if;
  end if;
  if p ? 'name' and k.gyojeok_id is null and v_g is null and btrim(coalesce(p ->> 'name', '')) = '' then raise exception '이름을 적어 주세요.' using errcode = 'P0001'; end if;
  update public.kin_people set
    gyojeok_id  = coalesce(gyojeok_id, v_g),
    name        = case when gyojeok_id is not null or v_g is not null then null when p ? 'name' then left(btrim(p ->> 'name'), 40) else name end,
    sex         = case when p ? 'sex' then nullif(p ->> 'sex', '') else sex end,
    birth_order = case when p ? 'ord' then nullif(p ->> 'ord', '')::smallint else birth_order end,
    deceased    = case when p ? 'dead' then coalesce((p ->> 'dead')::boolean, false) else deceased end,
    hide_name   = case when p ? 'hide' then coalesce((p ->> 'hide')::boolean, false) else hide_name end,
    updated_at = now(), updated_by = auth.uid()
   where id = v;
  return (select coalesce('g' || gyojeok_id, 'k' || id) from public.kin_people where id = v);
end $$;

-- p_b 는 p_a 의 무엇인가: parent · child · spouse. 이미 이어진 짝이면 갈래만 바뀐다
create or replace function public.kin_link(p_a text, p_role text, p_b text, p_kind text, p_year int default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare a bigint; b bigint;
begin
  perform public.kin_office();
  if p_role is null or p_role not in ('parent','child','spouse') then raise exception '관계를 고르세요.' using errcode = 'P0001'; end if;
  a := public.kin_need(p_a); b := public.kin_need(p_b);
  return case p_role when 'parent' then public.kin_put('parent', b, a, p_kind, null, 'office')
                     when 'child'  then public.kin_put('parent', a, b, p_kind, null, 'office')
                     else public.kin_put('couple', a, b, p_kind, p_year, 'office') end;
end $$;

create or replace function public.kin_cut(p_what text, p_link bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public.kin_office();
  if p_what = 'couple' then update public.kin_couples set cut_at = now(), source = 'office' where id = p_link and cut_at is null;
  else update public.kin_parents set cut_at = now(), source = 'office' where id = p_link and cut_at is null; end if;
  return found;
end $$;

-- ── 6) 교적에서 채우기 ─────────────────────────────────────────
-- 한 줄 = 짝 하나(couple: a 와 b 부부 · parent: a 가 b 의 부모) 또는 확인할 사람 하나(person: a, b 는 세대주). a · b 는 gyojeok.id
create or replace function public.kin_fill_plan()
returns table (sure boolean, what text, a bigint, b bigint, why text) language sql stable security definer set search_path = '' as $$
  with g as materialized (
    select x.id, btrim(x.name) as name, coalesce(nullif(btrim(x.head), ''), btrim(x.name)) as h, btrim(coalesce(x.relation, '')) as rel, nullif(btrim(x.origin_head), '') as origin,
           nullif(btrim(x.spouse), '') as sp, nullif(x.spouse_key, '') as skey, nullif(x.member_key, '') as mkey,
           case when btrim(x.sex) ~ '^(남|M)' then 'M' when btrim(x.sex) ~ '^(여|F)' then 'F' end as sex,
           coalesce(substring(x.member_key from '\|((?:18|19|20)[0-9]{6})$'), to_char(x.birth, 'YYYYMMDD')) as born,
           coalesce(x.marriage = '재혼', false) as re, to_char(x.wedding_date, 'YYYYMMDD') as wed,
           case when btrim(x.name) ~ '^(남궁|황보|제갈|사공|선우|서문|독고|동방).' then left(btrim(x.name), 2) else left(btrim(x.name), 1) end as sur
      from public.gyojeok x where btrim(coalesce(x.name, '')) <> ''),
  hn as (select name, count(*) as n, min(id) as id from g where h = name group by name),
  hh as materialized (select g.* from g join hn on hn.id = g.id and hn.n = 1),                                       -- 이름이 하나뿐인 세대주
  mem as materialized (select m.*, hh.id as hid from g m join hh on hh.name = m.h and hh.id <> m.id),
  wn as (select hid, count(*) as n, min(id) as wid from mem where rel = '배우자' group by hid),
  -- 세대주와 배우자가 서로 어긋나지 않는 집
  duo as materialized (
    select hh.id as hid, wn.n, w.id as wid, w.sur as wsur, w.sex as wsex, w.born as wborn,
           coalesce(wn.n = 1 and (case when hh.skey is not null and w.mkey is not null then hh.skey = w.mkey when hh.sp is not null then hh.sp = w.name else true end)
             and (case when w.skey is not null and hh.mkey is not null then w.skey = hh.mkey when w.sp is not null then w.sp = hh.name else true end)
             and (hh.sex is null or w.sex is null or hh.sex <> w.sex), false) as fit,
           hh.re or coalesce(w.re, false) as re, greatest(hh.wed, w.wed) as wed
      from hh left join wn on wn.hid = hh.id left join g w on w.id = wn.wid and wn.n = 1),
  kidrel as (select array['장남','차남','삼남','사남','아들','장녀','차녀','삼녀','사녀','딸','자녀'] as k),
  pn as (select hid, rel, count(*) as n from mem where rel in ('부','모') group by hid, rel),
  org as materialized (                                                                                             -- 분가 출신: c 세대주, o 부모 세대주
    select c.id as cid, c.sur as csur, c.born as cborn, d.wid as xid, d.wsur as xsur, d.wborn as xborn, hn.n as on_, o.id as oid, o.born as oborn, od.wid as owid, od.wborn as owborn, od.fit as ofit,
           od.re as ore, od.wed as owed, case when o.sex = 'M' then o.sur when od.wsex = 'M' then od.wsur end as dadsur
      from hh c join duo d on d.hid = c.id left join hn on hn.name = c.origin left join hh o on o.name = c.origin left join duo od on od.hid = o.id
     where c.origin is not null and c.origin <> c.name),
  org2 as (select org.*, coalesce(dadsur = csur and (xid is null or xsur <> dadsur), false) as mine, coalesce(xid is not null and dadsur = xsur and csur <> dadsur, false) as theirs from org where oid is not null),
  raw as (
    -- 부부
    select fit as sure, 'couple'::text as what, hid as a, wid as b, case when fit then '세대주와 배우자' else '배우자 칸이 서로 다릅니다' end as why from duo where wid is not null
    union all select false, 'couple', m.hid, m.id, '배우자가 둘입니다. 재혼일 수 있습니다' from mem m join wn on wn.hid = m.hid and wn.n > 1 where m.rel = '배우자'
    -- 세대주(와 배우자)의 자녀
    union all select x.why is null, 'parent', x.pid, x.kid, coalesce(x.why, '세대주 부부의 자녀') from (
      select p.id as pid, m.id as kid, case
               when p.born is not null and m.born is not null and left(m.born, 4)::int - left(p.born, 4)::int < 15 then '나이 차이를 확인해 주세요'
               when d.re or d.wed > m.born then '재혼일 수 있습니다'
               when p.id <> d.hid and d.n > 1 then '배우자가 둘입니다. 재혼일 수 있습니다'
               when p.id <> d.hid and not d.fit then '배우자 칸이 서로 다릅니다' end as why
        from mem m join duo d on d.hid = m.hid cross join kidrel
        join (select id as hid, id, born from hh union all select w.hid, w.id, w.born from mem w where w.rel = '배우자') p on p.hid = m.hid
       where m.rel = any (kidrel.k)) x
    -- 세대주의 부모
    union all select x.why is null, 'parent', x.id, x.hid, coalesce(x.why, '세대주의 부모') from (
      select m.id, m.hid, case when pn.n > 1 then '같은 관계가 둘입니다'
               when m.born is not null and hh.born is not null and left(hh.born, 4)::int - left(m.born, 4)::int < 15 then '나이 차이를 확인해 주세요'
               when exists (select 1 from mem f where f.hid = m.hid and f.rel = '부' and f.sur <> hh.sur) then '성이 다릅니다. 배우자 쪽 부모일 수 있습니다' end as why
        from mem m join pn on pn.hid = m.hid and pn.rel = m.rel join hh on hh.id = m.hid) x
    union all select coalesce(case when f.skey is not null and m.mkey is not null then f.skey = m.mkey else f.sp = m.name end or case when m.skey is not null and f.mkey is not null then m.skey = f.mkey else m.sp = f.name end, false),
             'couple', f.id, m.id, '세대주의 부모' from mem f join mem m on m.hid = f.hid and m.rel = '모' join pn a on a.hid = f.hid and a.rel = '부' and a.n = 1 join pn b on b.hid = f.hid and b.rel = '모' and b.n = 1 where f.rel = '부'
    -- 분가 출신
    union all select x.why is null, 'parent', x.pid, x.kid, coalesce(x.why, '분가 출신') from (
      select v.pid, case when o.theirs then o.xid else o.cid end as kid, case
               when not o.mine then '세대주 쪽인지 배우자 쪽인지 확인해 주세요'
               when v.pborn is not null and o.cborn is not null and left(o.cborn, 4)::int - left(v.pborn, 4)::int < 15 then '나이 차이를 확인해 주세요'
               when o.ore or o.owed > o.cborn then '재혼일 수 있습니다'
               when v.pid = o.owid and not o.ofit then '배우자 칸이 서로 다릅니다' end as why
        from org2 o cross join lateral (values (o.oid, o.oborn), (o.owid, o.owborn)) as v(pid, pborn) where v.pid is not null) x
    union all select false, 'person', cid, null, case when coalesce(on_, 0) = 0 then '분가 출신 세대주를 찾지 못했습니다' else '분가 출신과 이름이 같은 세대주가 둘 이상입니다' end from org where oid is null
    -- 며느리 · 사위의 짝: 같은 집에서 배우자 칸이 맞는 한 분
    union all select false, case when c.n = 1 then 'couple' else 'person' end, case when c.n = 1 then c.id else m.id end, case when c.n = 1 then m.id else m.hid end, m.rel || '의 짝을 확인해 주세요'
      from mem m cross join lateral (select count(*) as n, min(k.id) as id from mem k where k.hid = m.hid and k.id <> m.id and case when m.skey is not null and k.mkey is not null then m.skey = k.mkey else m.sp = k.name end) c
     where m.rel in ('사위','며느리')
    -- 사람만 가리킬 수 있는 것
    union all select false, 'person', m.id, m.hid, case when m.rel in ('손자','손녀') then m.rel || '의 부모를 이어 주세요' when m.rel in ('형제','자매') then m.rel || ': 부모를 이으면 나옵니다'
             when m.rel in ('조부','조모') then m.rel || ': 누구의 부모인지 이어 주세요' else '관계가 비어 있습니다' end
      from mem m where m.rel in ('손자','손녀','형제','자매','조부','조모','','세대주')
    union all select false, 'person', m.id, null, case when hn.n is null then '세대주를 찾지 못했습니다' else '이름이 같은 세대주가 둘 이상입니다' end
      from g m left join hn on hn.name = m.h where m.h <> m.name and coalesce(hn.n, 0) <> 1),
  kp as materialized (select p.id, p.gyojeok_id as gid from public.kin_people p where p.gyojeok_id is not null),
  -- 지금 이어진 부모의 수(성별마다)와 짝이 있는 분
  had as materialized (select y.gid, count(*) as n, count(*) filter (where q.sex = 'M') as m, count(*) filter (where q.sex = 'F') as f
            from public.kin_parents k join kp y on y.id = k.child_id join public.kin_persons() q on q.id = k.parent_id where k.cut_at is null and k.kind <> 'step' group by y.gid),
  mated as materialized (select z.gid from public.kin_couples k join kp z on z.id in (k.a_id, k.b_id) where k.cut_at is null),
  -- 사람이 이미 이었거나 끊은 짝, 이미 풀린 것, 넘긴 것은 뺀다
  open_ as materialized (
    select distinct on (r.what, case when r.what = 'couple' then least(r.a, r.b) else r.a end, case when r.what = 'couple' then greatest(r.a, r.b) else r.b end) r.*
      from raw r left join kp x on x.gid = r.a left join kp y on y.gid = r.b
     where case r.what when 'parent' then not exists (select 1 from public.kin_parents k where (k.parent_id, k.child_id) in ((x.id, y.id), (y.id, x.id)))
                       when 'couple' then not exists (select 1 from public.kin_couples k where k.a_id = least(x.id, y.id) and k.b_id = greatest(x.id, y.id))
                       else not exists (select 1 from public.kin_parents k where k.cut_at is null and (k.child_id = x.id or (k.parent_id = x.id and r.why !~ '^(손자|손녀|형제|자매)')))
                        and not exists (select 1 from public.kin_couples k where k.cut_at is null and x.id in (k.a_id, k.b_id) and r.why !~ '^(손자|손녀|형제|자매|조부|조모|분가)') end
     order by r.what, case when r.what = 'couple' then least(r.a, r.b) else r.a end, case when r.what = 'couple' then greatest(r.a, r.b) else r.b end, r.sure desc),
  -- 부모가 셋이 되거나 아버지가 둘이 되면 사람이 고른다
  chk as (select o.*, s.sex as asex,
            count(*) filter (where o.sure) over (partition by o.what, o.b) as nb, count(*) filter (where o.sure) over (partition by o.what, o.b, s.sex) as nsex,
            case when o.what = 'parent' then coalesce(had.n, 0) else 0 end as had, case when o.what <> 'parent' then 0 when s.sex = 'M' then coalesce(had.m, 0) when s.sex = 'F' then coalesce(had.f, 0) else 0 end as hadsex,
            o.what = 'couple' and (o.a in (select gid from mated) or o.b in (select gid from mated)) as hadmate
            from open_ o join g s on s.id = o.a left join had on had.gid = o.b),
  fin as (select c.sure and not (c.what = 'parent' and (c.nb + c.had > 2 or (c.asex is not null and c.nsex + c.hadsex > 1))) and not c.hadmate as sure, c.what, c.a, c.b,
                 case when not c.sure then c.why when c.hadmate then '이미 다른 짝이 있습니다' when c.what = 'parent' and (c.nb + c.had > 2 or (c.asex is not null and c.nsex + c.hadsex > 1)) then '부모가 이미 있습니다' else c.why end as why from chk c)
  select f.sure, f.what, f.a, f.b, f.why from fin f
   where not exists (select 1 from public.kin_skips s where s.key = concat_ws(':', f.what, f.a, f.b))
   order by f.what, f.a, f.b
$$;

create or replace function public.kin_fill_preview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.kin_office();
  return (with p as materialized (select concat_ws(':', q.what, q.a, q.b) as key, q.*, x.name as an, y.name as bn from public.kin_fill_plan() q left join public.gyojeok x on x.id = q.a left join public.gyojeok y on y.id = q.b)
    select jsonb_build_object('stamp', coalesce(md5(string_agg(p.key, ',' order by p.key) filter (where p.sure)), ''),
      'sure', coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'what', p.what, 'a', p.a, 'an', p.an, 'b', p.b, 'bn', p.bn, 'why', p.why) order by p.what, p.an, p.bn) filter (where p.sure), '[]'),
      'ask',  coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'what', p.what, 'a', p.a, 'an', p.an, 'b', p.b, 'bn', p.bn, 'why', p.why) order by p.why, p.an, p.bn) filter (where not p.sure), '[]')) from p);
end $$;

-- 미리 본 것과 같을 때만 채운다(그 사이 교적이 바뀌었으면 다시 보게 한다)
create or replace function public.kin_fill(p_stamp text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; bad int := 0;
begin
  perform public.kin_office();
  perform pg_advisory_xact_lock(hashtext('kin_links'));
  if coalesce(p_stamp, '') = '' or p_stamp <> public.kin_fill_preview() ->> 'stamp' then raise exception '그 사이 바뀐 것이 있습니다. 미리 보기를 다시 눌러 주세요.' using errcode = 'P0001'; end if;
  for r in select * from public.kin_fill_plan() q where q.sure order by q.what, q.a, q.b loop
    begin
      perform public.kin_put(r.what, public.kin_need('g' || r.a), public.kin_need('g' || r.b), case r.what when 'couple' then 'married' else 'birth' end, null, 'gyojeok');
      n := n + 1;
    exception when raise_exception then bad := bad + 1;                           -- 앞뒤가 맞지 않는 것 하나 때문에 나머지가 멈추지 않게
    end;
  end loop;
  return jsonb_build_object('done', n, 'refused', bad);
end $$;

create or replace function public.kin_skip(p_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.kin_office();
  insert into public.kin_skips(key) values (left(p_key, 80)) on conflict (key) do nothing;
end $$;

-- ── 7) 내 가족: 자기 세대만 ─────────────────────────────────────
-- 주일학교 안내(js/dashboard.js ssGuardianHint)와 옛 화면이 쓴다. 칸의 꼴은 그대로
create or replace function public.my_family()
returns table (
  name text, member_key text, head text, relation text,
  spouse text, spouse_key text, origin_head text, birth date, role text
)
language sql security definer stable
set search_path = public
as $$
  with me as (
    select g.id, g.member_key, nullif(g.spouse_key, '') as skey, coalesce(nullif(g.head, ''), g.name) as h
      from public.gyojeok g
     where g.member_key in (select public.my_member_keys())
     order by exists (select 1 from public.member_links l where l.user_id = auth.uid() and l.member_key = g.member_key) desc, g.id limit 1
  ), one as (
    select (select count(*) from public.gyojeok d where d.name = me.h and coalesce(nullif(d.head, ''), d.name) = me.h) <= 1 as ok from me
  )
  select g.name, g.member_key, g.head, g.relation, g.spouse, g.spouse_key, g.origin_head, g.birth, g.role
    from public.gyojeok g, me, one
   where coalesce(nullif(g.head, ''), g.name) = me.h
     and (one.ok or g.id = me.id or g.member_key = me.skey)
$$;

-- ── 8) 권한 ───────────────────────────────────────────────────
do $$
declare f text;
begin
  foreach f in array array['kin_reach()','kin_persons()','kin_live_couples()','kin_view(bigint)','kin_find(text)','kin_need(text)','kin_office()',
                           'kin_put(text,bigint,bigint,text,int,text)','kin_fill_plan()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['my_kin_tree()','my_family()','kin_person(text)','kin_others()','kin_save_person(text,jsonb)','kin_link(text,text,text,text,int)',
                           'kin_cut(text,bigint)','kin_fill_preview()','kin_fill(text)','kin_skip(text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

insert into public.schema_log(file) values ('20261226_2200_kinship.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';

commit;
