// 재정 수정 기록(20261213_1530_fin_edit_log) 시험 — 가짜 자료만(PGlite).
//   빈 폴더에서 npm i @electric-sql/pglite@0.2 후 이 파일을 그 폴더로 복사해
//   node fin_edit_log.test.mjs <저장소 경로>
//   보는 것: 헌금 · 지출 전표를 넣고 · 고치고 · 지우면 DB 가 스스로 누가 · 언제 · 무엇을 남기는지,
//            화면이 보낸 「고친 분」은 믿지 않는지, 기록은 아무도 고치거나 지울 수 없는지, 결의서 저장 이력.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const repo = process.argv[2];
const db = new PGlite();
const q = (s, p) => db.query(s, p);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
const U = n => '00000000-0000-0000-0000-00000000000' + n;
const ADMIN = U(9), FIN = U(2), FIN2 = U(3), MEM = U(4);
await db.exec(`
create role anon; create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon; grant usage on schema public to authenticated, anon;
alter default privileges in schema public grant execute on functions to anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
create table public.admins(uid uuid primary key);
create table public.app_settings(key text primary key, value text, updated_at timestamptz default now());
create table public.profiles(id uuid primary key, name text, email text);
create table public.gyojeok(id bigint generated always as identity primary key, member_key text, name text, ss_role text);
create table public.schema_log(file text primary key, applied_at timestamptz not null default now(), note text);
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || g)::uuid from generate_series(1, 9) g;
insert into public.admins values ('${ADMIN}');
`);
await db.exec(fs.readFileSync(repo + '/supabase/finance-membership.sql', 'utf8').split('-- ★ 운영 참고')[0]);
await db.exec(`alter table public.member_links add column can_broadcast boolean not null default false, add column can_accompany boolean not null default false,
  add column can_pastor boolean not null default false, add column can_session boolean not null default false,
  add column can_petition boolean not null default false, add column can_teach boolean not null default false;`);
const mc = fs.readFileSync(repo + '/supabase/20261110_1900_mission_committee.sql', 'utf8');
await db.exec(mc.slice(mc.indexOf('create or replace function public.mission_fy'), mc.indexOf('revoke all on function public.mission_fy')));
await db.exec(fs.readFileSync(repo + '/supabase/offerings.sql', 'utf8'));
// 운영과 같은 지출 표(finance_migration.sql 의 expenses 부분) + 쓰기 권한
await db.exec(`
create table if not exists public.expenses (id bigint generated always as identity primary key, exp_date date, account text, category text, payee text,
  amount integer not null default 0, method text, memo text, created_by uuid default auth.uid(), created_at timestamptz default now());
alter table public.expenses enable row level security;
create policy expenses_all on public.expenses for all using (public.is_finance()) with check (public.is_finance());
alter table public.offerings add column if not exists created_by uuid;
-- 운영 offerings 에는 이미 updated_by(text) · updated_at 이 있다(예전 손 실행). expenses 에는 없다.
alter table public.offerings add column if not exists updated_by text;
alter table public.offerings add column if not exists updated_at timestamptz;
`);
await db.exec(fs.readFileSync(repo + '/supabase/20261124_0800_fin_petitions.sql', 'utf8'));
await db.exec(fs.readFileSync(repo + '/supabase/20261124_1000_fin_petition_paid.sql', 'utf8'));
await db.exec(fs.readFileSync(repo + '/supabase/20261125_1100_fin_save_guard.sql', 'utf8'));
const guards = fs.readFileSync(repo + '/supabase/20261125_1200_fin_db_guards.sql', 'utf8');
await db.exec(guards.slice(guards.indexOf('-- ── 2) 재정 마감'), guards.lastIndexOf('insert into public.schema_log')));
await db.exec(`
insert into public.profiles(id, name, email) values ('${ADMIN}','관리자','a@example.test'),('${FIN}','김재정','f@example.test'),('${FIN2}','최재정','g@example.test'),('${MEM}','이일반','m@example.test');
insert into public.member_links(user_id, member_key, member_name, can_finance) values
  ('${FIN}','김재정|19600101','김재정',true),('${FIN2}','최재정|19610101','최재정',true),('${MEM}','이일반|19800101','이일반',false);
`);

