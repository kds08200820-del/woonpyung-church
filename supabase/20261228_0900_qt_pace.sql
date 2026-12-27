-- ============================================================
--  강의실 「QT 학교」 — 다짐 시간 · 주차별 열림 · 진도 보기 · 교재 수령 확인 (2026-12-28 담임목사 요청)
--
--  [말씀] "강의 시작 전에 언제 어느 시간에 할 것인지 서약하는 란(구속력은 없는 자기와의 다짐)" · "한 주 단위로 일곱 강의가 열리고, 과제를 내야 다음으로 넘어가"
--         "대시보드에서 수강생들의 진도율" · "주일에 시작하는 것이 좋겠고, 교재 수령 확인을 누르고 강의 시작"
--
--  [무엇]
--    · 주차별 열림: n주 강의 일곱 편은 (첫날 + 7일 x (n-1)) 이 되었고, 앞 주 과제를 모두 냈을 때 열린다. 모든 반에 적용한다
--        날짜 셈은 qts_week_day, 과제 조건은 qts_week_open 한 곳에만 있다(바꾸려면 여기만)
--        과제는 낸 것으로 본다 — 관리자가 돌려보내도 이미 열린 주는 닫히지 않는다(수료 기준은 전과 같이 다시 내야 한다)
--        과제는 그 주 강의가 열린 뒤에 낸다
--    · qts_enroll.pledge_time : 큐티하기로 다짐한 시각. 본인만 본다(관리자 화면에 싣지 않는다). 허락받은 뒤 언제든 적고 바꾼다
--    · qts_runs.start_by : 반마다 강의가 처음 열리는 때. 운영 화면에서 바꾼다. 처음 값은 'run'
--        run     기수의 시작일에 모두 함께
--        receipt 교재 수령 확인을 눌러야 열린다. 시작일 전에 누르면 시작일에, 그 뒤에 누르면 바로. 주차 날짜와 끝나는 날은 기수와 같다
--        sunday  교재 수령 확인을 누른 뒤 주일에(주일에 누르면 그날). 주차와 4주, 보충 1주를 그 주일부터 센다. 기수의 시작일 전이면 시작일부터 따진다
--    · qts_enroll.got_at : 교재 수령 확인을 누른 때
--    · qts_got · qts_pledge 본인 / qts_admin_got(대신 확인 · 취소) · qts_admin_start(방식) 관리자
--    · qts_state 에 mine(첫날 · 끝 · 주마다 열리는 날) · pledge, qts_admin_state 에 사람마다 주차별 진도 · 지금 열린 주 · 마지막으로 수강한 때, qts_admin_runs 에 평균 진도
--  [안전] 열 셋과 함수 일곱을 더하고 함수 여섯을 바꾼다. 지우는 것은 없다. 두 번 실행해도 같다. 실행할 때 수강을 허락받은 사람은 아직 없다
--  필요한 것: 20261227_2000_qt_fee.sql
--
--  [되돌리는 방법] supabase/20261227_1000_qt_school.sql, 20261227_1800_qt_book.sql, 20261227_2000_qt_fee.sql 을 차례로 다시 실행하면 함수가 앞의 것으로 돌아간다(새 열은 남아도 쓰이지 않는다)
-- ============================================================
begin;

alter table public.qts_runs add column if not exists start_by text not null default 'run' check (start_by in ('run', 'receipt', 'sunday'));
alter table public.qts_enroll add column if not exists got_at timestamptz;
alter table public.qts_enroll add column if not exists pledge_time time;

-- ── 첫날: p_got = 교재 수령을 확인한 날(한국 날짜). 아직이면 null ──
create or replace function public.qts_open_day(p_by text, p_from date, p_got date) returns date
language sql immutable set search_path = public as $$
  select case p_by when 'receipt' then case when p_got is not null then greatest(p_got, p_from) end
                   when 'sunday'  then case when p_got is not null then greatest(p_got, p_from) + (7 - extract(dow from greatest(p_got, p_from))::integer) % 7 end
                   else coalesce(p_from, date '2000-01-01') end
