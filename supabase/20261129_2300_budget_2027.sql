-- 20261129_2300_budget_2027.sql
-- 2027 회기 예산(2026 결산 · 2027 예산 공동의회 재정보고서 3차, 사택비 월 100만 원 · 총액 1억 7,500만 원)을 재정관리에 넣는다.
--   (담임목사 지시 2026-11-29: "이 예산안을 홈페이지 재정에 반영하세요. 예산안대로 집행하고, 재정보고서 · 지출결의서 예산 항목도 맞추세요.")
--
--   1) 지금 budget 표(= 2026 회기 예산)를 fin_budget_snap 에 2026 보관본으로 남긴다. 2026 회기 화면은 이 보관본을 읽는다(고칠 수 없음).
--   2) budget 표를 2027 예산으로: budget = 2027 예산, prev_budget = 2026 예산, prev_actual = 2026 결산(보고서 11/22 기준,
--      보고서에 없는 계정은 장부 합계). 새 계정 4개(사택비 · 주택담보대출 상환 · AI 구독료 · 복사기 렌탈료)를 넣는다.
--      보고서에 없는 계정과 지운 계정은 지우지 않고 2027 예산만 0 으로 둔다. 전표(offerings · expenses)는 건드리지 않는다.
--   3) 2027 정기 지출(app_settings.recurring_claims): 2026 정기 지출을 2027 로 이월(구글 One · 설비 교체 적립금은 빼고),
--      AI 구독료(4주 15만) · 복사기 렌탈료(3주 6만) · 사택 주택담보대출 상환(3주 100만, 11/30 목사님)을 더한다.
--   운영 실행(2026-11-30) 기록: 2027 정기 지출은 화면 「이월」로 이미 22줄이 옮겨져 있어 3) 은 건너뛰었다. 대신 손으로
--      이월된 구글 One · 설비 교체 적립금 줄을 끄고(on=false, 비고 '2027 예산에서 뺌'), 위 새 줄 3개를 더했다.
--   파괴적 변경 없음: CREATE · INSERT · UPDATE 뿐. 두 번 실행해도 결과가 같다.
--
-- 되돌리는 방법(사람이 실행):
--   update public.budget b set code = k.code, name = k.name, atype = k.atype, budget = k.budget, prev_budget = k.prev_budget, prev_actual = k.prev_actual
--     from public.budget_backup_20261129 k where k.id = b.id;
--   새로 넣은 계정 4개(2070800 · 2081300 · 2160000 · 2160100)는 사람이 예산 화면에서 지운다.
--   정기 지출은 app_settings_history 에 이전 값이 남는다(저장 감시 트리거).

begin;

create table if not exists public.budget_backup_20261129 as select * from public.budget;
alter table public.budget_backup_20261129 enable row level security;   -- 정책 없음 = API 로는 못 읽는다

-- 1) 회기별 예산 보관본
create table if not exists public.fin_budget_snap (
  fy int not null, code text not null, name text, atype text,
  budget bigint default 0, prev_budget bigint default 0, prev_actual bigint default 0,
  saved_at timestamptz not null default now(),
  primary key (fy, code)
);
alter table public.fin_budget_snap enable row level security;
revoke all on public.fin_budget_snap from anon, authenticated;
grant select on public.fin_budget_snap to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'fin_budget_snap' and policyname = 'fin_budget_snap_read') then
    create policy fin_budget_snap_read on public.fin_budget_snap for select using (public.is_finance());
  end if;
end $$;
-- 2026 보관본은 실행 전 상태(백업 표)에서 — 두 번째 실행에도 2026 값이 들어가게
insert into public.fin_budget_snap (fy, code, name, atype, budget, prev_budget, prev_actual)
select 2026, code, name, atype, budget, prev_budget, prev_actual from public.budget_backup_20261129
on conflict (fy, code) do nothing;

