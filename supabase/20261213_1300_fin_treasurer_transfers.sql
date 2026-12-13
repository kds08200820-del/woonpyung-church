-- ============================================================
--  운평장로교회 — 재정부장 송금 안내 (2026-12-13 담임목사 지시)
--  Supabase → SQL Editor 에서 1회 실행 (여러 번 실행해도 안전)
--
--  목사님: "지급완료를 누르면 재정부장인 장로님에게 송금할 금액과 계좌가 안내로 가야합니다. 교적부 권한설정에
--          재정부장을 만들어 주시고, 통장 관리인으로서 계좌를 받을 수 있도록 해주세요. 대시보드에서 확인할 수 있고,
--          송금 완료를 누르면 사라지게 해주시고, 송금 내역이 아카이브 되도록 해주세요. ... 송금하기를 누르면 토스에서
--          연결되어 해당 계좌로 금액이 입금되도록 해주세요. ... 다른 청원자들의 계좌도 저장해서 이름만 올라와도
--          송금할 수 있도록 해주세요."
--
--  [흐름]
--   재정관리 ▸ 지출결의서 「지급 완료로 적기」 → 결의서 줄 가운데 고른 줄을 fin_transfers 에 「보낼 것」으로 넣는다
--   → 재정부장(권한 관리의 「재정부장」)의 대시보드에 받는 사람 · 금액 · 계좌가 보인다(토스 송금 단추)
--   → 「송금 완료」를 누르면 보낼 것에서 빠지고 송금 내역(보관)으로 간다. 지우지 않는다.
--   계좌는 받는 사람 이름으로 계좌 장부(fin_payee_book)에서 찾는다 — 결의서 비고에 이름만 있어도 된다.
--   온라인 청원에 적힌 계좌는 그 이름으로 장부에 처음 한 번 저절로 남는다.
--
--  들어 있는 것 (모두 비파괴: ADD COLUMN(기본값 false) · CREATE TABLE · CREATE OR REPLACE FUNCTION 뿐):
--   [칸]   member_links.can_treasurer   : 재정부장 권한
--   [표]   fin_payee_book               : 받는 사람 계좌 장부(이름 → 은행 · 계좌번호 · 예금주). 바꾸면 예전 줄은 active=false 로 남는다(지우지 않음)
--          fin_transfers                : 보낼 것 · 송금 내역(pending → done / cancelled). 지우는 길이 없다
--   [함수] fin_is_treasurer() · fin_can_transfer()            : 판정
--          fin_book_save(이름, 은행, 계좌번호, 예금주)         : 장부에 적기(재정 권한 · 재정부장)
--          fin_transfers_queue(주일, 줄들 jsonb)               : 보낼 것 넣기(재정 권한 — 지급 완료로 적을 때)
--          fin_transfer_list(내역 건수)                        : 대시보드 카드(재정부장 · 재정 권한, 그 밖에는 show=false)
--          fin_transfer_set(번호들, 상태, 메모)                : 송금 완료 · 빼기 · 되돌리기
--          fin_transfer_account(번호, 은행, 계좌번호, 예금주, 장부에도) : 계좌 없는 줄에 계좌 적기
--          list_access() · set_worship_role()                  : (바뀜) 권한 관리에 「재정부장」 — 20261212_2125 판에 더함
--   필요한 것: 20261124_0800_fin_petitions.sql · 20261212_2125_teacher_role_grant.sql
--
--  ── 되돌리는 방법 (사람이 직접) ──
--    · 권한 관리: 20261212_2125_teacher_role_grant.sql 의 2) · 3) 을 다시 실행하면 「재정부장」이 빠진 예전 모양이 된다
--    · 함수: drop function if exists public.fin_transfers_queue(date, jsonb), public.fin_transfer_list(integer),
--            public.fin_transfer_set(bigint[], text, text), public.fin_transfer_account(bigint, text, text, text, boolean),
--            public.fin_book_save(text, text, text, text), public.fin_can_transfer(), public.fin_is_treasurer();
--    · 표: alter table public.fin_transfers rename to fin_transfers_archived;
--          alter table public.fin_payee_book rename to fin_payee_book_archived;   (DROP 하지 않는다)
--    · 칸: alter table public.member_links rename column can_treasurer to can_treasurer_archived;
-- ============================================================

