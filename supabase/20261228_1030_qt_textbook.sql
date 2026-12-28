-- ============================================================
--  강의실 「QT 학교」 — 교재 신청 대신 「교재 수령하기」, 교재는 화면에서만 보기 (2026-12-28 담임목사 요청)
--
--  [말씀] "교재 신청하기를 하지 말고 교재 수령하기를 만들어 주세요. 교재를 수령하면 PDF도 같이 볼 수 있고, PDF는 다운로드 되지 않습니다."
--
--  [무엇]
--    · qts_got : 어느 반에서든 허락받은 분이 누른다. 누른 때(got_at)와 교재를 받은 때(book_at)를 함께 적는다. 책을 받았는지 관리자가 따로 확인하지 않는다
--    · 교재 전체 PDF(주차가 없는 파일)는 새 비공개 보관함 qts_books 에 둔다. 수령하기를 누른 수강생과 관리자만 읽는다(공개한 뒤에만)
--        내려받는 주소(서명 주소)는 만들어 주지 않는다: qts_can_file 이 교재를 받아 주지 않는다. 주차별 과제지는 전과 같이 내려받는다
--    · qts_admin_file : 교재는 qts_books, 과제지는 resources 자리만 받는다
--    · 강의가 열리는 때의 처음 값을 'receipt'(교재 수령하기를 누르면, 시작일 전이면 시작일에)로 바꾸고 지금 있는 기수도 그렇게 한다
--    · qts_book(교재 신청)은 남겨 두지만 화면에서 더 부르지 않는다
--  [안전] 보관함 하나 · 정책 둘 · 함수 하나를 더하고 함수 넷을 바꾼다. 지우는 것은 없다. 두 번 실행해도 같다(다시 실행해도 그사이 바꾼 방식은 그대로)
--  필요한 것: 20261228_0900_qt_pace.sql
--
--  [되돌리는 방법] 20261227_1000_qt_school.sql 의 qts_admin_file 과 20261228_0900_qt_pace.sql 을 다시 실행하고
--    alter table public.qts_runs alter column start_by set default 'run';  update public.qts_runs set start_by = 'run';   (보관함은 남아도 쓰이지 않는다)
-- ============================================================
begin;

-- ── 강의가 열리는 때: 처음 실행할 때만 있던 기수를 옮긴다 ──
update public.qts_runs set start_by = 'receipt', updated_at = now()
 where start_by = 'run' and not exists (select 1 from public.schema_log s where s.file = '20261228_1030_qt_textbook.sql');
alter table public.qts_runs alter column start_by set default 'receipt';

-- ── 교재 보관함(비공개). 읽기: 관리자, 또는 수령하기를 누른 수강생이 공개된 교재만 ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('qts_books', 'qts_books', false, 52428800, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.qts_book_read(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.qts_is_admin() or (
    exists (select 1 from public.qts_files f where f.week is null and f.published_at is not null and f.file_key = 'qts_books/' || p_name)
    and exists (select 1 from public.qts_enroll e where e.user_id = auth.uid() and e.status = 'active' and e.got_at is not null))
$$;
revoke all on function public.qts_book_read(text) from public, anon, authenticated;
grant execute on function public.qts_book_read(text) to authenticated;

do $do$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'qts_books read') then
    create policy "qts_books read" on storage.objects for select to authenticated using (bucket_id = 'qts_books' and public.qts_book_read(name));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'qts_books upload') then
    create policy "qts_books upload" on storage.objects for insert to authenticated
      with check (bucket_id = 'qts_books' and exists (select 1 from public.admins a where a.uid = auth.uid()));
  end if;
end $do$;