-- 2) budget 표 = 2027 예산
create temp table if not exists _b27 (code text primary key, name text, atype text, budget bigint, prev_budget bigint, prev_actual bigint, is_new boolean);   -- 접속이 끝나면 저절로 없어짐
insert into _b27 values
  ('1010000', '일반헌금', '수입', 100600000::bigint, 121500000::bigint, null::bigint, false),
  ('1010100', '십일조', '수입', 61500000::bigint, 75000000::bigint, 58463400::bigint, false),
  ('1010200', '헌신예배', '수입', 0::bigint, 0::bigint, null::bigint, false),
  ('1010300', '감사헌금', '수입', 33800000::bigint, 40000000::bigint, 32591000::bigint, false),
  ('1010400', '주일헌금', '수입', 2200000::bigint, 3000000::bigint, 2202000::bigint, false),
  ('1010500', '생일감사', '수입', 2600000::bigint, 3000000::bigint, 2630000::bigint, false),
  ('1010600', '구역헌금', '수입', 0::bigint, 0::bigint, null::bigint, false),
  ('1010700', '심방감사', '수입', 500000::bigint, 500000::bigint, 0::bigint, false),
  ('1020000', '절기헌금', '수입', 20700000::bigint, 19000000::bigint, null::bigint, false),
  ('1020100', '맥추절', '수입', 4000000::bigint, 4000000::bigint, 3980000::bigint, false),
  ('1020200', '추수감사절', '수입', 5500000::bigint, 6000000::bigint, 5445000::bigint, false),
  ('1020300', '성탄절', '수입', 2600000::bigint, 3000000::bigint, 2603000::bigint, false),
  ('1020400', '송구영신', '수입', 2200000::bigint, 2500000::bigint, 2210000::bigint, false),
  ('1020500', '부활절', '수입', 3200000::bigint, 3500000::bigint, 3190000::bigint, false),
  ('1020600', '명절 가정 감사', '수입', 3200000::bigint, 0::bigint, 3233000::bigint, false),
  ('1030000', '목적헌금', '수입', 14000000::bigint, 15000000::bigint, null::bigint, false),
  ('1030100', '건축헌금', '수입', 6200000::bigint, 7000000::bigint, 6180000::bigint, false),
  ('1030200', '선교헌금', '수입', 7800000::bigint, 8000000::bigint, 7780000::bigint, false),
  ('1040000', '교회학교', '수입', 3000000::bigint, 4000000::bigint, null::bigint, false),
  ('1040100', '유년부', '수입', 3000000::bigint, 4000000::bigint, 3057000::bigint, false),
  ('1040200', '중고등부', '수입', 0::bigint, 0::bigint, null::bigint, false),
  ('1040300', '청년부', '수입', 0::bigint, 0::bigint, null::bigint, false),
  ('1050000', '특별헌금', '수입', 25500000::bigint, 17500000::bigint, null::bigint, false),
  ('1050100', '차량헌금', '수입', 7000000::bigint, 3000000::bigint, 7030000::bigint, false),
  ('1050200', '특별헌금', '수입', 9000000::bigint, 5000000::bigint, 9010000::bigint, false),
  ('1050300', '일천번기도', '수입', 8200000::bigint, 8000000::bigint, 8200000::bigint, false),
  ('1050400', '첫열매', '수입', 1000000::bigint, 1000000::bigint, 0::bigint, false),
  ('1050500', '총회세례금', '수입', 300000::bigint, 500000::bigint, 390000::bigint, false),
  ('1050600', '부흥회', '수입', 0::bigint, 0::bigint, null::bigint, false),
  ('1060000', '기타헌금', '수입', 3000000::bigint, 3000000::bigint, null::bigint, false),
  ('1060100', '기타', '수입', 3000000::bigint, 3000000::bigint, 0::bigint, false),
  ('2010000', '상회비', '지출', 6100000::bigint, 5500000::bigint, null::bigint, false),
  ('2010100', '총회비', '지출', 200000::bigint, 200000::bigint, 200000::bigint, false),
  ('2010200', '노회비', '지출', 4600000::bigint, 4100000::bigint, 4600000::bigint, false),
  ('2010300', '시찰비', '지출', 600000::bigint, 500000::bigint, 600000::bigint, false),
  ('2010400', '교역자회', '지출', 300000::bigint, 300000::bigint, 0::bigint, false),
  ('2010500', '세례의무금', '지출', 400000::bigint, 400000::bigint, 375000::bigint, false),
  ('2020000', '목회비', '지출', 69200000::bigint, 69200000::bigint, null::bigint, false),
  ('2020100', '목사사례비', '지출', 32000000::bigint, 32000000::bigint, 32000000::bigint, false),
  ('2020200', '은급비', '지출', 2400000::bigint, 2400000::bigint, 2320300::bigint, false),
  ('2020300', '목회운영비', '지출', 1800000::bigint, 1800000::bigint, 1800000::bigint, false),
  ('2020400', '도서비', '지출', 1800000::bigint, 1800000::bigint, 1800000::bigint, false),
  ('2020500', '원로목사', '지출', 30000000::bigint, 30000000::bigint, 27500000::bigint, false),
  ('2020600', '대외사역비', '지출', 1200000::bigint, 1200000::bigint, 4000000::bigint, false),
  ('2030000', '교육비', '지출', 10800000::bigint, 10900000::bigint, null::bigint, false),
  ('2030100', '목회자 자녀 교육비', '지출', 7200000::bigint, 7200000::bigint, 7200000::bigint, false),
  ('2030200', '목회자 교육 및 세미나비', '지출', 400000::bigint, 500000::bigint, 400000::bigint, false),
  ('2030300', '중직자 교육비', '지출', 200000::bigint, 200000::bigint, 0::bigint, false),
  ('2030400', '강습회', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2030500', '주일학교 교재 및 QT교재비', '지출', 2100000::bigint, 2000000::bigint, 2018270::bigint, false),
  ('2030600', '교사 교육비', '지출', 100000::bigint, 200000::bigint, 133500::bigint, false),
  ('2030800', '청년부 교육비', '지출', 200000::bigint, 200000::bigint, 0::bigint, false),
  ('2030900', '제자 훈련반 운영비', '지출', 200000::bigint, 200000::bigint, 150000::bigint, false),
  ('2031000', '성경 양육반 운영비', '지출', 200000::bigint, 200000::bigint, 0::bigint, false),
  ('2031100', '새신자 교육비', '지출', 200000::bigint, 200000::bigint, 0::bigint, false),
  ('2040000', '기관보조', '지출', 13900000::bigint, 16400000::bigint, null::bigint, false),
  ('2040100', '남전도회', '지출', 100000::bigint, 100000::bigint, 0::bigint, false),
  ('2040200', '여전도회', '지출', 100000::bigint, 100000::bigint, 0::bigint, false),
  ('2040300', '중고등부', '지출', 1200000::bigint, 1200000::bigint, 1200000::bigint, false),
  ('2040400', '유초등부', '지출', 5000000::bigint, 6500000::bigint, 3628485::bigint, false),
  ('2040500', '성가대', '지출', 200000::bigint, 200000::bigint, 0::bigint, false),
  ('2040600', '장학부', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2040800', '청년부', '지출', 200000::bigint, 200000::bigint, 0::bigint, false),
  ('2040900', '구제선교위원회', '지출', 7000000::bigint, 8000000::bigint, 7020000::bigint, false),
  ('2041000', '권사회', '지출', 100000::bigint, 100000::bigint, 0::bigint, false),
  ('2050000', '공과금', '지출', 13300000::bigint, 11350000::bigint, null::bigint, false),
  ('2050100', '전기요금', '지출', 6500000::bigint, 5000000::bigint, 6394270::bigint, false),
  ('2050200', '통신 및 인터넷 요금', '지출', 2900000::bigint, 3000000::bigint, 2930800::bigint, false),
  ('2050300', '의료보험', '지출', 2900000::bigint, 2400000::bigint, 2840000::bigint, false),
  ('2050400', '의료비', '지출', 500000::bigint, 500000::bigint, 0::bigint, false),
  ('2050500', '기독신문비', '지출', 300000::bigint, 300000::bigint, 252000::bigint, false),
  ('2050600', '적십자비', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2050700', '주민,상하수도', '지출', 200000::bigint, 150000::bigint, 173730::bigint, false),
  ('2060000', '시설관리비(시설 유지보수비)', '지출', 7500000::bigint, 7700000::bigint, null::bigint, false),
  ('2060100', '수리 및 공사비', '지출', 2000000::bigint, 2000000::bigint, 2776100::bigint, false),
  ('2060200', '비품비', '지출', 3000000::bigint, 3000000::bigint, 3923700::bigint, false),
  ('2060300', '시설비', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2060400', '소모품비', '지출', 500000::bigint, 1500000::bigint, 247910::bigint, false),
  ('2060500', '시설관리비', '지출', 2000000::bigint, 0::bigint, 2585300::bigint, false),
  ('2060600', '건축물공과금', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2060800', '설비 교체 적립금', '지출', 0::bigint, 1200000::bigint, 1483994::bigint, false),
  ('2070000', '사무 관리비', '지출', 2450000::bigint, 1300000::bigint, null::bigint, false),
  ('2070100', '사무용품비', '지출', 300000::bigint, 100000::bigint, 232440::bigint, false),
  ('2070300', '인쇄비', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2070400', '신문광고비', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2070500', '기타', '지출', 100000::bigint, 100000::bigint, 46720::bigint, false),
  ('2070600', '프로그램 및 IT 서비스 사용 비용', '지출', 150000::bigint, 1000000::bigint, 1148600::bigint, false),
  ('2070700', '사무행정비', '지출', 100000::bigint, 100000::bigint, 13200::bigint, false),
  ('2070800', 'AI 구독료', '지출', 1800000::bigint, 0::bigint, 0::bigint, true),
  ('2080000', '관리비', '지출', 23720000::bigint, 27800000::bigint, null::bigint, false),
  ('2080100', '차량유지비', '지출', 5100000::bigint, 4800000::bigint, 5050000::bigint, false),
  ('2080200', '연료(난방)', '지출', 1500000::bigint, 1000000::bigint, 1402000::bigint, false),
  ('2080300', '차량수리', '지출', 800000::bigint, 500000::bigint, 1016100::bigint, false),
  ('2080400', '대출상환금', '지출', 0::bigint, 5000000::bigint, 5000000::bigint, false),
  ('2080500', '자동차보험', '지출', 2200000::bigint, 3000000::bigint, 2200000::bigint, false),
  ('2080600', '자동차세금', '지출', 1100000::bigint, 900000::bigint, 1012590::bigint, false),
  ('2080700', '일반적금', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2081000', '대출이자', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2081100', '정수기렌탈요금', '지출', 400000::bigint, 600000::bigint, 430200::bigint, false),
  ('2081200', '자동차할부', '지출', 11900000::bigint, 12000000::bigint, 13123940::bigint, false),
  ('2081300', '복사기 렌탈료', '지출', 720000::bigint, 0::bigint, 0::bigint, true),
  ('2090000', '교제 친교비', '지출', 8000000::bigint, 6700000::bigint, null::bigint, false),
  ('2090400', '행사비', '지출', 500000::bigint, 0::bigint, 487200::bigint, false),
  ('2090500', '당회 재정부', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2090600', '찬조금', '지출', 700000::bigint, 500000::bigint, 660000::bigint, false),
  ('2090900', '기관선교비', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2091000', '해외경비', '지출', 500000::bigint, 0::bigint, 750000::bigint, false),
  ('2091200', '선물비', '지출', 5000000::bigint, 5000000::bigint, 6021060::bigint, false),
  ('2091500', '주일 식사비', '지출', 1300000::bigint, 1200000::bigint, 1244120::bigint, false),
  ('2100000', '휴가비', '지출', 1200000::bigint, 1400000::bigint, null::bigint, false),
  ('2100100', '목사', '지출', 500000::bigint, 500000::bigint, 500000::bigint, false),
  ('2100200', '원로목사', '지출', 300000::bigint, 300000::bigint, 300000::bigint, false),
  ('2100300', '장로', '지출', 400000::bigint, 600000::bigint, 400000::bigint, false),
  ('2110000', '기타', '지출', 1880000::bigint, 16210000::bigint, null::bigint, false),
  ('2110100', '부흥회', '지출', 0::bigint, 0::bigint, null::bigint, false),
  ('2110200', '예비비', '지출', 1880000::bigint, 285716::bigint, 0::bigint, false),
  ('2110300', '전년도이월금', '지출', 0::bigint, 15924284::bigint, 0::bigint, false),
  ('2120000', '대외협력비', '지출', 1000000::bigint, 1140000::bigint, null::bigint, false),
  ('2120100', '화성시기독교연합회', '지출', 100000::bigint, 100000::bigint, 28000::bigint, false),
  ('2120200', '삼괴지역기독교연합회', '지출', 200000::bigint, 240000::bigint, 240000::bigint, false),
  ('2120300', '기관 후원금', '지출', 300000::bigint, 500000::bigint, 300000::bigint, false),
  ('2120400', '축하/축의금', '지출', 400000::bigint, 300000::bigint, 600000::bigint, false),
  ('2130000', '홍보 출판비', '지출', 950000::bigint, 1300000::bigint, null::bigint, false),
  ('2130100', '주보비', '지출', 300000::bigint, 300000::bigint, 0::bigint, false),
  ('2130200', '달력 제작비', '지출', 350000::bigint, 400000::bigint, 333200::bigint, false),
  ('2130300', '광고 및 홍보비', '지출', 300000::bigint, 300000::bigint, 0::bigint, false),
  ('2130400', '요람 제작비', '지출', 0::bigint, 300000::bigint, 0::bigint, false),
  ('2140000', '전도비', '지출', 2200000::bigint, 2200000::bigint, null::bigint, false),
  ('2140100', '심방 및 문병비', '지출', 400000::bigint, 500000::bigint, 400000::bigint, false),
  ('2140200', '경조비', '지출', 800000::bigint, 1200000::bigint, 800000::bigint, false),
  ('2140300', '접대비', '지출', 800000::bigint, 300000::bigint, 746400::bigint, false),
  ('2140400', '선교 / 구제비', '지출', 0::bigint, 0::bigint, 440000::bigint, false),
  ('2140500', '전도용품비', '지출', 200000::bigint, 200000::bigint, 0::bigint, false),
  ('2150000', '예배 운영비', '지출', 800000::bigint, 900000::bigint, null::bigint, false),
  ('2150100', '강사 사례비', '지출', 300000::bigint, 300000::bigint, 300000::bigint, false),
  ('2150300', '예배 용품비', '지출', 100000::bigint, 100000::bigint, 0::bigint, false),
  ('2150400', '강단 장식비', '지출', 100000::bigint, 200000::bigint, 96000::bigint, false),
  ('2150500', '찬양단 운영비', '지출', 100000::bigint, 100000::bigint, 0::bigint, false),
  ('2150600', '특별 집회비', '지출', 200000::bigint, 200000::bigint, 0::bigint, false),
  ('2160000', '사택비', '지출', 12000000::bigint, 0::bigint, null::bigint, true),
  ('2160100', '주택담보대출 상환', '지출', 12000000::bigint, 0::bigint, 0::bigint, true)
on conflict (code) do update set name = excluded.name, atype = excluded.atype, budget = excluded.budget,
  prev_budget = excluded.prev_budget, prev_actual = excluded.prev_actual, is_new = excluded.is_new;

update public.budget b set budget = s.budget, prev_budget = s.prev_budget,
       prev_actual = coalesce(s.prev_actual, b.prev_actual)
  from _b27 s where s.code = b.code;
insert into public.budget (code, name, atype, budget, prev_budget, prev_actual)
select s.code, s.name, s.atype, s.budget, s.prev_budget, coalesce(s.prev_actual, 0) from _b27 s
 where not exists (select 1 from public.budget b where b.code = s.code);

-- 보고서에 없는 계정의 2026 결산 = 장부 합계(2025-12-01 ~ 2026-11-30)
update public.budget b set prev_actual = coalesce((
    select sum(o.amount) from public.offerings o where o.category = b.name and o.offer_date between '2025-12-01' and '2026-11-30'), 0)
  from _b27 s where s.code = b.code and s.prev_actual is null and s.atype = '수입' and right(s.code, 4) <> '0000';
update public.budget b set prev_actual = coalesce((
    select sum(e.amount) from public.expenses e where e.account = b.name and e.exp_date between '2025-12-01' and '2026-11-30'), 0)
  from _b27 s where s.code = b.code and s.prev_actual is null and s.atype = '지출' and right(s.code, 4) <> '0000';
-- 항(그룹) 줄의 2026 결산 = 아래 목의 합
update public.budget g set prev_actual = (select coalesce(sum(k.prev_actual), 0) from public.budget k
    where left(k.code, 3) = left(g.code, 3) and right(k.code, 4) <> '0000')
  where right(g.code, 4) = '0000';

-- 3) 2027 정기 지출 (이미 2027 정기 지출이 있으면 건드리지 않는다)
update public.app_settings s set value = (
    (select coalesce(jsonb_agg(e order by n), '[]'::jsonb) from jsonb_array_elements(s.value::jsonb) with ordinality as t(e, n))
    || (select coalesce(jsonb_agg(e || jsonb_build_object('id', 'y27' || (e->>'id'), 'fy', 2027, 'from', e->>'id', 'on', true) order by n), '[]'::jsonb)
          from jsonb_array_elements(s.value::jsonb) with ordinality as t(e, n)
         where coalesce(e->>'kind', '') <> '할부' and (e->>'fy') = '2026'
           and (e->>'id') not in ('d26', 'cmwtvjiid')   -- 구글 One(2027 예산에서 뺌) · 설비 교체 적립금(2027 삭제)
           and coalesce(e->>'on', 'true') <> 'false')
    || jsonb_build_array(
         jsonb_build_object('id', 'y27ai', 'kind', '정기', 'fy', 2027, 'week', 4, 'gwan', '사무 관리비', 'hang', 'AI 구독료', 'text', 'AI 구독료', 'amount', 150000, 'note', '', 'on', true),
         jsonb_build_object('id', 'y27copy', 'kind', '정기', 'fy', 2027, 'week', 3, 'gwan', '관리비', 'hang', '복사기 렌탈료', 'text', '컬러 레이저 복사기 렌탈료', 'amount', 60000, 'note', '', 'on', true),
         jsonb_build_object('id', 'y27house', 'kind', '정기', 'fy', 2027, 'week', 3, 'gwan', '사택비', 'hang', '주택담보대출 상환', 'text', '사택 주택담보대출 상환', 'amount', 1000000, 'note', '', 'on', true))
  )::text,
  updated_at = now()
 where s.key = 'recurring_claims'
   and not exists (select 1 from jsonb_array_elements(s.value::jsonb) e where (e->>'fy') = '2027');

commit;