-- ── 1) 재정부장 권한 칸 ─────────────────────────────────────────
alter table public.member_links add column if not exists can_treasurer boolean not null default false;

create or replace function public.fin_is_treasurer()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.member_links l where l.user_id = auth.uid() and l.can_treasurer)
$$;
-- 송금 안내를 보고 다룰 수 있는 사람: 재정부장 + 재정 권한(관리자 포함)
create or replace function public.fin_can_transfer()
returns boolean language sql stable security definer set search_path = public as $$
  select public.fin_is_treasurer() or public.can_access_finance()
$$;
revoke all on function public.fin_is_treasurer() from public, anon;
revoke all on function public.fin_can_transfer() from public, anon;
grant execute on function public.fin_is_treasurer() to authenticated;
grant execute on function public.fin_can_transfer() to authenticated;

-- ── 2) 받는 사람 계좌 장부 ────────────────────────────────────────
create table if not exists public.fin_payee_book (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 1 and 40),        -- 받는 사람(결의서 비고에 적는 이름)
  bank        text not null check (char_length(bank) between 1 and 30),        -- 은행
  account_no  text not null check (char_length(account_no) between 4 and 40),  -- 계좌번호(숫자 · - 만)
  holder      text not null check (char_length(holder) between 1 and 40),      -- 예금주
  active      boolean not null default true,                                   -- 바꾸면 예전 줄은 false 로 남는다
  source      text not null default 'manual' check (source in ('manual', 'petition')),
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create unique index if not exists fin_payee_book_active_name on public.fin_payee_book (name) where active;

alter table public.fin_payee_book enable row level security;
drop policy if exists "fin_payee_book_select" on public.fin_payee_book;
create policy "fin_payee_book_select" on public.fin_payee_book for select using (public.fin_can_transfer());
revoke all on public.fin_payee_book from anon, authenticated;
grant select on public.fin_payee_book to authenticated;

-- 이름 다듬기: 앞뒤 빈칸 · 겹친 빈칸
create or replace function public.fin_name_norm(p text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g')
$$;

-- 장부에서 이름으로 찾기: 같은 이름 → 없으면 마지막 낱말(예: 「교육부 홍길동」 → 「홍길동」)
create or replace function public.fin_book_find(p_name text)
returns public.fin_payee_book language sql stable security definer set search_path = public as $$
  select b.* from public.fin_payee_book b
   where b.active and public.fin_name_norm(p_name) <> ''
     and (b.name = public.fin_name_norm(p_name)
          or b.name = regexp_replace(public.fin_name_norm(p_name), '^.*\s', ''))
   order by (b.name = public.fin_name_norm(p_name)) desc, b.id desc
   limit 1
$$;
revoke all on function public.fin_book_find(text) from public, anon, authenticated;

create or replace function public.fin_book_save(p_name text, p_bank text, p_account text, p_holder text)
returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare
  v_name text := public.fin_name_norm(p_name);
  v_no   text := regexp_replace(coalesce(p_account, ''), '[^0-9-]', '', 'g');
  v_bank text := btrim(coalesce(p_bank, ''));
  v_hold text := btrim(coalesce(p_holder, ''));
  v_old  public.fin_payee_book%rowtype;
  v_id   bigint;
begin
  if not public.fin_can_transfer() then raise exception '재정부장 또는 재정 권한이 필요합니다.'; end if;
  if v_name = '' then raise exception '받는 사람 이름을 적어 주세요.'; end if;
  if v_bank = '' then raise exception '은행을 적어 주세요.'; end if;
  if char_length(regexp_replace(v_no, '-', '', 'g')) < 4 then raise exception '계좌번호를 확인해 주세요.'; end if;
  if v_hold = '' then raise exception '예금주를 적어 주세요.'; end if;
  select * into v_old from public.fin_payee_book where active and name = v_name;
  if found and v_old.bank = v_bank and v_old.account_no = v_no and v_old.holder = v_hold then return v_old.id; end if;
  update public.fin_payee_book set active = false where active and name = v_name;
  insert into public.fin_payee_book (name, bank, account_no, holder) values (v_name, v_bank, v_no, v_hold)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.fin_book_save(text, text, text, text) from public, anon;
grant execute on function public.fin_book_save(text, text, text, text) to authenticated;

-- ── 3) 보낼 것 · 송금 내역 ────────────────────────────────────────
create table if not exists public.fin_transfers (
  id           bigint generated always as identity primary key,
  week_sunday  date not null,                                   -- 그 지출결의서의 주일
  src          text not null check (char_length(src) between 1 and 80),   -- 결의서 줄 열쇠(o:청원번호 · c:정기 · k…직접)
  payee        text not null default '',                        -- 결의서 비고(받는 사람)
  name         text not null default '',                        -- 계좌 장부에서 찾는 이름
  memo         text not null default '',                        -- 지출 내역
  hang         text not null default '',                        -- 계정(항)
  amount       bigint not null check (amount > 0 and amount < 100000000000),
  bank         text not null default '',                        -- 이 줄에 따로 적힌 계좌(청원 계좌 · 재정부장이 적은 것). 비면 장부에서 찾는다
  account_no   text not null default '',
  holder       text not null default '',
  petition_id  bigint references public.fin_petitions (id) on delete set null,
  status       text not null default 'pending' check (status in ('pending', 'done', 'cancelled')),
  note         text not null default '',
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  done_by      uuid references auth.users (id) on delete set null,
  done_at      timestamptz
);
create unique index if not exists fin_transfers_week_src on public.fin_transfers (week_sunday, src);
create index if not exists fin_transfers_status_idx on public.fin_transfers (status, week_sunday);

