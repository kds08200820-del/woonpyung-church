// 목회행정 매니저 자료 API(20261220_0700_admin_data_api) 시험 — 가짜 자료만(PGlite).
//   node tools/sqltest/admin_data_api.test.mjs <저장소 경로>      (@electric-sql/pglite@0.2 필요)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import crypto from 'crypto';
const repo = process.argv[2] || '.';
const db = new PGlite();
const q = (s, p) => db.query(s, p);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
const ADMIN = '00000000-0000-0000-0000-000000000009', USER = '00000000-0000-0000-0000-000000000001';
const sha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

// ── Supabase 흉내 + 운영 DB 와 같은 칸의 빈 표(가짜) ──
await db.exec(`
create role anon; create role authenticated;
create schema auth;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
grant usage on schema public to authenticated, anon;
alter default privileges in schema public grant execute on functions to anon, authenticated;   -- Supabase 기본 권한 흉내
alter default privileges in schema public grant all on tables to anon, authenticated;
create table public.admins(uid uuid primary key); insert into public.admins values ('${ADMIN}');
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.sermons(id uuid primary key default gen_random_uuid(), sermon_date date, service text, title text, scripture text, preacher text,
  media_url text, file_url text, content text, created_by uuid, created_at timestamptz default now(), gyodok text, hymns text, praise text,
  worship_order text, bible_text text, qt_bible_text text, prayer text, series text, keywords text, summary text, status text);
create table public.worship_templates(service text primary key, items jsonb, updated_at timestamptz default now());
create table public.bulletins(id uuid primary key default gen_random_uuid(), bdate date not null, title text, scripture text, preacher text,
  data jsonb not null default '{}', published boolean not null default false, created_at timestamptz default now(), updated_at timestamptz default now());
create table public.worship_songs(id uuid primary key default gen_random_uuid(), title text not null, type text, theme_tags text[] default '{}',
  use_tags text[] default '{}', difficulty text, familiarity text, hymn_no int, transpose text, youtube_url text, lyrics_url text, note text,
  created_by uuid, created_at timestamptz default now(), updated_at timestamptz default now());
create table public.sermon_illustrations(id uuid primary key default gen_random_uuid(), ref_date date, scripture text, title text, source text,
  content text not null, created_by uuid, created_at timestamptz default now());
create table public.edu_records(id uuid primary key default gen_random_uuid(), edu_date date, title text, target text, teacher text, attendance text,
  content text, created_by uuid, created_at timestamptz default now(), end_date date, participants text default '[]', cohort text, class_name text,
  talent_reward numeric(8,1) default 0, course_code text, meet_info text, leaders text);
create table public.documents(id uuid primary key default gen_random_uuid(), doc_date date, title text, category text, manager text, file_url text,
  content text, created_by uuid, created_at timestamptz default now());
create table public.app_forms(id bigserial primary key, title text not null, summary text not null default '', body text not null default '',
  event_date date, event_time time, place text not null default '', open_at timestamptz not null default now(), close_at timestamptz,
  fee_adult integer not null default 0, fee_minor integer not null default 0, ask_minor boolean not null default true, memo_label text not null default '',
  pay_bank text not null default '', pay_account text not null default '', pay_holder text not null default '', pay_toss_url text not null default '',
  show_hero boolean not null default true, published boolean not null default true, created_by uuid, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), image_url text, people_label text, allow_same_name boolean, kind text, questions jsonb, target_note text);
create table public.visitations(id uuid primary key default gen_random_uuid(), visit_date date, member_name text, member_key text, category text,
  location text, pastor text, content text, created_by uuid, created_at timestamptz default now());
create table public.counsels(id uuid primary key default gen_random_uuid(), counsel_date date, member_name text, member_key text, category text,
  counselor text, content text, followup text, is_private boolean default true, created_by uuid, created_at timestamptz default now());
`);
// 앞선 마이그레이션(주일학교 주보 프로그램 열쇠)부터
await db.exec(fs.readFileSync(repo + '/supabase/20261115_2230_ss_bulletin_api.sql', 'utf8'));
const mig = fs.readFileSync(repo + '/supabase/20261220_0700_admin_data_api.sql', 'utf8');
await db.exec(mig); await db.exec(mig);
ok(true, '마이그레이션 두 번 실행해도 오류 없음');

const cols = (await q(`select column_name, is_nullable, column_default from information_schema.columns where table_name = 'api_keys'
  and column_name in ('areas','expires_at','key_hint','note','created_by') order by column_name`)).rows;
