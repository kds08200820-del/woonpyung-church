// 처음 배우기(새 가입자 열흘 튜토리얼) SQL 시험 — 가짜 자료만(PGlite). node garden_tutorial.test.mjs <저장소 경로>
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs'; import path from 'path';
const ROOT = process.argv[2] || '.', sql = (f) => fs.readFileSync(path.join(ROOT, 'supabase', f), 'utf8');
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (n, c, v) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(v)?.slice(0, 500)); } };
const OLD = '11111111-1111-4111-8111-111111111111', NEW = '22222222-2222-4222-8222-222222222222', MEM = '33333333-3333-4333-8333-333333333333';
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth; create table auth.users (id uuid primary key, created_at timestamptz not null default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create table public.schema_log (file text primary key, applied_at timestamptz default now());
  create table public.admins (uid uuid primary key);
  create table public.profiles (id uuid primary key, name text, role text);
  create table public.member_links (user_id uuid primary key, member_key text, spouse_key text, member_status text default '준회원');
  create table public.gyojeok (id serial primary key, member_key text, name text, head text, ss_role text, birth date);
  create function public.ss_student_roles() returns text[] language sql immutable as $$ select array['어린이']::text[] $$;
  create table public.ss_submissions (id bigint generated always as identity primary key, member_key text, child_name text, stype text, sub_date date, mission_id bigint, liked_uids jsonb not null default '[]');
  create table public.ss_missions (id bigint generated always as identity primary key, week_start date, title text, amount int, daily_days int);
  create function public.ss_current_mission() returns json language sql stable as $$ select null::json $$;
  create table public.ss_talent_items (id bigint generated always as identity primary key, name text, amount int);
  create table public.album_likes (photo_id bigint, user_id uuid, created_at timestamptz default now());
  create table public.post_reactions (post_id bigint, user_id uuid, type text, created_at timestamptz default now());
  create table public.qt_checks (user_id uuid, check_date date, created_at timestamptz default now());
  create table public.bible_reading (user_id uuid, day_no int, done_at timestamptz);
  create table public.attendance (att_date date, service text, member_key text);
  create table public.ss_talents (id bigint generated always as identity primary key, member_key text, child_name text, amount int, reason text, talent_date date, created_by text, created_at timestamptz default now());
  create table public.edu_records (id uuid primary key default gen_random_uuid(), edu_date date, title text, end_date date, participants text default '[]');
  create function public.edu_participant_keys(p text) returns setof text language sql immutable as $$ select null::text where false $$;
  insert into auth.users values ('${OLD}', now() - interval '1 day');
`);
for (const f of ['20261023_1200_garden_phase1.sql', '20261023_1300_garden_farm.sql', '20261023_1500_garden_wallet_shop.sql', '20261023_1900_garden_hearts.sql']) await db.exec(sql(f));
const SQL = sql('20261227_0100_garden_tutorial.sql');
await db.exec(SQL);
const q1 = async (s) => Object.values((await db.query(s)).rows[0] || {})[0];
const from = await q1(`select settings->>'tutorial_from' from garden_churches where id = garden_default_church()`);
await db.exec(SQL);
ok('두 번 실행해도 시작 시각은 그대로', from && from === await q1(`select settings->>'tutorial_from' from garden_churches where id = garden_default_church()`), from);
await db.exec(`insert into auth.users values ('${NEW}', now()), ('${MEM}', now()); insert into member_links (user_id, member_status) values ('${MEM}', '정회원')`);

async function as(uid, s) {
  await db.exec(`reset role; select set_config('test.uid', '${uid || ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
  try { return await q1(s); } catch (e) { return { err: e.message }; } finally { await db.exec('reset role'); }
}
const st = (u) => as(u, 'select garden_tutorial(null)');
const act = (u, k, a = 'done') => as(u, `select garden_tutorial_do(null, '${k}', '${a}')`);
const set = (u, a) => as(u, `select garden_tutorial_set(null, '${a}')`);
const nextDay = (u) => db.exec(`update garden_tutorials set last_day = last_day - 1 where user_id = '${u}'`);
const xp = async (u) => Number(await q1(`select coalesce(sum(xp),0) from garden_ledger where user_id = '${u}' and kind = 'tutorial'`));
const plant = (u) => as(u, `select garden_set_plant(null, 'olive', '테스트나무')`);

let r = await st(OLD); ok('기존 회원은 대상 아님', r.ok && r.eligible === false, r);
r = await act(OLD, 'seed'); ok('기존 회원은 점수도 못 받음', r.why === 'eligible' && await xp(OLD) === 0, r);
r = await as(null, 'select garden_tutorial(null)'); ok('로그인 전에는 막힘', !!r.err, r);
r = await as(NEW, 'select count(*) from garden_tutorials'); ok('표를 직접 읽을 수 없음', !!r.err, r);
r = await as(NEW, `select garden_tutorial_json(garden_default_church(), '${MEM}')`); ok('남의 상태를 볼 수 없음', !!r.err, r);

r = await st(NEW); ok('새 가입자 첫 차례는 씨앗', r.current === 'seed' && r.left === 10 && r.xp === 100, r);
r = await act(NEW, 'seed'); ok('정원이 없으면 아직', r.why === 'garden', r);
await as(NEW, 'select garden_sync(null)');
r = await act(NEW, 'seed'); ok('심기 전에는 아직', r.why === 'seed', r);
r = await plant(NEW); ok('심기', r.ok, r);
r = await act(NEW, 'water'); ok('차례가 아닌 것은 점수 없음', r.gain === 0 && await xp(NEW) === 0, r);
r = await act(NEW, 'seed'); ok('첫날 100점', r.gain === 100 && r.state.today_done && r.state.current === null && r.state.next === 'water', r);
r = await act(NEW, 'seed'); ok('두 번 눌러도 한 번만', r.gain === 0 && await xp(NEW) === 100, r);
await as(NEW, 'select garden_water(null)');
r = await act(NEW, 'water'); ok('하루에 하나만', r.gain === 0 && await xp(NEW) === 100, r);
await nextDay(NEW); await db.exec(`update garden_ledger set ref = '2000-01-01' where kind = 'water'`);
r = await act(NEW, 'water'); ok('둘째 날은 물을 줘야', r.why === 'water', r);
await as(NEW, 'select garden_water(null)');
r = await act(NEW, 'water'); ok('둘째 날', r.gain === 100, r);
r = await as(NEW, 'select garden_sync(null)'); ok('둘째 날 싹이 남(2단계), 달란트는 물 준 것뿐', r.state.garden.stage === 2 && Number(await q1(`select sum(talent) from garden_ledger where user_id='${NEW}' and kind='tutorial'`)) === 0, r.state?.garden);
await nextDay(NEW);
r = await act(NEW, 'qt', 'skip'); ok('건너뛰면 점수 없이 다음 것', r.gain === 0 && r.state.current === 'info', r);
for (const k of ['info', 'notice', 'heart', 'worship']) { r = await act(NEW, k); ok('날마다 ' + k, r.gain === 100, r); await nextDay(NEW); }
r = await st(NEW); ok('정회원이 아니면 신청서를 먼저', r.current === 'forms', r);
r = await act(NEW, 'offering'); ok('헌금은 아직 못 함', r.gain === 0, r);
r = await set(NEW, 'stop'); ok('그만 보기', r.state.status === 'stopped' && r.state.current === null, r);
r = await act(NEW, 'forms'); ok('그만 본 동안은 멈춤', r.gain === 0, r);
r = await set(NEW, 'resume'); ok('다시 시작', r.state.current === 'forms', r);
r = await act(NEW, 'forms'); ok('신청서 뒤에는 기다림', r.gain === 100 && r.state.waiting && r.state.status === 'active' && r.state.left === 2, r);
await nextDay(NEW);
r = await act(NEW, 'qt'); ok('건너뛴 것은 다른 날 다시 하면 점수', r.gain === 100 && r.state.steps.qt === 'done', r);
await db.exec(`insert into member_links (user_id, member_status) values ('${NEW}', '정회원')`);
r = await st(NEW); ok('정회원이 돼도 오늘 몫은 끝', r.current === null && r.next === 'dashboard', r);
await nextDay(NEW); await act(NEW, 'dashboard'); await nextDay(NEW);
r = await act(NEW, 'offering'); ok('모두 마치면 finished, 모두 1000점', r.state.status === 'finished' && await xp(NEW) === 1000, r);
r = await as(NEW, 'select garden_sync(null)'); ok('자란 나무(4단계)', r.state.garden.stage === 4, r.state?.garden);
r = await set(NEW, 'close'); ok('마지막 인사 봄', r.state.status === 'closed', r);

await as(MEM, 'select garden_sync(null)'); await plant(MEM);
let order = [];
for (let i = 0; i < 10; i++) { r = await st(MEM); order.push(r.current); if (r.current === 'water') await as(MEM, 'select garden_water(null)'); await act(MEM, r.current); await nextDay(MEM); }
ok('정회원은 열흘 순서 그대로', order.join() === 'seed,water,qt,info,notice,heart,worship,dashboard,offering,forms', order);
r = await act(MEM, 'nope'); ok('없는 것은 거절', r.why === 'step', r);
console.log(`garden_tutorial: ${pass} 통과, ${fail} 실패`); process.exit(fail ? 1 : 0);