const as = async (uid, sql, params) => {
  await db.exec(`select set_config('t.uid','${uid}',false)`); await db.exec('set role authenticated');
  try { return (await q(sql, params)).rows; } finally { await db.exec('reset role'); await db.exec(`select set_config('t.uid','',false)`); }
};
const one = async (uid, sql, params) => (await as(uid, sql, params))[0];
const fails = async (uid, sql, params) => { try { await as(uid, sql, params); return ''; } catch (e) { return e.message || 'err'; } };
const logs = async (where) => (await q('select * from public.fin_edit_log ' + (where || '') + ' order by id')).rows;

const mig = fs.readFileSync(repo + '/supabase/20261213_1530_fin_edit_log.sql', 'utf8');
await db.exec(mig); await db.exec(mig);
ok(true, 'migration x2');
ok((await q(`select count(*)::int n from public.schema_log where file = '20261213_1530_fin_edit_log.sql'`)).rows[0].n === 1, 'schema_log 1줄');
ok((await q(`select count(*)::int n from information_schema.columns where table_name='expenses' and column_name in ('updated_by','updated_at') and is_nullable='YES'`)).rows[0].n === 2, 'expenses 에 updated_by · updated_at(비어도 됨)');
ok((await q(`select count(*)::int n from pg_trigger where tgname in ('fin_edit_stamp_trg','fin_edit_log_trg','app_settings_hist_trg') and not tgisinternal`)).rows[0].n === 5, '트리거 5개(두 번 실행해도 겹치지 않음)');

// 1) 헌금 전표 넣기 → 넣은 분 기록
const oid = (await one(FIN, `insert into public.offerings(offer_date, category, service, giver, member_key, amount, method, memo) values ('2026-12-13','십일조','주일 낮','가짜성도','가짜성도|19700101',10000,'현금','') returning id`)).id;
let L = await logs(`where tbl='offerings' and row_id=${oid}`);
ok(L.length === 1 && L[0].action === 'insert' && L[0].actor_name === '김재정' && String(L[0].day).length && L[0].changes === null, '넣기 → insert 기록(김재정 · 날짜)');
const forged = (await one(FIN, `insert into public.offerings(offer_date, category, giver, amount, method, updated_by, updated_at) values ('2026-12-13','감사헌금','가짜이름',5000,'현금','남의이름', now()) returning id, updated_by, updated_at`));
ok(forged.updated_by === null && forged.updated_at === null, '넣을 때 「고친 분」을 지어 보내도 비움');

// 2) 고치기 → 고친 분 · 시각 · 무엇
await as(FIN2, `update public.offerings set amount = 20000, method = '통장', updated_by = '남의이름' where id = $1`, [oid]);
let row = (await q('select updated_by, updated_at from public.offerings where id = $1', [oid])).rows[0];
ok(row.updated_by === '최재정' && row.updated_at, '고치면 고친 분은 DB 가 적음(보낸 이름 무시): ' + row.updated_by);
L = await logs(`where tbl='offerings' and row_id=${oid} and action='update'`);
ok(L.length === 1 && L[0].actor_name === '최재정', 'update 기록 한 줄(최재정)');
ok(JSON.stringify(L[0].changes.amount) === '[10000,20000]' && JSON.stringify(L[0].changes.method) === '["현금","통장"]' && !('giver' in L[0].changes), '바뀐 칸만 [예전, 새것]: ' + JSON.stringify(L[0].changes));
// 바뀐 것 없이 저장 → 기록 없음 · 고친 분 그대로(보낸 이름으로 덮지 못함)
const stamped = +new Date(row.updated_at);
await as(FIN, `update public.offerings set amount = 20000, updated_by = '남의이름', updated_at = '2020-01-01' where id = $1`, [oid]);
row = (await q('select updated_by, updated_at from public.offerings where id = $1', [oid])).rows[0];
ok(row.updated_by === '최재정' && +new Date(row.updated_at) === stamped, '같은 값 저장: 기록 없음 · 고친 분 · 시각 그대로');
ok((await logs(`where tbl='offerings' and row_id=${oid} and action='update'`)).length === 1, '같은 값 저장은 기록하지 않음');
// 날짜를 옮기면 날짜도 기록
await as(FIN, `update public.offerings set offer_date = '2026-12-20' where id = $1`, [oid]);
L = await logs(`where tbl='offerings' and row_id=${oid} and action='update'`);
ok(L.length && JSON.stringify(L[L.length - 1].changes.offer_date) === '["2026-12-13","2026-12-20"]', '날짜 옮김도 기록');

