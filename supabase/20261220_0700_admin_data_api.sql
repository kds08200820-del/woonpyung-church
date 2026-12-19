-- ============================================================
--  운평장로교회 — 목회행정 매니저 자료 API (다른 AI 가 열쇠로 읽어 감)
--  2026-12-20 담임목사 지시: "목회행정 매니저의 데이터를 api 로 다른 ai 에서 활용 할 수 있도록.
--    API 를 생성하고 관리 할 수 있도록. 설정에 API 관리를 열쇠 모양 아이콘과 함께."
--  Supabase ▸ SQL Editor 에 통째로 붙여넣고 Run (여러 번 실행해도 안전). 비파괴 변경만 있다.
--
--  [무엇이 바뀌나]
--   1) api_keys (20261115_2230 에서 만든 프로그램 키 장부)에 칸을 더한다 — 모두 비워 둘 수 있거나 기본값이 있다.
--        areas      : 이 열쇠로 읽을 수 있는 자료 (예: {sermons,bulletins})
--        expires_at : 끝나는 때 (비우면 끝 없음)
--        key_hint   : 열쇠 앞 10글자 (어느 열쇠인지 알아보는 용도. 이것만으로는 쓸 수 없다)
--        note       : 메모
--        created_by : 만든 관리자
--      자료 API 열쇠는 scope = 'data'. 주일학교 주보 프로그램 열쇠(scope 'ss_bulletin')는 그대로 둔다.
--   2) api_calls : 호출 기록 (언제 · 어느 열쇠 · 무슨 자료 · 몇 건). 관리자만 본다.
--   3) 관리자 함수 : api_key_create · api_key_update · api_key_revoke · api_key_list · api_call_log
--   4) 읽기 함수   : church_api(p_resource, p_from, p_to, p_q, p_limit, p_key)
--
--  [권한 설계]
--   · 읽기 전용. 열쇠로는 아무것도 고치거나 지울 수 없다.
--   · 열쇠 원문은 만들 때 한 번만 돌려준다. 장부에는 sha256 해시만 남는다.
--   · 열쇠마다 열 자료(areas)를 고른다. 고르지 않은 자료를 부르면 403.
--   · 폐기했거나 기한이 지난 열쇠는 403. 열쇠 하나가 1분에 60번 넘게 부르면 429.
--   · 내보내는 칸은 아래 목록으로 정해 둔다(그 밖의 칸은 나가지 않는다).
--       주보   : 헌금자 명단(offering) · 헌금 금액(offering_amounts)을 뺀다
--       교육   : 참가자 명단(participants)을 뺀다
--       신청서 : 신청서 안내만. 신청한 사람 명단(app_entries)은 나가지 않는다
--       심방 · 상담 : 교인 매칭 키(member_key, 생년월일이 든다)를 뺀다. 상담은 '비공개(민감)' 로 표시한 것을 뺀다
--   · 교적 · 재정 · 헌금 · 기도제목은 이 API 에 없다.
--
--  [부르는 법]
--   POST https://cetacttsdwzxjzkyozgd.supabase.co/rest/v1/rpc/church_api?apikey=<홈페이지 공개 열쇠>
--   머리글  x-api-key: <자료 열쇠 wpk_…>    Content-Type: application/json
--   본문    {"p_resource":"sermons","p_from":"2026-12-14","p_to":"2026-12-20"}
--   응답    {"resource":…,"count":…,"rows":[…],…}     p_resource 를 "help" 로 부르면 이 열쇠로 읽을 수 있는 자료 · 칸 설명이 나온다.
--
--  [되돌리기(롤백) — 삭제 정책에 따라 DROP 대신 권한 회수 · RENAME]
--   -- revoke execute on function public.church_api(text, date, date, text, integer, text) from anon, authenticated;   -- 바깥 호출이 바로 막힌다
--   -- revoke execute on function public.api_key_create(text, text[], timestamptz, text) from authenticated;
--   -- alter table public.api_calls rename to api_calls_archived;
--   -- alter table public.api_keys rename column areas      to areas_archived;
--   -- alter table public.api_keys rename column expires_at to expires_at_archived;
--   -- alter table public.api_keys rename column key_hint   to key_hint_archived;
--   -- alter table public.api_keys rename column note       to note_archived;
--   -- alter table public.api_keys rename column created_by to created_by_archived;
--   -- (함수는 4주 뒤 사람이 직접 drop function … 으로 지운다. 주일학교 주보 열쇠는 이 롤백과 상관없이 그대로 돈다.)
-- ============================================================

