// 성경 놀이터 지갑 · 달란트 상점 · 다윗의 돌 던지기 (가짜 자료만, PGlite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const repo = process.argv[2] || '.';
const db = new PGlite();
let fail = 0;
const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const sql = (f) => fs.readFileSync(path.join(repo, 'supabase', f), 'utf8');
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
const F = ['20270103_0100_play_wallet.sql', '20270103_0110_david_duel.sql'];
for (const f of [...F, ...F]) await db.exec(sql(f)); ok(true, '두 번 실행해도 됨');
const as = async (u, q, role = 'authenticated') => {
  await db.exec(`set t.uid = '${u ? U(u) : ''}'; set role ${role};`);
  try { return { r: Object.values((await db.query(q)).rows[0] || {})[0] }; } catch (e) { return { e: e.message }; } finally { await db.exec('reset role'); }
};
const raw = async (q) => Object.values((await db.query(q)).rows[0])[0];
const tal = () => raw(`select coalesce(sum(amount),0)::int from public.ss_talents where member_key='A'`);
const buy = (u, k = 'A') => as(u, `select public.play_shop_buy('${k}')`);
const item = (k, i, to, m = 'A', u = 2) => as(u, `select public.duel_buy('${m}','${k}','${i}',${to})`);
const end = async (foe, w, m = 'A', u = 2, hits = 3) => { await db.exec(`update public.duel_players set last_at = now() - interval '1 minute'`); return as(u, `select public.duel_result('${m}',${foe},'${w}',${hits})`); };

// 달란트 상점
for (const f of ['play_shop_home()', "play_shop_buy('A')", 'duel_home()', "duel_buy('A','w','sling2',0)", "duel_result('A',0,'win',1)"]) ok(/permission denied/.test((await as(0, `select public.${f}`, 'anon')).e), '비회원은 부를 수 없음 ' + f);
for (const f of ["play_money_add('A',999,'x','')", "play_talents_left('A')"]) ok(/permission denied/.test((await as(2, `select public.${f}`)).e), '안에서만 쓰는 함수 ' + f);
for (const t of ['play_shop_config', 'play_wallets', 'play_money_log', 'duel_items', 'duel_players', 'duel_owned']) ok(/permission denied/.test((await as(2, `select count(*) from public.${t}`)).e), t + ' 는 바로 못 읽음');
ok(/교인만/.test((await as(3, 'select public.play_shop_home()')).e), '준회원은 거절');
ok(/모자랍니다/.test((await buy(2)).e), '달란트가 없으면 못 삼');
await db.exec(`insert into public.ss_talents(member_key,amount,reason,talent_date) values ('A',15,'암송','2027-01-01')`);
ok(/본인이나 자녀/.test((await buy(2, 'X')).e), '남의 아이 달란트는 못 씀'); ok(/본인이나 자녀/.test((await buy(1, 'B')).e), '어린이 계정으로 동생 것은 못 씀'); ok(/주일학교/.test((await buy(2, 'P')).e), '어른은 달란트로 사지 않음');
let r = await buy(2); ok(r.r?.money === 100 && r.r.talents === 14 && r.r.today === 1 && await tal() === 14, '1달란트 = 100데나리온, 장부 -1', r);
for (let i = 0; i < 9; i++) r = await buy(1); ok(r.r?.money === 1000 && r.r.today === 10, '본인 계정과 부모 계정이 같은 지갑', r);
r = await buy(1); ok(/오늘은 10달란트/.test(r.e) && await tal() === 5, '하루 10달란트까지', r);
await db.exec(`update public.clock set d = '2027-01-03'`);
await db.exec(`insert into public.garden_ledger values ('${U(1)}','ss_talent',5),('${U(1)}','seed',-5),('${U(1)}','qt',2)`);
r = (await as(2, 'select public.play_shop_home()')).r; let a = r.players.find((p) => p.key === 'A'); ok(a.talents === 2 && a.today === 0 && a.money === 1000, '다음 날 다시, 정원에서 쓴 달란트는 빼고 셈', a);
await buy(2); await buy(2); ok(/모자랍니다/.test((await buy(2)).e) && await tal() === 3, '정원에서 쓴 것까지 두 번 쓸 수 없음');
ok(await raw(`select count(*)::int from public.ss_talents where reason like '%출석%'`) === 0, "이유에 '출석'이 없음");
ok(await raw(`select (select sum(delta) from public.play_money_log)=(select sum(money) from public.play_wallets)`) === true, '기록 합계 = 지갑');
await db.exec('update public.play_shop_config set is_open=false'); ok(/쉽니다/.test((await buy(2)).e), '상점 멈추기'); await db.exec('update public.play_shop_config set is_open=true');