$$;
-- ── n주가 열리는 날(바꾸려면 여기만). 기수와 함께 가는 반은 기수의 시작일부터, 주일마다 여는 반은 자기 첫날부터 7일씩 ──
create or replace function public.qts_week_day(p_by text, p_from date, p_got date, p_week integer) returns date
language sql immutable set search_path = public as $$
  select case when d.d is null or p_week = 1 then d.d
              else greatest(d.d, (case when p_by = 'sunday' then d.d else coalesce(p_from, d.d) end) + 7 * (p_week - 1)) end
    from (select public.qts_open_day(p_by, p_from, p_got) as d) d
$$;
-- 이 사람에게 n주가 열렸는가: 날이 되었고 앞 주 과제를 모두 냈다(한국 날짜). 허락받았는지는 부르는 쪽에서 본다
create or replace function public.qts_week_open(p_edu uuid, p_user uuid, p_week integer) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select public.qts_week_day(coalesce(r.start_by, 'run'), e.edu_date, (n.got_at at time zone 'Asia/Seoul')::date, p_week) <= (now() at time zone 'Asia/Seoul')::date
      from public.edu_records e join public.qts_enroll n on n.edu_id = e.id and n.user_id = p_user left join public.qts_runs r on r.edu_id = e.id where e.id = p_edu), false)
    and (select count(*) from public.qts_tasks t where t.edu_id = p_edu and t.user_id = p_user and t.week < p_week) >= p_week - 1
$$;

-- ── 큐티 시간 다짐: 허락받은 본인만. 다시 적으면 바뀐다 ──
create or replace function public.qts_pledge(p_edu uuid, p_time text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_time, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return json_build_object('ok', false, 'error', '시간을 골라 주십시오.'); end if;
  update public.qts_enroll e set pledge_time = p_time::time where e.edu_id = p_edu and e.user_id = auth.uid() and e.status = 'active';
  if not found then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 적을 수 있습니다.'); end if;
  return json_build_object('ok', true);
end $$;

-- ── 교재 수령 확인: 허락받은 본인만. 다시 눌러도 처음 누른 때가 남는다 ──
create or replace function public.qts_got(p_edu uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.qts_runs r where r.edu_id = p_edu and r.start_by <> 'run') then return json_build_object('ok', false, 'error', '교재 수령 확인을 받지 않는 반입니다.'); end if;
  update public.qts_enroll e set got_at = coalesce(e.got_at, now()) where e.edu_id = p_edu and e.user_id = auth.uid() and e.status = 'active';
  if not found then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 누를 수 있습니다.'); end if;
  return json_build_object('ok', true);
end $$;

-- ── 관리자: 대신 확인하거나(p_on) 잘못 누른 것을 취소한다. 본 강의와 과제 기록은 그대로 ──
create or replace function public.qts_admin_got(p_edu uuid, p_user uuid, p_on boolean) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  update public.qts_enroll e set got_at = case when p_on then coalesce(e.got_at, now()) end where e.edu_id = p_edu and e.user_id = p_user and e.status = 'active';
  if not found then return json_build_object('ok', false, 'error', '수강하는 분을 찾을 수 없습니다.'); end if;
  return json_build_object('ok', true);
end $$;

-- ── 관리자: 반마다 강의가 열리는 때 ──
create or replace function public.qts_admin_start(p_edu uuid, p_by text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  if not exists (select 1 from public.edu_records e where e.id = p_edu and e.course_code = 'qt') then return json_build_object('ok', false, 'error', '개설된 QT 학교를 찾을 수 없습니다.'); end if;
  if coalesce(p_by, '') not in ('run', 'receipt', 'sunday') then return json_build_object('ok', false, 'error', '강의가 열리는 때를 골라 주십시오.'); end if;
  insert into public.qts_runs (edu_id) values (p_edu) on conflict (edu_id) do nothing;
  update public.qts_runs set start_by = p_by, updated_at = now() where edu_id = p_edu;
  return json_build_object('ok', true);
end $$;

-- 이 파일을 볼 수 있는가(file_access 가 묻는다) — 영상만 그 사람에게 그 주가 열렸는지 본다. 교재와 과제지는 전과 같다
create or replace function public.qts_can_file(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.qts_enroll e where e.user_id = auth.uid() and e.status = 'active'
     and (exists (select 1 from public.qts_lessons l where l.video_key = p_key and l.published_at is not null and public.qts_week_open(e.edu_id, e.user_id, (l.no - 1) / 7 + 1))
       or exists (select 1 from public.qts_files f where f.file_key = p_key and f.published_at is not null and (f.week is not null or e.book_at is not null))))
$$;

create or replace function public.qts_watched(p_edu uuid, p_no integer) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_active(p_edu) then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 볼 수 있습니다.'); end if;
  if not exists (select 1 from public.qts_lessons l where l.no = p_no and l.published_at is not null) then
    return json_build_object('ok', false, 'error', '아직 올라오지 않은 강의입니다.');
  end if;
  if not public.qts_week_open(p_edu, auth.uid(), (p_no - 1) / 7 + 1) then
    return json_build_object('ok', false, 'error', case when not public.qts_started(p_edu) then '아직 개강하지 않았습니다.' when p_no <= 7 then '아직 강의가 열리지 않았습니다.' else '앞 주 과제를 내고 열리는 날이 되면 볼 수 있습니다.' end);
  end if;
  insert into public.qts_progress (edu_id, user_id, no) values (p_edu, auth.uid(), p_no) on conflict (edu_id, user_id, no) do nothing;
  return json_build_object('ok', true);
end $$;

-- ── 성도 화면: 사람마다 열리는 날(mine)을 더한다(나머지는 20261227_2000 그대로) ──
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
          'key', case when v_admin or (v_status = 'active' and (f.week is not null or v_book is not null)) then f.file_key end, 'published', f.published_at is not null) order by f.week nulls first, f.title)
        from public.qts_files f where f.published_at is not null or v_admin), '[]'::json),
    'tasks', coalesce((select json_agg(json_build_object('week', t.week, 'note', t.note, 'files', t.files, 'at', t.submitted_at,
          'returned', t.returned_at is not null, 'reply', t.reply) order by t.week)
        from public.qts_tasks t where t.edu_id = v_edu and t.user_id = v_uid), '[]'::json));