-- ── 교재 수령하기: 허락받은 본인. 다시 눌러도 처음 누른 때가 남는다 ──
create or replace function public.qts_got(p_edu uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  update public.qts_enroll e set got_at = coalesce(e.got_at, now()), book_at = coalesce(e.book_at, now()) where e.edu_id = p_edu and e.user_id = auth.uid() and e.status = 'active';
  if not found then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 누를 수 있습니다.'); end if;
  return json_build_object('ok', true);
end $$;

-- ── 서명 주소를 받아도 되는 파일: 열린 주의 강의 영상과 과제지. 교재는 넣지 않는다 ──
create or replace function public.qts_can_file(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.qts_enroll e where e.user_id = auth.uid() and e.status = 'active'
     and (exists (select 1 from public.qts_lessons l where l.video_key = p_key and l.published_at is not null and public.qts_week_open(e.edu_id, e.user_id, (l.no - 1) / 7 + 1))
       or exists (select 1 from public.qts_files f where f.file_key = p_key and f.published_at is not null and f.week is not null)))
$$;

create or replace function public.qts_admin_file(p_name text, p_title text, p_week integer, p_key text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  if btrim(coalesce(p_name, '')) = '' or btrim(coalesce(p_title, '')) = '' or (p_week is not null and p_week not between 1 and 4)
     or coalesce(p_key, '') !~ (case when p_week is null then '^qts_books/[A-Za-z0-9._-]+\.pdf$' else '^resources/[0-9a-f-]{36}/[A-Za-z0-9._-]+\.pdf$' end) then
    return json_build_object('ok', false, 'error', '자료 정보가 올바르지 않습니다.');
  end if;
  insert into public.qts_files (week, title, file_name, file_key) values (p_week, btrim(p_title), btrim(p_name), p_key)
  on conflict (file_name) do update set week = excluded.week, title = excluded.title, file_key = excluded.file_key, updated_at = now();
  return json_build_object('ok', true);
end $$;

-- ── 20261228_0900 과 같고, 교재 자리(key)를 수령하기를 누른 뒤에 준다 ──
create or replace function public.qts_state() returns json
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_admin boolean := public.qts_is_admin(); v_edu uuid; r public.edu_records; v_to date; v_status text; v_book timestamptz; v_started boolean; v_can boolean; v_fee integer; v_form bigint; v_paid timestamptz; v_by text; v_got timestamptz; v_day date; v_gotd date; v_weeks boolean[]; v_pledge time;
begin
  select e.id into v_edu
    from public.edu_records e left join public.qts_enroll n on n.edu_id = e.id and n.user_id = v_uid
    left join public.edu_completions c on c.edu_id = e.id and c.user_id = v_uid and c.voided_at is null
   where e.course_code = 'qt' and (n.user_id is not null or public.qts_applying(e.id))
   order by (coalesce(n.status, '') = 'active' and c.id is null) desc, public.qts_applying(e.id) desc, e.edu_date desc nulls last, e.id limit 1;
  if v_edu is null and not v_admin then return json_build_object('ok', true, 'admin', false, 'run', null); end if;
  select * into r from public.edu_records where id = v_edu;
  select a.apply_to, a.fee, a.pay_form, a.start_by into v_to, v_fee, v_form, v_by from public.qts_runs a where a.edu_id = v_edu;
  select n.status, n.book_at, n.paid_at, n.got_at, n.pledge_time into v_status, v_book, v_paid, v_got, v_pledge from public.qts_enroll n where n.edu_id = v_edu and n.user_id = v_uid;
  v_by := coalesce(v_by, 'run');
  v_started := v_edu is not null and case when v_status = 'active' then public.qts_week_open(v_edu, v_uid, 1) else public.qts_started(v_edu) end;
  -- 확인을 눌렀으면 정해진 날, 아직이면 오늘 눌렀을 때 열리는 날
  v_gotd := (coalesce(v_got, now()) at time zone 'Asia/Seoul')::date;
  v_day := case when v_status = 'active' then public.qts_open_day(v_by, r.edu_date, v_gotd) end;
  -- 주마다 내게 열렸는가
  select array_agg(case when v_status = 'active' then public.qts_week_open(v_edu, v_uid, w) else false end order by w) into v_weeks from generate_series(1, 4) w;
  v_can := v_admin or (coalesce(v_status = 'active', false) and v_started);
  return json_build_object('ok', true, 'admin', v_admin, 'status', v_status, 'can', v_can, 'started', v_started, 'book', v_book,
    'run', case when v_edu is not null then json_build_object('id', r.id, 'title', r.title, 'cohort', r.cohort, 'from', r.edu_date, 'to', r.end_date,
                 'teacher', r.teacher, 'content', r.content, 'applying', public.qts_applying(v_edu), 'apply_to', v_to, 'fee', coalesce(v_fee, 0), 'start_by', v_by) end,
    'mine', case when v_day is not null then json_build_object('need', v_by <> 'run', 'got', v_got, 'from', v_day,
                 'to', case when v_by = 'sunday' then v_day + 27 else r.end_date end, 'until', case when v_by = 'sunday' then v_day + 34 end,
                 'pledge', to_char(v_pledge, 'HH24:MI'),
                 'weeks', (select json_agg(json_build_object('week', w, 'day', public.qts_week_day(v_by, r.edu_date, v_gotd, w), 'open', v_weeks[w]) order by w) from generate_series(1, 4) w)) end,
    'paid', v_paid,
    'pay', case when v_uid is not null and v_fee > 0 and v_paid is null then (select json_build_object('bank', f.pay_bank, 'account', f.pay_account, 'holder', f.pay_holder)
              from public.app_forms f where f.id = v_form and f.pay_account <> '') end,
    'ready', v_uid is not null and v_edu is not null and public.qts_ready(v_edu, v_uid),
    'cert', (select json_build_object('id', c.id, 'no', c.cert_no, 'on', c.completed_on) from public.edu_completions c
              where c.edu_id = v_edu and c.user_id = v_uid and c.voided_at is null limit 1),
    'lessons', coalesce((select json_agg(json_build_object('no', l.no, 'title', l.title, 'summary', l.summary,
          'key', case when v_admin or v_weeks[(l.no - 1) / 7 + 1] then l.video_key end, 'published', l.published_at is not null,
          'quiz', case when v_admin then l.quiz_q is not null end,
          'watched', p.no is not null, 'passed', p.passed_at is not null) order by l.no)
        from public.qts_lessons l left join public.qts_progress p on p.no = l.no and p.user_id = v_uid and p.edu_id = v_edu
       where l.published_at is not null or v_admin), '[]'::json),
    'files', coalesce((select json_agg(json_build_object('id', f.id, 'week', f.week, 'title', f.title, 'name', f.file_name,
          'key', case when v_admin or (v_status = 'active' and (f.week is not null or v_got is not null)) then f.file_key end, 'published', f.published_at is not null) order by f.week nulls first, f.title)
        from public.qts_files f where f.published_at is not null or v_admin), '[]'::json),
    'tasks', coalesce((select json_agg(json_build_object('week', t.week, 'note', t.note, 'files', t.files, 'at', t.submitted_at,
          'returned', t.returned_at is not null, 'reply', t.reply) order by t.week)
        from public.qts_tasks t where t.edu_id = v_edu and t.user_id = v_uid), '[]'::json));
end $$;

insert into public.schema_log(file) values ('20261228_1030_qt_textbook.sql') on conflict (file) do update set applied_at = now();
commit;

notify pgrst, 'reload schema';

-- ── 실행 뒤 확인(이름 · 건수만) ──
--   select start_by, count(*) from public.qts_runs group by 1;                                   -- receipt 1
--   select public from storage.buckets where id = 'qts_books';                                   -- false
--   select policyname from pg_policies where tablename = 'objects' and policyname like 'qts_books%';   -- 2
