// 재정부장 송금 안내(20261213_1300_fin_treasurer_transfers) 시험 — 가짜 자료만(PGlite).
//   node tools/sqltest/run-all.mjs treasurer     (또는 빈 폴더에서 npm i @electric-sql/pglite@0.2 후
//   이 파일을 그 폴더로 복사해 node fin_treasurer_transfers.test.mjs <저장소 경로>)
//   계좌는 모두 지어낸 것(가짜은행 · 테스트은행)이다.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const repo = process.argv[2];
const db = new PGlite();
const q = (s, p) => db.query(s, p);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
const U = n => '00000000-0000-0000-0000-00000000000' + n;
const ADMIN = U(9), FIN = U(2), TREAS = U(3), MEM = U(4), PETI = U(1);
await db.exec(`
create role anon; create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon; grant usage on schema public to authenticated, anon;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table public.admins(uid uuid primary key);
create table public.app_settings(key text primary key, value text);
create table public.profiles(id uuid primary key, name text, email text);
create table public.gyojeok(id bigint generated always as identity primary key, member_key text, name text, ss_role text);
create table public.schema_log(file text primary key, applied_at timestamptz not null default now(), note text);
create table public.budget(id bigint generated always as identity primary key, code text, name text, atype text, prev_budget bigint default 0, prev_actual bigint default 0, budget bigint default 0);
create table public.expenses(id bigint generated always as identity primary key, exp_date date, account text, category text, payee text, amount integer not null default 0, method text, memo text);
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || g)::uuid from generate_series(1, 9) g;
insert into public.admins values ('${ADMIN}');
`);
await db.exec(fs.readFileSync(repo + '/supabase/finance-membership.sql', 'utf8').split('-- ★ 운영 참고')[0]);
// 운영의 member_links 에 이미 있는 권한 칸들
await db.exec(`alter table public.member_links add column can_broadcast boolean not null default false, add column can_accompany boolean not null default false,
  add column can_pastor boolean not null default false, add column can_session boolean not null default false,
  add column can_petition boolean not null default false, add column can_teach boolean not null default false;`);
const mc = fs.readFileSync(repo + '/supabase/20261110_1900_mission_committee.sql', 'utf8');
await db.exec(mc.slice(mc.indexOf('create or replace function public.mission_fy'), mc.indexOf('revoke all on function public.mission_fy')));
await db.exec(fs.readFileSync(repo + '/supabase/20261124_0800_fin_petitions.sql', 'utf8'));
await db.exec(fs.readFileSync(repo + '/supabase/20261124_0900_fin_payee_accounts.sql', 'utf8'));
await db.exec(`
insert into public.profiles(id, name, email) values ('${ADMIN}','관리자','a@example.test'),('${FIN}','김재정','f@example.test'),
  ('${TREAS}','박부장','t@example.test'),('${MEM}','이일반','m@example.test'),('${PETI}','홍길동','p@example.test');
insert into public.member_links(user_id, member_key, member_name, can_finance) values
  ('${FIN}','김재정|19600101','김재정',true),('${TREAS}','박부장|19550101','박부장',false),
  ('${MEM}','이일반|19800101','이일반',false),('${PETI}','홍길동|19700101','홍길동',false);
insert into public.budget(code,name,atype,budget) values ('2050000','기관보조','지출',0),('2050003','중고등부','지출',1200000);
insert into public.fin_dept_heads(dept,head_name,member_key,accounts) values ('중고등부','홍길동','홍길동|19700101','{중고등부}');
`);

const as = async (uid, sql, params) => {
  await db.exec(`select set_config('t.uid','${uid}',false)`); await db.exec('set role authenticated');
  try { return (await q(sql, params)).rows; } finally { await db.exec('reset role'); }
};
const one = async (uid, sql, params) => (await as(uid, sql, params))[0];
const fails = async (uid, sql, params) => { try { await as(uid, sql, params); return ''; } catch (e) { return e.message || 'err'; } };
const list = async (uid, lim) => (await one(uid, 'select public.fin_transfer_list($1) r', [lim == null ? 100 : lim])).r;
const queue = async (uid, week, items) => (await one(uid, 'select public.fin_transfers_queue($1::date, $2::jsonb) r', [week, JSON.stringify(items)])).r;
const setSt = async (uid, ids, st, note) => (await one(uid, 'select public.fin_transfer_set($1::bigint[], $2, $3) n', [ids, st, note || ''])).n;

// 청원 하나(가짜 계좌와 함께) — 재정 청원자로
await db.exec(`select set_config('t.uid','${PETI}',false)`);
const pid = (await q(`select public.fin_petition_submit2('중고등부','중고등부','간식',50000,'','[]'::jsonb,null,'테스트은행','000-111-2222','홍길동',false) id`)).rows[0].id;

