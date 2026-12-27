-- ============================================================
--  강의실 「QT 학교」 — 교재 신청 · 개강일 (2026-12-27 담임목사 요청: 지금부터 수강신청을 받고 1월에 개강, 교재는 신청한 사람이 받는다)
--
--  [무엇]
--    · qts_enroll.book_at : 교재를 신청한 때(비어 있으면 아직 신청하지 않음)
--    · qts_book(기수)     : 수강을 허락받은 본인이 교재를 신청한다. 신청하면 바로, 개강 전에도 교재 PDF 를 받는다
--    · qts_started(기수)  : 개강했는가 — 교육관리에 적은 시작일(edu_date, 한국 날짜)이 되었거나 비어 있으면 참
--    · 영상은 허락받고 개강일이 된 뒤에 열린다(지금까지는 허락하면 바로). 관리자 미리 보기는 그대로
--    · 교재(주차 없는 자료)는 교재를 신청한 사람에게만, 과제지(주차 있는 자료)는 허락받은 사람 모두에게 열린다
--    · 관리자 화면(qts_admin_state)에 교재 신청한 때를 더한다
--  [안전] 열 하나와 함수 둘을 더하고 함수 넷을 바꾼다. 기존 자료는 바꾸지 않는다. 두 번 실행해도 같다.
--  필요한 것: 20261227_1000_qt_school.sql
--
--  [되돌리는 방법] supabase/20261227_1000_qt_school.sql 을 다시 실행(함수가 앞의 것으로 돌아간다. book_at 열은 남아도 쓰이지 않는다)
-- ============================================================
begin;

alter table public.qts_enroll add column if not exists book_at timestamptz;

create or replace function public.qts_started(p_edu uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.edu_records e where e.id = p_edu and (e.edu_date is null or e.edu_date <= (now() at time zone 'Asia/Seoul')::date))
$$;

-- ── 교재 신청: 허락받은 본인만. 다시 눌러도 처음 신청한 때가 남는다 ──
create or replace function public.qts_book(p_edu uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  update public.qts_enroll e set book_at = coalesce(e.book_at, now()) where e.edu_id = p_edu and e.user_id = auth.uid() and e.status = 'active';
  if not found then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 신청할 수 있습니다.'); end if;
  return json_build_object('ok', true);
end $$;

-- 이 파일을 볼 수 있는가(file_access 가 묻는다)
create or replace function public.qts_can_file(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.qts_enroll e where e.user_id = auth.uid() and e.status = 'active'
     and ((public.qts_started(e.edu_id) and exists (select 1 from public.qts_lessons l where l.video_key = p_key and l.published_at is not null))
       or exists (select 1 from public.qts_files f where f.file_key = p_key and f.published_at is not null and (f.week is not null or e.book_at is not null))))
$$;

-- ── 성도 화면: 개강했는지 · 교재 신청한 때를 더한다(나머지는 20261227_1000 그대로) ──
create or replace function public.qts_state() returns json
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_admin boolean := public.qts_is_admin(); v_edu uuid; r public.edu_records; v_to date; v_status text; v_book timestamptz; v_started boolean; v_can boolean;
begin
  select e.id into v_edu
    from public.edu_records e left join public.qts_enroll n on n.edu_id = e.id and n.user_id = v_uid
    left join public.edu_completions c on c.edu_id = e.id and c.user_id = v_uid and c.voided_at is null
   where e.course_code = 'qt' and (n.user_id is not null or public.qts_applying(e.id))
   order by (coalesce(n.status, '') = 'active' and c.id is null) desc, public.qts_applying(e.id) desc, e.edu_date desc nulls last, e.id limit 1;
  if v_edu is null and not v_admin then return json_build_object('ok', true, 'admin', false, 'run', null); end if;
  select * into r from public.edu_records where id = v_edu;
  select a.apply_to into v_to from public.qts_runs a where a.edu_id = v_edu;
  select n.status, n.book_at into v_status, v_book from public.qts_enroll n where n.edu_id = v_edu and n.user_id = v_uid;
  v_started := v_edu is not null and public.qts_started(v_edu);
  v_can := v_admin or (coalesce(v_status = 'active', false) and v_started);
  return json_build_object('ok', true, 'admin', v_admin, 'status', v_status, 'can', v_can, 'started', v_started, 'book', v_book,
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
          'key', case when v_admin or (v_status = 'active' and (f.week is not null or v_book is not null)) then f.file_key end, 'published', f.published_at is not null) order by f.week nulls first, f.title)
        from public.qts_files f where f.published_at is not null or v_admin), '[]'::json),
    'tasks', coalesce((select json_agg(json_build_object('week', t.week, 'note', t.note, 'files', t.files, 'at', t.submitted_at,
          'returned', t.returned_at is not null, 'reply', t.reply) order by t.week)
        from public.qts_tasks t where t.edu_id = v_edu and t.user_id = v_uid), '[]'::json));
end $$;

create or replace function public.qts_watched(p_edu uuid, p_no integer) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_active(p_edu) then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 볼 수 있습니다.'); end if;
  if not public.qts_started(p_edu) then return json_build_object('ok', false, 'error', '아직 개강하지 않았습니다.'); end if;
  if not exists (select 1 from public.qts_lessons l where l.no = p_no and l.published_at is not null) then
    return json_build_object('ok', false, 'error', '아직 올라오지 않은 강의입니다.');
  end if;
  insert into public.qts_progress (edu_id, user_id, no) values (p_edu, auth.uid(), p_no) on conflict (edu_id, user_id, no) do nothing;
  return json_build_object('ok', true);
end $$;

create or replace function public.qts_admin_state(p_edu uuid) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 볼 수 있습니다.'); end if;
  return (select json_build_object('ok', true, 'id', e.id, 'title', e.title, 'cohort', e.cohort, 'from', e.edu_date, 'to', e.end_date, 'content', e.content,
      'state', coalesce(r.apply_state, 'draft'), 'applying', public.qts_applying(e.id), 'apply_to', r.apply_to, 'noticed_at', r.noticed_at,
      'published', (select count(*) from public.qts_lessons l where l.published_at is not null),
      'people', coalesce((select json_agg(json_build_object('id', n.user_id, 'status', n.status, 'at', n.created_at, 'book', n.book_at,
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

revoke all on function public.qts_started(uuid), public.qts_book(uuid) from public, anon, authenticated;
grant execute on function public.qts_book(uuid) to authenticated;

insert into public.schema_log(file) values ('20261227_1800_qt_book.sql') on conflict (file) do update set applied_at = now();
commit;

notify pgrst, 'reload schema';

-- ── 실행 뒤 확인(이름 · 건수만) ──
--   select count(*) from information_schema.columns where table_name = 'qts_enroll' and column_name = 'book_at';   -- 1
--   select count(*) from pg_proc where proname in ('qts_book', 'qts_started');                                    -- 2
