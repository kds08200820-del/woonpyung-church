-- ============================================================
--  강의실 「QT 학교」 — 수강신청 · 편별 영상과 퀴즈 · 자료 (2026-12-27 담임목사 요청)
--
--  4주 과정, 매주 7편씩 28편. 완성되는 편부터 하나씩 공개한다. 영상을 끝까지 본 뒤 그 편의 퀴즈를 하나 푼다.
--
--  [무엇]
--    · qts_settings : 과정을 보일지(is_open) · 신청 방식(enroll_mode: open = 신청 즉시 수강 | approve = 관리자 승인 뒤 수강)
--    · qts_enroll   : 수강신청(한 사람 한 줄)
--    · qts_lessons  : 편(1~28) — 제목 · 소개 · 영상 파일 · 퀴즈(정답 포함)
--    · qts_files    : 교재 · 과제지 PDF
--    · qts_progress : 사람마다 본 편 · 퀴즈 결과
--    표는 모두 직접 읽기 · 쓰기를 막고 아래 함수로만 다룬다(정답과 영상 자리가 브라우저에 새지 않게).
--    · file_access  : 지키는 폴더 resources/ 에 QT 학교 파일 규칙을 더한다. 영상 · 자료는 수강 중인 사람과 관리자만
--                     6시간짜리 서명 주소를 받는다. 다른 폴더와 자료실 규칙은 20261211_1130 그대로.
--                     (이미 있는 폴더를 써서 파일 워커는 다시 배포하지 않아도 된다.)
--  [안전] 새 표 5개와 함수만 더한다. 기존 표의 자료는 바꾸지 않는다. 두 번 실행해도 같다.
--  필요한 것: 20261211_1130_teacher_res_teachers_only.sql
--
--  [되돌리는 방법] (지우지 않고 숨기기만)
--    update public.qts_settings set is_open = false;                       -- 성도 화면에서 사라진다
--    supabase/20261211_1130_teacher_res_teachers_only.sql 을 다시 실행     -- file_access 를 앞의 것으로
-- ============================================================
begin;

create table if not exists public.qts_settings (
  id          boolean primary key default true check (id),
  is_open     boolean not null default false,
  enroll_mode text    not null default 'open' check (enroll_mode in ('open', 'approve')),
  updated_at  timestamptz not null default now()
);
insert into public.qts_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.qts_enroll (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  status     text not null check (status in ('pending', 'active', 'stopped')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);

create table if not exists public.qts_lessons (
  no           integer primary key check (no between 1 and 28),
  title        text not null default '',
  summary      text not null default '',
  video_key    text,
  quiz_q       text,
  quiz_o       jsonb,                 -- 보기(저장할 때 서버가 순서를 섞는다)
  quiz_a       integer,               -- 정답 번호(0부터) — 관리자 함수와 채점 함수만 읽는다
  quiz_ex      text,
  published_at timestamptz,
  updated_at   timestamptz not null default now()
);

create table if not exists public.qts_files (
  id           bigint generated always as identity primary key,
  week         integer check (week between 1 and 4),    -- 비어 있으면 과정 전체(교재)
  title        text not null,
  file_name    text not null unique,                    -- 같은 이름으로 다시 올리면 바꿔 끼운다
  file_key     text not null,
  published_at timestamptz,
  updated_at   timestamptz not null default now()
);

create table if not exists public.qts_progress (
  user_id    uuid not null references auth.users (id) on delete cascade,
  no         integer not null references public.qts_lessons (no),
  watched_at timestamptz not null default now(),
  tries      integer not null default 0,
  passed_at  timestamptz,
  primary key (user_id, no)
);

alter table public.qts_settings enable row level security;
alter table public.qts_enroll   enable row level security;
alter table public.qts_lessons  enable row level security;
alter table public.qts_files    enable row level security;
alter table public.qts_progress enable row level security;
revoke all on public.qts_settings, public.qts_enroll, public.qts_lessons, public.qts_files, public.qts_progress from public, anon, authenticated;

-- ── 권한 ──
create or replace function public.qts_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.uid = auth.uid())
$$;
-- 지금 강의를 볼 수 있는가: 관리자이거나, 과정이 열려 있고 수강 중
create or replace function public.qts_can_study() returns boolean
language sql stable security definer set search_path = public as $$
  select public.qts_is_admin()
      or (exists (select 1 from public.qts_settings s where s.is_open)
          and exists (select 1 from public.qts_enroll e where e.user_id = auth.uid() and e.status = 'active'))