alter table public.fin_transfers enable row level security;
drop policy if exists "fin_transfers_select" on public.fin_transfers;
create policy "fin_transfers_select" on public.fin_transfers for select using (public.fin_can_transfer());
revoke all on public.fin_transfers from anon, authenticated;
grant select on public.fin_transfers to authenticated;

-- 보낼 것 넣기 — 「지급 완료로 적기」에서 고른 결의서 줄들
--   p_items: [{src, payee, name, memo, hang, amount, petition_id, bank, account_no, holder}]
--   같은 주 · 같은 줄은 한 번만(다시 넣으면 내용만 고친다). 송금 완료된 줄은 건드리지 않는다. 뺀 줄을 다시 고르면 다시 보낼 것이 된다.
--   계좌가 함께 온 줄(온라인 청원)은 그 이름이 장부에 없을 때 장부에도 남긴다.
create or replace function public.fin_transfers_queue(p_week date, p_items jsonb)
returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  it      jsonb;
  v_src   text; v_amt bigint; v_num numeric; v_no text; v_name text; v_bank text; v_hold text; v_pid bigint;
  v_st    text;
  n_add   int := 0; n_upd int := 0; n_skip int := 0;
begin
  if not public.can_access_finance() then raise exception '재정 권한이 필요합니다.'; end if;
  if p_week is null then raise exception '주일 날짜가 없습니다.'; end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_src := btrim(coalesce(it->>'src', ''));
    v_num := case when coalesce(it->>'amount', '') ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then (it->>'amount')::numeric else 0 end;
    if v_src = '' or v_num < 1 or v_num >= 100000000000 then n_skip := n_skip + 1; continue; end if;
    v_amt := floor(v_num)::bigint;
    v_no   := regexp_replace(coalesce(it->>'account_no', ''), '[^0-9-]', '', 'g');
    v_bank := btrim(coalesce(it->>'bank', ''));
    v_hold := btrim(coalesce(it->>'holder', ''));
    if v_no = '' or v_bank = '' then v_no := ''; v_bank := ''; v_hold := ''; end if;
    v_name := public.fin_name_norm(coalesce(nullif(it->>'name', ''), it->>'payee'));
    v_pid  := nullif(regexp_replace(coalesce(it->>'petition_id', ''), '[^0-9]', '', 'g'), '')::bigint;
    if v_pid is not null and not exists(select 1 from public.fin_petitions where id = v_pid) then v_pid := null; end if;
    select status into v_st from public.fin_transfers where week_sunday = p_week and src = v_src;
    if v_st is null then
      insert into public.fin_transfers (week_sunday, src, payee, name, memo, hang, amount, bank, account_no, holder, petition_id)
      values (p_week, v_src, left(public.fin_name_norm(it->>'payee'), 80), left(v_name, 40), left(btrim(coalesce(it->>'memo', '')), 200),
              left(btrim(coalesce(it->>'hang', '')), 80), v_amt, left(v_bank, 30), left(v_no, 40), left(v_hold, 40), v_pid);
      n_add := n_add + 1;
    elsif v_st = 'done' then
      n_skip := n_skip + 1;
    else
      update public.fin_transfers
         set payee = left(public.fin_name_norm(it->>'payee'), 80), name = left(v_name, 40), memo = left(btrim(coalesce(it->>'memo', '')), 200),
             hang = left(btrim(coalesce(it->>'hang', '')), 80), amount = v_amt,
             bank = case when v_no <> '' then left(v_bank, 30) else bank end,
             account_no = case when v_no <> '' then left(v_no, 40) else account_no end,
             holder = case when v_no <> '' then left(v_hold, 40) else holder end,
             petition_id = coalesce(v_pid, petition_id),
             status = 'pending', done_by = null, done_at = null
       where week_sunday = p_week and src = v_src;
      n_upd := n_upd + 1;
    end if;
    -- 청원 계좌는 그 이름으로 장부에 처음 한 번 남긴다(이미 있으면 그대로)
    if v_no <> '' and v_hold <> '' and v_name <> '' and char_length(v_name) <= 40
       and char_length(regexp_replace(v_no, '-', '', 'g')) >= 4
       and not exists(select 1 from public.fin_payee_book where active and name = v_name) then
      insert into public.fin_payee_book (name, bank, account_no, holder, source) values (v_name, v_bank, v_no, v_hold, 'petition');
    end if;
  end loop;
  return json_build_object('ok', true, 'added', n_add, 'updated', n_upd, 'skipped', n_skip);
