-- ============================================================
--  강의실 「QT 학교」 — 수강료 · 입금 계좌 · 입금 확인 (2026-12-27 담임목사 요청: 교재 포함 10,000원, 계좌는 기존 신청서를 받던 계좌)
--
--  [무엇]
--    · qts_runs.fee · pay_form : 기수의 수강료(원)와 입금 계좌를 가져올 신청서(app_forms). 계좌번호는 여기에 다시 적지 않는다
--    · qts_enroll.paid_at      : 관리자가 입금을 확인한 때
--    · qts_admin_fee(기수, 수강료, 신청서) · qts_admin_paid(기수, 사람, 확인 여부) : 관리자만
--    · qts_state : 수강료는 누구에게나, 계좌는 로그인했고 아직 입금이 확인되지 않은 사람에게만
--    · qts_admin_state : 수강료 · 신청서 · 사람마다 입금 확인한 때
--    · 이미 개설된 1기에 수강료 10,000원과 「모두의찬양」 신청서의 계좌를 적어 둔다(운영 화면에서 바꿀 수 있다)
--  [안전] 열 셋과 함수 둘을 더하고 함수 둘을 바꾼다. 지우는 것은 없다. 두 번 실행해도 같다.
--  필요한 것: 20261227_1800_qt_book.sql · 20261010_1140_app_forms.sql
--
--  [되돌리는 방법] supabase/20261227_1800_qt_book.sql 을 다시 실행(함수가 앞의 것으로 돌아간다. 새 열은 남아도 쓰이지 않는다)
-- ============================================================
begin;

alter table public.qts_runs add column if not exists fee integer not null default 0 check (fee between 0 and 1000000);
alter table public.qts_runs add column if not exists pay_form bigint references public.app_forms (id) on delete set null;
alter table public.qts_enroll add column if not exists paid_at timestamptz;

-- ── 관리자: 수강료와 입금 계좌(신청서를 골라 그 계좌를 쓴다) ──
create or replace function public.qts_admin_fee(p_edu uuid, p_fee integer, p_form bigint default null) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  if not exists (select 1 from public.edu_records e where e.id = p_edu and e.course_code = 'qt') then return json_build_object('ok', false, 'error', '개설된 QT 학교를 찾을 수 없습니다.'); end if;
  if p_fee is null or p_fee < 0 or p_fee > 1000000 then return json_build_object('ok', false, 'error', '수강료가 올바르지 않습니다.'); end if;
  if p_fee > 0 and not exists (select 1 from public.app_forms f where f.id = p_form and f.pay_account <> '') then return json_build_object('ok', false, 'error', '입금 계좌를 골라 주십시오.'); end if;
  insert into public.qts_runs (edu_id) values (p_edu) on conflict (edu_id) do nothing;
  update public.qts_runs set fee = p_fee, pay_form = p_form, updated_at = now() where edu_id = p_edu;
  return json_build_object('ok', true);
end $$;

-- ── 관리자: 입금 확인(p_on = false 는 되돌리기). 수강 허락은 따로 한다 ──
create or replace function public.qts_admin_paid(p_edu uuid, p_user uuid, p_on boolean) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 할 수 있습니다.'); end if;
  update public.qts_enroll e set paid_at = case when p_on then coalesce(e.paid_at, now()) end where e.edu_id = p_edu and e.user_id = p_user;
  if not found then return json_build_object('ok', false, 'error', '신청을 찾을 수 없습니다.'); end if;
  return json_build_object('ok', true);
end $$;