$$;
-- 이 파일을 볼 수 있는가(file_access 가 묻는다)
create or replace function public.qts_can_file(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.qts_can_study()
     and (exists (select 1 from public.qts_lessons l where l.video_key = p_key and l.published_at is not null)
       or exists (select 1 from public.qts_files f where f.file_key = p_key and f.published_at is not null))
$$;

-- ── 화면에 필요한 것 한 번에(로그인 전에도 부른다) ──
create or replace function public.qts_state() returns json
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_admin boolean := public.qts_is_admin(); v_can boolean := public.qts_can_study(); s public.qts_settings;
begin
  select * into s from public.qts_settings;
  if not s.is_open and not v_admin then return json_build_object('ok', true, 'open', false); end if;
  return json_build_object('ok', true, 'open', s.is_open, 'admin', v_admin, 'mode', s.enroll_mode, 'can', v_can,
    'status', (select e.status from public.qts_enroll e where e.user_id = v_uid),
    'lessons', coalesce((select json_agg(json_build_object('no', l.no, 'title', l.title, 'summary', l.summary,
          'key', case when v_can then l.video_key end, 'published', l.published_at is not null,
          'quiz', case when v_admin then l.quiz_q is not null end,
          'watched', p.no is not null, 'tries', coalesce(p.tries, 0), 'passed', p.passed_at is not null) order by l.no)
        from public.qts_lessons l left join public.qts_progress p on p.no = l.no and p.user_id = v_uid
       where l.published_at is not null or v_admin), '[]'::json),
    'files', coalesce((select json_agg(json_build_object('id', f.id, 'week', f.week, 'title', f.title, 'name', f.file_name,
          'key', case when v_can then f.file_key end, 'published', f.published_at is not null) order by f.week nulls first, f.title)
        from public.qts_files f where f.published_at is not null or v_admin), '[]'::json));
end $$;

-- ── 수강신청 ──
create or replace function public.qts_apply() returns json
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); s public.qts_settings; v_status text;
begin
  if v_uid is null then return json_build_object('ok', false, 'error', '로그인한 뒤 신청할 수 있습니다.'); end if;
  select * into s from public.qts_settings;
  if not s.is_open and not public.qts_is_admin() then return json_build_object('ok', false, 'error', '아직 신청을 받지 않습니다.'); end if;
  insert into public.qts_enroll (user_id, status, decided_at)
  values (v_uid, case s.enroll_mode when 'open' then 'active' else 'pending' end, case s.enroll_mode when 'open' then now() end)
  on conflict (user_id) do nothing;                      -- 이미 신청했거나 관리자가 멈춘 것은 그대로
  select e.status into v_status from public.qts_enroll e where e.user_id = v_uid;
  return json_build_object('ok', true, 'status', v_status);
end $$;

-- ── 영상을 끝까지 봄 → 퀴즈가 열린다 ──
create or replace function public.qts_watched(p_no integer) returns json
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.qts_can_study() then return json_build_object('ok', false, 'error', '수강신청을 한 뒤 볼 수 있습니다.'); end if;
  if not exists (select 1 from public.qts_lessons l where l.no = p_no and l.published_at is not null) then
    return json_build_object('ok', false, 'error', '아직 올라오지 않은 강의입니다.');
  end if;
  insert into public.qts_progress (user_id, no) values (auth.uid(), p_no) on conflict (user_id, no) do nothing;
  return json_build_object('ok', true);
end $$;

-- 퀴즈 문제(정답은 보내지 않는다)
create or replace function public.qts_quiz(p_no integer) returns json
language plpgsql stable security definer set search_path = public as $$
declare l public.qts_lessons; p public.qts_progress;
begin
  if auth.uid() is null or not public.qts_can_study() then return json_build_object('ok', false, 'error', '수강신청을 한 뒤 풀 수 있습니다.'); end if;
  select * into p from public.qts_progress x where x.user_id = auth.uid() and x.no = p_no;
  if not found then return json_build_object('ok', false, 'why', 'watch', 'error', '영상을 끝까지 본 뒤 풀 수 있습니다.'); end if;
  select * into l from public.qts_lessons x where x.no = p_no and x.published_at is not null and x.quiz_q is not null;
  if not found then return json_build_object('ok', false, 'error', '퀴즈를 준비하고 있습니다.'); end if;
  return json_build_object('ok', true, 'q', l.quiz_q, 'o', l.quiz_o, 'passed', p.passed_at is not null,
    'a', case when p.passed_at is not null then l.quiz_a end, 'ex', case when p.passed_at is not null then l.quiz_ex end);
