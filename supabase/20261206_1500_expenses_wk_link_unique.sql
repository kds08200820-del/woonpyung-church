-- 20261206_1500_expenses_wk_link_unique.sql
-- 지출결의서 → 일반전표입력 자동 기록(2026-12-06 담임목사: "12월 2주부터 자동으로 넣으세요")이 두 번 들어가지 않게.
--   자동 전표는 expenses.category 에 「wk:주일|줄열쇠」(손으로 고친 뒤에는 「wkx:…」)를 적어 둔다.
--   두 기기가 같은 때 그 주를 맞춰도, 같은 표시의 전표는 DB 가 한 번만 받는다(나중 것은 오류 → 화면은 이미 들어간 것으로 본다).
--   표시가 없는 전표(손으로 넣은 전표)는 상관없다.
-- 파괴적 변경 없음: 색인 하나를 만들 뿐. 두 번 실행해도 같다.
-- 실행 전 확인(2026-12-06): wk 표시 전표 7건, 표시가 겹치는 것 0건.
-- 되돌리기(사람이 실행): 색인 expenses_wk_link_uq 를 지운다.

create unique index if not exists expenses_wk_link_uq
  on public.expenses (category)
  where category like 'wk%';
