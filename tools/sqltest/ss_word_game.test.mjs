// 주일학교 말씀 게임 — 정회원 전용 · 주 1회 달란트 · 주간 한도 (가짜 자료만, PGlite)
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
const F = '20270102_1300_ss_word_game.sql';
const F2 = '20270102_1500_ss_game_clear.sql';
for (const f of [F, F, F2, F2]) await db.exec(sql(f)); ok(true, '두 번 실행해도 됨');

const as = async (u, q, role = 'authenticated') => {
  await db.exec(`set t.uid = '${u ? U(u) : ''}'; set role ${role};`);
  try { return { r: Object.values((await db.query(q)).rows[0] || {})[0] }; } catch (e) { return { e: e.message }; } finally { await db.exec('reset role'); }
};
const raw = async (q) => Object.values((await db.query(q)).rows[0])[0];
const play = async (u, g, st, stars, k = 'A', sec = 60, card = null) => {
  const s = await as(u, `select public.ss_game_start('${g}', ${st}, '${k}')`); if (s.e) return s;
  await db.exec(`update public.ss_game_plays set started_at = now() - interval '${sec} seconds' where id = '${s.r}'`);
  return { id: s.r, ...(await as(u, `select public.ss_game_finish('${s.r}', ${stars}, ${card ? `'${card}'` : 'null'})`)) };
};
const tal = (k) => raw(`select coalesce(sum(amount),0)::int from public.ss_talents where member_key='${k}'`);

// 볼 수 있는 사람
ok(/permission denied/.test((await as(0, 'select public.ss_game_home()', 'anon')).e), '비회원은 부를 수 없음');
ok(/교인만/.test((await as(3, 'select public.ss_game_home()')).e), '준회원은 거절');
let h = (await as(2, 'select public.ss_game_home()')).r;
ok(h.open === false && !h.players, '열기 전: 정회원에게 내용이 나가지 않음', h);
ok(/열리지/.test((await play(2, 'pairs', 1, 3)).e), '열기 전: 정회원은 시작 못 함');
h = (await as(4, 'select public.ss_game_home()')).r;
ok(h.admin && h.games.length === 5 && h.players.length === 0, '관리자는 열기 전에도 봄', h);
ok(/관리자만/.test((await as(2, 'select public.ss_game_open(true)')).e), '열기는 관리자만');
ok((await as(4, 'select public.ss_game_open(true)')).r === true, '관리자가 열기');
for (const t of ['ss_game_config', 'ss_games', 'ss_game_progress', 'ss_game_cards', 'ss_game_plays', 'ss_game_clears'])
  ok(/permission denied/.test((await as(2, `select count(*) from public.${t}`)).e || ''), `${t} 는 바로 못 읽음`);

// 누가 하는지
h = (await as(1, 'select public.ss_game_home()')).r; ok(h.players.length === 1 && h.players[0].self, '어린이 본인 계정은 본인만', h.players);
h = (await as(2, 'select public.ss_game_home()')).r; ok(h.players.map((p) => p.key).join().replace('B,A', 'A,B') === 'P,A,B' && h.players[0].self && !h.players[0].gets && h.players[1].gets, '부모 계정은 본인과 자녀 둘, 달란트는 자녀만', h.players);
h = (await as(5, 'select public.ss_game_home()')).r; ok(h.players.length === 1 && h.players[0].key === 'T' && !h.players[0].gets && h.teacher, '자녀 없는 교사도 본인 이름으로 함');
ok(/본인이나 자녀/.test((await as(2, `select public.ss_game_start('pairs',1,'X')`)).e), '남의 아이로는 시작 못 함');
ok(/본인이나 자녀/.test((await as(1, `select public.ss_game_start('pairs',1,'B')`)).e), '어린이 계정으로 동생 몫은 못 함');