end $$;
revoke all on function public.fin_transfers_queue(date, jsonb) from public, anon;
grant execute on function public.fin_transfers_queue(date, jsonb) to authenticated;

-- 대시보드 카드 — 보낼 것 전부 + 송금 내역 최근 p_limit 건. 권한이 없으면 show=false 만.
create or replace function public.fin_transfer_list(p_limit integer default 100)
returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.fin_can_transfer() then
    return json_build_object('ok', true, 'show', false);
  end if;
  return json_build_object(
    'ok', true, 'show', true,
    'treasurer', public.fin_is_treasurer(),
    'admin', exists(select 1 from public.admins a where a.uid = auth.uid()),
    'finance', public.can_access_finance(),
    'pending', coalesce((
      select json_agg(x order by x.week_sunday, x.id) from (
        select t.id, t.week_sunday, t.src, t.payee, t.name, t.memo, t.hang, t.amount, t.petition_id, t.created_at,
               case when t.account_no <> '' then t.bank else coalesce(b.bank, '') end as bank,
               case when t.account_no <> '' then t.account_no else coalesce(b.account_no, '') end as account_no,
               case when t.account_no <> '' then t.holder else coalesce(b.holder, '') end as holder,
               (t.account_no = '' and b.id is not null) as from_book
          from public.fin_transfers t
          left join lateral (select * from public.fin_book_find(case when t.name <> '' then t.name else t.payee end)) b on b.id is not null
         where t.status = 'pending'
      ) x), '[]'::json),
    'done', coalesce((
      select json_agg(y order by y.sort_at desc, y.id desc) from (
        select t.id, t.week_sunday, t.payee, t.name, t.memo, t.amount, t.status, t.note, t.done_at,
               t.bank, t.account_no, t.holder, coalesce(t.done_at, t.created_at) as sort_at,
               coalesce((select l.member_name from public.member_links l where l.user_id = t.done_by), '') as done_by_name
          from public.fin_transfers t
         where t.status in ('done', 'cancelled')
         order by coalesce(t.done_at, t.created_at) desc, t.id desc
         limit greatest(1, least(coalesce(p_limit, 100), 1000))
      ) y), '[]'::json)
  );
