-- ============================================================
--  강의실 「QT 학교」 — 개설 · 공지 · 수강신청 · 허락 · 수강(영상 · 퀴즈 · 과제) · 수료증 (2026-12-27 담임목사 요청)
--
--  4주 과정, 매주 영상 7편씩 28편. 교육관리에서 기수를 개설하고, 신청을 받아 허락한 사람에게만 영상이 열린다.
--
--  [무엇]
--    · 기수 하나 = edu_records 한 줄(course_code 'qt') — 교육관리의 「교육 개설」에서 만든다
--    · qts_runs     : 기수마다 신청을 받는지 · 신청 마감일 · 공지한 때
--    · qts_enroll   : 수강신청(기수 · 사람마다 한 줄) — pending 신청 | active 허락 | stopped 멈춤
--    · qts_lessons  : 편(1~28) — 제목 · 소개 · 영상 파일 · 퀴즈(정답 포함). 기수가 달라도 같이 쓴다
--    · qts_files    : 교재 · 과제지 PDF
--    · qts_progress : 사람마다 본 편 · 퀴즈 결과
--    · qts_tasks    : 주차별 과제 제출(글 · 파일). 관리자가 돌려보내면 다시 내야 낸 것으로 센다
--    · 저장소 버킷 qts_tasks(비공개) : 과제 파일 — 본인과 관리자만
--    · 수료증       : 이미 있는 수료 대장 edu_completions 에 번호 2026-큐-001 로 남기고, 자료실(member_files)에 본인 교적 열쇠로 넣는다
--    표는 모두 직접 읽기 · 쓰기를 막고 아래 함수로만 다룬다(정답과 영상 자리가 브라우저에 새지 않게).
--    · 수료 기준은 qts_ready() 한 곳에 있다: 28편 퀴즈를 모두 맞히고(영상을 끝까지 보아야 퀴즈가 열린다) 4주 과제를 모두 냄.
--      기준을 채운 사람에게 관리자가 발급한다(저절로 발급하지 않는다).
--    · file_access  : 지키는 폴더 resources/ 에 QT 학교 파일 규칙을 더한다. 다른 폴더와 자료실 규칙은 20261211_1130 그대로.
--    · member_files_select_own : 수료증 줄은 본인에게만(지금까지 배우자에게도 보이던 것 — 수료증만 바뀐다)
--  [안전] 새 표 6개 · 버킷 1개 · 함수를 더하고, 읽기 정책 하나를 좁힌다. 기존 표의 자료는 바꾸지 않는다. 두 번 실행해도 같다.
--  필요한 것: 20261111_1900_edu_disciple.sql · 20261211_1130_teacher_res_teachers_only.sql
--
--  [되돌리는 방법] (지우지 않고 숨기기만)
--    update public.qts_runs set apply_state = 'draft';  update public.qts_enroll set status = 'stopped';     -- 성도 화면에서 닫힌다
--    supabase/20261211_1130_teacher_res_teachers_only.sql 을 다시 실행                                         -- file_access 를 앞의 것으로
--    alter policy "member_files_select_own" on public.member_files using (member_key in (select public.my_member_keys()));
-- ============================================================
begin;

create table if not exists public.qts_runs (
  edu_id      uuid primary key references public.edu_records (id) on delete cascade,
  apply_state text not null default 'draft' check (apply_state in ('draft', 'open', 'closed')),
  apply_to    date,                                     -- 신청 마감일(그날까지). 비어 있으면 닫을 때까지
  noticed_at  timestamptz,
  updated_at  timestamptz not null default now()
);

create table if not exists public.qts_enroll (
  edu_id     uuid not null references public.edu_records (id) on delete restrict,   -- 신청이 있는 기수는 지워지지 않는다
  user_id    uuid not null references auth.users (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'active', 'stopped')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  primary key (edu_id, user_id)
);
create index if not exists qts_enroll_user_idx on public.qts_enroll (user_id);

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
  edu_id     uuid not null,
  user_id    uuid not null,
  no         integer not null references public.qts_lessons (no),
  watched_at timestamptz not null default now(),
  tries      integer not null default 0,
  passed_at  timestamptz,
  primary key (edu_id, user_id, no),
  foreign key (edu_id, user_id) references public.qts_enroll (edu_id, user_id) on delete cascade
);

