-- ============================================================
--  운평장로교회 — 농협 거래내역으로 넣은 헌금은 늘 온라인 (2026-12-13 담임목사 지시)
--   "엑셀로 농협의 입금 내역을 넣는 것은 무조건 온라인으로 잡아야 합니다."
--
--  재정관리 ▸ 모바일헌금 집금내역(농협 거래내역 파일)으로 넣은 헌금 전표는
--  source = 'bank' 이거나(2026-12-13 부터) 적요가 「모바일 입금: …」으로 시작한다(그 전).
--  그런 헌금은 넣을 때도 고칠 때도 수단을 늘 「통장」(= 화면의 「온라인」)으로 둔다.
--  화면이 「현금」을 보내도 DB 가 「통장」으로 바꾼다 — 재정부원이 화면을 거치지 않고 고쳐도 같다.
--  트리거 이름이 fin_edit_stamp_trg 보다 앞서(알파벳 차례) 먼저 돈다 → 수정 기록에도 바뀐 수단이 그대로 남는다.
--  이미 있는 전표는 건드리지 않는다(다음에 고칠 때부터 적용).
--
--  들어 있는 것 (비파괴: CREATE OR REPLACE FUNCTION · CREATE OR REPLACE TRIGGER 뿐)
--   fin_bank_online() → 트리거 fin_bank_online_trg (offerings, BEFORE INSERT OR UPDATE)
--   필요한 것: offerings.sql · 20261213_1530_fin_edit_log.sql(offerings.source 칸)
--
--  ── 되돌리는 방법 (사람이 직접) ──
--    drop trigger if exists fin_bank_online_trg on public.offerings;
--    drop function if exists public.fin_bank_online();
-- ============================================================

create or replace function public.fin_bank_online()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(new.source, '') = 'bank' or coalesce(new.memo, '') like '모바일 입금:%' then
    new.method := '통장';
  end if;
  return new;
end $$;
revoke all on function public.fin_bank_online() from public, anon, authenticated;

create or replace trigger fin_bank_online_trg before insert or update on public.offerings
  for each row execute function public.fin_bank_online();

insert into public.schema_log(file) values ('20261213_1800_fin_bank_online.sql') on conflict (file) do update set applied_at = now();

-- ── 확인(메타데이터 · 건수만) ──
-- select (select count(*) from pg_trigger where tgname = 'fin_bank_online_trg' and not tgisinternal) as trg,   -- 1
--        (select count(*) from public.offerings where (coalesce(source, '') = 'bank' or coalesce(memo, '') like '모바일 입금:%') and coalesce(method, '') <> '통장') as bank_not_online;   -- 이미 있는 것 중 현금으로 된 건수
