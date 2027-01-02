-- ============================================================
-- 중등부 · 고등부 「소그룹 성경공부 모임」 (2027-01-02 담임목사 지시 · 설계안 승인)
--  "교재마다 QR, 찍고 로그인하면 출석과 입장" · "교사가 모임 시작을 눌러야" · "교사가 넘기면 학생 화면이 함께"
--   ss_group_lessons : 주차별 · 부서별 교재(장면 slides). status 초안 → 담임목사가 공개해야 교사에게 보인다
--   ss_group_rooms   : 모임 한 번(시작 · 지금 장면 · 마침). 시작하고 두 시간이 지나면 저절로 닫힌다
--   ss_group_entries : 입장한 학생(QR · 선생님 확인). 취소하면 cancelled_at
--   ss_group_answers : 학생이 적은 답 — 본인 · 자기 부서 교사 · 담임목사만 읽는다
--  함수 ss_group_home() · ss_group_enter() · ss_group_view() · ss_group_answer()
--       교사: ss_group_start() · ss_group_move() · ss_group_end() · ss_group_mark() · ss_group_show()   담임목사: ss_group_publish()
--  표는 화면에서 바로 읽고 쓰지 못한다(정책 없음) — 모두 위 함수로만. 교재 코드(QR)는 교사에게만 준다.
--  출석: 교재 날짜에 연 모임만 '출석' 달란트 한 줄을 넣는다 → 기존 트리거 ss_talent_attend 가 주일학교 출석을 적는다.
--        그날 이미 출석 달란트가 있으면 더 넣지 않는다. 다른 날 연 모임은 연습(출석 · 달란트 없음).
--  바로 알림: realtime.send 로 '바뀌었다'는 신호만 보낸다(내용 없음). 신호가 막혀도 화면이 몇 초마다 다시 읽는다.
--  교사 = gyojeok.ss_dept 에 그 부서가 있는 사람, 담임목사 = print_room_owners. 교적 매칭키가 바뀌면 rekey_member_more 가 함께 옮긴다.
--
--  [되돌리기 — DROP 대신 닫기]
--   update public.ss_group_lessons set status = '초안';      -- 교사 · 학생 화면에서 바로 사라진다
--   더 되돌리려면 js/layout.js 의 강의 목록 한 줄과 classroom.html 의 ss-group.js 를 빼고, 표 이름에 _archived 를 붙여 RENAME 한다.
--  여러 번 실행해도 안전.
-- ============================================================
begin;

create table if not exists public.ss_group_lessons (
  id          uuid primary key default gen_random_uuid(),
  dept        text not null check (dept in ('중등부', '고등부')),
  lesson_date date not null,
  title       text not null,
  scripture   text not null default '',
  code        text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  slides      jsonb not null default '[]'::jsonb check (jsonb_typeof(slides) = 'array'),
  status      text not null default '초안' check (status in ('초안', '공개')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (dept, lesson_date)
);
create table if not exists public.ss_group_rooms (
  id         uuid primary key default gen_random_uuid(),
  lesson_id  uuid not null references public.ss_group_lessons(id),
  room_date  date not null,
  practice   boolean not null default false,
  topic      text not null default ('ssg-' || gen_random_uuid()::text),
  cur        integer not null default 0,
  shown_id   bigint,
  started_by uuid,
  started_at timestamptz not null default now(),
  closes_at  timestamptz not null default now() + interval '2 hours',
  ended_at   timestamptz,
  unique (lesson_id, room_date)
);
create table if not exists public.ss_group_entries (
  id           bigint generated always as identity primary key,
  room_id      uuid not null references public.ss_group_rooms(id),
  member_key   text not null,
  user_id      uuid,
  method       text not null default 'qr' check (method in ('qr', 'teacher')),
  talent_id    bigint,
  entered_at   timestamptz not null default now(),
  cancelled_at timestamptz,
  unique (room_id, member_key)
);
create table if not exists public.ss_group_answers (
  id         bigint generated always as identity primary key,
  lesson_id  uuid not null references public.ss_group_lessons(id),
  no         integer not null,
  member_key text not null,
  choice     integer,
  body       text not null default '',
  updated_at timestamptz not null default now(),
  unique (lesson_id, no, member_key)
);
alter table public.ss_group_lessons enable row level security;
alter table public.ss_group_rooms   enable row level security;
alter table public.ss_group_entries enable row level security;
alter table public.ss_group_answers enable row level security;
revoke all on public.ss_group_lessons, public.ss_group_rooms, public.ss_group_entries, public.ss_group_answers from public, anon, authenticated;

-- ── 안에서만 쓰는 것 ──
create or replace function public.ss_group_pastor() returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.print_room_owners o where o.uid = auth.uid())
$$;
create or replace function public.ss_group_teaches(p_dept text) returns boolean language sql security definer stable set search_path = public as $$
  select public.ss_group_pastor() or exists (
    select 1 from public.member_links l join public.gyojeok g on g.member_key = l.member_key
     where l.user_id = auth.uid() and coalesce(l.member_key, '') <> ''
       and p_dept = any (regexp_split_to_array(coalesce(g.ss_dept, ''), '\s*,\s*')))