end $$;
revoke all on function public.fin_transfer_list(integer) from public, anon;
grant execute on function public.fin_transfer_list(integer) to authenticated;

-- 송금 완료(done) · 빼기(cancelled) · 되돌리기(pending)
--   송금 완료할 때 그 줄의 계좌(장부에서 찾은 것 포함)를 줄에 적어 둔다 — 나중에 장부가 바뀌어도 내역은 그대로.
create or replace function public.fin_transfer_set(p_ids bigint[], p_status text, p_note text default '')
returns integer
language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  if not public.fin_can_transfer() then raise exception '재정부장 또는 재정 권한이 필요합니다.'; end if;
  if p_status not in ('done', 'cancelled', 'pending') then raise exception '알 수 없는 상태: %', p_status; end if;
  if p_status = 'pending' then
    update public.fin_transfers set status = 'pending', done_by = null, done_at = null, note = coalesce(p_note, '')
     where id = any(coalesce(p_ids, '{}'::bigint[])) and status <> 'pending';
  else
    update public.fin_transfers t
       set status = p_status, done_by = auth.uid(), done_at = now(), note = left(coalesce(p_note, ''), 200),
           bank       = case when t.account_no = '' and b.id is not null then b.bank else t.bank end,
           holder     = case when t.account_no = '' and b.id is not null then b.holder else t.holder end,
           account_no = case when t.account_no = '' and b.id is not null then b.account_no else t.account_no end
      from (select t2.id as tid, f.id, f.bank, f.account_no, f.holder
              from public.fin_transfers t2
              left join lateral (select * from public.fin_book_find(case when t2.name <> '' then t2.name else t2.payee end)) f on true
             where t2.id = any(coalesce(p_ids, '{}'::bigint[]))) b
     where t.id = b.tid and t.status = 'pending';
  end if;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.fin_transfer_set(bigint[], text, text) from public, anon;
grant execute on function public.fin_transfer_set(bigint[], text, text) to authenticated;

-- 계좌 없는 줄에 계좌 적기(받는 분께 계좌를 받아서). p_save=true 면 그 이름으로 장부에도 남긴다.
create or replace function public.fin_transfer_account(p_id bigint, p_bank text, p_account text, p_holder text, p_save boolean default true)
returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  v_t    public.fin_transfers%rowtype;
  v_no   text := regexp_replace(coalesce(p_account, ''), '[^0-9-]', '', 'g');
  v_bank text := btrim(coalesce(p_bank, ''));
  v_hold text := btrim(coalesce(p_holder, ''));
  v_name text;
begin
  if not public.fin_can_transfer() then raise exception '재정부장 또는 재정 권한이 필요합니다.'; end if;
  select * into v_t from public.fin_transfers where id = p_id;
  if not found then raise exception '송금 안내를 찾지 못했습니다.'; end if;
  if v_t.status <> 'pending' then raise exception '이미 끝난 송금입니다.'; end if;
  if v_bank = '' then raise exception '은행을 적어 주세요.'; end if;
  if char_length(regexp_replace(v_no, '-', '', 'g')) < 4 then raise exception '계좌번호를 확인해 주세요.'; end if;
  if v_hold = '' then raise exception '예금주를 적어 주세요.'; end if;
  update public.fin_transfers set bank = left(v_bank, 30), account_no = left(v_no, 40), holder = left(v_hold, 40) where id = p_id;
  v_name := case when v_t.name <> '' then v_t.name else public.fin_name_norm(v_t.payee) end;
  if coalesce(p_save, false) and v_name <> '' and char_length(v_name) <= 40 then
    perform public.fin_book_save(v_name, v_bank, v_no, v_hold);
  end if;
  return json_build_object('ok', true, 'saved', coalesce(p_save, false) and v_name <> '');