const mig = fs.readFileSync(repo + '/supabase/20261213_1300_fin_treasurer_transfers.sql', 'utf8');
await db.exec(mig); await db.exec(mig);
ok(true, 'migration x2');
ok((await q(`select count(*)::int n from public.schema_log where file = '20261213_1300_fin_treasurer_transfers.sql'`)).rows[0].n === 1, 'schema_log 1줄');
const col = (await q(`select data_type, column_default, is_nullable from information_schema.columns where table_name='member_links' and column_name='can_treasurer'`)).rows[0];
ok(col && col.data_type === 'boolean' && col.column_default === 'false' && col.is_nullable === 'NO', 'can_treasurer boolean · 기본 false · not null');

// 1) 재정부장 지명 — 관리자만
ok(/관리자만/.test(JSON.stringify(await one(MEM, `select public.set_worship_role($1::uuid,'treasurer',true) r`, [TREAS]))), '일반 성도는 재정부장을 지명 못 함');
ok((await one(ADMIN, `select public.set_worship_role($1::uuid,'treasurer',true) r`, [TREAS])).r.ok === true, '관리자가 재정부장 지명');
const acc = (await one(ADMIN, 'select public.list_access() l')).l;
const tRow = acc.find(r => r.uid === TREAS), mRow = acc.find(r => r.uid === MEM);
ok(tRow && tRow.canTreasurer === true && mRow && mRow.canTreasurer === false, 'list_access 에 canTreasurer');
ok(acc.every(r => 'canTeach' in r && 'ssRole' in r && 'canPetition' in r), '예전 칸(canTeach · ssRole · canPetition)도 그대로');
ok((await one(ADMIN, `select public.set_worship_role($1::uuid,'teacher',true) r`, [MEM])).r.ok === true, '교사 지명도 그대로 됨');
await one(ADMIN, `select public.set_worship_role($1::uuid,'teacher',false) r`, [MEM]);
ok((await one(ADMIN, `select public.set_worship_role($1::uuid,'nope',true) r`, [MEM])).r.ok === false, '모르는 권한은 거절');
ok((await one(TREAS, 'select public.fin_is_treasurer() t')).t === true && (await one(MEM, 'select public.fin_is_treasurer() t')).t === false, 'fin_is_treasurer 판정');

// 2) 권한 없는 사람: 카드 없음 · 표 못 봄 · 함수 막힘
ok((await list(MEM)).show === false, '일반 성도: 카드 show=false');
ok((await one(MEM, 'select count(*)::int n from public.fin_transfers')).n === 0, '일반 성도: 송금 표 0줄');
ok(/재정 권한/.test(await fails(MEM, `select public.fin_transfers_queue('2026-12-13'::date, '[]'::jsonb)`)), '일반 성도: 보낼 것 넣기 막힘');
ok(/재정부장 또는 재정/.test(await fails(MEM, `select public.fin_book_save('누구','가짜은행','1234-5678','누구')`)), '일반 성도: 장부 적기 막힘');
ok(/permission denied/.test(await fails(MEM, `insert into public.fin_transfers(week_sunday, src, amount) values ('2026-12-13','x',1)`)), '표에 바로 넣기 막힘');

// 3) 재정 권한자가 「지급 완료로 적기」 → 보낼 것
const W = '2026-12-13';
const r1 = await queue(FIN, W, [
  { src: 'o:' + pid, payee: '중고등부 홍길동', name: '홍길동', memo: '간식', hang: '중고등부', amount: 50000, petition_id: pid, bank: '테스트은행', account_no: '000-111-2222', holder: '홍길동' },
  { src: 'c:d1', payee: '담임목사', memo: '구독료', hang: '프로그램', amount: 29600 },
  { src: 'kA', payee: '원로목사', memo: '사례', hang: '원로목사', amount: 100000 },
  { src: 'k0', payee: '영원', memo: '0원', amount: 0 },
  { src: 'kN', payee: '음수', memo: '음수', amount: -5 },
  { src: '', payee: '열쇠없음', amount: 10 }
]);
ok(r1.added === 3 && r1.skipped === 3, '넣기: 3건 · 0원 · 음수 · 열쇠 없음은 건너뜀 ' + JSON.stringify(r1));
ok(/재정 권한/.test(await fails(TREAS, `select public.fin_transfers_queue('2026-12-13'::date, '[]'::jsonb)`)), '재정부장은 보낼 것을 넣지 않는다(재정 권한만)');
const book1 = await as(FIN, 'select name, bank, account_no, holder, source, active from public.fin_payee_book order by id');
ok(book1.length === 1 && book1[0].name === '홍길동' && book1[0].source === 'petition' && book1[0].account_no === '000-111-2222', '청원 계좌는 이름으로 장부에 저절로 남음');