// 지급
ok(/앞 단계/.test((await play(2, 'pairs', 2, 3)).e), '1단계를 마쳐야 2단계');
let r = await play(2, 'pairs', 1, 3, 'A', 60, 'noah'); ok(r.r.awarded === 0 && r.r.why === 'mission' && await tal('A') === 0, '1단계는 미션이 아님', r);
r = await play(2, 'pairs', 2, 1); ok(r.r.awarded === 0 && r.r.why === 'mission', '별 1개는 미션이 아님');
r = await play(2, 'pairs', 2, 3, 'A', 3); ok(/시간이 맞지/.test(r.e), '너무 빨리 끝나면 저장 안 함', r);
r = await play(2, 'pairs', 2, 2); ok(r.r.awarded === 2 && await tal('A') === 2, '2단계 별 2개: 2달란트', r);
ok(/이미 끝난/.test((await as(2, `select public.ss_game_finish('${r.id}', 3)`)).e), '같은 판을 두 번 끝낼 수 없음');
r = await play(1, 'pairs', 2, 3); ok(r.r.awarded === 0 && r.r.why === 'done', '같은 주 같은 게임은 본인 계정으로 또 해도 한 번');
const s = await as(2, `select public.ss_game_start('pairs',1,'A')`); ok(/이미 끝난/.test((await as(1, `select public.ss_game_finish('${s.r}', 3)`)).e), '남이 시작한 판은 못 끝냄');
for (const g of ['lamps', 'books', 'wall', 'david']) { await play(2, g, 1, 3); await play(2, g, 2, 3); }
ok(await tal('A') === 10, '다섯 게임: 한 주 10달란트', await tal('A'));
ok(await raw(`select count(*)::int from public.ss_talents where reason like '%출석%'`) === 0, "이유에 '출석'이 들어가지 않음");
h = (await as(2, 'select public.ss_game_home()')).r; const a = h.players.find((p) => p.key === 'A');
ok(a.earned === 10 && a.done.length === 5 && a.stars.pairs['2'] === 3 && a.cards[0] === 'noah', '첫 화면에 별 · 카드 · 받은 달란트', a);
ok(h.together > 0, '함께 모은 별 합계');
// 교사가 지운 달란트는 그 주에 다시 나가지 않음
await db.exec(`delete from public.ss_talents where reason like '%짝꿍%'`); r = await play(2, 'pairs', 2, 3); ok(r.r.awarded === 0 && await tal('A') === 8, '취소한 달란트는 그 주에 다시 안 나감');
await db.exec(`update public.clock set d = '2027-01-03'`); r = await play(2, 'pairs', 2, 3); ok(r.r.awarded === 2, '주일이 되면 다시 받을 수 있음', r);
// 양 바꾸기 · 한도
ok(/교사단만/.test((await as(2, `select public.ss_game_set('wall', 50, true)`)).e), '양은 교사단만 바꿈');
await as(5, `select public.ss_game_set('wall', 50, true)`); r = await play(2, 'wall', 2, 3); ok(r.r.awarded === 8 && r.r.earned === 10, '양을 크게 해도 한 주 10개를 넘지 않음', r);
r = await play(2, 'lamps', 2, 3); ok(r.r.why === 'max', '한도를 채우면 안내');
await as(5, `select public.ss_game_set('lamps', 2, false)`); ok(/없는 게임/.test((await play(2, 'lamps', 1, 3)).e), '쉬는 게임은 시작 못 함');
await as(4, 'select public.ss_game_open(false)'); ok(/열리지/.test((await play(2, 'books', 1, 3)).e), '닫으면 바로 멈춤');
// 완주: 25단계를 모두 마치면 한 번만 30달란트
await as(5, `select public.ss_game_set('lamps', 2, true)`);
const B = async () => (await as(2, 'select public.ss_game_home()')).r.players.find((p) => p.key === 'B');
await db.exec(`insert into public.ss_game_progress(member_key, game_id, stage, stars) select 'B', g.id, s, 1 from public.ss_games g, generate_series(1, 5) s where not (g.id = 'david' and s = 5)`);
await db.exec(`insert into public.admins values ('${U(2)}')`);
r = await play(2, 'david', 4, 1, 'B'); ok(r.r.clear == null, '24단계까지는 완주가 아님', r);
r = await play(2, 'david', 5, 1, 'B'); ok(r.r.clear == null && await tal('B') === 0, '열기 전에 마치면 완주 달란트가 안 나감', r);
await as(4, 'select public.ss_game_open(true)');
ok((await B()).clear === null, '완주 전에는 상장이 없음');
r = await play(2, 'pairs', 2, 3, 'B'); ok(r.r.clear === 30 && r.r.awarded === 2 && r.r.earned === 2 && await tal('B') === 32, '완주 30은 주간 한도와 따로', r);
r = await play(2, 'david', 5, 3, 'B'); ok(r.r.clear == null && await tal('B') === 34, '완주 달란트는 한 번만', r);
ok((await B()).clear.amount === 30 && (await B()).clear.at === '2027-01-03', '첫 화면에 완주 기록', await B());
ok(await raw(`select count(*)::int from public.ss_talents where reason = '말씀 게임 완주'`) === 1, '완주 달란트 기록 한 줄');
// 어른: 별 · 상장은 쌓이고 달란트는 안 나감
await db.exec(`insert into public.ss_game_progress(member_key, game_id, stage, stars) select 'T', g.id, s, 1 from public.ss_games g, generate_series(1, 5) s where not (g.id = 'books' and s = 5)`);
r = await play(5, 'pairs', 2, 3, 'T'); ok(r.r.awarded === 0 && r.r.why === 'adult' && await tal('T') === 0, '어른은 미션을 깨도 달란트 없음', r);
r = await play(5, 'books', 5, 2, 'T'); ok(r.r.clear === 0 && await tal('T') === 0, '어른 완주: 상장만', r);
const T1 = (await as(5, 'select public.ss_game_home()')).r.players[0]; ok(T1.done.sort().join() === 'books,pairs' && T1.clear.amount === 0 && T1.stars.pairs['2'] === 3, '어른도 해낸 미션 · 별 · 상장 기록', T1);
ok(/본인이나 자녀/.test((await as(5, `select public.ss_game_start('pairs',1,'P')`)).e), '어른도 남의 이름으로는 못 함');
ok((await as(3, 'select public.ss_game_home()')).e, '준회원은 여전히 거절');
await db.exec('update public.ss_game_config set adult_talent = true'); r = await play(5, 'wall', 2, 3, 'T'); ok(r.r.awarded > 0 && await tal('T') === r.r.awarded, '설정을 켜면 어른도 받음', r);
// 부르는 말: 교적 직책이 먼저, 없으면 회원정보, 그것도 없으면 성도
const title = async (u) => (await as(u, 'select public.ss_game_home()')).r.players.map((p) => p.title).join('/');
ok(await title(5) === '성도' && await title(1) === '' , '직분이 없으면 성도, 어린이는 이름만', [await title(5), await title(1)]);
await db.exec(`insert into public.profiles values ('${U(5)}', '안수집사'), ('${U(2)}', '담임목사')`); ok(await title(5) === '집사' && await title(2) === '목사//', '회원정보의 직분', [await title(5), await title(2)]);
await db.exec(`update public.gyojeok set role = '권사' where member_key = 'T'`); ok(await title(5) === '권사', '교적 직책이 먼저');
console.log(fail ? `FAIL ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0);
