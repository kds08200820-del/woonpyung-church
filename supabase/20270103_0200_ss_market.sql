-- ============================================================
--  주일학교 달란트 마켓 (2027-01-03 담임목사: "쿠팡처럼 다양한 상품들을 구매할 수 있고, 구매를 하면 부장한테 가",
--   "상품을 부장이 추가 — 링크를 걸거나 사진을 첨부하고 가격을 정하고", "아이들이 원하는 상품들을 쭉 리스트업", "게임 머니는 달란트 마켓에서")
--   · 사는 사람: 주일학교 학생(어린이 · 중학생 · 고등학생). 본인 계정이나 부모 계정으로(ss_game_players)
--   · 사면 바로 ss_talents 에 음수 한 줄. 취소하면 그 줄은 두고 같은 수를 되돌려 적는다(장부에 둘 다 남는다)
--   · 상품 관리 · 전해 주기: 주일학교 부장 · 서기 · 관리자(is_ss_editor). 새 신청 숫자는 부장에게만(request_alerts 의 market)
--   · 게임 머니는 지갑 파일(play_shop_home · play_shop_buy)이 맡고 화면만 함께 쓴다
--   · 이유 글에 '출석'이 들어가면 출석부에 적히므로(ss_talent_attend) 그런 상품 이름은 빼고 적는다
--  [먼저 실행할 것] 20270103_0100_play_wallet.sql(play_talents_left · play_is_mine) · 20270101_2200_tax_alert_after_request.sql
--  [표] ss_market_products · ss_market_orders · ss_market_wishes — 바로는 못 읽고 아래 함수로만
--  [함수] ss_market_home · ss_market_buy · ss_market_cancel · ss_market_wish · ss_market_wish_drop
--         ss_market_manage · ss_market_save · ss_market_order_set · ss_market_wish_set · (안에서만) ss_market_student · ss_market_refund
--         request_alerts 는 20270101_2200 과 같고 market 만 더했다
--  [되돌리기] 20270101_2200 파일의 request_alerts() 부분을 다시 실행한 뒤
--   drop function if exists public.ss_market_home(), public.ss_market_buy(text, bigint, integer, uuid), public.ss_market_cancel(bigint),
--     public.ss_market_wish(text, text, text, text), public.ss_market_wish_drop(bigint), public.ss_market_manage(), public.ss_market_save(bigint, jsonb),
--     public.ss_market_order_set(bigint, text), public.ss_market_wish_set(bigint, text), public.ss_market_student(text), public.ss_market_refund(bigint);
--   alter table public.ss_market_products rename to ss_market_products_archived; alter table public.ss_market_orders rename to ss_market_orders_archived;
--   alter table public.ss_market_wishes rename to ss_market_wishes_archived;
--  여러 번 실행해도 안전.
-- ============================================================
begin;