-- ── 1) 열쇠 장부에 칸 더하기 ──
alter table public.api_keys add column if not exists areas      text[] not null default '{}';
alter table public.api_keys add column if not exists expires_at timestamptz;
alter table public.api_keys add column if not exists key_hint   text;
alter table public.api_keys add column if not exists note       text;
alter table public.api_keys add column if not exists created_by uuid default auth.uid();

-- ── 2) 호출 기록 ──
create table if not exists public.api_calls (
  id         bigint generated always as identity primary key,
  key_id     bigint not null references public.api_keys(id),
  called_at  timestamptz not null default now(),
  resource   text not null,
  from_date  date,
  to_date    date,
  row_count  integer not null default 0
);
create index if not exists api_calls_key_time on public.api_calls (key_id, called_at desc);
create index if not exists api_calls_time on public.api_calls (called_at desc);

alter table public.api_calls enable row level security;
revoke all on public.api_calls from anon, authenticated;
grant select on public.api_calls to authenticated;
do $$
begin
  if not exists (select 1 from pg_policies
                 where schemaname = 'public' and tablename = 'api_calls' and policyname = 'api_calls admin select') then
    create policy "api_calls admin select" on public.api_calls for select to authenticated
      using (exists (select 1 from public.admins a where a.uid = auth.uid()));
  end if;
end $$;

-- ── 3) 도움 함수 ──
-- 자료 이름(영문 코드) 목록 — 화면의 체크 상자와 같은 차례
create or replace function public.api_area_codes()
returns text[] language sql immutable
set search_path = public as $$
  select array['sermons','worship','bulletins','songs','illustrations','edu','documents','forms','visits','counsels']::text[]
$$;

-- JSON 으로 적어 둔 글 칸(예: sermons.worship_order)을 JSON 으로. 깨진 글이면 글 그대로.
create or replace function public.api_try_json(p text)
returns json language plpgsql immutable
set search_path = public as $$
begin
  if p is null or btrim(p) = '' then return null; end if;
  if btrim(p) ~ '^[\[{]' then return p::json; end if;
  return to_json(p);
exception when others then
  return to_json(p);
end $$;

create or replace function public.api_is_admin()
returns boolean language sql stable security definer
set search_path = public as $$
  select coalesce(exists (select 1 from public.admins a where a.uid = auth.uid()), false)
$$;

-- ── 4) 관리자 함수 ──
-- 새 열쇠. 열쇠 원문은 이 응답에서만 볼 수 있다.
create or replace function public.api_key_create(p_label text, p_areas text[], p_expires_at timestamptz default null, p_note text default null)
returns json language plpgsql volatile security definer
set search_path = public as $$
declare
  v_label text := btrim(coalesce(p_label, ''));
  v_areas text[];
  v_key   text;
  v_id    bigint;