// 4) 재정부장 대시보드
let L = await list(TREAS);
ok(L.show === true && L.treasurer === true && L.finance === false && L.admin === false, '재정부장: 카드 보임(재정 권한은 없음)');
ok(L.pending.length === 3, '보낼 것 3건');
const pO = L.pending.find(x => x.src === 'o:' + pid), pD = L.pending.find(x => x.src === 'c:d1'), pE = L.pending.find(x => x.src === 'kA');
ok(pO && pO.account_no === '000-111-2222' && pO.bank === '테스트은행' && pO.from_book === false, '청원 줄: 청원 계좌');
ok(pD && pD.account_no === '' && pD.from_book === false, '담임목사 줄: 장부에 없으면 계좌 빈칸');
ok((await one(TREAS, 'select count(*)::int n from public.fin_transfers')).n === 3, '재정부장은 송금 표를 읽을 수 있음');
ok((await list(FIN)).show === true && (await list(FIN)).finance === true, '재정 권한자도 카드 자료를 받음');
ok((await list(ADMIN)).admin === true, '관리자 표시');

// 5) 장부에 담임목사 계좌(가짜) → 이름만으로 찾음
await one(FIN, `select public.fin_book_save('담임목사','가짜은행','999-000-1111','가짜이름') id`);
L = await list(TREAS);
let d2 = L.pending.find(x => x.src === 'c:d1');
ok(d2.account_no === '999-000-1111' && d2.bank === '가짜은행' && d2.holder === '가짜이름' && d2.from_book === true, '장부에 적으면 이름만 있는 줄도 계좌가 채워짐');
// 같은 값으로 다시 적으면 줄이 늘지 않음 · 바꾸면 예전 줄은 남고(active=false) 새 줄이 쓰임
const s1 = (await one(TREAS, `select public.fin_book_save('담임목사','가짜은행','999-000-1111','가짜이름') id`)).id;
ok((await one(TREAS, `select count(*)::int n from public.fin_payee_book where name='담임목사'`)).n === 1 && s1 != null, '같은 계좌는 줄이 늘지 않음(재정부장도 적을 수 있음)');
await one(TREAS, `select public.fin_book_save(' 담임목사 ','가짜은행','999-000-2222','가짜이름') id`);
const bk = await as(TREAS, `select account_no, active from public.fin_payee_book where name='담임목사' order by id`);
ok(bk.length === 2 && bk[0].active === false && bk[1].active === true && bk[1].account_no === '999-000-2222', '계좌를 바꾸면 예전 줄은 보관(지우지 않음)');
ok((await list(TREAS)).pending.find(x => x.src === 'c:d1').account_no === '999-000-2222', '보낼 것은 새 계좌를 따름');
ok(/계좌번호/.test(await fails(TREAS, `select public.fin_book_save('누구','가짜은행','12','누구')`)), '짧은 계좌번호는 거절');

// 6) 마지막 낱말로 찾기: 「교육부 홍길동」 → 홍길동 계좌
await queue(FIN, W, [{ src: 'kB', payee: '교육부  홍길동', memo: '교재', amount: 12000 }]);
const pB = (await list(TREAS)).pending.find(x => x.src === 'kB');
ok(pB && pB.account_no === '000-111-2222' && pB.from_book === true && pB.payee === '교육부 홍길동', '비고 「부서 이름」도 이름으로 계좌를 찾음');

// 7) 원로목사: 장부에 없음 → 재정부장이 받아서 적기(장부에도)
ok(/재정부장 또는 재정/.test(await fails(MEM, `select public.fin_transfer_account(${pE.id}, '가짜은행', '111-222-333', '가짜원로', true)`)), '일반 성도는 계좌 적기 막힘');
const ra = (await one(TREAS, `select public.fin_transfer_account(${pE.id}, '가짜은행', '111-222-333', '가짜원로', true) r`)).r;
ok(ra.ok === true && ra.saved === true, '재정부장이 계좌를 적고 장부에도 남김');
ok((await one(TREAS, `select count(*)::int n from public.fin_payee_book where name='원로목사' and active`)).n === 1, '장부에 원로목사');
L = await list(TREAS);
const e2 = L.pending.find(x => x.src === 'kA');
ok(e2.account_no === '111-222-333' && e2.from_book === false, '그 줄에 계좌가 적힘');