create table if not exists public.ss_market_products (
  id bigint generated always as identity primary key,
  name text not null check (length(btrim(name)) between 1 and 80),
  price int not null check (price between 1 and 10000),
  note text not null default '' check (length(note) <= 500),
  link text not null default '' check (link = '' or link ~* '^https?://'),
  image text not null default '' check (image = '' or image ~* '^https://'),
  stock int check (stock >= 0),                 -- null = 수량을 정하지 않음
  on_sale boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ss_market_orders (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.ss_market_products (id),
  name text not null, price int not null, image text not null default '',   -- 살 때의 모습
  member_key text not null, child_name text not null default '',
  status text not null default 'new' check (status in ('new', 'ready', 'done', 'cancelled')),   -- 새로 삼 · 준비함 · 전해 줌 · 취소
  token uuid not null unique,                    -- 두 번 눌러도 한 번만
  talent_id bigint, refund_id bigint,            -- ss_talents.id
  by_user uuid, done_by uuid,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists ss_market_orders_member_idx on public.ss_market_orders (member_key, id desc);
create index if not exists ss_market_orders_status_idx on public.ss_market_orders (status);
create table if not exists public.ss_market_wishes (
  id bigint generated always as identity primary key,
  member_key text not null, child_name text not null default '',
  title text not null check (length(btrim(title)) between 1 and 80),
  link text not null default '' check (link = '' or link ~* '^https?://'),
  note text not null default '' check (length(note) <= 300),
  status text not null default 'open' check (status in ('open', 'added', 'closed', 'dropped')),  -- 새로 적음 · 상품으로 올림 · 확인함 · 아이가 뺌
  by_user uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists ss_market_wishes_member_idx on public.ss_market_wishes (member_key, id desc);
alter table public.ss_market_products enable row level security;   -- 정책 없음 = 함수로만
alter table public.ss_market_orders enable row level security;
alter table public.ss_market_wishes enable row level security;
revoke all on table public.ss_market_products, public.ss_market_orders, public.ss_market_wishes from anon, authenticated;

create or replace function public.ss_market_student(p_member text)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.gyojeok g where g.member_key = p_member and g.ss_role = any (public.ss_student_roles()))
$$;

-- 첫 화면: 살 수 있는 사람(본인 · 자녀)과 그 사람의 산 것 · 적은 것, 팔고 있는 상품
create or replace function public.ss_market_home()
returns json language plpgsql security definer stable set search_path = public as $$
begin
  if not public.ss_growth_viewer() then raise exception '교인만 볼 수 있습니다.' using errcode = '42501'; end if;
  return json_build_object('manager', public.is_ss_editor(),
    'products', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'price', p.price, 'note', p.note, 'link', p.link, 'image', p.image, 'stock', p.stock) order by p.id desc), '[]'::json)
                   from public.ss_market_products p where p.on_sale),
    'players', (select coalesce(json_agg(json_build_object('key', k.member_key, 'name', k.name, 'self', k.self, 'talents', public.play_talents_left(k.member_key),
        'orders', (select coalesce(json_agg(json_build_object('id', o.id, 'name', o.name, 'price', o.price, 'image', o.image, 'status', o.status, 'at', o.created_at) order by o.id desc), '[]'::json)
                     from (select * from public.ss_market_orders x where x.member_key = k.member_key order by x.id desc limit 50) o),
        'wishes', (select coalesce(json_agg(json_build_object('id', w.id, 'title', w.title, 'link', w.link, 'note', w.note, 'status', w.status) order by w.id desc), '[]'::json)
                     from (select * from public.ss_market_wishes x where x.member_key = k.member_key and x.status <> 'dropped' order by x.id desc limit 30) w)) order by k.self desc, k.name), '[]'::json)
      from public.ss_game_players() k where public.ss_market_student(k.member_key)));
end $$;

-- 사기. p_price = 화면에서 본 값(그사이 바뀌었으면 멈춘다)
create or replace function public.ss_market_buy(p_member text, p_product bigint, p_price integer, p_token uuid)
returns json language plpgsql security definer set search_path = public as $$
declare p public.ss_market_products; v_left int; v_name text; v_tid bigint; v_id bigint;
begin
  if not public.play_is_mine(p_member) then raise exception '본인이나 자녀의 달란트만 쓸 수 있습니다.' using errcode = '42501'; end if;
  if not public.ss_market_student(p_member) then raise exception '주일학교 학생만 살 수 있습니다.' using errcode = '42501'; end if;
  if p_token is null then raise exception '화면을 다시 열어 주세요.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('play_wallet:' || p_member));   -- 게임 머니와 같은 잠금
  select id into v_id from public.ss_market_orders where token = p_token and member_key = p_member;
  if found then return json_build_object('id', v_id, 'talents', public.play_talents_left(p_member)); end if;
  select * into p from public.ss_market_products where id = p_product for update;
  if not found or not p.on_sale then raise exception '지금은 팔지 않는 상품입니다.' using errcode = 'P0001'; end if;
  if p.stock = 0 then raise exception '다 팔렸습니다.' using errcode = 'P0001'; end if;
  if p.price is distinct from p_price then raise exception '값이 바뀌었습니다. 화면을 다시 열어 주세요.' using errcode = 'P0001'; end if;
  v_left := public.play_talents_left(p_member);
  if v_left < p.price then raise exception '달란트가 모자랍니다.' using errcode = 'P0001'; end if;
  select g.name into v_name from public.gyojeok g where g.member_key = p_member limit 1;
  insert into public.ss_talents (member_key, child_name, amount, reason, talent_date, created_by)
    values (p_member, v_name, -p.price, '달란트 마켓: ' || case when p.name like '%출석%' then '상품' else p.name end, public.kst_today(), '달란트 마켓') returning id into v_tid;
  insert into public.ss_market_orders (product_id, name, price, image, member_key, child_name, token, talent_id, by_user)
    values (p.id, p.name, p.price, p.image, p_member, coalesce(v_name, ''), p_token, v_tid, auth.uid()) returning id into v_id;
  update public.ss_market_products set stock = stock - 1 where id = p.id and stock is not null;
  return json_build_object('id', v_id, 'talents', v_left - p.price);