$$;
-- 본인 계정의 학생 매칭키(배우자 · 부모 계정은 아님)
create or replace function public.ss_group_me(p_dept text) returns text language sql security definer stable set search_path = public as $$
  select g.member_key from public.member_links l join public.gyojeok g on g.member_key = l.member_key
   where l.user_id = auth.uid() and coalesce(l.member_key, '') <> ''
     and g.ss_role = any (public.ss_student_roles()) and g.groups = p_dept limit 1
$$;
create or replace function public.ss_group_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Seoul')::date $$;
create or replace function public.ss_group_live(p_lesson uuid) returns public.ss_group_rooms language sql security definer stable set search_path = public as $$
  select r.* from public.ss_group_rooms r where r.lesson_id = p_lesson and r.ended_at is null and r.closes_at > now() order by r.started_at desc limit 1
$$;
create or replace function public.ss_group_held(p_lesson uuid) returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.ss_group_rooms r where r.lesson_id = p_lesson and not r.practice and (r.ended_at is not null or r.closes_at <= now()))
$$;
-- 신호만 보낸다: room(모두) · staff(교사 화면)
create or replace function public.ss_group_ping(p_topic text, p_event text) returns void language plpgsql security definer set search_path = public as $$
begin
  execute 'select realtime.send($1, $2, $3, false)' using jsonb_build_object('at', extract(epoch from clock_timestamp())), p_event, p_topic;
exception when others then null;   -- 신호가 안 가도 모임은 이어진다
end $$;

-- 입장 한 줄 + 출석 달란트 한 줄
create or replace function public.ss_group_join(p_room public.ss_group_rooms, p_key text, p_method text, p_uid uuid, p_by text)
returns void language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_tal bigint; v_name text;
begin
  perform pg_advisory_xact_lock(hashtext('ssg|' || p_key));
  insert into public.ss_group_entries (room_id, member_key, user_id, method) values (p_room.id, p_key, p_uid, p_method)
    on conflict (room_id, member_key) do update set cancelled_at = null, method = excluded.method, entered_at = now()
      where public.ss_group_entries.cancelled_at is not null
    returning id into v_id;
  if v_id is null or p_room.practice then return; end if;      -- 이미 들어와 있거나 연습
  if exists (select 1 from public.ss_talents t where t.member_key = p_key and t.talent_date = p_room.room_date and t.reason like '%출석%') then return; end if;
  select g.name into v_name from public.gyojeok g where g.member_key = p_key limit 1;
  insert into public.ss_talents (member_key, child_name, amount, reason, talent_date, created_by)
  values (p_key, v_name, coalesce((select i.amount from public.ss_talent_items i where i.name = '출석' order by i.id limit 1), 5), '출석', p_room.room_date, p_by)
  returning id into v_tal;
  update public.ss_group_entries set talent_id = v_tal where id = v_id;