// 8) 송금 완료 → 보낼 것에서 빠지고 내역으로(계좌도 내역에 적힘)
ok(/재정부장 또는 재정/.test(await fails(MEM, `select public.fin_transfer_set(array[${pD.id}]::bigint[], 'done', '')`)), '일반 성도는 송금 완료 막힘');
ok(await setSt(TREAS, [pD.id], 'done', '') === 1, '재정부장이 송금 완료');
L = await list(TREAS);
ok(!L.pending.find(x => x.id === pD.id) && L.pending.length === 3, '송금 완료한 줄은 보낼 것에서 사라짐');
const dn = L.done.find(x => x.id === pD.id);
ok(dn && dn.status === 'done' && dn.account_no === '999-000-2222' && dn.done_by_name === '박부장' && dn.done_at, '송금 내역: 계좌 · 누가 · 언제');
await one(FIN, `select public.fin_book_save('담임목사','가짜은행','999-000-3333','가짜이름') id`);
ok((await list(TREAS)).done.find(x => x.id === pD.id).account_no === '999-000-2222', '장부가 바뀌어도 내역의 계좌는 그대로');
ok(await setSt(TREAS, [pD.id], 'done', '') === 0, '이미 끝난 줄은 다시 완료되지 않음');
ok(/이미 끝난/.test(await fails(TREAS, `select public.fin_transfer_account(${pD.id}, '가짜은행', '111-222-444', '누구', false)`)), '끝난 줄의 계좌는 못 바꿈');

// 9) 빼기 · 되돌리기
ok(await setSt(TREAS, [pE.id], 'cancelled', '현금으로 드림') === 1, '빼기');
L = await list(TREAS);
ok(L.pending.length === 2 && L.done.find(x => x.id === pE.id).status === 'cancelled' && L.done.find(x => x.id === pE.id).note === '현금으로 드림', '뺀 줄은 내역에 「뺌」 · 메모');
ok(await setSt(TREAS, [pE.id], 'pending', '') === 1 && (await list(TREAS)).pending.length === 3, '되돌리기 → 다시 보낼 것');
ok(/알 수 없는/.test(await fails(TREAS, `select public.fin_transfer_set(array[1]::bigint[], 'paid', '')`)), '모르는 상태는 거절');

// 10) 같은 주를 다시 넣기: 완료된 줄은 그대로, 뺀 줄은 다시 보낼 것, 금액 고침
await setSt(TREAS, [pE.id], 'cancelled', '');
const r2 = await queue(FIN, W, [
  { src: 'c:d1', payee: '담임목사', memo: '구독료(고침)', amount: 30000 },
  { src: 'kA', payee: '원로목사', memo: '사례', amount: 120000 }
]);
ok(r2.added === 0 && r2.updated === 1 && r2.skipped === 1, '다시 넣기: 완료된 줄은 건너뜀 · 뺀 줄은 고쳐서 다시 ' + JSON.stringify(r2));
const dRow = (await one(FIN, `select status, amount::int a, memo from public.fin_transfers where src='c:d1'`));
ok(dRow.status === 'done' && dRow.a === 29600 && dRow.memo === '구독료', '완료된 줄은 내용도 그대로');
const aRow = (await one(FIN, `select status, amount::int a, account_no from public.fin_transfers where src='kA'`));
ok(aRow.status === 'pending' && aRow.a === 120000 && aRow.account_no === '111-222-333', '뺀 줄 다시: 보낼 것 · 새 금액 · 적어 둔 계좌 유지');
// 다른 주는 따로
const r3 = await queue(FIN, '2026-12-20', [{ src: 'c:d1', payee: '담임목사', memo: '구독료', amount: 29600 }]);
ok(r3.added === 1, '다음 주 같은 정기 줄은 새로 들어감');

// 11) 여러 줄 한꺼번에 송금 완료(같은 분께 합쳐 보낼 때)
L = await list(TREAS);
const ids = L.pending.filter(x => x.name === '홍길동' || /홍길동/.test(x.payee)).map(x => x.id);
ok(ids.length === 2 && await setSt(TREAS, ids, 'done', '') === 2, '같은 분 두 줄을 한 번에 송금 완료');
// 내역 건수 제한
ok((await list(TREAS, 1)).done.length === 1, '내역 건수 제한');

// 12) 일반 성도는 여전히 아무것도 못 봄 · 재정부장 해제하면 카드 없음
ok((await one(MEM, 'select count(*)::int n from public.fin_payee_book')).n === 0, '일반 성도: 장부 0줄');
await one(ADMIN, `select public.set_worship_role($1::uuid,'treasurer',false) r`, [TREAS]);
ok((await list(TREAS)).show === false, '재정부장 해제 → 카드 없음');
ok(/permission denied/.test(await fails(FIN, `update public.fin_transfers set amount = 1`)), '재정 권한자도 표를 바로 고치지 못함(함수로만)');
ok(/permission denied/.test(await fails(FIN, `delete from public.fin_payee_book`)), '장부를 지우는 길 없음');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