end $$;

-- 취소하고 달란트를 되돌린다(안에서만). 교사가 장부에서 그 줄을 이미 고쳤으면 남아 있는 만큼만
create or replace function public.ss_market_refund(p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare o public.ss_market_orders; v_amt int; v_rid bigint;
begin
  select * into o from public.ss_market_orders where id = p_order for update;
  if o.status not in ('new', 'ready') then raise exception '이미 끝난 것입니다.' using errcode = 'P0001'; end if;
  select -amount into v_amt from public.ss_talents where id = o.talent_id;
  if v_amt > 0 then
    insert into public.ss_talents (member_key, child_name, amount, reason, talent_date, created_by)
      values (o.member_key, o.child_name, v_amt, '달란트 마켓 취소: ' || case when o.name like '%출석%' then '상품' else o.name end, public.kst_today(), '달란트 마켓') returning id into v_rid;
  end if;
  update public.ss_market_orders set status = 'cancelled', refund_id = v_rid, done_by = auth.uid(), updated_at = now() where id = o.id;
  update public.ss_market_products set stock = stock + 1 where id = o.product_id and stock is not null;
end $$;

-- 아이 · 부모의 취소: 부장이 준비하기 전까지만
create or replace function public.ss_market_cancel(p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare o public.ss_market_orders;
begin
  select * into o from public.ss_market_orders where id = p_order for update;
  if not found or not public.play_is_mine(o.member_key) then raise exception '본인이나 자녀가 산 것만 취소할 수 있습니다.' using errcode = '42501'; end if;
  if o.status <> 'new' then raise exception '이미 준비한 상품이라 취소할 수 없습니다. 선생님께 말씀해 주세요.' using errcode = 'P0001'; end if;
  perform public.ss_market_refund(p_order);
end $$;

-- 갖고 싶은 것 적기
create or replace function public.ss_market_wish(p_member text, p_title text, p_link text, p_note text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public.play_is_mine(p_member) or not public.ss_market_student(p_member) then raise exception '주일학교 학생 본인이나 부모만 적을 수 있습니다.' using errcode = '42501'; end if;
  if coalesce(btrim(p_title), '') = '' or length(btrim(p_title)) > 80 then raise exception '갖고 싶은 것의 이름을 80자 안으로 적어 주세요.' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_link), '') <> '' and btrim(p_link) !~* '^https?://' then raise exception '링크는 http 로 시작해야 합니다.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('play_wallet:' || p_member));
  if (select count(*) from public.ss_market_wishes where member_key = p_member and status = 'open') >= 10 then raise exception '한 번에 열 개까지 적을 수 있습니다.' using errcode = 'P0001'; end if;
  insert into public.ss_market_wishes (member_key, child_name, title, link, note, by_user)
    values (p_member, coalesce((select g.name from public.gyojeok g where g.member_key = p_member limit 1), ''), btrim(p_title), coalesce(btrim(p_link), ''), left(coalesce(btrim(p_note), ''), 300), auth.uid())
    returning id into v_id;
  return v_id;
end $$;
create or replace function public.ss_market_wish_drop(p_wish bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.ss_market_wishes set status = 'dropped', updated_at = now() where id = p_wish and status = 'open' and public.play_is_mine(member_key);
  if not found then raise exception '뺄 수 없는 것입니다.' using errcode = 'P0001'; end if;
end $$;

-- 부장 화면
create or replace function public.ss_market_manage()
returns json language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_ss_editor() then raise exception '주일학교 부장만 볼 수 있습니다.' using errcode = '42501'; end if;
  return json_build_object(
    'products', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'price', p.price, 'note', p.note, 'link', p.link, 'image', p.image, 'stock', p.stock, 'on_sale', p.on_sale,
                    'sold', (select count(*) from public.ss_market_orders o where o.product_id = p.id and o.status <> 'cancelled')) order by p.on_sale desc, p.id desc), '[]'::json) from public.ss_market_products p),
    'orders', (select coalesce(json_agg(json_build_object('id', o.id, 'name', o.name, 'price', o.price, 'image', o.image, 'child', o.child_name, 'status', o.status, 'at', o.created_at,
                    'link', (select p.link from public.ss_market_products p where p.id = o.product_id)) order by o.id desc), '[]'::json)
                 from (select * from public.ss_market_orders x where x.status in ('new', 'ready') or x.id in (select y.id from public.ss_market_orders y where y.status in ('done', 'cancelled') order by y.updated_at desc limit 50)) o),
    'wishes', (select coalesce(json_agg(json_build_object('id', w.id, 'title', w.title, 'link', w.link, 'note', w.note, 'child', w.child_name, 'status', w.status, 'at', w.created_at) order by w.id desc), '[]'::json)
                 from (select * from public.ss_market_wishes x where x.status <> 'dropped' order by x.id desc limit 200) w));