ok(cols.length === 5 && cols.every((c) => c.is_nullable === 'YES' || c.column_default != null), '새 칸 다섯: 비워 둘 수 있거나 기본값');
ok((await q(`select count(*)::int n from public.schema_log where file = '20261220_0700_admin_data_api.sql'`)).rows[0].n === 1, 'schema_log 기록');

// ── 가짜 자료 ──
await db.exec(`
insert into public.sermons(sermon_date, service, title, scripture, preacher, summary, content, worship_order, praise, hymns) values
 ('2026-12-20','주일 낮 예배','가짜 설교 하나','미가 3:1-12','가짜 목사','가짜 요약','가짜 원고','[{"label":"기도","detail":"가짜 장로"}]','[]','1,305'),
 ('2026-12-16','수요기도회','가짜 수요 설교','요한복음 3:16','가짜 목사',null,null,'{깨진 JSON',null,null),
 ('2026-12-13','주일 낮 예배','지난주 가짜 설교','고린도후서 11:1-5','가짜 목사',null,null,null,null,null),
 ('2026-11-01','새벽기도','오래된 가짜 설교','시편 23','가짜 전도사',null,null,'',null,null);
insert into public.worship_templates(service, items) values ('주일 낮 예배', '[{"label":"묵도"}]');
insert into public.bulletins(bdate, title, data, published) values
 ('2026-12-20','가짜 주보','{"notices":"가짜 광고","offering":{"감사헌금":"가짜 이름"},"offering_amounts":{"합계":"1,000"},"order":[{"name":"기도"}]}', true);
insert into public.worship_songs(title, type, theme_tags) values ('가짜 찬양 가','CCM','{성탄}'), ('가짜 찬양 나','찬송가','{감사}');
insert into public.sermon_illustrations(ref_date, title, content) values ('2026-12-01','가짜 예화','가짜 예화 본문');
insert into public.edu_records(edu_date, title, participants, leaders) values ('2026-12-05','가짜 새가족반','["가짜 참가자"]','가짜 교사');
insert into public.documents(doc_date, title, category) values ('2026-12-02','가짜 문서','공문');
insert into public.app_forms(title, event_date, pay_account) values ('가짜 수련회', '2027-01-10', '000-0000');
insert into public.visitations(visit_date, member_name, member_key, content) values ('2026-12-10','가짜 성도','가짜 성도|19500101','가짜 심방');
insert into public.counsels(counsel_date, member_name, member_key, content, is_private) values
 ('2026-12-11','가짜 공개 상담','가짜|19600101','가짜 내용', false),
 ('2026-12-12','가짜 비공개 상담','가짜|19700101','민감한 가짜 내용', true);
`);

const as = async (role, uid, sql, p, hdr) => {
  await db.exec(`select set_config('t.uid','${uid || ''}',false)`);
  await db.exec(`select set_config('request.headers', '${hdr ? JSON.stringify(hdr).replace(/'/g, "''") : ''}', false)`);
  await db.exec('set role ' + role);
  try { return (await q(sql, p)).rows; } finally { await db.exec('reset role'); await db.exec(`select set_config('request.headers','',false)`); }
};
const err = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };
const api = async (body, hdr) => (await as('anon', null,
  `select public.church_api(p_resource => $1, p_from => $2::date, p_to => $3::date, p_q => $4, p_limit => $5, p_key => $6) r`,
  [body.p_resource ?? null, body.p_from ?? null, body.p_to ?? null, body.p_q ?? null, body.p_limit ?? null, body.p_key ?? null], hdr))[0].r;
const create = (uid, label, areas, exp = null, note = null) =>
  as('authenticated', uid, `select public.api_key_create($1, $2::text[], $3::timestamptz, $4) r`, [label, areas, exp, note]);

// ── 열쇠 만들기: 관리자만 ──
let e = await err(() => as('anon', null, `select public.api_key_create('x', '{sermons}')`));
ok(e && /permission denied/i.test(e.message), 'anon 은 열쇠를 만들 수 없음(권한 없음)');
e = await err(() => create(USER, '가짜', ['sermons']));
ok(e && /admin only/.test(e.message), '관리자가 아닌 로그인 계정도 못 만듦');
e = await err(() => create(ADMIN, '가짜', []));
ok(e && /at least one area/.test(e.message), '자료를 하나도 안 고르면 거절');
e = await err(() => create(ADMIN, '가짜', ['gyojeok']));
ok(e && /unknown area/.test(e.message), '목록에 없는 자료(교적)는 거절');
e = await err(() => create(ADMIN, '가짜', ['sermons'], '2020-01-01T00:00:00Z'));
ok(e && /future/.test(e.message), '이미 지난 기한은 거절');
e = await err(() => create(ADMIN, '   ', ['sermons']));
ok(e && /label/.test(e.message), '이름이 비면 거절');