create table if not exists public.qts_tasks (
  edu_id       uuid not null,
  user_id      uuid not null,
  week         integer not null check (week between 1 and 4),
  note         text not null default '',
  files        jsonb not null default '[]'::jsonb,       -- [{"path":"<기수>/<사람>/…","name":"…"}] (버킷 qts_tasks)
  submitted_at timestamptz not null default now(),
  returned_at  timestamptz,                              -- 관리자가 돌려보낸 때. 다시 내면 비운다
  reply        text not null default '',
  primary key (edu_id, user_id, week),
  foreign key (edu_id, user_id) references public.qts_enroll (edu_id, user_id) on delete cascade
);

alter table public.qts_runs     enable row level security;
alter table public.qts_enroll   enable row level security;
alter table public.qts_lessons  enable row level security;
alter table public.qts_files    enable row level security;
alter table public.qts_progress enable row level security;
alter table public.qts_tasks    enable row level security;
revoke all on public.qts_runs, public.qts_enroll, public.qts_lessons, public.qts_files, public.qts_progress, public.qts_tasks from public, anon, authenticated;

-- ── 권한 ──
create or replace function public.qts_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.uid = auth.uid())
$$;
-- 이 기수를 허락받아 듣고 있는가
create or replace function public.qts_active(p_edu uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.qts_enroll e where e.edu_id = p_edu and e.user_id = auth.uid() and e.status = 'active')
$$;
-- 이 파일을 볼 수 있는가(file_access 가 묻는다)
create or replace function public.qts_can_file(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.qts_enroll e where e.user_id = auth.uid() and e.status = 'active')
     and (exists (select 1 from public.qts_lessons l where l.video_key = p_key and l.published_at is not null)
       or exists (select 1 from public.qts_files f where f.file_key = p_key and f.published_at is not null))
$$;
-- 오늘 신청을 받는가(한국 날짜)
create or replace function public.qts_applying(p_edu uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.qts_runs r join public.edu_records e on e.id = r.edu_id
                  where r.edu_id = p_edu and e.course_code = 'qt' and r.apply_state = 'open'
                    and (r.apply_to is null or r.apply_to >= (now() at time zone 'Asia/Seoul')::date))
$$;

-- ── 수료 기준(바꾸려면 여기만) ──
create or replace function public.qts_ready(p_edu uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.qts_progress g where g.edu_id = p_edu and g.user_id = p_user and g.passed_at is not null) >= 28
     and (select count(*) from public.qts_tasks t where t.edu_id = p_edu and t.user_id = p_user and t.returned_at is null) >= 4
$$;

-- ── 성도 화면에 필요한 것 한 번에(로그인 전에도 부른다) ──
--   보일 기수: 지금 듣는(아직 수료하지 않은) 기수 → 신청 받는 기수 → 내가 신청했던 기수, 같으면 늦게 시작하는 쪽
create or replace function public.qts_state() returns json
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_admin boolean := public.qts_is_admin(); v_edu uuid; r public.edu_records; v_to date; v_status text; v_can boolean;
begin
  select e.id into v_edu
    from public.edu_records e left join public.qts_enroll n on n.edu_id = e.id and n.user_id = v_uid
    left join public.edu_completions c on c.edu_id = e.id and c.user_id = v_uid and c.voided_at is null
   where e.course_code = 'qt' and (n.user_id is not null or public.qts_applying(e.id))
   order by (coalesce(n.status, '') = 'active' and c.id is null) desc, public.qts_applying(e.id) desc, e.edu_date desc nulls last, e.id limit 1;
  if v_edu is null and not v_admin then return json_build_object('ok', true, 'admin', false, 'run', null); end if;
  select * into r from public.edu_records where id = v_edu;
  select a.apply_to into v_to from public.qts_runs a where a.edu_id = v_edu;
  select n.status into v_status from public.qts_enroll n where n.edu_id = v_edu and n.user_id = v_uid;
  v_can := v_admin or coalesce(v_status = 'active', false);
  return json_build_object('ok', true, 'admin', v_admin, 'status', v_status, 'can', v_can,
    'run', case when v_edu is not null then json_build_object('id', r.id, 'title', r.title, 'cohort', r.cohort, 'from', r.edu_date, 'to', r.end_date,
                 'teacher', r.teacher, 'content', r.content, 'applying', public.qts_applying(v_edu), 'apply_to', v_to) end,
    'ready', v_uid is not null and v_edu is not null and public.qts_ready(v_edu, v_uid),
    'cert', (select json_build_object('id', c.id, 'no', c.cert_no, 'on', c.completed_on) from public.edu_completions c
              where c.edu_id = v_edu and c.user_id = v_uid and c.voided_at is null limit 1),
    'lessons', coalesce((select json_agg(json_build_object('no', l.no, 'title', l.title, 'summary', l.summary,
          'key', case when v_can then l.video_key end, 'published', l.published_at is not null,
          'quiz', case when v_admin then l.quiz_q is not null end,
          'watched', p.no is not null, 'passed', p.passed_at is not null) order by l.no)
        from public.qts_lessons l left join public.qts_progress p on p.no = l.no and p.user_id = v_uid and p.edu_id = v_edu
       where l.published_at is not null or v_admin), '[]'::json),
    'files', coalesce((select json_agg(json_build_object('id', f.id, 'week', f.week, 'title', f.title, 'name', f.file_name,
          'key', case when v_can then f.file_key end, 'published', f.published_at is not null) order by f.week nulls first, f.title)
        from public.qts_files f where f.published_at is not null or v_admin), '[]'::json),
    'tasks', coalesce((select json_agg(json_build_object('week', t.week, 'note', t.note, 'files', t.files, 'at', t.submitted_at,
          'returned', t.returned_at is not null, 'reply', t.reply) order by t.week)
        from public.qts_tasks t where t.edu_id = v_edu and t.user_id = v_uid), '[]'::json));