end $$;

-- 채점(서버) — 맞히면 풀이를 보여 주고 그 편을 마친다. 틀리면 정답을 알려 주지 않고 다시 풀게 한다
create or replace function public.qts_answer(p_no integer, p_pick integer) returns json
language plpgsql security definer set search_path = public as $$
declare l public.qts_lessons; p public.qts_progress;
begin
  if auth.uid() is null or not public.qts_can_study() then return json_build_object('ok', false, 'error', '수강신청을 한 뒤 풀 수 있습니다.'); end if;
  select * into p from public.qts_progress x where x.user_id = auth.uid() and x.no = p_no for update;
  if not found then return json_build_object('ok', false, 'why', 'watch', 'error', '영상을 끝까지 본 뒤 풀 수 있습니다.'); end if;
  select * into l from public.qts_lessons x where x.no = p_no and x.published_at is not null and x.quiz_q is not null;
  if not found then return json_build_object('ok', false, 'error', '퀴즈를 준비하고 있습니다.'); end if;
  if p_pick is null or p_pick < 0 or p_pick >= jsonb_array_length(l.quiz_o) then return json_build_object('ok', false, 'error', '답을 골라 주십시오.'); end if;
  if p.passed_at is null then
    update public.qts_progress x set tries = x.tries + 1, passed_at = case when p_pick = l.quiz_a then now() end
     where x.user_id = auth.uid() and x.no = p_no;
  end if;
  if p_pick = l.quiz_a then return json_build_object('ok', true, 'right', true, 'ex', l.quiz_ex); end if;
  return json_build_object('ok', true, 'right', false);
end $$;

