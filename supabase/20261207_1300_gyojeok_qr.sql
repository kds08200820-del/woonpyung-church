-- ============================================================
--  교적 QR 고유번호 (2026-12-07 담임목사: "개인 또는 부부의 qr은 고유 데이터로 교적에서 관리 되도록")
--   · 지금까지 봉투 QR 은 '이름|생년월일'을 그때그때 계산한 값이라, 교적의 이름 · 생년월일을 고치면 인쇄해 둔 QR 이 안 읽혔다.
--   · 이제 교적 한 사람(교적 행 번호)마다 고유번호 12자리를 한 번 정해 두고 바꾸지 않는다. 부부 QR 은 두 사람의 번호를 함께 담는다.
--   · 이미 있는 교인은 지금까지의 QR 값을 그대로 고유번호로 삼는다(이미 붙인 스티커가 계속 읽힘). 새 교인은 무작위 번호.
--   · 삭제(보관함으로 이동) · 복원해도 행 번호가 같으므로 번호가 그대로다. 그래서 교적과 참조 제약(cascade)을 두지 않는다.
--   · 비파괴: CREATE TABLE · CREATE FUNCTION · CREATE TRIGGER · INSERT(새 표)만. 여러 번 실행해도 안전.
-- ============================================================
create table if not exists public.gyojeok_qr (
  gj_id      bigint primary key,                    -- public.gyojeok.id
  code       text not null unique check (code ~ '^[0-9A-F]{12}$'),
  created_at timestamptz not null default now()
);
alter table public.gyojeok_qr enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'gyojeok_qr' and policyname = 'gyojeok_qr_select') then
    create policy gyojeok_qr_select on public.gyojeok_qr for select using (public.is_finance());
  end if;
end $$;
revoke all on table public.gyojeok_qr from anon, authenticated;   -- 번호는 아무도 고치지 못한다(함수 · 트리거만)
grant select on table public.gyojeok_qr to authenticated;

create or replace function public.gyojeok_qr_give(p_id bigint)
returns void language plpgsql security definer
set search_path = public as $$
begin
  while not exists (select 1 from public.gyojeok_qr where gj_id = p_id) loop
    insert into public.gyojeok_qr (gj_id, code)
    values (p_id, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)))
    on conflict do nothing;
  end loop;
end $$;
revoke all on function public.gyojeok_qr_give(bigint) from public, anon, authenticated;

create or replace function public.gyojeok_qr_tg()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  perform public.gyojeok_qr_give(new.id);
  return new;
end $$;
revoke all on function public.gyojeok_qr_tg() from public, anon, authenticated;

-- 이미 있는 교인: 지금까지의 QR 값(finance-sticker.js 의 SHA-256('wpc|' + 매칭키) 앞 12자리) 그대로
insert into public.gyojeok_qr (gj_id, code)
select g.id, upper(substr(encode(sha256(convert_to('wpc|' || g.member_key, 'UTF8')), 'hex'), 1, 12))
  from public.gyojeok g
 where coalesce(g.member_key, '') <> ''
 order by g.id
on conflict do nothing;

-- 매칭키가 없거나 같은 키가 겹친 사람은 무작위 번호
do $$ declare r record; begin
  for r in select g.id from public.gyojeok g where not exists (select 1 from public.gyojeok_qr q where q.gj_id = g.id) loop
    perform public.gyojeok_qr_give(r.id);
  end loop;
end $$;

-- 새 교인(복원 포함)은 들어올 때 번호를 받는다
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'gyojeok_qr_new' and tgrelid = 'public.gyojeok'::regclass) then
    create trigger gyojeok_qr_new after insert on public.gyojeok for each row execute function public.gyojeok_qr_tg();
  end if;
end $$;

notify pgrst, 'reload schema';