// 3) 지우기 → 지우기 전 내용
await as(FIN, `delete from public.offerings where id = $1`, [oid]);
L = await logs(`where tbl='offerings' and row_id=${oid} and action='delete'`);
ok(L.length === 1 && L[0].actor_name === '김재정' && L[0].changes.giver === '가짜성도' && L[0].changes.amount === 20000 && String(L[0].day).includes('2026'), '지우기 → 지우기 전 내용 · 지운 분');

// 4) 지출 전표: 연결 표시(category)만 바뀐 것은 기록하지 않음
const eid = (await one(FIN, `insert into public.expenses(exp_date, account, category, payee, amount, method, memo) values ('2026-12-13','비품비','wk:2026-12-13|o:11','관리부',20000,'','물품') returning id`)).id;
await as(FIN, `update public.expenses set category = 'wkx:2026-12-13|o:11' where id = $1`, [eid]);
ok((await logs(`where tbl='expenses' and row_id=${eid} and action='update'`)).length === 0, '연결 표시만 바뀐 것은 기록 안 함');
let er = (await q('select updated_by from public.expenses where id = $1', [eid])).rows[0];
ok(er.updated_by === null, '연결만 바뀌면 고친 분도 비어 있음');
await as(FIN2, `update public.expenses set account = '시설관리비' where id = $1`, [eid]);
L = await logs(`where tbl='expenses' and row_id=${eid} and action='update'`);
er = (await q('select updated_by, updated_at from public.expenses where id = $1', [eid])).rows[0];
ok(L.length === 1 && JSON.stringify(L[0].changes.account) === '["비품비","시설관리비"]' && er.updated_by === '최재정' && er.updated_at, '지출 계정 바꿈 → 기록 · 고친 분');

// 5) SQL 편집기에서 고친 것(로그인 없음)
await q(`update public.expenses set amount = 21000 where id = $1`, [eid]);
L = await logs(`where tbl='expenses' and row_id=${eid} and action='update'`);
ok(L[L.length - 1].actor_name === '관리 작업(SQL)' && L[L.length - 1].actor === null, 'SQL 편집기에서 고친 것 → 「관리 작업(SQL)」');

// 6) 기록은 아무도 고치거나 지울 수 없음 · 재정 권한자만 읽음
ok(/permission denied/.test(await fails(FIN, `update public.fin_edit_log set actor_name = '다른이'`)), '재정부원도 기록을 고칠 수 없음');
ok(/permission denied/.test(await fails(FIN, `delete from public.fin_edit_log`)), '재정부원도 기록을 지울 수 없음');
ok(/permission denied/.test(await fails(FIN, `insert into public.fin_edit_log(tbl,row_id,action) values ('offerings',1,'insert')`)), '기록을 지어 넣을 수 없음');
ok((await one(MEM, 'select count(*)::int n from public.fin_edit_log')).n === 0, '일반 성도는 기록 0줄');
ok((await one(FIN, 'select count(*)::int n from public.fin_edit_log')).n >= 6, '재정 권한자는 기록을 읽음');
ok((await one(ADMIN, 'select count(*)::int n from public.fin_edit_log')).n >= 6, '관리자도 읽음');
ok(/permission denied/.test(await fails(FIN, `select public.fin_actor_name($1::uuid)`, [FIN])), 'fin_actor_name 은 바로 부를 수 없음');
ok(/permission denied|권한/.test(await fails(MEM, `update public.offerings set amount = 1`)) || (await one(FIN, `select count(*)::int n from public.offerings where amount = 1`)).n === 0, '일반 성도는 전표를 못 고침(그대로)');