end $$;
revoke all on function public.fin_transfer_account(bigint, text, text, text, boolean) from public, anon;
grant execute on function public.fin_transfer_account(bigint, text, text, text, boolean) to authenticated;

-- ── 4) 권한 목록(관리자만) — canTreasurer 추가 (나머지는 20261212_2125 와 같다) ──
create or replace function public.list_access()
returns json language sql security definer set search_path = public as $$
  select coalesce(json_agg(row), '[]'::json) from (
    select json_build_object(
      'uid', p.id, 'name', coalesce(l.member_name, p.name, ''), 'email', coalesce(p.email,''),
      'status', coalesce(l.member_status,'준회원'), 'canFinance', coalesce(l.can_finance,false),
      'canBroadcast', coalesce(l.can_broadcast,false),
      'canAccompany', coalesce(l.can_accompany,false),
      'canPastor', coalesce(l.can_pastor,false),
      'canSession', coalesce(l.can_session,false),
      'canPetition', coalesce(l.can_petition,false),
      'canTeach', coalesce(l.can_teach,false),
      'canTreasurer', coalesce(l.can_treasurer,false),
      'ssRole', coalesce((select g.ss_role from public.gyojeok g
                           where coalesce(l.member_key, '') <> '' and g.member_key = l.member_key
                             and coalesce(g.ss_role, '') <> '' limit 1), ''),
      'isAdmin', exists(select 1 from public.admins a where a.uid = p.id)
    ) as row
    from public.profiles p left join public.member_links l on l.user_id = p.id
    where exists(select 1 from public.admins where uid = auth.uid())
    order by exists(select 1 from public.admins a where a.uid = p.id) desc, coalesce(l.member_name, p.name)
  ) t;
$$;

-- ── 5) 지명/해제(관리자만) — 'treasurer' 추가 (나머지는 20261212_2125 와 같다) ──
create or replace function public.set_worship_role(p_uid uuid, p_role text, p_on boolean)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from public.admins where uid = auth.uid()) then
    return json_build_object('ok', false, 'error', '관리자만 지명할 수 있습니다.');
  end if;
  if p_role = 'accompany' then
    insert into public.member_links(user_id, can_accompany, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_accompany = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'pastor' then
    insert into public.member_links(user_id, can_pastor, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_pastor = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'session' then
    insert into public.member_links(user_id, can_session, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_session = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'petition' then
    insert into public.member_links(user_id, can_petition, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_petition = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'teacher' then
    insert into public.member_links(user_id, can_teach, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_teach = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'treasurer' then
    insert into public.member_links(user_id, can_treasurer, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_treasurer = coalesce(p_on,false), updated_at = now();
  else
    return json_build_object('ok', false, 'error', '알 수 없는 권한입니다.');
  end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public.set_worship_role(uuid, text, boolean) from public, anon;
grant execute on function public.set_worship_role(uuid, text, boolean) to authenticated;

insert into public.schema_log(file) values ('20261213_1300_fin_treasurer_transfers.sql') on conflict (file) do update set applied_at = now();

-- ── 실행 뒤 확인(이름 · 건수만) ──────────────────────────────────
--   select column_name, data_type, column_default from information_schema.columns
--    where table_schema = 'public' and table_name = 'member_links' and column_name = 'can_treasurer';   -- boolean · false
--   select to_regclass('public.fin_transfers') is not null, to_regclass('public.fin_payee_book') is not null;   -- true · true
--   select count(*) from pg_proc where proname in ('fin_transfers_queue','fin_transfer_list','fin_transfer_set','fin_transfer_account','fin_book_save','fin_book_find','fin_can_transfer','fin_is_treasurer','fin_name_norm');   -- 9
--   select position('treasurer' in prosrc) > 0 from pg_proc where proname in ('list_access', 'set_worship_role');   -- 모두 true
--   select count(*) from public.schema_log where file = '20261213_1300_fin_treasurer_transfers.sql';   -- 1