begin
  if not public.api_is_admin() then
    raise sqlstate 'PT403' using message = 'admin only';
  end if;
  if char_length(v_label) < 1 or char_length(v_label) > 60 then
    raise sqlstate 'PT400' using message = 'label must be 1-60 characters';
  end if;
  select coalesce(array_agg(distinct a order by a), '{}') into v_areas
    from unnest(coalesce(p_areas, '{}')) a where a is not null and a <> '';
  if cardinality(v_areas) = 0 then
    raise sqlstate 'PT400' using message = 'choose at least one area';
  end if;
  if not (v_areas <@ public.api_area_codes()) then
    raise sqlstate 'PT400' using message = 'unknown area';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise sqlstate 'PT400' using message = 'expires_at must be in the future';
  end if;

  -- gen_random_uuid() 둘 = 244비트 난수
  v_key := 'wpk_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

  insert into public.api_keys (label, scope, key_hash, areas, expires_at, key_hint, note, created_by)
  values (v_label, 'data', encode(sha256(convert_to(v_key, 'UTF8')), 'hex'), v_areas, p_expires_at,
          left(v_key, 10), nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  returning id into v_id;

  return json_build_object('id', v_id, 'key', v_key, 'key_hint', left(v_key, 10),
                           'label', v_label, 'areas', v_areas, 'expires_at', p_expires_at);
end $$;

-- 이름 · 자료 · 기한 · 메모 고치기 (자료 API 열쇠만, 폐기한 열쇠는 못 고침)
create or replace function public.api_key_update(p_id bigint, p_label text, p_areas text[], p_expires_at timestamptz default null, p_note text default null)
returns json language plpgsql volatile security definer
set search_path = public as $$
declare
  v_label text := btrim(coalesce(p_label, ''));
  v_areas text[];
  v_n     integer;
begin
  if not public.api_is_admin() then
    raise sqlstate 'PT403' using message = 'admin only';
  end if;
  if char_length(v_label) < 1 or char_length(v_label) > 60 then
    raise sqlstate 'PT400' using message = 'label must be 1-60 characters';
  end if;
  select coalesce(array_agg(distinct a order by a), '{}') into v_areas
    from unnest(coalesce(p_areas, '{}')) a where a is not null and a <> '';
  if cardinality(v_areas) = 0 then
    raise sqlstate 'PT400' using message = 'choose at least one area';
  end if;
  if not (v_areas <@ public.api_area_codes()) then
    raise sqlstate 'PT400' using message = 'unknown area';
  end if;

  update public.api_keys
     set label = v_label, areas = v_areas, expires_at = p_expires_at,
         note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_id and scope = 'data' and revoked_at is null;
  get diagnostics v_n = row_count;
  return json_build_object('ok', v_n = 1, 'n', v_n);
end $$;

-- 폐기 — 되살릴 수 없다(새 열쇠를 만든다). 주일학교 주보 프로그램 열쇠도 여기서 폐기할 수 있다.
create or replace function public.api_key_revoke(p_id bigint)
returns json language plpgsql volatile security definer
set search_path = public as $$
declare v_n integer;
begin
  if not public.api_is_admin() then
    raise sqlstate 'PT403' using message = 'admin only';
  end if;
  update public.api_keys set revoked_at = now() where id = p_id and revoked_at is null;
  get diagnostics v_n = row_count;
  return json_build_object('ok', true, 'n', v_n);
end $$;

-- 열쇠 목록 (해시는 내보내지 않는다)
create or replace function public.api_key_list()
returns json language plpgsql stable security definer
set search_path = public as $$
declare v json;
begin
  if not public.api_is_admin() then
    raise sqlstate 'PT403' using message = 'admin only';
  end if;
  select coalesce(json_agg(r order by r.revoked_at is not null, r.created_at desc), '[]'::json) into v
  from (
    select k.id, k.label, k.scope, k.areas, k.key_hint, k.note, k.created_at, k.expires_at, k.revoked_at,
           k.last_used_at, k.use_count,
           (select count(*) from public.api_calls c where c.key_id = k.id and c.called_at > now() - interval '7 days')::int as calls_7d
    from public.api_keys k
  ) r;
  return v;
end $$;

-- 최근 호출 기록
create or replace function public.api_call_log(p_limit integer default 50)
returns json language plpgsql stable security definer
set search_path = public as $$
declare v json;
begin
  if not public.api_is_admin() then
    raise sqlstate 'PT403' using message = 'admin only';
  end if;
  select coalesce(json_agg(r order by r.called_at desc, r.id desc), '[]'::json) into v
  from (
    select c.id, c.called_at, c.key_id, k.label, c.resource, c.from_date, c.to_date, c.row_count
    from public.api_calls c join public.api_keys k on k.id = c.key_id
    order by c.called_at desc, c.id desc
    limit greatest(1, least(coalesce(p_limit, 50), 200))
  ) r;
  return v;
end $$;

-- ── 5) 읽기 함수 (다른 AI 가 부른다) ──
create or replace function public.church_api(
  p_resource text,
  p_from     date    default null,
  p_to       date    default null,
  p_q        text    default null,
  p_limit    integer default 50,
  p_key      text    default null)
returns json language plpgsql volatile security definer
set search_path = public as $$
declare
  v_hdr  json;
  v_key  text;
  v_k    public.api_keys%rowtype;
  v_res  text := lower(btrim(coalesce(p_resource, '')));
  v_q    text := nullif(lower(btrim(coalesce(p_q, ''))), '');
  v_lim  integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_rows json;
  v_n    integer;