// 7) 마감된 기간은 고칠 수 없고 기록도 남지 않음
const lid = (await one(FIN, `insert into public.offerings(offer_date, category, giver, amount, method) values ('2026-11-01','십일조','가짜둘',3000,'현금') returning id`)).id;
await q(`insert into public.app_settings(key, value) values ('fin_lock_on','1'),('fin_lock_date','2026-11-30')`);
const before = (await logs()).length;
ok(/마감/.test(await fails(FIN, `update public.offerings set amount = 4000 where id = $1`, [lid])), '마감 기간 전표는 막힘');
ok((await logs()).length === before, '막힌 수정은 기록도 없음');
await q(`update public.app_settings set value = '0' where key = 'fin_lock_on'`);

// 8) 여러 줄 한 번에 넣기도 줄마다 기록
const nb = (await logs(`where action='insert'`)).length;
await as(FIN, `insert into public.offerings(offer_date, category, giver, amount, method, source) select '2026-12-13','주일헌금','가짜' || g, 1000 * g, '통장', 'excel' from generate_series(1, 25) g`);
ok((await logs(`where action='insert'`)).length === nb + 25, '25줄 한 번에 넣어도 25줄 기록');

// 9) 결의서 저장 이력
const K = 'petition_2026-12-13';
const v1 = JSON.stringify({ rows: [{ k: 'kA', gwan: '관리비', hang: '차량유지비', text: '유류', amount: 300000, note: '' }], over: {} });
const v2 = JSON.stringify({ rows: [{ k: 'kA', gwan: '관리비', hang: '차량유지비', text: '유류', amount: 300000, note: '' }], over: { 11: { gwan: '시설관리비(시설 유지보수비)', hang: '비품비', amount: 20000 } } });
const v3 = JSON.stringify({ rows: [{ k: 'kA', gwan: '관리비', hang: '차량유지비', text: '유류', amount: 350000, note: '' }], over: { 11: { gwan: '시설관리비(시설 유지보수비)', hang: '비품비', amount: 20000 } } });
let s1 = (await one(FIN, 'select public.setting_save_if($1, $2, null) r', [K, v1])).r;
let s2 = (await one(FIN, 'select public.setting_save_if($1, $2, $3) r', [K, v2, s1.updated_at])).r;
ok(s2.ok === true, '결의서 저장 두 번(김재정)');
let H = (await one(FIN, 'select public.fin_setting_history($1, 200) h', [K])).h;
ok(H.ok && H.hist.length === 1 && H.hist[0].by === '김재정' && H.hist[0].old === v1 && H.current.value === v2, '이력 1줄: 김재정이 v1 → v2');
// 다른 분이 화면을 거치지 않고 바로 고침 → 트리거가 남김
await as(FIN2, `update public.app_settings set value = $2, updated_at = now() where key = $1`, [K, v3]);
H = (await one(FIN, 'select public.fin_setting_history($1, 200) h', [K])).h;
ok(H.hist.length === 2 && H.hist[1].by === '최재정' && H.hist[1].old === v2 && H.current.value === v3, '바로 고쳐도 이력이 남음(최재정 · 예전 값 v2)');
// 같은 분이 5분 안에 save_if 로 고친 것은 한 번만(트리거가 겹쳐 남기지 않음)
const s3 = (await one(FIN2, 'select public.setting_save_if($1, $2, $3) r', [K, v2, H.current.at])).r;
H = (await one(FIN, 'select public.fin_setting_history($1, 200) h', [K])).h;
ok(s3.ok === true && H.hist.length === 2, '같은 분 5분 안 → 이력 겹치지 않음');
ok(/재정 권한/.test(await fails(MEM, 'select public.fin_setting_history($1, 200)', [K])), '일반 성도는 결의서 이력을 못 봄');
ok(/결의서 이력만/.test(await fails(FIN, `select public.fin_setting_history('fin_lock_date', 200)`)), '다른 설정 키는 못 봄');
ok(/permission denied/.test(await fails(FIN, `insert into public.app_settings_history(key, old_value) values ($1, 'x')`, [K])), '이력을 지어 넣을 수 없음');
// 다른 설정 키는 이력 트리거 대상이 아님
await q(`update public.app_settings set value = '1' where key = 'fin_lock_on'`);
ok((await q(`select count(*)::int n from public.app_settings_history where key = 'fin_lock_on'`)).rows[0].n === 0, 'petition_ 이 아닌 설정은 이력 트리거 밖');