end $$;

-- ── 수강신청: 신청만 되고, 관리자가 허락해야 열린다 ──
create or replace function public.qts_apply(p_edu uuid) returns json
language plpgsql security definer set search_path = public as $$
declare v_status text;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', '로그인한 뒤 신청할 수 있습니다.'); end if;
  if not public.qts_applying(p_edu) then return json_build_object('ok', false, 'error', '지금은 신청을 받지 않습니다.'); end if;
  insert into public.qts_enroll (edu_id, user_id) values (p_edu, auth.uid()) on conflict (edu_id, user_id) do nothing;
  select e.status into v_status from public.qts_enroll e where e.edu_id = p_edu and e.user_id = auth.uid();
  return json_build_object('ok', true, 'status', v_status);
end $$;

-- ── 영상을 끝까지 봄 → 퀴즈가 열린다 ──
create or replace function public.qts_watched(p_edu uuid, p_no integer) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_active(p_edu) then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 볼 수 있습니다.'); end if;
  if not exists (select 1 from public.qts_lessons l where l.no = p_no and l.published_at is not null) then
    return json_build_object('ok', false, 'error', '아직 올라오지 않은 강의입니다.');
  end if;
  insert into public.qts_progress (edu_id, user_id, no) values (p_edu, auth.uid(), p_no) on conflict (edu_id, user_id, no) do nothing;
  return json_build_object('ok', true);
end $$;

-- 퀴즈 문제(정답은 맞힌 뒤에만 보낸다)
create or replace function public.qts_quiz(p_edu uuid, p_no integer) returns json
language plpgsql stable security definer set search_path = public as $$
declare l public.qts_lessons; p public.qts_progress;
begin
  if not public.qts_active(p_edu) then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 풀 수 있습니다.'); end if;
  select * into p from public.qts_progress x where x.edu_id = p_edu and x.user_id = auth.uid() and x.no = p_no;
  if not found then return json_build_object('ok', false, 'why', 'watch', 'error', '영상을 끝까지 본 뒤 풀 수 있습니다.'); end if;
  select * into l from public.qts_lessons x where x.no = p_no and x.published_at is not null and x.quiz_q is not null;
  if not found then return json_build_object('ok', false, 'error', '퀴즈를 준비하고 있습니다.'); end if;
  return json_build_object('ok', true, 'q', l.quiz_q, 'o', l.quiz_o, 'passed', p.passed_at is not null,
    'a', case when p.passed_at is not null then l.quiz_a end, 'ex', case when p.passed_at is not null then l.quiz_ex end);
end $$;