const k1 = (await create(ADMIN, '가짜 ChatGPT', ['sermons', 'bulletins', 'counsels', 'sermons'], null, '가짜 메모'))[0].r;
ok(/^wpk_[0-9a-f]{64}$/.test(k1.key) && k1.key_hint === k1.key.slice(0, 10), '열쇠 = wpk_ + 16진수 64자, 앞 10글자 힌트');
ok(JSON.stringify(k1.areas) === JSON.stringify(['bulletins', 'counsels', 'sermons']), '자료 목록: 겹침 없이 정렬');
const stored = (await q(`select * from public.api_keys where id = $1`, [k1.id])).rows[0];
ok(stored.key_hash === sha(k1.key) && stored.scope === 'data' && stored.created_by === ADMIN && stored.note === '가짜 메모', '장부엔 해시 · scope data · 만든 사람 · 메모');
ok(!Object.values(stored).some((v) => typeof v === 'string' && v.includes(k1.key)), '열쇠 원문은 장부 어디에도 없음');

// ── 부르기 ──
let r = await api({ p_resource: 'sermons', p_key: k1.key });
ok(r.count === 4 && r.rows[0].title === '가짜 설교 하나' && r.resource === 'sermons', '설교: 본문 p_key 로 4건, 최근 것부터');
ok(Array.isArray(r.rows[0].worship_order) && r.rows[0].worship_order[0].label === '기도', '예배 순서(JSON 글)를 JSON 으로 풀어 줌');
ok(r.rows[1].worship_order === '{깨진 JSON' && r.rows[3].worship_order == null, '깨진 JSON 은 글 그대로, 빈 글은 null (오류 없음)');
ok(!('created_by' in r.rows[0]) && 'summary' in r.rows[0] && 'content' in r.rows[0], '정해 둔 칸만(created_by 없음)');

r = await api({ p_resource: 'sermons', p_from: '2026-12-14', p_to: '2026-12-20' }, { 'x-api-key': k1.key });
ok(r.count === 2 && r.rows.map((x) => x.service).join() === '주일 낮 예배,수요기도회', '머리글 x-api-key + 한 주(12/14~12/20) = 주일 · 수요 2건');
r = await api({ p_resource: 'SERMONS', p_q: '요한복음' }, { 'x-api-key': k1.key });
ok(r.count === 1 && r.rows[0].title === '가짜 수요 설교', '찾기(p_q) · 자료 이름 대소문자 무관');
r = await api({ p_resource: 'sermons', p_limit: 1 }, { 'x-api-key': k1.key });
ok(r.count === 1 && r.limit === 1, 'p_limit 1 → 1건');
r = await api({ p_resource: 'sermons', p_limit: 100000 }, { 'x-api-key': k1.key });
ok(r.limit === 200, 'p_limit 은 200 까지');
r = await api({ p_resource: 'sermons', p_q: '%' }, { 'x-api-key': k1.key });
ok(r.count === 0, "찾기 글의 % 는 그대로 글자(패턴 아님)");

r = await api({ p_resource: 'bulletins' }, { 'x-api-key': k1.key });
ok(r.count === 1 && r.rows[0].data.notices === '가짜 광고' && !('offering' in r.rows[0].data) && !('offering_amounts' in r.rows[0].data), '주보: 광고는 있고 헌금자 명단 · 금액은 빠짐');

r = await api({ p_resource: 'counsels' }, { 'x-api-key': k1.key });
ok(r.count === 1 && r.rows[0].member_name === '가짜 공개 상담' && !('member_key' in r.rows[0]), '상담: 비공개 표시는 빠지고, 매칭 키(생년월일)도 빠짐');

r = await api({ p_resource: 'help' }, { 'x-api-key': k1.key });
ok(r.resource === 'help' && r.rows.map((x) => x.resource).join() === 'sermons,bulletins,counsels', 'help: 이 열쇠로 읽을 수 있는 자료만 설명');
r = await api({}, { 'x-api-key': k1.key });
ok(r.resource === 'help', '자료 이름 없이 부르면 help');