-- ── 성도 화면: 수강료 · 계좌 · 입금 확인을 더한다(나머지는 20261227_1800 그대로) ──
create or replace function public.qts_state() returns json
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_admin boolean := public.qts_is_admin(); v_edu uuid; r public.edu_records; v_to date; v_status text; v_book timestamptz; v_started boolean; v_can boolean; v_fee integer; v_form bigint; v_paid timestamptz;
begin
  select e.id into v_edu
    from public.edu_records e left join public.qts_enroll n on n.edu_id = e.id and n.user_id = v_uid
    left join public.edu_completions c on c.edu_id = e.id and c.user_id = v_uid and c.voided_at is null
   where e.course_code = 'qt' and (n.user_id is not null or public.qts_applying(e.id))
   order by (coalesce(n.status, '') = 'active' and c.id is null) desc, public.qts_applying(e.id) desc, e.edu_date desc nulls last, e.id limit 1;
  if v_edu is null and not v_admin then return json_build_object('ok', true, 'admin', false, 'run', null); end if;
  select * into r from public.edu_records where id = v_edu;
  select a.apply_to, a.fee, a.pay_form into v_to, v_fee, v_form from public.qts_runs a where a.edu_id = v_edu;
  select n.status, n.book_at, n.paid_at into v_status, v_book, v_paid from public.qts_enroll n where n.edu_id = v_edu and n.user_id = v_uid;
  v_started := v_edu is not null and public.qts_started(v_edu);
  v_can := v_admin or (coalesce(v_status = 'active', false) and v_started);
  return json_build_object('ok', true, 'admin', v_admin, 'status', v_status, 'can', v_can, 'started', v_started, 'book', v_book,
    'run', case when v_edu is not null then json_build_object('id', r.id, 'title', r.title, 'cohort', r.cohort, 'from', r.edu_date, 'to', r.end_date,
                 'teacher', r.teacher, 'content', r.content, 'applying', public.qts_applying(v_edu), 'apply_to', v_to, 'fee', coalesce(v_fee, 0)) end,
    'paid', v_paid,
    'pay', case when v_uid is not null and v_fee > 0 and v_paid is null then (select json_build_object('bank', f.pay_bank, 'account', f.pay_account, 'holder', f.pay_holder)
              from public.app_forms f where f.id = v_form and f.pay_account <> '') end,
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

create or replace function public.qts_admin_state(p_edu uuid) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.qts_is_admin() then return json_build_object('ok', false, 'error', '관리자만 볼 수 있습니다.'); end if;
  return (select json_build_object('ok', true, 'id', e.id, 'title', e.title, 'cohort', e.cohort, 'from', e.edu_date, 'to', e.end_date, 'content', e.content,
      'state', coalesce(r.apply_state, 'draft'), 'applying', public.qts_applying(e.id), 'apply_to', r.apply_to, 'noticed_at', r.noticed_at, 'fee', coalesce(r.fee, 0), 'pay_form', r.pay_form,
      'published', (select count(*) from public.qts_lessons l where l.published_at is not null),
      'people', coalesce((select json_agg(json_build_object('id', n.user_id, 'status', n.status, 'at', n.created_at, 'book', n.book_at, 'paid', n.paid_at,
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

revoke all on function public.qts_admin_fee(uuid, integer, bigint), public.qts_admin_paid(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.qts_admin_fee(uuid, integer, bigint), public.qts_admin_paid(uuid, uuid, boolean) to authenticated;

-- ── 1기: 10,000원 · 「모두의찬양」 신청서의 계좌. 이미 정해 둔 것은 바꾸지 않는다 ──
insert into public.qts_runs (edu_id) select e.id from public.edu_records e where e.course_code = 'qt' and e.cohort = '1기' on conflict (edu_id) do nothing;
update public.qts_runs r set fee = 10000, pay_form = f.id, updated_at = now()
  from public.edu_records e, (select id from public.app_forms where title like '%모두의찬양%' and pay_account <> '' order by id desc limit 1) f
 where e.id = r.edu_id and e.course_code = 'qt' and e.cohort = '1기' and r.fee = 0 and r.pay_form is null;

insert into public.schema_log(file) values ('20261227_2000_qt_fee.sql') on conflict (file) do update set applied_at = now();
commit;

notify pgrst, 'reload schema';

-- ── 실행 뒤 확인(계좌번호는 보지 않는다) ──
--   select r.fee, f.title, f.pay_account <> '' as 계좌있음 from public.qts_runs r join public.app_forms f on f.id = r.pay_form;   -- 10000 · 모두의찬양 … · true
