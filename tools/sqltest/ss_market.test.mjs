// 주일학교 달란트 마켓 (가짜 자료만, PGlite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const repo = process.argv[2] || '.';
const db = new PGlite();
let fail = 0;
const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const sql = (f) => fs.readFileSync(path.join(f.startsWith('20270103') ? process.argv[3] || repo : repo, 'supabase', f), 'utf8');
const fn = (f, n) => { const m = sql(f).match(new RegExp(`^create or replace function public\\.${n}\\([\\s\\S]*?\\$\\$;`, 'm')); if (!m) throw new Error(n); return m[0]; };
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`;   // 1 어린이 본인 2 부모 3 준회원 4 관리자(교인 아님) 5 교사(정회원, 자녀 없음)
await db.exec(`
create role anon nologin; create role authenticated nologin;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create schema auth; grant usage on schema auth to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.clock(d date); insert into public.clock values ('2027-01-02');
create function public.kst_today() returns date language sql stable security definer as 'select d from public.clock';
create table public.admins(uid uuid); insert into public.admins values ('${U(4)}');
create table public.gyojeok(id bigserial, member_key text, name text, head text, birth date, ss_role text, ss_sort int, role text);
create table public.profiles(id uuid, role text);
insert into public.gyojeok(member_key, name, head, ss_role) values ('A','가짜아이','가짜아빠','어린이'),('B','가짜동생','가짜아빠','어린이'),('P','가짜아빠','가짜아빠',null),('X','남의아이','남','어린이'),('T','가짜교사','가짜교사','교사');
create table public.member_links(user_id uuid, member_key text, spouse_key text, member_status text, can_teach boolean default false);
insert into public.member_links values ('${U(1)}','A',null,'정회원'),('${U(2)}','P',null,'정회원'),('${U(3)}','B',null,'준회원'),('${U(5)}','T',null,'정회원');
create table public.ss_talents(id bigserial primary key, member_key text, child_name text, amount int, reason text, talent_date date, created_by text, submission_id bigint);
create function public.ss_my_role() returns text language sql stable security definer as $$ select g.ss_role from public.gyojeok g join public.member_links l on l.member_key=g.member_key where l.user_id=auth.uid() $$;
`);
await db.exec(fn('offerings.sql', 'my_member_keys'));
await db.exec(fn('20260817_2345_ss_school_levels.sql', 'ss_student_roles'));
await db.exec(fn('20260918_0100_ss_child_order.sql', 'ss_my_children'));
await db.exec(fn('20261212_2125' + fs.readdirSync(path.join(repo, 'supabase')).find((f) => f.startsWith('20261212_2125')).slice(13), 'is_ss_teacher'));
await db.exec(fn('20261226_1500_ss_growth_members.sql', 'ss_growth_viewer'));
await db.exec(fn('20260823_1500_ss_weekly_mission.sql', 'ss_week_start'));

for (const f of ['20270102_1300_ss_word_game.sql', '20270102_1500_ss_game_clear.sql']) await db.exec(sql(f));
await db.exec(`create table public.garden_ledger(user_id uuid, kind text, talent numeric);`);
// request_alerts 가 보는 표와 함수(빈 것)
await db.exec(`update public.gyojeok set ss_role='부장' where member_key='T';
  create function public.is_finance() returns boolean language sql as 'select false'; create function public.mission_staff(p int) returns boolean language sql as 'select false';
  create function public.mission_fy(p int) returns table(fy int) language sql as 'select 2027'; create function public.finance_tax_requests() returns jsonb language sql as $$ select '[]'::jsonb $$;
  alter table public.member_links add column if not exists can_fellowship boolean;
  create table public.app_entries(user_id uuid, status text, created_at timestamptz); create table public.request_alert_seen_at(user_id uuid, kind text, seen_at timestamptz);
  create table public.newcomer_requests(done_at timestamptz); create table public.member_match_requests(status text); create table public.org_reports(status text, hidden boolean);`);
await db.exec(fn('sunday_school.sql', 'is_ss_editor'));
await db.exec(sql('20270103_0100_play_wallet.sql'));
const M = '20270103_0200_ss_market.sql';
await db.exec(sql(M)); await db.exec(sql(M)); ok(true, '두 번 실행해도 됨');
const as = async (u, q, role = 'authenticated') => {
  await db.exec(`set t.uid = '${u ? U(u) : ''}'; set role ${role};`);
  try { return { r: Object.values((await db.query(q)).rows[0] || {})[0] }; } catch (e) { return { e: e.message }; } finally { await db.exec('reset role'); }
};
const raw = async (q) => Object.values((await db.query(q)).rows[0])[0];
const tal = (k = 'A') => raw(`select coalesce(sum(amount),0)::int from public.ss_talents where member_key='${k}'`);
let tk = 0; const tok = () => `00000000-0000-4000-8000-${String(++tk).padStart(12, '0')}`;
const buy = (u, id, price, k = 'A', t = tok()) => as(u, `select public.ss_market_buy('${k}',${id},${price},'${t}')`);
const save = (u, o, id = 'null') => as(u, `select public.ss_market_save(${id}, '${JSON.stringify(o)}'::jsonb)`);
const alertN = async (u) => ((await as(u, 'select public.request_alerts()')).r || []).filter((x) => x.k === 'market').map((x) => x.n)[0] || 0;

// 권한
for (const f of ['ss_market_home()', 'ss_market_manage()', "ss_market_buy('A',1,1,null)", "ss_market_save(null,'{}')"]) ok(/permission denied/.test((await as(0, `select public.${f}`, 'anon')).e), '비회원은 부를 수 없음 ' + f);
for (const f of ["ss_market_refund(1)", "ss_market_student('A')"]) ok(/permission denied/.test((await as(5, `select public.${f}`)).e), '안에서만 쓰는 함수 ' + f);
for (const t of ['products', 'orders', 'wishes']) ok(/permission denied/.test((await as(5, `select * from public.ss_market_${t}`)).e), t + ' 표는 바로 못 읽음');
ok(/교인만/.test((await as(3, 'select public.ss_market_home()')).e), '준회원은 거절');
for (const q of ['ss_market_manage()', `ss_market_save(null,'{"name":"x","price":"1"}')`, "ss_market_order_set(1,'done')", "ss_market_wish_set(1,'closed')"]) ok(/부장만/.test((await as(2, 'select public.' + q)).e), '부모는 관리 못 함 ' + q);

// 상품
let r = await save(5, { name: ' 색연필 ', price: '5', link: 'https://example.com/a', stock: '1' }); const P1 = r.r; ok(P1 > 0, '부장이 링크로 상품 더하기', r);
const P2 = (await save(4, { name: '출석 스티커', price: 3, image: 'https://example.com/b.jpg' })).r; ok(P2 > 0, '관리자가 사진으로 더하기');
ok(/http/.test((await save(5, { name: 'x', price: 1, link: 'javascript:alert(1)' })).e), '이상한 링크 막힘'); ok(/사진/.test((await save(5, { name: 'x', price: 1, image: 'data:x' })).e), '이상한 사진 주소 막힘');
ok(/숫자/.test((await save(5, { name: 'x', price: '-5' })).e) && /값은/.test((await save(5, { name: 'x', price: '0' })).e) && /이름/.test((await save(5, { name: ' ', price: '1' })).e), '값 · 이름 확인');

// 사기
let h = (await as(2, 'select public.ss_market_home()')).r; ok(h.products.length === 2 && h.players.map((p) => p.key).sort().join() === 'A,B' && !h.manager, '부모: 학생인 자녀만', h);
h = (await as(5, 'select public.ss_market_home()')).r; ok(h.manager && h.players.length === 0, '부장: 관리 단추, 사는 사람 없음', h);
ok(/모자랍니다/.test((await buy(2, P1, 5)).e) && await tal() === 0, '달란트가 없으면 못 삼');
await db.exec(`insert into public.ss_talents(member_key,amount,reason,talent_date) values ('A',12,'암송','2027-01-01'),('B',12,'암송','2027-01-01')`);
ok(/본인이나 자녀/.test((await buy(2, P1, 5, 'X')).e) && /본인이나 자녀/.test((await buy(1, P1, 5, 'B')).e) && /학생만/.test((await buy(2, P1, 5, 'P')).e), '남 · 동생 · 어른은 못 삼');
ok(/값이 바뀌었/.test((await buy(2, P1, 4)).e), '본 값과 다르면 멈춤');
const T1 = tok(); r = await buy(1, P1, 5, 'A', T1); const O1 = r.r?.id; ok(r.r?.talents === 7 && await tal() === 7, '5달란트 빠짐', r);
r = await buy(1, P1, 5, 'A', T1); ok(r.r?.id === O1 && await tal() === 7, '같은 번호로 다시 눌러도 한 번', r);
ok(/다 팔렸/.test((await buy(2, P1, 5, 'B')).e), '수량이 없으면 못 삼');
ok(await alertN(5) === 1 && await alertN(4) === 0 && await alertN(2) === 0, '부장에게만 새 신청 1');
r = (await as(5, 'select public.ss_market_manage()')).r; ok(r.orders.length === 1 && r.orders[0].child === '가짜아이' && r.orders[0].link === 'https://example.com/a', '부장이 누가 무엇을 샀는지 봄', r.orders);

// 취소
ok(/본인이나 자녀가/.test((await as(5, `select public.ss_market_cancel(${O1})`)).e), '남의 것은 취소 못 함');
r = await as(2, `select public.ss_market_cancel(${O1})`); ok(!r.e && await tal() === 12 && await raw(`select stock from public.ss_market_products where id=${P1}`) === 1, '부모가 취소: 달란트와 수량이 돌아옴', r);
ok(/이미 준비|이미 끝난/.test((await as(2, `select public.ss_market_cancel(${O1})`)).e) && /이미 끝난/.test((await as(5, `select public.ss_market_order_set(${O1},'cancelled')`)).e) && await tal() === 12, '두 번 돌려받지 못함');
ok(await raw('select count(*)::int from public.ss_talents') === 4, '장부에 산 줄과 되돌린 줄이 모두 남음');

// 준비 · 전해 줌
const O2 = (await buy(2, P2, 3)).r.id; ok(await raw(`select count(*)::int from public.ss_talents where reason like '%출석%'`) === 0, '출석부에 적히는 낱말은 빠짐');
await as(5, `select public.ss_market_order_set(${O2},'ready')`); ok(/이미 준비한/.test((await as(2, `select public.ss_market_cancel(${O2})`)).e) && await alertN(5) === 0, '준비한 뒤에는 아이가 취소 못 하고 알림에서 빠짐');
await as(5, `select public.ss_market_order_set(${O2},'done')`); ok(/이미 끝난/.test((await as(5, `select public.ss_market_order_set(${O2},'cancelled')`)).e) && await tal() === 9, '전해 준 것은 취소 안 됨');
const O3 = (await buy(2, P2, 3)).r.id; await db.exec(`delete from public.ss_talents where id=(select talent_id from public.ss_market_orders where id=${O3})`);
await as(5, `select public.ss_market_order_set(${O3},'cancelled')`); ok(await tal() === 9, '교사가 장부 줄을 이미 지웠으면 더 돌려주지 않음');

// 게임 머니와 한 잔액 · 정원에서 쓴 것
await as(2, `select public.play_shop_buy('A')`); h = (await as(1, 'select public.ss_market_home()')).r; ok(h.players[0].talents === 8 && h.players[0].orders.length === 3, '게임 머니를 산 만큼 마켓 잔액도 줄어듦', h.players);
await db.exec(`insert into public.garden_ledger values ('${U(1)}','shop',-6)`); ok(/모자랍니다/.test((await buy(2, P2, 3)).e), '정원에서 쓴 달란트는 다시 못 씀');

// 갖고 싶은 것
r = await as(1, `select public.ss_market_wish('A','축구공','https://example.com/c','파란색')`); const W = r.r; ok(W > 0 && await alertN(5) === 1, '아이가 적으면 부장 알림', r);
ok((await as(1, `select public.ss_market_wish('B','x','','')`)).e && (await as(1, `select public.ss_market_wish('A',' ','','')`)).e && (await as(1, `select public.ss_market_wish('A','x','ftp://x','')`)).e, '동생 몫 · 빈 이름 · 이상한 링크 막힘');
await save(5, { name: '축구공', price: 20, wish: String(W) }); h = (await as(1, 'select public.ss_market_home()')).r; ok(h.players[0].wishes[0].status === 'added' && await alertN(5) === 0, '상품으로 올리면 아이에게 표시', h.players[0].wishes);
const W2 = (await as(1, `select public.ss_market_wish('A','인형','','')`)).r; ok(/뺄 수 없/.test((await as(5, `select public.ss_market_wish_drop(${W2})`)).e) && !(await as(2, `select public.ss_market_wish_drop(${W2})`)).e, '본인 · 부모만 뺌');
for (let i = 0; i < 10; i++) await as(1, `select public.ss_market_wish('A','것${i}','','')`); ok(/열 개/.test((await as(1, `select public.ss_market_wish('A','더','','')`)).e), '한 번에 열 개까지');
await save(5, { name: '축구공', price: 20, on_sale: false }, 3); h = (await as(1, 'select public.ss_market_home()')).r; ok(h.products.length === 2, '감춘 상품은 안 보임', h.products);
console.log(fail ? `실패 ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0);