-- 채점(서버) — 맞히면 풀이를 보여 주고 그 편을 마친다. 틀리면 정답을 알려 주지 않고 다시 풀게 한다
create or replace function public.qts_answer(p_edu uuid, p_no integer, p_pick integer) returns json
language plpgsql security definer set search_path = public as $$
declare l public.qts_lessons; p public.qts_progress;
begin
  if not public.qts_active(p_edu) then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 풀 수 있습니다.'); end if;
  select * into p from public.qts_progress x where x.edu_id = p_edu and x.user_id = auth.uid() and x.no = p_no for update;
  if not found then return json_build_object('ok', false, 'why', 'watch', 'error', '영상을 끝까지 본 뒤 풀 수 있습니다.'); end if;
  select * into l from public.qts_lessons x where x.no = p_no and x.published_at is not null and x.quiz_q is not null;
  if not found then return json_build_object('ok', false, 'error', '퀴즈를 준비하고 있습니다.'); end if;
  if p_pick is null or p_pick < 0 or p_pick >= jsonb_array_length(l.quiz_o) then return json_build_object('ok', false, 'error', '답을 골라 주십시오.'); end if;
  if p.passed_at is null then
    update public.qts_progress x set tries = x.tries + 1, passed_at = case when p_pick = l.quiz_a then now() end
     where x.edu_id = p_edu and x.user_id = auth.uid() and x.no = p_no;
  end if;
  if p_pick = l.quiz_a then return json_build_object('ok', true, 'right', true, 'ex', l.quiz_ex); end if;
  return json_build_object('ok', true, 'right', false);
end $$;

