-- 20261206_1700_fin_petition_move.sql
-- 지출결의서의 온라인 청원을 다른 주(보통 다음 주) 결의서로 옮긴다.
--   (2026-12-06 담임목사: "다음 주로 넘길 수 있는 기능이 있어야 합니다. 이번 주는 지출이 끝났습니다.")
--   fin_petitions 는 화면에서 직접 고칠 수 없게(select 만) 되어 있어, 재정 권한자만 부르는 함수로 week_sunday 를 바꾼다.
--   지급 완료한 청원 · 취소 · 뺀 청원은 옮기지 않는다. 주일 날짜만 받는다.
-- 파괴적 변경 없음: 함수 하나를 만들 뿐. 두 번 실행해도 같다.
-- 되돌리기(사람이 실행): 함수 fin_petition_move(bigint, date) 를 지운다.

create or replace function public.fin_petition_move(p_id bigint, p_week date)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_paid timestamptz;
begin
  if not public.is_finance() then raise exception '재정 권한이 필요합니다.'; end if;
  if p_week is null or extract(dow from p_week) <> 0 then raise exception '주일 날짜가 아닙니다: %', p_week; end if;
  select status, paid_at into v_status, v_paid from public.fin_petitions where id = p_id;
  if not found then raise exception '청원을 찾지 못했습니다(%).', p_id; end if;
  if v_status in ('cancelled', 'rejected') then raise exception '취소되었거나 결의서에서 뺀 청원입니다.'; end if;
  if v_paid is not null then raise exception '이미 지급 완료한 청원은 옮길 수 없습니다.'; end if;
  update public.fin_petitions set week_sunday = p_week, updated_at = now() where id = p_id;
  return json_build_object('ok', true, 'id', p_id, 'week_sunday', p_week);
end;
$$;

revoke all on function public.fin_petition_move(bigint, date) from public, anon;
grant execute on function public.fin_petition_move(bigint, date) to authenticated;