end $$;

create or replace function public.qts_admin_state(p_edu uuid) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 볼 수 있습니다.'); end if;
  return (select json_build_object('ok', true, 'id', e.id, 'title', e.title, 'cohort', e.cohort, 'from', e.edu_date, 'to', e.end_date, 'content', e.content,
      'state', coalesce(r.apply_state, 'draft'), 'applying', public.qts_applying(e.id), 'apply_to', r.apply_to, 'noticed_at', r.noticed_at, 'fee', coalesce(r.fee, 0), 'pay_form', r.pay_form, 'start_by', coalesce(r.start_by, 'run'),
      'published', (select count(*) from public.qts_lessons l where l.published_at is not null),
      'people', coalesce((select json_agg(json_build_object('id', n.user_id, 'status', n.status, 'at', n.created_at, 'book', n.book_at, 'paid', n.paid_at, 'got', n.got_at,
          'from', case when n.got_at is not null and r.start_by <> 'run' then public.qts_open_day(r.start_by, e.edu_date, (n.got_at at time zone 'Asia/Seoul')::date) end,
          'name', coalesce(nullif(btrim(m.member_name), ''), nullif(btrim(p.name), ''), '(이름 없음)'),
          'linked', coalesce(btrim(m.member_key), '') <> '',
          'passed', (select count(*) from public.qts_progress g where g.edu_id = e.id and g.user_id = n.user_id and g.passed_at is not null),
          'weeks', (select json_agg((select count(*) from public.qts_progress g where g.edu_id = e.id and g.user_id = n.user_id and g.passed_at is not null and (g.no - 1) / 7 + 1 = w) order by w) from generate_series(1, 4) w),
          'open', case when n.status = 'active' then (select count(*) from generate_series(1, 4) w where public.qts_week_open(e.id, n.user_id, w)) else 0 end,
          'watched', (select count(*) from public.qts_progress g where g.edu_id = e.id and g.user_id = n.user_id),
          'last', (select max(greatest(g.watched_at, g.passed_at)) from public.qts_progress g where g.edu_id = e.id and g.user_id = n.user_id),
          'tasks', coalesce((select json_agg(json_build_object('week', t.week, 'note', t.note, 'files', t.files, 'at', t.submitted_at,
              'returned', t.returned_at is not null, 'reply', t.reply) order by t.week) from public.qts_tasks t where t.edu_id = e.id and t.user_id = n.user_id), '[]'::json),
          'ready', public.qts_ready(e.id, n.user_id),
          'cert', (select json_build_object('id', c.id, 'no', c.cert_no) from public.edu_completions c where c.edu_id = e.id and c.user_id = n.user_id and c.voided_at is null limit 1))
          order by (n.status = 'pending') desc, n.created_at)
        from public.qts_enroll n left join public.member_links m on m.user_id = n.user_id left join public.profiles p on p.id = n.user_id where n.edu_id = e.id), '[]'::json))
    from public.edu_records e left join public.qts_runs r on r.edu_id = e.id where e.id = p_edu and e.course_code = 'qt');