e = await err(() => api({ p_resource: 'visits' }, { 'x-api-key': k1.key }));
ok(e && /cannot read: visits/.test(e.message), '열지 않은 자료(심방)는 403');
e = await err(() => api({ p_resource: 'gyojeok' }, { 'x-api-key': k1.key }));
ok(e && /unknown resource/.test(e.message), '없는 자료(교적)는 400');
e = await err(() => api({ p_resource: 'sermons', p_from: '2026-12-20', p_to: '2026-12-01' }, { 'x-api-key': k1.key }));
ok(e && /p_from must be/.test(e.message), '시작이 끝보다 늦으면 400');
e = await err(() => api({ p_resource: 'sermons' }));
ok(e && /missing api key/.test(e.message), '열쇠 없이 부르면 401');
e = await err(() => api({ p_resource: 'sermons' }, { 'x-api-key': 'wpk_' + '0'.repeat(64) }));
ok(e && /invalid api key/.test(e.message), '틀린 열쇠는 403');

// 주일학교 주보 프로그램 열쇠(scope ss_bulletin)로는 자료 API 를 못 부른다
const ssKey = 'ss-가짜-열쇠-' + 'x'.repeat(40);
await db.exec(`insert into public.api_keys(label, scope, key_hash) values ('가짜 주보 제작실', 'ss_bulletin', '${sha(ssKey)}')`);
e = await err(() => api({ p_resource: 'help' }, { 'x-api-key': ssKey }));
ok(e && /invalid api key/.test(e.message), '주일학교 주보 열쇠로는 자료 API 를 못 부름');

// ── 기록 ──
const used = (await q(`select use_count, last_used_at from public.api_keys where id = $1`, [k1.id])).rows[0];
const logs = (await q(`select resource, row_count, from_date from public.api_calls where key_id = $1 order by id`, [k1.id])).rows;
ok(Number(used.use_count) === logs.length && used.last_used_at && logs.length === 10, '성공한 호출만 기록(10건) · 사용 횟수 · 마지막 사용');
ok(logs[1].row_count === 2 && String(logs[1].from_date).length > 0, '기록: 자료 · 건수 · 기간');

let list = (await as('authenticated', ADMIN, `select public.api_key_list() r`))[0].r;
ok(list.length >= 3 && list.every((x) => !('key_hash' in x)), '목록: 주보 프로그램 열쇠까지 보이고 해시는 없음');
const li = list.find((x) => x.id === k1.id);
ok(li.calls_7d === 10 && li.use_count === 10 && li.key_hint === k1.key_hint, '목록: 7일 호출 수 · 힌트');
let log = (await as('authenticated', ADMIN, `select public.api_call_log(5) r`))[0].r;
ok(log.length === 5 && log[0].label === '가짜 ChatGPT' && log[0].resource === 'help', '호출 기록: 최근 것부터 · 열쇠 이름 붙음');
e = await err(() => as('authenticated', USER, `select public.api_key_list()`));
ok(e && /admin only/.test(e.message), '관리자가 아니면 목록을 못 봄');
ok((await as('authenticated', USER, `select count(*)::int n from public.api_calls`))[0].n === 0, '관리자가 아니면 호출 기록 표가 비어 보임(RLS)');
ok((await as('authenticated', ADMIN, `select count(*)::int n from public.api_calls`))[0].n === 10, '관리자는 호출 기록 표를 봄');
e = await err(() => as('anon', null, `select count(*) from public.api_calls`));
ok(e && /permission denied/i.test(e.message), 'anon 은 호출 기록 표를 못 읽음');
e = await err(() => as('anon', null, `select count(*) from public.api_keys`));
ok(e && /permission denied/i.test(e.message), 'anon 은 열쇠 장부를 못 읽음');
e = await err(() => as('authenticated', ADMIN, `insert into public.api_calls(key_id, resource) values (${k1.id}, 'x')`));
ok(e && /permission denied/i.test(e.message), '관리자도 호출 기록을 손으로 넣지 못함');