begin
  -- 열쇠: 본문 p_key 가 먼저, 없으면 머리글 x-api-key
  begin
    v_hdr := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    v_hdr := null;
  end;
  v_key := coalesce(nullif(btrim(coalesce(p_key, '')), ''), nullif(btrim(coalesce(v_hdr ->> 'x-api-key', '')), ''));

  if v_key is null or char_length(v_key) < 32 then
    raise sqlstate 'PT401' using message = 'missing api key (send header x-api-key)';
  end if;

  select * into v_k from public.api_keys k
   where k.key_hash = encode(sha256(convert_to(v_key, 'UTF8')), 'hex') and k.scope = 'data';
  if not found then
    raise sqlstate 'PT403' using message = 'invalid api key';
  end if;
  if v_k.revoked_at is not null then
    raise sqlstate 'PT403' using message = 'api key revoked';
  end if;
  if v_k.expires_at is not null and v_k.expires_at <= now() then
    raise sqlstate 'PT403' using message = 'api key expired';
  end if;
  if (select count(*) from public.api_calls c where c.key_id = v_k.id and c.called_at > now() - interval '1 minute') >= 60 then
    raise sqlstate 'PT429' using message = 'too many requests (60 per minute)';
  end if;

  if p_from is not null and p_to is not null and p_from > p_to then
    raise sqlstate 'PT400' using message = 'p_from must be on or before p_to';
  end if;

  if v_res in ('', 'help') then
    v_res := 'help';
    v_rows := (
      select coalesce(json_agg(json_build_object('resource', a.code, 'name', a.name, 'date_field', a.datef, 'fields', a.fields) order by a.ord), '[]'::json)
      from (values
        (1, 'sermons',       '설교 (주일 · 수요 · 새벽 · 매일 QT 등 예배별 설교와 그날의 예배 순서)', 'sermon_date',
            'id, sermon_date, service(예배), title, scripture(본문), preacher, series, keywords, status, summary(요약), content(원고 · 메모), hymns(찬송 번호), gyodok(교독문), praise(찬양 JSON), worship_order(예배 순서 JSON: label · detail), prayer(설교 후 기도), bible_text(본문 전문), qt_bible_text, media_url, file_url'),
        (2, 'worship',       '예배 순서 양식 (예배 종류별 기본 순서)', null,
            'service, items(순서 JSON), updated_at'),
        (3, 'bulletins',     '주보 (헌금자 명단 · 금액은 빠짐)', 'bdate',
            'id, bdate, title, scripture, preacher, published, updated_at, data(주보 내용 JSON: order · notices · column · summary 등)'),
        (4, 'songs',         '찬양곡 목록', null,
            'id, title, type, theme_tags, use_tags, difficulty, familiarity, hymn_no, transpose, youtube_url, lyrics_url, note, updated_at'),
        (5, 'illustrations', '예화 클립', 'ref_date',
            'id, ref_date, scripture, title, source, content, created_at'),
        (6, 'edu',           '교육 기록 (참가자 명단은 빠짐)', 'edu_date',
            'id, edu_date, end_date, title, target, teacher, leaders, cohort, class_name, meet_info, attendance, content'),
        (7, 'documents',     '자료실 문서', 'doc_date',
            'id, doc_date, title, category, manager, file_url, content'),
        (8, 'forms',         '신청서 안내 (신청자 명단은 빠짐)', 'event_date',
            'id, kind, title, summary, body, event_date, event_time, place, open_at, close_at, fee_adult, fee_minor, target_note, published'),
        (9, 'visits',        '심방 기록 (성도 이름이 들어 있음)', 'visit_date',
            'id, visit_date, member_name, category, location, pastor, content'),
        (10, 'counsels',     '상담 기록 (비공개로 표시한 상담은 빠짐)', 'counsel_date',
            'id, counsel_date, member_name, category, counselor, content, followup')
      ) as a(ord, code, name, datef, fields)
      where a.code = any (v_k.areas)
    );
  elsif not (v_res = any (public.api_area_codes())) then
    raise sqlstate 'PT400' using message = 'unknown resource: ' || v_res || ' (call with p_resource "help")';
  elsif not (v_res = any (v_k.areas)) then
    raise sqlstate 'PT403' using message = 'this key cannot read: ' || v_res;
  elsif v_res = 'sermons' then
    select coalesce(json_agg(r), '[]'::json) into v_rows from (
      select s.id, s.sermon_date, s.service, s.title, s.scripture, s.preacher, s.series, s.keywords, s.status,
             s.summary, s.content, s.hymns, s.gyodok, public.api_try_json(s.praise) as praise,
             public.api_try_json(s.worship_order) as worship_order, s.prayer, s.bible_text, s.qt_bible_text,
             s.media_url, s.file_url
      from public.sermons s
      where (p_from is null or s.sermon_date >= p_from) and (p_to is null or s.sermon_date <= p_to)
        and (v_q is null or strpos(lower(concat_ws(' ', s.title, s.scripture, s.service, s.preacher, s.series, s.keywords, s.summary)), v_q) > 0)
      order by s.sermon_date desc nulls last, s.service
      limit v_lim) r;
  elsif v_res = 'worship' then
    select coalesce(json_agg(r), '[]'::json) into v_rows from (
      select t.service, t.items, t.updated_at
      from public.worship_templates t
      where (v_q is null or strpos(lower(t.service), v_q) > 0)
      order by t.service
      limit v_lim) r;
  elsif v_res = 'bulletins' then
    select coalesce(json_agg(r), '[]'::json) into v_rows from (
      select b.id, b.bdate, b.title, b.scripture, b.preacher, b.published, b.updated_at,
             (coalesce(b.data, '{}'::jsonb) - 'offering' - 'offering_amounts') as data
      from public.bulletins b
      where (p_from is null or b.bdate >= p_from) and (p_to is null or b.bdate <= p_to)
        and (v_q is null or strpos(lower(concat_ws(' ', b.title, b.scripture, b.preacher)), v_q) > 0)
      order by b.bdate desc
      limit v_lim) r;
  elsif v_res = 'songs' then
    select coalesce(json_agg(r), '[]'::json) into v_rows from (
      select w.id, w.title, w.type, w.theme_tags, w.use_tags, w.difficulty, w.familiarity, w.hymn_no, w.transpose,
             w.youtube_url, w.lyrics_url, w.note, w.updated_at
      from public.worship_songs w
      where (v_q is null or strpos(lower(concat_ws(' ', w.title, w.type, array_to_string(w.theme_tags, ' '), array_to_string(w.use_tags, ' '), w.note)), v_q) > 0)
      order by w.title
      limit v_lim) r;
  elsif v_res = 'illustrations' then
    select coalesce(json_agg(r), '[]'::json) into v_rows from (
      select i.id, i.ref_date, i.scripture, i.title, i.source, i.content, i.created_at
      from public.sermon_illustrations i
      where (p_from is null or i.ref_date >= p_from) and (p_to is null or i.ref_date <= p_to)
        and (v_q is null or strpos(lower(concat_ws(' ', i.title, i.scripture, i.source, i.content)), v_q) > 0)
      order by i.ref_date desc nulls last, i.created_at desc
      limit v_lim) r;
  elsif v_res = 'edu' then
    select coalesce(json_agg(r), '[]'::json) into v_rows from (
      select e.id, e.edu_date, e.end_date, e.title, e.target, e.teacher, e.leaders, e.cohort, e.class_name,
             e.meet_info, e.attendance, e.content
      from public.edu_records e
      where (p_from is null or e.edu_date >= p_from) and (p_to is null or e.edu_date <= p_to)
        and (v_q is null or strpos(lower(concat_ws(' ', e.title, e.target, e.teacher, e.cohort, e.class_name, e.content)), v_q) > 0)
      order by e.edu_date desc nulls last
      limit v_lim) r;
  elsif v_res = 'documents' then
    select coalesce(json_agg(r), '[]'::json) into v_rows from (
      select d.id, d.doc_date, d.title, d.category, d.manager, d.file_url, d.content
      from public.documents d
      where (p_from is null or d.doc_date >= p_from) and (p_to is null or d.doc_date <= p_to)
        and (v_q is null or strpos(lower(concat_ws(' ', d.title, d.category, d.manager, d.content)), v_q) > 0)
      order by d.doc_date desc nulls last
      limit v_lim) r;
  elsif v_res = 'forms' then
    select coalesce(json_agg(r), '[]'::json) into v_rows from (
      select f.id, f.kind, f.title, f.summary, f.body, f.event_date, f.event_time, f.place, f.open_at, f.close_at,
             f.fee_adult, f.fee_minor, f.target_note, f.published
      from public.app_forms f
      where (p_from is null or f.event_date >= p_from) and (p_to is null or f.event_date <= p_to)
        and (v_q is null or strpos(lower(concat_ws(' ', f.title, f.summary, f.place)), v_q) > 0)
      order by f.event_date desc nulls last, f.id desc
      limit v_lim) r;
  elsif v_res = 'visits' then
    select coalesce(json_agg(r), '[]'::json) into v_rows from (
      select v.id, v.visit_date, v.member_name, v.category, v.location, v.pastor, v.content
      from public.visitations v
      where (p_from is null or v.visit_date >= p_from) and (p_to is null or v.visit_date <= p_to)
        and (v_q is null or strpos(lower(concat_ws(' ', v.member_name, v.category, v.location, v.pastor, v.content)), v_q) > 0)
      order by v.visit_date desc nulls last
      limit v_lim) r;
  elsif v_res = 'counsels' then
    select coalesce(json_agg(r), '[]'::json) into v_rows from (
      select c.id, c.counsel_date, c.member_name, c.category, c.counselor, c.content, c.followup
      from public.counsels c
      where c.is_private is not true
        and (p_from is null or c.counsel_date >= p_from) and (p_to is null or c.counsel_date <= p_to)
        and (v_q is null or strpos(lower(concat_ws(' ', c.member_name, c.category, c.counselor, c.content, c.followup)), v_q) > 0)
      order by c.counsel_date desc nulls last
      limit v_lim) r;
  end if;

  v_n := json_array_length(v_rows);
  insert into public.api_calls (key_id, resource, from_date, to_date, row_count)
  values (v_k.id, v_res, p_from, p_to, v_n);
  update public.api_keys set last_used_at = now(), use_count = use_count + 1 where id = v_k.id;

  return json_build_object(
    'church', '운평장로교회', 'resource', v_res, 'from', p_from, 'to', p_to, 'q', p_q,
    'limit', v_lim, 'count', v_n, 'retrieved_at', now(), 'rows', v_rows);