end $$;

-- ── 목록 ──
create or replace function public.ss_group_home() returns jsonb language plpgsql security definer stable set search_path = public as $$
declare v_out jsonb := '[]'::jsonb; d text; v_t boolean; v_k text;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  foreach d in array array['중등부', '고등부'] loop
    v_t := public.ss_group_teaches(d); v_k := public.ss_group_me(d);
    continue when not v_t and v_k is null;
    v_out := v_out || jsonb_build_object('dept', d, 'teacher', v_t, 'lessons', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'date', l.lesson_date, 'title', l.title, 'scripture', l.scripture, 'status', l.status,
               'state', case when (public.ss_group_live(l.id)).id is not null then 'live' when public.ss_group_held(l.id) then 'done' else 'ready' end)
             order by l.lesson_date desc)
        from public.ss_group_lessons l
       where l.dept = d and (l.status = '공개' or public.ss_group_pastor())), '[]'::jsonb));
  end loop;
  return jsonb_build_object('ok', true, 'pastor', public.ss_group_pastor(), 'today', public.ss_group_today(), 'depts', v_out);
end $$;

-- ── QR 로 들어오기 ──
create or replace function public.ss_group_enter(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare l public.ss_group_lessons; r public.ss_group_rooms; v_k text; v_was boolean; v_base jsonb;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  select * into l from public.ss_group_lessons where code = lower(trim(coalesce(p_code, ''))) and status = '공개';
  if l.id is null then return jsonb_build_object('ok', true, 'state', 'none'); end if;
  v_base := jsonb_build_object('ok', true, 'dept', l.dept, 'date', l.lesson_date);
  v_k := public.ss_group_me(l.dept);
  if v_k is null then
    if public.ss_group_teaches(l.dept) then return v_base || jsonb_build_object('state', 'teacher', 'lesson', l.id); end if;
    return v_base || jsonb_build_object('state', case when public.ss_group_me('중등부') is not null or public.ss_group_me('고등부') is not null then 'dept' else 'unknown' end);
  end if;
  r := public.ss_group_live(l.id);
  if r.id is null then
    return v_base || jsonb_build_object('lesson', l.id, 'state', case when public.ss_group_held(l.id) then 'ended' else 'before' end);
  end if;
  if exists (select 1 from public.ss_group_entries e where e.room_id = r.id and e.member_key = v_k and e.cancelled_at is not null) then
    return v_base || jsonb_build_object('state', 'cancelled');
  end if;
  v_was := exists (select 1 from public.ss_group_entries e where e.room_id = r.id and e.member_key = v_k);
  if not v_was then
    perform public.ss_group_join(r, v_k, 'qr', auth.uid(), '소그룹 성경공부 QR');
    perform public.ss_group_ping(r.topic, 'staff');
  end if;
  return v_base || jsonb_build_object('state', 'in', 'lesson', l.id, 'first', not v_was);
end $$;

-- ── 한 모임 보기: 교사는 전체, 학생은 지금 장면만(끝난 뒤에는 전체) ──
create or replace function public.ss_group_view(p_lesson uuid, p_full boolean default true) returns jsonb
language plpgsql security definer stable set search_path = public as $$
declare l public.ss_group_lessons; r public.ss_group_rooms; v_k text; v_t boolean; v_in boolean; v_held boolean; v_room uuid; v_out jsonb; v_show text;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  select * into l from public.ss_group_lessons where id = p_lesson;
  if l.id is null or (l.status <> '공개' and not public.ss_group_pastor()) then return jsonb_build_object('ok', false, 'error', '교재를 찾지 못했습니다.'); end if;
  v_t := public.ss_group_teaches(l.dept); v_k := public.ss_group_me(l.dept);
  if not v_t and v_k is null then return jsonb_build_object('ok', false, 'error', l.dept || ' 교재입니다. 자기 부서의 교재만 볼 수 있습니다.'); end if;
  r := public.ss_group_live(l.id); v_held := public.ss_group_held(l.id);
  select a.body into v_show from public.ss_group_answers a where a.id = r.shown_id and a.lesson_id = l.id and a.no = r.cur;
  v_out := jsonb_build_object('ok', true, 'id', l.id, 'dept', l.dept, 'date', l.lesson_date, 'title', l.title, 'scripture', l.scripture,
    'status', l.status, 'teacher', v_t, 'pastor', public.ss_group_pastor(), 'total', jsonb_array_length(l.slides),
    'state', case when r.id is not null then 'live' when v_held then 'done' else 'ready' end,
    'practice', coalesce(r.practice, l.lesson_date <> public.ss_group_today()), 'cur', coalesce(r.cur, 0), 'shown', v_show);

  if v_t then
    select x.id into v_room from public.ss_group_rooms x where x.lesson_id = l.id order by (x.id = r.id) desc nulls last, x.practice, x.started_at desc limit 1;
    v_out := v_out || jsonb_build_object('topic', r.topic, 'code', l.code, 'shownId', case when v_show is not null then r.shown_id end,
      'students', coalesce((select jsonb_agg(jsonb_build_object('key', g.member_key, 'name', g.name, 'at', e.entered_at, 'method', e.method) order by e.entered_at nulls last, g.name)
         from public.gyojeok g left join public.ss_group_entries e on e.room_id = v_room and e.member_key = g.member_key and e.cancelled_at is null
        where g.groups = l.dept and g.ss_role = any (public.ss_student_roles()) and coalesce(g.member_key, '') <> ''), '[]'::jsonb),
      'answers', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'no', a.no, 'name', g.name, 'choice', a.choice, 'body', a.body) order by a.updated_at)
         from public.ss_group_answers a join lateral (select g.name from public.gyojeok g where g.member_key = a.member_key limit 1) g on true where a.lesson_id = l.id), '[]'::jsonb));
    if p_full then v_out := v_out || jsonb_build_object('slides', l.slides); end if;
    return v_out;
  end if;

  v_in := r.id is not null and exists (select 1 from public.ss_group_entries e where e.room_id = r.id and e.member_key = v_k and e.cancelled_at is null);
  v_out := v_out || jsonb_build_object('entered', v_in,
    'attended', exists (select 1 from public.ss_group_entries e join public.ss_group_rooms x on x.id = e.room_id
                         where x.lesson_id = l.id and not x.practice and e.member_key = v_k and e.cancelled_at is null),
    'mine', coalesce((select jsonb_object_agg(a.no::text, jsonb_build_object('choice', a.choice, 'body', a.body)) from public.ss_group_answers a where a.lesson_id = l.id and a.member_key = v_k), '{}'::jsonb));
  if v_in then
    v_out := v_out || jsonb_build_object('topic', r.topic, 'slide', (l.slides -> r.cur) - 'note');
  elsif r.id is null and v_held then
    v_out := v_out || jsonb_build_object('slides', (select coalesce(jsonb_agg(s - 'note' order by n), '[]'::jsonb) from jsonb_array_elements(l.slides) with ordinality as t(s, n)));
  else
    v_out := v_out - 'shown';
  end if;
  return v_out;