// ── 고치기 ──
r = (await as('authenticated', ADMIN, `select public.api_key_update($1, '가짜 이름 바꿈', '{sermons,visits}', null, null) r`, [k1.id]))[0].r;
ok(r.ok === true, '자료 바꾸기');
r = await api({ p_resource: 'visits' }, { 'x-api-key': k1.key });
ok(r.count === 1 && r.rows[0].member_name === '가짜 성도' && !('member_key' in r.rows[0]), '바꾼 뒤 심방을 읽음(매칭 키 없음)');
e = await err(() => api({ p_resource: 'bulletins' }, { 'x-api-key': k1.key }));
ok(e && /cannot read: bulletins/.test(e.message), '뺀 자료(주보)는 이제 403');
const ssId = (await q(`select id from public.api_keys where scope = 'ss_bulletin' limit 1`)).rows[0].id;
r = (await as('authenticated', ADMIN, `select public.api_key_update($1, 'x', '{sermons}', null, null) r`, [ssId]))[0].r;
ok(r.ok === false, '주보 프로그램 열쇠는 자료 API 열쇠로 바꿀 수 없음');

// ── 기한 · 너무 잦은 호출 · 폐기 ──
const k2 = (await create(ADMIN, '가짜 기한', ['songs', 'worship', 'illustrations', 'edu', 'documents', 'forms'], new Date(Date.now() + 86400000).toISOString()))[0].r;
r = await api({ p_resource: 'songs', p_q: '성탄' }, { 'x-api-key': k2.key });
ok(r.count === 1 && r.rows[0].title === '가짜 찬양 가', '찬양: 주제 태그로 찾기');
r = await api({ p_resource: 'edu' }, { 'x-api-key': k2.key });
ok(r.count === 1 && !('participants' in r.rows[0]) && r.rows[0].leaders === '가짜 교사', '교육: 참가자 명단은 빠짐');
r = await api({ p_resource: 'forms' }, { 'x-api-key': k2.key });
ok(r.count === 1 && !('pay_account' in r.rows[0]), '신청서: 안내만(계좌 · 신청자 없음)');
for (const res of ['worship', 'illustrations', 'documents']) {
  r = await api({ p_resource: res }, { 'x-api-key': k2.key });
  ok(r.count === 1, res + ': 1건');
}
await db.exec(`update public.api_keys set expires_at = now() - interval '1 second' where id = ${k2.id}`);
e = await err(() => api({ p_resource: 'songs' }, { 'x-api-key': k2.key }));
ok(e && /expired/.test(e.message), '기한이 지나면 403(expired)');

await db.exec(`insert into public.api_calls(key_id, resource) select ${k1.id}, 'sermons' from generate_series(1, 60)`);
e = await err(() => api({ p_resource: 'sermons' }, { 'x-api-key': k1.key }));
ok(e && /too many/.test(e.message), '1분에 60번이 넘으면 429');
await db.exec(`update public.api_calls set called_at = now() - interval '2 minutes' where key_id = ${k1.id}`);
r = await api({ p_resource: 'sermons', p_limit: 1 }, { 'x-api-key': k1.key });
ok(r.count === 1, '1분이 지나면 다시 됨');

r = (await as('authenticated', ADMIN, `select public.api_key_revoke($1) r`, [k1.id]))[0].r;
ok(r.n === 1, '폐기');
e = await err(() => api({ p_resource: 'sermons' }, { 'x-api-key': k1.key }));
ok(e && /revoked/.test(e.message), '폐기한 열쇠는 403(revoked)');
r = (await as('authenticated', ADMIN, `select public.api_key_update($1, 'x', '{sermons}', null, null) r`, [k1.id]))[0].r;
ok(r.ok === false, '폐기한 열쇠는 고칠 수 없음');
r = (await as('authenticated', ADMIN, `select public.api_key_revoke($1) r`, [k1.id]))[0].r;
ok(r.n === 0, '다시 폐기해도 0건(오류 없음)');
e = await err(() => as('authenticated', USER, `select public.api_key_revoke(${k2.id})`));
ok(e && /admin only/.test(e.message), '관리자가 아니면 폐기 못 함');

// ── 권한 ──
const priv = (await q(`select has_function_privilege('anon', 'public.church_api(text, date, date, text, integer, text)', 'execute') a,
  has_function_privilege('anon', 'public.api_key_create(text, text[], timestamptz, text)', 'execute') b,
  has_function_privilege('anon', 'public.api_key_list()', 'execute') c,
  has_function_privilege('anon', 'public.api_call_log(integer)', 'execute') d`)).rows[0];
ok(priv.a === true && priv.b === false && priv.c === false && priv.d === false, 'anon: church_api 만 부를 수 있음');

console.log(`\npass ${pass} fail ${fail}`);
await db.close();
process.exit(fail ? 1 : 0);