// 다윗: 사기 · 키우기
r = (await as(2, 'select public.duel_home()')).r.players; a = r.find((p) => p.key === 'A').save; ok(r.length === 3 && a.money === 1200 && a.w.sling1 === 0 && a.w.sling2 == null && a.s.brook === 0, '처음 모습', a);
r = await item('w', 'sling2', 0); ok(r.r?.money === 1190 && r.r.w.sling2 === 0, '무기 사기 10', r);
ok(/이미 산/.test((await item('w', 'sling2', 0)).e), '두 번 눌러도 한 번만'); r = await item('w', 'sling2', 1); ok(r.r?.money === 1188 && r.r.w.sling2 === 1, '키우기 2', r);
ok(/이미 산/.test((await item('w', 'sling2', 3)).e), '단계를 건너뛰지 못함'); ok(/모자랍니다/.test((await item('w', 'can3', 0, 'P')).e), '모자라면 못 삼'); ok(/없는/.test((await item('w', 'zz', 0)).e), '없는 물건');
ok(/본인이나 자녀/.test((await item('w', 'sling2', 0, 'X')).e), '남의 것은 못 삼'); r = await item('g', 'shoes', 1); ok(r.r?.g.shoes === 1 && r.r.money === 1186, '장비 1단계', r);
ok(await raw(`select count(*)::int from public.duel_owned where item='can3'`) === 0, '못 산 것은 남지 않음');

// 한 판 끝
ok(/열리지 않은/.test((await end(3, 'win')).e), '안 열린 상대의 기록은 안 받음'); r = await end(0, 'win'); ok(r.r?.money === 10 && r.r.save.clear === 1 && r.r.save.money === 1196 && r.r.xp === 62 && r.r.save.w.sling2 === 1 && r.r.save.s.fist === 0, '처음 이김 10, 레벨 2로 주먹돌 받음', r);
ok(/시간이/.test((await as(2, `select public.duel_result('A',0,'win',3)`)).e), '잇달아 저장 못 함');
r = await end(0, 'win'); ok(r.r?.money === 2, '다시 이기면 2'); for (let i = 0; i < 9; i++) r = await end(0, 'win'); ok(r.r?.money === 2, '하루 20까지', r); r = await end(0, 'win'); ok(r.r?.money === 0, '그 뒤로는 0'); r = await end('null', 'win'); ok(r.r?.xp === 62 && r.r.money === 0, '방에서 이긴 것은 경험만', r);
r = await end('null', 'lose', 'P'); ok(r.r?.xp === 30 && r.r.money === 0, '어른도 기록은 남음', r); r = await end(1, 'win', 'A', 2, 9999); ok(r.r?.xp === 98, '맞힌 수는 12까지만 셈');
for (let f = 2; f < 12; f++) r = await end(f, 'win'); ok(r.r?.money === 50 && r.r.save.clear === 12, '골리앗 50'); ok(/null|잘못|열리지/.test((await end(12, 'win')).e || ''), '열두 상대뿐');
const ent = (k, n) => raw(`select public.play_entry_pay('${k}','david','${n}')`), m0 = await raw(`select money from public.play_wallets where member_key='A'`);
ok(await ent('A', 'r1') === m0 - 1 && await ent('A', 'r1') === m0 - 1, '참가비 1은 한 판에 한 번만'); ok(await ent('A', 'r2') === m0 - 2, '다음 판은 다시');
ok(/모자랍니다/.test(await ent('B', 'r1').catch((e) => e.message)) && await raw(`select count(*)::int from public.play_money_log where member_key='B'`) === 0, '모자라면 참가 못 함'); ok(await ent('P', 'r1') === 0 && await raw(`select count(*)::int from public.play_money_log where member_key='P'`) === 0, '어른은 참가비 없음'); ok(/permission denied/.test((await as(2, `select public.play_entry_pay('A','david','x')`)).e), '참가비는 안에서만 부름');
ok(await tal() === 3, '게임으로 진짜 달란트는 늘지 않음');
// 화면의 값과 서버의 값이 같은지 · 화면이 부르는 파일이 있는지
const w = {}; new Function('window', fs.readFileSync(path.join(repo, 'js/david-duel-data.js'), 'utf8'))(w);
const db2 = (await db.query('select kind, id, free_level, cost, up from public.duel_items')).rows, js = [['w', 'WEAPONS'], ['s', 'STONES'], ['g', 'GEAR']].flatMap(([k, n]) => w.DUEL[n].map((x) => [k, x.id, x.lv || 1, x.cost || 0, x.up.join()].join('|'))).sort();
ok(db2.map((x) => [x.kind, x.id, x.free_level, x.cost, x.up.join()].join('|')).sort().join('\n') === js.join('\n'), '화면과 서버의 값이 같음');
for (const m of fs.readFileSync(path.join(repo, 'david.html'), 'utf8').matchAll(/(?:src|href)="((?:js|css|images)\/[^"?]+)/g)) ok(fs.existsSync(path.join(repo, m[1])), m[1]);
console.log(fail ? `실패 ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0);