end $$;

-- ── 6) 권한 ──
-- Supabase 는 새 함수에 anon · authenticated 실행 권한을 기본으로 준다 → 관리자 함수는 anon 에서 걷는다.
revoke all on function public.api_area_codes() from public, anon;
revoke all on function public.api_try_json(text) from public, anon;
revoke all on function public.api_is_admin() from public, anon;
revoke all on function public.api_key_create(text, text[], timestamptz, text) from public, anon;
revoke all on function public.api_key_update(bigint, text, text[], timestamptz, text) from public, anon;
revoke all on function public.api_key_revoke(bigint) from public, anon;
revoke all on function public.api_key_list() from public, anon;
revoke all on function public.api_call_log(integer) from public, anon;
revoke all on function public.church_api(text, date, date, text, integer, text) from public;
grant execute on function public.api_area_codes() to authenticated;
grant execute on function public.api_try_json(text) to authenticated;
grant execute on function public.api_is_admin() to authenticated;
grant execute on function public.api_key_create(text, text[], timestamptz, text) to authenticated;
grant execute on function public.api_key_update(bigint, text, text[], timestamptz, text) to authenticated;
grant execute on function public.api_key_revoke(bigint) to authenticated;
grant execute on function public.api_key_list() to authenticated;
grant execute on function public.api_call_log(integer) to authenticated;
grant execute on function public.church_api(text, date, date, text, integer, text) to anon, authenticated;

-- 새 칸 · 새 함수를 REST API 가 바로 알아보게 한다.
notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20261220_0700_admin_data_api.sql') on conflict (file) do update set applied_at = now();

-- ── 확인(메타데이터 · 건수만) ──
-- select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'api_keys'
--           and column_name in ('areas', 'expires_at', 'key_hint', 'note', 'created_by')) as cols,                            -- 5
--        (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'api_calls') as calls_tbl,   -- 1
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in
--           ('api_key_create', 'api_key_update', 'api_key_revoke', 'api_key_list', 'api_call_log', 'church_api')) as fns,    -- 6
--        has_function_privilege('anon', 'public.church_api(text, date, date, text, integer, text)', 'execute') as anon_api, -- true
--        has_function_privilege('anon', 'public.api_key_create(text, text[], timestamptz, text)', 'execute') as anon_create, -- false
--        (select count(*) from public.api_keys where scope = 'data') as data_keys;                                         -- 처음엔 0