-- ── 관리자 ──
-- 편 저장: p_info = 영상 쪽이 보내는 qt-01.json 그대로, p_key = 올린 영상 자리. 비워 둔 쪽은 바꾸지 않는다
--   p_info: {"ch":1,"week":1,"title":"…","summary":"…","q":"…","o":["정답","…"],"ex":"…"} 또는 {"ox":true,"a":true|false}
create or replace function public.qts_admin_lesson(p_no integer, p_info jsonb default null, p_key text default null) returns json
language plpgsql security definer set search_path = public as $$
declare v_o jsonb; v_a integer; v_right text;
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  if p_no is null or p_no not between 1 and 28 then return json_build_object('ok', false, 'error', '편 번호는 1부터 28까지입니다.'); end if;
  if p_key is not null and p_key !~ '^resources/[0-9a-f-]{36}/[A-Za-z0-9._-]+\.mp4$' then return json_build_object('ok', false, 'error', '영상 파일 자리가 올바르지 않습니다.'); end if;
  if p_info is not null then
    if coalesce(p_info ->> 'ch', '') <> p_no::text then return json_build_object('ok', false, 'error', '파일 이름의 편 번호와 내용의 편 번호(ch)가 다릅니다.'); end if;
    if p_info ? 'week' and p_info ->> 'week' <> ((p_no - 1) / 7 + 1)::text then return json_build_object('ok', false, 'error', '주차(week)가 편 번호와 맞지 않습니다.'); end if;
    if btrim(coalesce(p_info ->> 'title', '')) = '' then return json_build_object('ok', false, 'error', '제목(title)이 없습니다.'); end if;
    if btrim(coalesce(p_info ->> 'q', '')) = '' then return json_build_object('ok', false, 'error', '퀴즈 문제(q)가 없습니다.'); end if;
    if p_info -> 'ox' = 'true'::jsonb then
      if coalesce(jsonb_typeof(p_info -> 'a'), '') <> 'boolean' then return json_build_object('ok', false, 'error', 'O/X 정답(a)은 true 또는 false 여야 합니다.'); end if;
      v_o := '["O","X"]'::jsonb;
      v_a := case when p_info -> 'a' = 'true'::jsonb then 0 else 1 end;
    else
      if coalesce(jsonb_typeof(p_info -> 'o'), '') <> 'array' then return json_build_object('ok', false, 'error', '보기(o)가 없습니다.'); end if;
      if jsonb_array_length(p_info -> 'o') not between 2 and 5
         or exists (select 1 from jsonb_array_elements(p_info -> 'o') x where jsonb_typeof(x) <> 'string' or btrim(x #>> '{}') = '')
         or (select count(distinct x) from jsonb_array_elements_text(p_info -> 'o') x) <> jsonb_array_length(p_info -> 'o') then
        return json_build_object('ok', false, 'error', '보기(o)는 서로 다른 글 2~5개여야 합니다.');
      end if;
      v_right := p_info -> 'o' ->> 0;                    -- 첫 번째가 정답 → 섞은 뒤 자리를 다시 찾는다
      select jsonb_agg(x order by random()) into v_o from jsonb_array_elements_text(p_info -> 'o') x;
      select (i - 1)::integer into v_a from jsonb_array_elements_text(v_o) with ordinality t(x, i) where x = v_right;
    end if;
  end if;
  insert into public.qts_lessons (no) values (p_no) on conflict (no) do nothing;
  update public.qts_lessons l set
      title   = case when p_info is null then l.title else btrim(p_info ->> 'title') end,
      summary = case when p_info is null then l.summary else btrim(coalesce(p_info ->> 'summary', '')) end,
      quiz_q  = case when p_info is null then l.quiz_q else btrim(p_info ->> 'q') end,
      quiz_o  = coalesce(v_o, l.quiz_o),
      quiz_a  = coalesce(v_a, l.quiz_a),
      quiz_ex = case when p_info is null then l.quiz_ex else btrim(coalesce(p_info ->> 'ex', '')) end,
      video_key = coalesce(p_key, l.video_key), updated_at = now()
   where l.no = p_no;
  return json_build_object('ok', true);
end $$;

create or replace function public.qts_admin_file(p_name text, p_title text, p_week integer, p_key text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  if btrim(coalesce(p_name, '')) = '' or btrim(coalesce(p_title, '')) = '' or coalesce(p_key, '') !~ '^resources/[0-9a-f-]{36}/[A-Za-z0-9._-]+\.pdf$'
     or (p_week is not null and p_week not between 1 and 4) then
    return json_build_object('ok', false, 'error', '자료 정보가 올바르지 않습니다.');
  end if;
  insert into public.qts_files (week, title, file_name, file_key) values (p_week, btrim(p_title), btrim(p_name), p_key)
  on conflict (file_name) do update set week = excluded.week, title = excluded.title, file_key = excluded.file_key, updated_at = now();
  return json_build_object('ok', true);
end $$;

-- 공개 / 내리기: p_what = lesson(편 번호) | file(자료 번호)
create or replace function public.qts_admin_publish(p_what text, p_id bigint, p_on boolean) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  if p_what = 'lesson' then
    if p_on and not exists (select 1 from public.qts_lessons l where l.no = p_id and l.video_key is not null and l.quiz_q is not null) then
      return json_build_object('ok', false, 'error', '영상과 퀴즈가 모두 있어야 공개할 수 있습니다.');
    end if;
    update public.qts_lessons l set published_at = case when p_on then coalesce(l.published_at, now()) end where l.no = p_id;
  elsif p_what = 'file' then
    update public.qts_files f set published_at = case when p_on then coalesce(f.published_at, now()) end where f.id = p_id;
  else
    return json_build_object('ok', false, 'error', '알 수 없는 요청입니다.');
  end if;
  return json_build_object('ok', true);
end $$;

-- 과정 보이기 · 신청 방식. 'open' 으로 바꾸면 기다리던 신청도 바로 수강으로 넘어간다
create or replace function public.qts_admin_settings(p_open boolean default null, p_mode text default null) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  if p_mode is not null and p_mode not in ('open', 'approve') then return json_build_object('ok', false, 'error', '신청 방식이 올바르지 않습니다.'); end if;
  update public.qts_settings set is_open = coalesce(p_open, is_open), enroll_mode = coalesce(p_mode, enroll_mode), updated_at = now() where id;
  if p_mode = 'open' then
    update public.qts_enroll set status = 'active', decided_at = now(), decided_by = auth.uid() where status = 'pending';
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.qts_admin_people() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 볼 수 있습니다.'); end if;
  return json_build_object('ok', true, 'people', coalesce((
    select json_agg(json_build_object('id', e.user_id, 'status', e.status, 'at', e.created_at,
        'name', coalesce((select nullif(btrim(m.member_name), '') from public.member_links m where m.user_id = e.user_id limit 1),
                         (select nullif(btrim(p.name), '') from public.profiles p where p.id = e.user_id), '(이름 없음)'),
        'passed', (select count(*) from public.qts_progress g where g.user_id = e.user_id and g.passed_at is not null))
      order by (e.status = 'pending') desc, e.created_at desc)
    from public.qts_enroll e), '[]'::json));
end $$;

create or replace function public.qts_admin_enroll(p_user uuid, p_status text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  if p_status is null or p_status not in ('active', 'stopped') then return json_build_object('ok', false, 'error', '상태가 올바르지 않습니다.'); end if;
  update public.qts_enroll set status = p_status, decided_at = now(), decided_by = auth.uid() where user_id = p_user;
  if not found then return json_build_object('ok', false, 'error', '신청을 찾을 수 없습니다.'); end if;
  return json_build_object('ok', true);
end $$;

-- ── 파일 보기 권한: 자료실 폴더에 QT 학교 파일을 더한다(나머지는 20261211_1130 그대로) ──
create or replace function public.file_access(p_keys text[])
returns text[] language plpgsql stable security invoker set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_out   text[] := '{}';
  v_fin   boolean;
  v_admin boolean;
  k       text;
  f       text;
begin
  if v_uid is null or p_keys is null then return v_out; end if;
  v_fin   := coalesce(public.is_finance(), false);
  v_admin := exists (select 1 from public.admins a where a.uid = v_uid);
  foreach k in array p_keys[1:300] loop
    continue when k is null or k = '' or char_length(k) > 300 or position('..' in k) > 0 or split_part(k, '/', 3) = '';   -- 폴더/올린 사람/파일 이름
    f := split_part(k, '/', 1);
    if split_part(k, '/', 2) = v_uid::text then
      v_out := v_out || k;
    elsif f in ('gyojeok', 'financereceipt', 'churchseal') then
      if v_fin then v_out := v_out || k; end if;
    elsif f = 'affairsdocuments' then
      if v_admin then v_out := v_out || k; end if;
    elsif f = 'archive' then
      if v_admin or exists (select 1 from public.member_files m
                             where m.file_key = k or position('/f/' || k in coalesce(m.file_url, '')) > 0) then
        v_out := v_out || k;
      end if;
    elsif f = 'resources' then
      -- 2026-12-11: 그 파일을 가리키는 자료실 줄이 내게 보일 때만(교사자료실 줄은 교사 · 관리자에게만 보인다)
      -- 2026-12-27: 또는 QT 학교의 공개된 영상 · 자료이고 내가 수강 중일 때
      if v_admin or exists (select 1 from public.resources r
                             where right(r.path, char_length(k) + 3) = '/f/' || k)
         or public.qts_can_file(k) then
        v_out := v_out || k;
      end if;
    end if;
  end loop;
  return v_out;
end $$;

-- ── 실행 권한 ──
revoke all on function public.qts_is_admin(), public.qts_can_study(), public.qts_can_file(text), public.qts_state(), public.qts_apply(),
  public.qts_watched(integer), public.qts_quiz(integer), public.qts_answer(integer, integer), public.qts_admin_lesson(integer, jsonb, text),
  public.qts_admin_file(text, text, integer, text), public.qts_admin_publish(text, bigint, boolean), public.qts_admin_settings(boolean, text),
  public.qts_admin_people(), public.qts_admin_enroll(uuid, text), public.file_access(text[]) from public, anon;
grant execute on function public.qts_can_file(text), public.qts_state(), public.qts_apply(),
  public.qts_watched(integer), public.qts_quiz(integer), public.qts_answer(integer, integer), public.qts_admin_lesson(integer, jsonb, text),
  public.qts_admin_file(text, text, integer, text), public.qts_admin_publish(text, bigint, boolean), public.qts_admin_settings(boolean, text),
  public.qts_admin_people(), public.qts_admin_enroll(uuid, text), public.file_access(text[]) to authenticated;
grant execute on function public.qts_state() to anon;   -- 로그인 전 첫 화면: 과정이 열려 있는지와 공개된 제목만

insert into public.schema_log(file) values ('20261227_1000_qt_school.sql') on conflict (file) do update set applied_at = now();
commit;

notify pgrst, 'reload schema';

-- ── 실행 뒤 확인(이름 · 건수만) ──
--   select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'qts\_%';   -- 5
--   select position('qts_can_file' in prosrc) > 0 from pg_proc where proname = 'file_access';                     -- true