end $$;

-- 상품 넣기(p_id null) · 고치기. p = {name, price, note, link, image, stock, on_sale, wish}
create or replace function public.ss_market_save(p_id bigint, p jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint := p_id; v_name text := btrim(coalesce(p ->> 'name', '')); v_price int; v_stock int; v_link text := btrim(coalesce(p ->> 'link', '')); v_image text := btrim(coalesce(p ->> 'image', ''));
begin
  if not public.is_ss_editor() then raise exception '주일학교 부장만 할 수 있습니다.' using errcode = '42501'; end if;
  if coalesce(p ->> 'price', '') !~ '^[0-9]{1,5}$' or (coalesce(p ->> 'stock', '') !~ '^[0-9]{0,5}$') then raise exception '달란트와 수량은 숫자로 적어 주세요.' using errcode = 'P0001'; end if;
  v_price := (p ->> 'price')::int; v_stock := nullif(p ->> 'stock', '')::int;
  if v_name = '' or length(v_name) > 80 then raise exception '상품 이름을 80자 안으로 적어 주세요.' using errcode = 'P0001'; end if;
  if v_price not between 1 and 10000 then raise exception '값은 1달란트부터 10000달란트까지입니다.' using errcode = 'P0001'; end if;
  if v_link <> '' and v_link !~* '^https?://' then raise exception '링크는 http 로 시작해야 합니다.' using errcode = 'P0001'; end if;
  if v_image <> '' and v_image !~* '^https://' then raise exception '사진 주소가 맞지 않습니다.' using errcode = 'P0001'; end if;
  if p_id is null then
    insert into public.ss_market_products (name, price, note, link, image, stock, on_sale, created_by)
      values (v_name, v_price, left(btrim(coalesce(p ->> 'note', '')), 500), v_link, v_image, v_stock, coalesce((p ->> 'on_sale')::boolean, true), auth.uid()) returning id into v_id;
  else
    update public.ss_market_products set name = v_name, price = v_price, note = left(btrim(coalesce(p ->> 'note', '')), 500), link = v_link, image = v_image, stock = v_stock,
      on_sale = coalesce((p ->> 'on_sale')::boolean, true), updated_at = now() where id = p_id;
    if not found then raise exception '없는 상품입니다.' using errcode = 'P0001'; end if;
  end if;
  if coalesce(p ->> 'wish', '') ~ '^[0-9]+$' then
    update public.ss_market_wishes set status = 'added', updated_at = now() where id = (p ->> 'wish')::bigint and status in ('open', 'closed');
  end if;
  return v_id;
end $$;

-- 산 것 처리: ready 준비함 · done 전해 줌 · cancelled 취소하고 달란트 돌려주기
create or replace function public.ss_market_order_set(p_order bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_ss_editor() then raise exception '주일학교 부장만 할 수 있습니다.' using errcode = '42501'; end if;
  if p_status = 'cancelled' then perform public.ss_market_refund(p_order); return; end if;
  if p_status is null or p_status not in ('ready', 'done') then raise exception '잘못된 값입니다.' using errcode = 'P0001'; end if;
  update public.ss_market_orders set status = p_status, done_by = auth.uid(), updated_at = now() where id = p_order and status in ('new', 'ready');
  if not found then raise exception '이미 끝난 것입니다.' using errcode = 'P0001'; end if;
end $$;
create or replace function public.ss_market_wish_set(p_wish bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_ss_editor() then raise exception '주일학교 부장만 할 수 있습니다.' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('open', 'closed') then raise exception '잘못된 값입니다.' using errcode = 'P0001'; end if;
  update public.ss_market_wishes set status = p_status, updated_at = now() where id = p_wish and status <> 'dropped';
end $$;

revoke all on function public.ss_market_student(text), public.ss_market_refund(bigint) from public, anon, authenticated;
revoke all on function public.ss_market_home(), public.ss_market_buy(text, bigint, integer, uuid), public.ss_market_cancel(bigint), public.ss_market_wish(text, text, text, text),
  public.ss_market_wish_drop(bigint), public.ss_market_manage(), public.ss_market_save(bigint, jsonb), public.ss_market_order_set(bigint, text), public.ss_market_wish_set(bigint, text) from public, anon;
grant execute on function public.ss_market_home(), public.ss_market_buy(text, bigint, integer, uuid), public.ss_market_cancel(bigint), public.ss_market_wish(text, text, text, text),
  public.ss_market_wish_drop(bigint), public.ss_market_manage(), public.ss_market_save(bigint, jsonb), public.ss_market_order_set(bigint, text), public.ss_market_wish_set(bigint, text) to authenticated;

create or replace function public.request_alerts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); v_admin boolean; v_fin boolean; v_meal boolean; v_fy int; r jsonb := '{}';
begin
  if u is null then return '[]'; end if;
  v_admin := exists (select 1 from public.admins a where a.uid = u);
  v_fin := public.is_finance();
  v_meal := v_admin or exists (select 1 from public.member_links l where l.user_id = u and l.can_fellowship);
  if v_fin then
    r := r || jsonb_build_object(
      'tax', (select count(*) from jsonb_array_elements(public.finance_tax_requests()) q where not exists (
                select 1 from public.donation_receipts d where d.status = 'issued' and d.fy = (q ->> 'fy')::int and (d.member_key = q ->> 'key' or q ->> 'key' = any (d.included_keys))
                  and d.issued_at >= (q ->> 'at')::timestamptz)),
      'env', (select count(*) from public.fin_env_reqs where status = 'open'),
      'missing', (select count(*) from public.fin_missing_reqs where status = 'open'),
      'petition', (select count(*) from public.fin_petitions where status = 'submitted'));
  end if;
  if v_admin then
    r := r || jsonb_build_object(
      'form', (select count(*) from public.app_entries e where e.status = 'active' and e.user_id <> u
                 and e.created_at > coalesce((select s.seen_at from public.request_alert_seen_at s where s.user_id = u and s.kind = 'form'), now() - interval '30 days')),
      'newcomer', (select count(*) from public.newcomer_requests where done_at is null),
      'match', (select count(*) from public.member_match_requests where status = '대기'),
      'report', (select count(*) from public.org_reports where status = '제출' and not hidden));
  end if;
  select f.fy into v_fy from public.mission_fy(null) f;
  if public.mission_staff(v_fy) then
    r := r || jsonb_build_object('mission', (select count(*) from public.mission_regular_members where status = '신청'));
  end if;
  if v_meal then
    r := r || jsonb_build_object('meal', (select count(*) from public.fellowship_signups e where e.cancelled_at is null and e.entered_by is null and e.user_id <> u
                 and e.created_at > coalesce((select s.seen_at from public.request_alert_seen_at s where s.user_id = u and s.kind = 'meal'), now() - interval '30 days')));
  end if;
  -- 달란트 마켓: 주일학교 부장에게 새로 산 것과 새로 적은 「갖고 싶은 것」
  if public.ss_my_role() = '부장' then
    r := r || jsonb_build_object('market', (select count(*) from public.ss_market_orders where status = 'new') + (select count(*) from public.ss_market_wishes where status = 'open'));
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('k', x.key, 'n', x.value::int) order by array_position(array['tax','env','form','newcomer','match','missing','petition','report','mission','meal','market'], x.key))
                     from jsonb_each_text(r) x where x.value <> '0'), '[]');
end $$;
revoke all on function public.request_alerts() from public, anon;
grant execute on function public.request_alerts() to authenticated;

notify pgrst, 'reload schema';
insert into public.schema_log(file) values ('20270103_0200_ss_market.sql') on conflict (file) do update set applied_at = now();
commit;