end $$;

-- ── 학생 답 ──
create or replace function public.ss_group_answer(p_lesson uuid, p_no integer, p_choice integer, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.ss_group_lessons; r public.ss_group_rooms; v_k text; s jsonb; v_body text := left(trim(coalesce(p_body, '')), 1000);
begin
  select * into l from public.ss_group_lessons where id = p_lesson and status = '공개';
  v_k := public.ss_group_me(l.dept); r := public.ss_group_live(l.id);
  if l.id is null or v_k is null then return jsonb_build_object('ok', false, 'error', '자기 부서의 교재에만 답할 수 있습니다.'); end if;
  if r.id is null or not exists (select 1 from public.ss_group_entries e where e.room_id = r.id and e.member_key = v_k and e.cancelled_at is null) then
    return jsonb_build_object('ok', false, 'error', '모임 중에만 답을 보낼 수 있습니다.');
  end if;
  s := l.slides -> p_no;
  if p_no < 0 or s is null then return jsonb_build_object('ok', false, 'error', '질문을 찾지 못했습니다.'); end if;
  if s ->> 't' = 'choice' then
    if p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(s -> 'options') then return jsonb_build_object('ok', false, 'error', '답을 골라 주세요.'); end if;
    v_body := '';
  elsif s ->> 't' = 'ask' then
    if v_body = '' then return jsonb_build_object('ok', false, 'error', '답을 적어 주세요.'); end if;
    p_choice := null;
  else return jsonb_build_object('ok', false, 'error', '답을 받는 장면이 아닙니다.');
  end if;
  insert into public.ss_group_answers (lesson_id, no, member_key, choice, body) values (l.id, p_no, v_k, p_choice, v_body)
    on conflict (lesson_id, no, member_key) do update set choice = excluded.choice, body = excluded.body, updated_at = now();
  -- 함께 보던 답을 고쳐 쓰면 선생님이 다시 고를 때까지 내린다
  update public.ss_group_rooms x set shown_id = null where x.id = r.id and x.shown_id = (select a.id from public.ss_group_answers a where a.lesson_id = l.id and a.no = p_no and a.member_key = v_k);
  perform public.ss_group_ping(r.topic, case when found then 'room' else 'staff' end);
  return jsonb_build_object('ok', true);
end $$;

-- ── 교사 ──
create or replace function public.ss_group_start(p_lesson uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare l public.ss_group_lessons; d date := public.ss_group_today();
begin
  select * into l from public.ss_group_lessons where id = p_lesson;
  if l.id is null or not public.ss_group_teaches(l.dept) then return jsonb_build_object('ok', false, 'error', '담당 부서의 모임만 시작할 수 있습니다.'); end if;
  if l.status <> '공개' then return jsonb_build_object('ok', false, 'error', '담임목사님이 교재를 공개한 뒤에 시작할 수 있습니다.'); end if;
  if jsonb_array_length(l.slides) = 0 then return jsonb_build_object('ok', false, 'error', '교재에 장면이 없습니다.'); end if;
  if (public.ss_group_live(l.id)).id is null then
    insert into public.ss_group_rooms (lesson_id, room_date, practice, started_by) values (l.id, d, d <> l.lesson_date, auth.uid())
      on conflict (lesson_id, room_date) do update set ended_at = null, closes_at = now() + interval '2 hours';
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ss_group_room_of(p_lesson uuid) returns public.ss_group_rooms language plpgsql security definer stable set search_path = public as $$
declare r public.ss_group_rooms; v_dept text;
begin
  select dept into v_dept from public.ss_group_lessons where id = p_lesson;
  if v_dept is null or not public.ss_group_teaches(v_dept) then raise exception '담당 부서의 모임이 아닙니다.' using errcode = '42501'; end if;
  r := public.ss_group_live(p_lesson);
  if r.id is null then raise exception '모임이 열려 있지 않습니다.' using errcode = 'P0001'; end if;
  return r;
end $$;

create or replace function public.ss_group_move(p_lesson uuid, p_no integer) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.ss_group_rooms := public.ss_group_room_of(p_lesson);
begin
  update public.ss_group_rooms x set cur = least(greatest(p_no, 0), (select jsonb_array_length(l.slides) - 1 from public.ss_group_lessons l where l.id = p_lesson)), shown_id = null where x.id = r.id;
  perform public.ss_group_ping(r.topic, 'room');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ss_group_end(p_lesson uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.ss_group_rooms := public.ss_group_room_of(p_lesson);
begin
  update public.ss_group_rooms set ended_at = now(), shown_id = null where id = r.id;
  perform public.ss_group_ping(r.topic, 'room');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ss_group_mark(p_lesson uuid, p_key text, p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.ss_group_rooms := public.ss_group_room_of(p_lesson); v_tal bigint; v_by text;
begin
  if not exists (select 1 from public.gyojeok g join public.ss_group_lessons l on l.id = p_lesson where g.member_key = p_key and g.groups = l.dept and g.ss_role = any (public.ss_student_roles())) then
    return jsonb_build_object('ok', false, 'error', '이 부서의 학생이 아닙니다.');
  end if;
  if p_on then
    select coalesce(nullif(l.member_name, ''), '교사') into v_by from public.member_links l where l.user_id = auth.uid();
    perform public.ss_group_join(r, p_key, 'teacher', null, coalesce(v_by, '교사'));
  else
    select talent_id into v_tal from public.ss_group_entries where room_id = r.id and member_key = p_key and cancelled_at is null;
    update public.ss_group_entries set cancelled_at = now(), talent_id = null where room_id = r.id and member_key = p_key and cancelled_at is null;
    -- 이 모임이 넣은 출석 달란트만 거둔다(교사가 따로 준 것은 그대로)
    if v_tal is not null then delete from public.ss_talents where id = v_tal and member_key = p_key and reason = '출석' and talent_date = r.room_date; end if;
  end if;
  perform public.ss_group_ping(r.topic, 'room');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ss_group_show(p_lesson uuid, p_answer bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.ss_group_rooms := public.ss_group_room_of(p_lesson);
begin
  update public.ss_group_rooms set shown_id = (select a.id from public.ss_group_answers a where a.id = p_answer and a.lesson_id = p_lesson and a.no = r.cur and a.body <> '') where id = r.id;
  perform public.ss_group_ping(r.topic, 'room');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ss_group_publish(p_lesson uuid, p_open boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.ss_group_pastor() then return jsonb_build_object('ok', false, 'error', '담임목사님만 공개할 수 있습니다.'); end if;
  update public.ss_group_lessons set status = case when p_open then '공개' else '초안' end, updated_at = now() where id = p_lesson;
  return jsonb_build_object('ok', found);
end $$;

-- ── 권한 ──
revoke all on function public.ss_group_pastor(), public.ss_group_teaches(text), public.ss_group_me(text), public.ss_group_today(), public.ss_group_live(uuid), public.ss_group_held(uuid),
  public.ss_group_ping(text, text), public.ss_group_join(public.ss_group_rooms, text, text, uuid, text), public.ss_group_room_of(uuid) from public, anon, authenticated;
revoke all on function public.ss_group_home(), public.ss_group_enter(text), public.ss_group_view(uuid, boolean), public.ss_group_answer(uuid, integer, integer, text), public.ss_group_start(uuid),
  public.ss_group_move(uuid, integer), public.ss_group_end(uuid), public.ss_group_mark(uuid, text, boolean), public.ss_group_show(uuid, bigint), public.ss_group_publish(uuid, boolean) from public, anon, authenticated;
grant execute on function public.ss_group_home(), public.ss_group_enter(text), public.ss_group_view(uuid, boolean), public.ss_group_answer(uuid, integer, integer, text), public.ss_group_start(uuid),
  public.ss_group_move(uuid, integer), public.ss_group_end(uuid), public.ss_group_mark(uuid, text, boolean), public.ss_group_show(uuid, bigint), public.ss_group_publish(uuid, boolean) to authenticated;

insert into public.schema_log(file) values ('20270102_1800_ss_group_study.sql') on conflict (file) do update set applied_at = now();
commit;
notify pgrst, 'reload schema';