// 10) anon 막힘
await db.exec('set role anon');
let anonErr = ''; try { await q(`select public.fin_setting_history('${K}', 10)`); } catch (e) { anonErr = e.message; }
await db.exec('reset role');
ok(/permission denied/.test(anonErr), 'anon 은 결의서 이력 함수를 부를 수 없음');

// 11) 농협 거래내역(은행 파일)으로 넣은 헌금은 늘 온라인 — 20261213_1800_fin_bank_online
//     "엑셀로 농협의 입금 내역을 넣는 것은 무조건 온라인으로 잡아야 합니다."
const bank = fs.readFileSync(repo + '/supabase/20261213_1800_fin_bank_online.sql', 'utf8');
await db.exec(bank); await db.exec(bank);
ok((await q(`select count(*)::int n from pg_trigger where tgname = 'fin_bank_online_trg' and not tgisinternal`)).rows[0].n === 1, '은행 트리거 1개(두 번 실행해도)');
ok((await q(`select count(*)::int n from public.schema_log where file = '20261213_1800_fin_bank_online.sql'`)).rows[0].n === 1, '은행 schema_log 1줄');
const b1 = (await one(FIN, `insert into public.offerings(offer_date, category, giver, amount, method, memo, source) values ('2026-12-13','십일조','가짜은행',30000,'현금','모바일 입금: 가짜은행십일조','bank') returning id, method`));
ok(b1.method === '통장', '은행 파일 헌금을 「현금」으로 보내도 온라인(통장)으로 들어감');
await as(FIN2, `update public.offerings set method = '현금', amount = 31000 where id = $1`, [b1.id]);
const b1r = (await q('select method, amount from public.offerings where id = $1', [b1.id])).rows[0];
ok(b1r.method === '통장' && Number(b1r.amount) === 31000, '고칠 때 수단을 현금으로 바꿔도 온라인 그대로(금액은 바뀜)');
const b1l = (await logs(`where tbl='offerings' and row_id=${b1.id} and action='update'`));
ok(b1l.length === 1 && !('method' in b1l[0].changes) && JSON.stringify(b1l[0].changes.amount) === '[30000,31000]', '수정 기록에는 금액만(수단은 안 바뀜)');
// 예전 은행 파일 헌금(source 없이 적요 「모바일 입금:」) — 고치면 온라인으로
const b2 = (await one(FIN, `insert into public.offerings(offer_date, category, giver, amount, method, memo) values ('2026-12-06','감사헌금','가짜예전',5000,'통장','모바일 입금: 가짜예전감사') returning id`)).id;
await q(`alter table public.offerings disable trigger fin_bank_online_trg`);
await q(`update public.offerings set method = '현금' where id = $1`, [b2]);   // 트리거 전에 현금으로 저장된 예전 자료 흉내
await q(`alter table public.offerings enable trigger fin_bank_online_trg`);
await as(FIN, `update public.offerings set service = '주일 낮' where id = $1`, [b2]);
const b2l = (await logs(`where tbl='offerings' and row_id=${b2} and action='update'`)).pop();
ok((await q('select method from public.offerings where id = $1', [b2])).rows[0].method === '통장' && JSON.stringify(b2l.changes.method) === '["현금","통장"]', '예전 「모바일 입금」 헌금은 고칠 때 온라인으로 바로잡히고 기록에 남음');
// 엑셀 · 봉투 · 직접 넣은 헌금은 그대로 고를 수 있음
const c1 = (await one(FIN, `insert into public.offerings(offer_date, category, giver, amount, method, source) values ('2026-12-13','십일조','가짜현금',7000,'현금','excel') returning method`));
const c2 = (await one(FIN, `insert into public.offerings(offer_date, category, giver, amount, method, memo) values ('2026-12-13','십일조','가짜봉투',8000,'현금','봉투 스캔') returning method`));
ok(c1.method === '현금' && c2.method === '현금', '엑셀 · 봉투 헌금은 고른 수단 그대로(현금)');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