end $$;

-- ── 과제 내기: 그 주 강의가 열린 뒤에(나머지는 20261227_1000 그대로) ──
create or replace function public.qts_task_save(p_edu uuid, p_week integer, p_note text, p_files jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare v_note text := btrim(coalesce(p_note, '')); v_files jsonb := coalesce(p_files, '[]'::jsonb);
begin
  if not public.qts_active(p_edu) then return json_build_object('ok', false, 'error', '수강을 허락받은 뒤 낼 수 있습니다.'); end if;
  if p_week is null or p_week not between 1 and 4 then return json_build_object('ok', false, 'error', '주차가 올바르지 않습니다.'); end if;
  if not public.qts_week_open(p_edu, auth.uid(), p_week) then return json_build_object('ok', false, 'error', p_week || '주 강의가 열린 뒤에 낼 수 있습니다.'); end if;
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

-- ── 기수 목록: 수강하는 분들의 평균 진도(%)를 더한다 ──
create or replace function public.qts_admin_runs() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 볼 수 있습니다.'); end if;
  return json_build_object('ok', true, 'runs', coalesce((select json_agg(json_build_object('id', e.id, 'noticed', r.noticed_at is not null,
      'state', coalesce(r.apply_state, 'draft'), 'applying', public.qts_applying(e.id),
      'pending', (select count(*) from public.qts_enroll n where n.edu_id = e.id and n.status = 'pending'),
      'active', (select count(*) from public.qts_enroll n where n.edu_id = e.id and n.status = 'active'),
      'rate', (select round(avg(x.n) * 100 / 28) from (select (select count(*) from public.qts_progress g where g.edu_id = n.edu_id and g.user_id = n.user_id and g.passed_at is not null) as n
                  from public.qts_enroll n where n.edu_id = e.id and n.status = 'active') x),
      'done', (select count(*) from public.edu_completions c where c.edu_id = e.id and c.voided_at is null)))
    from public.edu_records e left join public.qts_runs r on r.edu_id = e.id where e.course_code = 'qt'), '[]'::json));
end $$;

revoke all on function public.qts_open_day(text, date, date), public.qts_week_day(text, date, date, integer), public.qts_week_open(uuid, uuid, integer), public.qts_pledge(uuid, text), public.qts_got(uuid), public.qts_admin_got(uuid, uuid, boolean), public.qts_admin_start(uuid, text) from public, anon, authenticated;
grant execute on function public.qts_pledge(uuid, text), public.qts_got(uuid), public.qts_admin_got(uuid, uuid, boolean), public.qts_admin_start(uuid, text) to authenticated;

insert into public.schema_log(file) values ('20261228_0900_qt_pace.sql') on conflict (file) do update set applied_at = now();
commit;

notify pgrst, 'reload schema';

-- ── 실행 뒤 확인(이름 · 건수만) ──
--   select start_by, count(*) from public.qts_runs group by 1;                                                                          -- run 1
--   select count(*) from pg_proc where proname in ('qts_open_day', 'qts_week_day', 'qts_week_open', 'qts_pledge', 'qts_got', 'qts_admin_got', 'qts_admin_start');   -- 7
