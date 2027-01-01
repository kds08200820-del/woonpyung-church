-- ============================================================
--  연말 봉투 일괄 제작: 2027년 월정 봉투 명단 교체 (2027-01-01 담임목사 지시)
--
--  [무엇] app_settings 'fin_env_bulk' (재정 권한만 읽는다)
--    · '2027|tithe'   십일조 · 건축헌금 = 부부 봉투 → 39줄(부부 15 · 한 분 24)로 바꾼다
--    · '2027|mission' 선교헌금 = 개인 봉투 → 54줄(부부도 한 분씩)
--    · 다른 봉투 명단(회비 · 절기 …)은 그대로 둔다. 바꾸기 전 값은 'fin_env_bulk_before_20270101' 에 남긴다
--  [안전] 저장소가 공개라 이름은 적지 않고 교적 행 번호(gyojeok.id)만 적는다. 없는 번호 · 겹치는 번호가 있으면 아무것도 고치지 않는다.
--         두 번 실행해도 한 번만 바뀐다.
--    · noqr: 이름이 같은 분이 교적에 두 분이라 누구인지 확인될 때까지 번호를 비워 둔다(봉투에 이름만, QR 없음)
--
--  [되돌리는 방법]
--    update public.app_settings a set value = b.value, updated_at = now()
--      from public.app_settings b where a.key = 'fin_env_bulk' and b.key = 'fin_env_bulk_before_20270101';
--    (다시 실행하려면 'fin_env_bulk_before_20270101' 의 key 이름을 바꾼다)
-- ============================================================
begin;

do $$
declare
  homes jsonb := '[[1,84],[2],[3],[39,96],[5,32],[9,28],[29],[36,10],[11],[14],[19],[24,81],[63,30],[31],[35],[37,7],[20,42],[46],[71],[47],[54,48],[55,56],[74,57],[77],[80],[58,26],[59],[60],[61],[62],[93],[67],[8],[49,68],[70],[73],[75,6],[78],[79]]';
  noqr bigint[] := array[46];
  v_n int; v_d int; v_have int; v_old text; v_pair jsonb; v_each jsonb;
begin
  if exists (select 1 from public.app_settings where key = 'fin_env_bulk_before_20270101') then
    raise notice '이미 바꾼 명단입니다. 건너뜁니다.'; return;
  end if;
  create temp table eb27 on commit drop as
    select h.ord as ho, p.ord as po, p.v::bigint as id, replace(g.name, ' ', '') as nm
      from jsonb_array_elements(homes) with ordinality h(v, ord)
      cross join jsonb_array_elements_text(h.v) with ordinality p(v, ord)
      left join public.gyojeok g on g.id = p.v::bigint;
  select count(*), count(distinct id), count(nullif(nm, '')) into v_n, v_d, v_have from eb27;
  if v_n <> 54 or v_d <> 54 or v_have <> 54 then raise exception '명단의 사람 수가 예상과 다릅니다(% / % / %). 고치지 않았습니다.', v_n, v_d, v_have; end if;

  select value into v_old from public.app_settings where key = 'fin_env_bulk' for update;
  if v_old is null then raise exception '저장된 봉투 명단이 없습니다. 고치지 않았습니다.'; end if;

  select jsonb_agg(jsonb_build_object('id', case when a.id = any(noqr) then '' else a.id::text end, 'n1', a.nm, 'n2', coalesce(b.nm, ''), 'q', 1) order by a.ho)
    into v_pair from eb27 a left join eb27 b on b.ho = a.ho and b.po = 2 where a.po = 1;
  select jsonb_agg(jsonb_build_object('id', case when id = any(noqr) then '' else id::text end, 'n1', nm, 'n2', '', 'q', 1) order by ho, po)
    into v_each from eb27;

  insert into public.app_settings (key, value, updated_at) values ('fin_env_bulk_before_20270101', v_old, now());
  update public.app_settings set value = (v_old::jsonb || jsonb_build_object('2027|tithe', v_pair, '2027|mission', v_each))::text, updated_at = now()
   where key = 'fin_env_bulk';
end $$;

insert into public.schema_log(file) values ('20270101_1630_env_bulk_list.sql') on conflict (file) do update set applied_at = now();
commit;