-- ── 과제 내기: 글이나 파일 가운데 하나는 있어야 한다. 다시 내면 바꿔 끼운다 ──
create or replace function public.qts_task_save(p_edu uuid, p_week integer, p_note text, p_files jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare v_note text := btrim(coalesce(p_note, '')); v_files jsonb := coalesce(p_files, '[]'::jsonb);
begin
  if not public.qts_active(p_edu) then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 낼 수 있습니다.'); end if;
  if p_week is null or p_week not between 1 and 4 then return json_build_object('ok', false, 'error', '주차가 올바르지 않습니다.'); end if;
  if char_length(v_note) > 5000 then return json_build_object('ok', false, 'error', '글이 너무 깁니다(5,000자까지).'); end if;
  if jsonb_typeof(v_files) <> 'array' then return json_build_object('ok', false, 'error', '파일 정보가 올바르지 않습니다.'); end if;
  if jsonb_array_length(v_files) > 10 or exists (select 1 from jsonb_array_elements(v_files) f
       where coalesce(f ->> 'path', '') not like p_edu || '/' || auth.uid() || '/%' or position('..' in f ->> 'path') > 0
          or char_length(f ->> 'path') > 200 or char_length(coalesce(f ->> 'name', '')) not between 1 and 200) then
    return json_build_object('ok', false, 'error', '파일은 10개까지 낼 수 있습니다.');
  end if;
  if v_note = '' and jsonb_array_length(v_files) = 0 then return json_build_object('ok', false, 'error', '글을 쓰거나 파일을 골라 주십시오.'); end if;
  if exists (select 1 from public.edu_completions c where c.edu_id = p_edu and c.user_id = auth.uid() and c.voided_at is null) then
    return json_build_object('ok', false, 'error', '이미 수료한 과정입니다.');
  end if;
  insert into public.qts_tasks (edu_id, user_id, week, note, files) values (p_edu, auth.uid(), p_week, v_note, v_files)
  on conflict (edu_id, user_id, week) do update set note = excluded.note, files = excluded.files, submitted_at = now(), returned_at = null, reply = '';
  return json_build_object('ok', true);
end $$;

-- 과제 파일 버킷: <기수>/<사람>/<파일>. 수강 중인 본인이 올리고, 본인과 관리자만 본다. 한 파일 15MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('qts_tasks', 'qts_tasks', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do nothing;
create or replace function public.qts_task_path_ok(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select split_part(p_path, '/', 2) = auth.uid()::text
     and exists (select 1 from public.qts_enroll e where e.edu_id::text = split_part(p_path, '/', 1) and e.user_id = auth.uid() and e.status = 'active')
$$;
drop policy if exists "qts_tasks upload" on storage.objects;
create policy "qts_tasks upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'qts_tasks' and public.qts_task_path_ok(name));
drop policy if exists "qts_tasks read" on storage.objects;
create policy "qts_tasks read" on storage.objects for select to authenticated
  using (bucket_id = 'qts_tasks' and (split_part(name, '/', 2) = auth.uid()::text or exists (select 1 from public.admins a where a.uid = auth.uid())));

-- ── 관리자: 강의 내용 ──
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

-- 공개 전 미리 보기: 퀴즈를 정답 · 풀이와 함께
create or replace function public.qts_admin_quiz(p_no integer) returns json
language plpgsql stable security definer set search_path = public as $$
declare l public.qts_lessons;
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 볼 수 있습니다.'); end if;
  select * into l from public.qts_lessons x where x.no = p_no and x.quiz_q is not null;
  if not found then return json_build_object('ok', false, 'error', '퀴즈가 아직 없습니다.'); end if;
  return json_build_object('ok', true, 'q', l.quiz_q, 'o', l.quiz_o, 'a', l.quiz_a, 'ex', l.quiz_ex);
end $$;

-- ── 관리자: 기수 운영 ──
-- 신청 받기 · 마감 · 공지했음. 비워 둔 것은 바꾸지 않는다(마감일은 p_state 와 함께 보낼 때 그대로 적는다)
create or replace function public.qts_admin_run(p_edu uuid, p_state text default null, p_to date default null, p_noticed boolean default null) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  if not exists (select 1 from public.edu_records e where e.id = p_edu and e.course_code = 'qt') then return json_build_object('ok', false, 'error', '개설된 QT 학교를 찾을 수 없습니다.'); end if;
  if p_state is not null and p_state not in ('draft', 'open', 'closed') then return json_build_object('ok', false, 'error', '신청 상태가 올바르지 않습니다.'); end if;
  if p_state = 'open' and p_to < (now() at time zone 'Asia/Seoul')::date then return json_build_object('ok', false, 'error', '신청 마감일이 이미 지났습니다.'); end if;
  insert into public.qts_runs (edu_id) values (p_edu) on conflict (edu_id) do nothing;
  update public.qts_runs set apply_state = coalesce(p_state, apply_state), apply_to = case when p_state is null then apply_to else p_to end,
         noticed_at = case when p_noticed then now() else noticed_at end, updated_at = now() where edu_id = p_edu;
  return json_build_object('ok', true);
end $$;

-- 교육관리 목록: 기수마다 어디까지 왔는지
create or replace function public.qts_admin_runs() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 볼 수 있습니다.'); end if;
  return json_build_object('ok', true, 'runs', coalesce((select json_agg(json_build_object('id', e.id, 'noticed', r.noticed_at is not null,
      'state', coalesce(r.apply_state, 'draft'), 'applying', public.qts_applying(e.id),
      'pending', (select count(*) from public.qts_enroll n where n.edu_id = e.id and n.status = 'pending'),
      'active', (select count(*) from public.qts_enroll n where n.edu_id = e.id and n.status = 'active'),
      'done', (select count(*) from public.edu_completions c where c.edu_id = e.id and c.voided_at is null)))
    from public.edu_records e left join public.qts_runs r on r.edu_id = e.id where e.course_code = 'qt'), '[]'::json));
end $$;

-- 기수 하나: 신청자 · 진도 · 과제 · 수료증
create or replace function public.qts_admin_state(p_edu uuid) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 볼 수 있습니다.'); end if;
  return (select json_build_object('ok', true, 'id', e.id, 'title', e.title, 'cohort', e.cohort, 'from', e.edu_date, 'to', e.end_date, 'content', e.content,
      'state', coalesce(r.apply_state, 'draft'), 'applying', public.qts_applying(e.id), 'apply_to', r.apply_to, 'noticed_at', r.noticed_at,
      'published', (select count(*) from public.qts_lessons l where l.published_at is not null),
      'people', coalesce((select json_agg(json_build_object('id', n.user_id, 'status', n.status, 'at', n.created_at,
          'name', coalesce(nullif(btrim(m.member_name), ''), nullif(btrim(p.name), ''), '(이름 없음)'),
          'linked', coalesce(btrim(m.member_key), '') <> '',
          'passed', (select count(*) from public.qts_progress g where g.edu_id = e.id and g.user_id = n.user_id and g.passed_at is not null),
          'tasks', coalesce((select json_agg(json_build_object('week', t.week, 'note', t.note, 'files', t.files, 'at', t.submitted_at,
              'returned', t.returned_at is not null, 'reply', t.reply) order by t.week) from public.qts_tasks t where t.edu_id = e.id and t.user_id = n.user_id), '[]'::json),
          'ready', public.qts_ready(e.id, n.user_id),
          'cert', (select json_build_object('id', c.id, 'no', c.cert_no) from public.edu_completions c where c.edu_id = e.id and c.user_id = n.user_id and c.voided_at is null limit 1))
          order by (n.status = 'pending') desc, n.created_at)
        from public.qts_enroll n left join public.member_links m on m.user_id = n.user_id left join public.profiles p on p.id = n.user_id where n.edu_id = e.id), '[]'::json))
    from public.edu_records e left join public.qts_runs r on r.edu_id = e.id where e.id = p_edu and e.course_code = 'qt');
end $$;

-- 허락 · 멈춤
create or replace function public.qts_admin_enroll(p_edu uuid, p_user uuid, p_status text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  if p_status is null or p_status not in ('active', 'stopped') then return json_build_object('ok', false, 'error', '상태가 올바르지 않습니다.'); end if;
  update public.qts_enroll set status = p_status, decided_at = now(), decided_by = auth.uid() where edu_id = p_edu and user_id = p_user;
  if not found then return json_build_object('ok', false, 'error', '신청을 찾을 수 없습니다.'); end if;
  return json_build_object('ok', true);
end $$;

-- 과제 돌려보내기(다시 내게)
create or replace function public.qts_admin_return(p_edu uuid, p_user uuid, p_week integer, p_reply text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  update public.qts_tasks set returned_at = now(), reply = left(btrim(coalesce(p_reply, '')), 1000) where edu_id = p_edu and user_id = p_user and week = p_week;
  if not found then return json_build_object('ok', false, 'error', '낸 과제를 찾을 수 없습니다.'); end if;
  return json_build_object('ok', true);
end $$;

-- 수료증 발급: 기준(qts_ready)을 채우고 교적에 이어진 사람만. 번호 2026-큐-001 · 본인 자료실에 넣는다
create or replace function public.qts_admin_cert(p_edu uuid, p_user uuid) returns json
language plpgsql security definer set search_path = public as $$
declare r public.edu_records; v_key text; v_name text; v_on date := (now() at time zone 'Asia/Seoul')::date; v_y text; v_seq integer; v_no text; v_id bigint; v_label text; c record;
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 발급할 수 있습니다.'); end if;
  select * into r from public.edu_records where id = p_edu and course_code = 'qt';
  if not found then return json_build_object('ok', false, 'error', '개설된 QT 학교를 찾을 수 없습니다.'); end if;
  if not exists (select 1 from public.qts_enroll e where e.edu_id = p_edu and e.user_id = p_user and e.status = 'active') then return json_build_object('ok', false, 'error', '수강 중인 분이 아닙니다.'); end if;
  v_y := extract(year from v_on)::int::text;
  perform pg_advisory_xact_lock(hashtext('qts_cert_no|' || v_y));
  select x.id, x.cert_no into c from public.edu_completions x where x.edu_id = p_edu and x.user_id = p_user and x.voided_at is null limit 1;
  if found then return json_build_object('ok', true, 'id', c.id, 'cert_no', c.cert_no, 'already', true); end if;
  if not public.qts_ready(p_edu, p_user) then return json_build_object('ok', false, 'error', '28편 퀴즈와 4주 과제를 모두 마친 뒤 발급할 수 있습니다.'); end if;
  select nullif(btrim(l.member_key), ''), nullif(btrim(l.member_name), '') into v_key, v_name from public.member_links l where l.user_id = p_user limit 1;
  if v_key is null then return json_build_object('ok', false, 'error', '홈페이지 계정이 교적에 이어져 있지 않습니다. 교적에 이은 뒤 발급해 주십시오.'); end if;
  v_name := coalesce(v_name, split_part(v_key, '|', 1));
  select coalesce(max(split_part(x.cert_no, '-', 3)::integer), 0) + 1 into v_seq from public.edu_completions x where x.cert_no ~ ('^' || v_y || '-큐-[0-9]+$');
  v_no := v_y || '-큐-' || lpad(v_seq::text, 3, '0');
  v_label := coalesce(nullif(btrim(r.title), ''), 'QT 학교') || coalesce(' ' || nullif(btrim(r.cohort), ''), '');
  insert into public.edu_completions (cert_no, edu_id, course_code, title, cohort, class_name, member_key, member_name, user_id, completed_on)
  values (v_no, p_edu, 'qt', coalesce(nullif(btrim(r.title), ''), 'QT 학교'), nullif(btrim(r.cohort), ''), nullif(btrim(r.class_name), ''), v_key, v_name, p_user, v_on)
  returning id into v_id;
  insert into public.member_files (member_key, member_name, category, title, file_url, file_name, doc_date, uploaded_by)
  values (v_key, v_name, '출석/이수', v_label || ' 수료증 (' || v_no || ')', 'edu-print.html?done=' || v_id, v_label || ' 수료증 ' || v_no, v_on, '강의실');
  return json_build_object('ok', true, 'id', v_id, 'cert_no', v_no);
end $$;

-- ── 자료실의 수료증은 본인에게만(다른 자료는 지금처럼 배우자와 함께 본다) ──
alter policy "member_files_select_own" on public.member_files
  using (member_key in (select public.my_member_keys())
         and (coalesce(file_url, '') not like 'edu-print.html?done=%'
              or member_key = (select l.member_key from public.member_links l where l.user_id = auth.uid())));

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
      -- 2026-12-27: 또는 QT 학교의 공개된 영상 · 자료이고 내가 허락받아 수강 중일 때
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
revoke all on function public.qts_is_admin(),
  public.qts_active(uuid),
  public.qts_applying(uuid),
  public.qts_ready(uuid, uuid),
  public.qts_can_file(text),
  public.qts_state(),
  public.qts_apply(uuid),
  public.qts_watched(uuid, integer),
  public.qts_quiz(uuid, integer),
  public.qts_answer(uuid, integer, integer),
  public.qts_task_save(uuid, integer, text, jsonb),
  public.qts_task_path_ok(text),
  public.qts_admin_lesson(integer, jsonb, text),
  public.qts_admin_file(text, text, integer, text),
  public.qts_admin_publish(text, bigint, boolean),
  public.qts_admin_quiz(integer),
  public.qts_admin_run(uuid, text, date, boolean),
  public.qts_admin_runs(),
  public.qts_admin_state(uuid),
  public.qts_admin_enroll(uuid, uuid, text),
  public.qts_admin_return(uuid, uuid, integer, text),
  public.qts_admin_cert(uuid, uuid),
  public.file_access(text[])
  from public, anon, authenticated;
grant execute on function public.qts_can_file(text),
  public.qts_state(),
  public.qts_apply(uuid),
  public.qts_watched(uuid, integer),
  public.qts_quiz(uuid, integer),
  public.qts_answer(uuid, integer, integer),
  public.qts_task_save(uuid, integer, text, jsonb),
  public.qts_task_path_ok(text),
  public.qts_admin_lesson(integer, jsonb, text),
  public.qts_admin_file(text, text, integer, text),
  public.qts_admin_publish(text, bigint, boolean),
  public.qts_admin_quiz(integer),
  public.qts_admin_run(uuid, text, date, boolean),
  public.qts_admin_runs(),
  public.qts_admin_state(uuid),
  public.qts_admin_enroll(uuid, uuid, text),
  public.qts_admin_return(uuid, uuid, integer, text),
  public.qts_admin_cert(uuid, uuid),
  public.file_access(text[])
  to authenticated;
grant execute on function public.qts_state() to anon;   -- 로그인 전 첫 화면: 신청 받는 기수와 공개된 제목만

insert into public.schema_log(file) values ('20261227_1000_qt_school.sql') on conflict (file) do update set applied_at = now();
commit;

notify pgrst, 'reload schema';

-- ── 실행 뒤 확인(이름 · 건수만) ──
--   select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'qts\_%';   -- 6
--   select position('qts_can_file' in prosrc) > 0 from pg_proc where proname = 'file_access';                     -- true
--   select qual like '%done=%' from pg_policies where policyname = 'member_files_select_own';                     -- true
