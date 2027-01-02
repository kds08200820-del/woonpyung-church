// 성경 놀이터 — 방 개설 · 참여 · 구경 · 채팅 · 결과 · 순위 (가짜 자료만, PGlite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const repo = process.argv[2] || '.';
const db = new PGlite();
let fail = 0;
const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const sql = (f) => fs.readFileSync(path.join(repo, 'supabase', f), 'utf8');
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`;   // 1~4 정회원 가짜가~라(2는 자녀 마), 8 준회원, 9 관리자
await db.exec(`
create role anon nologin; create role authenticated nologin;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create schema auth; grant usage on schema auth to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create schema realtime; grant usage on schema realtime to anon, authenticated;
create table realtime.messages(id bigserial, topic text, extension text, event text, payload jsonb); alter table realtime.messages enable row level security; grant all on realtime.messages to authenticated; grant usage on all sequences in schema realtime to authenticated;
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
create table public.pings(id bigserial, p jsonb, e text, t text, priv boolean);
create function realtime.send(p jsonb, e text, t text, priv boolean) returns void language sql as $$ insert into public.pings(p,e,t,priv) values (p,e,t,priv) $$;
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.ss_game_config(id int, is_open boolean); insert into public.ss_game_config values (1, false);
create table public.gyojeok(member_key text, name text); insert into public.gyojeok values ('A','가짜가'),('B','가짜나'),('C','가짜다'),('D','가짜라'),('E','가짜마');
create table public.t_links(u uuid, k text, self boolean); insert into public.t_links values ('${U(1)}','A',true),('${U(2)}','B',true),('${U(2)}','E',false),('${U(3)}','C',true),('${U(4)}','D',true);
create function public.ss_game_admin() returns boolean language sql stable security definer as $$ select coalesce(auth.uid() = '${U(9)}', false) $$;
create function public.ss_growth_viewer() returns boolean language sql stable security definer as $$ select public.ss_game_admin() or exists(select 1 from public.t_links where u = auth.uid()) $$;
create function public.ss_game_players() returns table(member_key text, name text, self boolean) language sql stable security definer as $$ select k, g.name, l.self from public.t_links l join public.gyojeok g on g.member_key = l.k where l.u = auth.uid() $$;
create function public.kst_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Seoul')::date $$;
create table public.ss_talents(id bigserial primary key, member_key text, child_name text, amount int, reason text, talent_date date, created_by text);
create table public.garden_ledger(user_id uuid, kind text, talent numeric); create table public.member_links(user_id uuid, member_key text);
create table public.t_gets(k text);
create function public.ss_game_gets(p text) returns boolean language sql stable security definer as $$ select exists(select 1 from public.t_gets where k = p) $$;
`);
const F = ['20270103_0010_playground.sql', '20270103_0100_play_wallet.sql', '20270103_0300_play_entry_fee.sql'];
for (const f of [...F, ...F]) await db.exec(sql(f)); ok(true, '두 번 실행해도 됨');
const as = async (u, q, role = 'authenticated') => {
  await db.exec(`set t.uid = '${u ? U(u) : ''}'; set role ${role};`);
  try { return { r: Object.values((await db.query(q)).rows[0] || {})[0] }; } catch (e) { return { e: e.message }; } finally { await db.exec('reset role'); }
};
const raw = async (q) => Object.values((await db.query(q)).rows[0])[0];
const ago = (k, s) => db.exec(`update public.play_seats set seen_at = now() - interval '${s} seconds' where member_key = '${k}'`);
const long = () => db.exec(`update public.play_rooms set round_at = now() - interval '60 seconds'`);

// 들어오는 사람
ok(/permission denied/.test((await as(0, 'select public.play_home()', 'anon')).e), '비회원은 부를 수 없음');
ok(/교인만/.test((await as(8, 'select public.play_home()')).e), '준회원은 거절');
ok(/열리지/.test((await as(1, 'select public.play_home()')).e), '열기 전에는 관리자만');
ok(!(await as(9, 'select public.play_home()')).e, '관리자는 열기 전에도');
await db.exec('update public.ss_game_config set is_open = true');
for (const t of ['play_games', 'play_rooms', 'play_seats', 'play_results']) ok(/permission denied/.test((await as(1, `select count(*) from public.${t}`)).e || ''), `${t} 는 바로 못 읽음`);
for (const f of [`play_name('A')`, `play_ping('a','b','{}')`, `play_room_json('a')`, `play_seat('a','A')`, 'play_gate()']) ok(/permission denied/.test((await as(1, `select public.${f}`)).e || ''), `${f} 는 밖에서 못 부름`);

// 개설 · 목록
ok(/본인이나 자녀/.test((await as(1, `select public.play_open('nehemiah2', 0, 'B')`)).e), '남의 이름으로 못 엶');
ok(/없는 게임/.test((await as(1, `select public.play_open('xx', 0, 'A')`)).e), '없는 게임');
ok(/올바르지/.test((await as(1, `select public.play_open('nehemiah2', 2, 'A')`)).e), '없는 선택');
const old = (await as(1, `select public.play_open('nehemiah2', 0, 'A')`)).r, code = (await as(1, `select public.play_open('nehemiah2', 1, 'A')`)).r;
let h = (await as(3, 'select public.play_home()')).r;
ok(h.rooms.length === 1 && h.rooms[0].code === code && h.rooms[0].host === '가짜가' && h.rooms[0].opt === 1 && old !== code, '다시 열면 앞 방은 닫힘', h.rooms);
ok(!JSON.stringify(h.rooms).includes('"A"'), '목록에 교적 키가 나가지 않음');
// 참여 · 구경
ok(/놀이터에서/.test((await as(2, `select public.play_enter('${code}', 'B')`)).e), '자리 없이 주소로는 못 들어감');
let r = (await as(2, `select public.play_enter('${code}', 'B', 'guest')`)).r; ok(r.role === 'guest' && r.seats.length === 2, '참여', r);
r = (await as(3, `select public.play_enter('${code}', 'C', 'guest')`)).r; ok(r.role === 'watch', '자리가 차면 구경', r);
r = (await as(2, `select public.play_enter('${code}', 'E', 'watch')`)).r; ok(r.role === 'watch', '같은 계정의 자녀는 구경');
r = (await as(2, `select public.play_enter('${code}', 'B')`)).r; ok(r.role === 'guest', '새로고침하면 그 자리로');
h = (await as(4, 'select public.play_home()')).r; ok(h.rooms[0].guest === '가짜나' && h.rooms[0].watch === 2, '목록에 상대와 구경 수', h.rooms);
// Realtime 정책
const topic = async (u, t, q) => { await db.exec(`set realtime.topic = '${t}'`); return as(u, q); };
const ins = `insert into realtime.messages(topic, extension) values ('x','broadcast') returning 1`;
ok((await topic(1, 'play:' + code, ins)).r === 1 || !(await topic(1, 'play:' + code, ins)).e, '겨루는 사람은 보냄');
ok(/row-level/.test((await topic(3, 'play:' + code, ins)).e || ''), '구경하는 사람은 게임 상태를 못 보냄');
ok(/row-level/.test((await topic(4, 'play:' + code, ins)).e || ''), '방 밖의 사람은 못 보냄');
ok(/row-level/.test((await topic(1, 'other', ins)).e || ''), '다른 채널에는 영향 없음');
ok((await topic(3, 'play:' + code, 'select count(*)::int from realtime.messages')).r > 0, '구경하는 사람은 들음');
ok((await topic(4, 'play:' + code, 'select count(*)::int from realtime.messages')).r === 0, '방 밖의 사람은 못 들음');
ok((await topic(1, 'play:' + old, 'select count(*)::int from realtime.messages')).r === 0, '닫힌 방은 못 들음');
// 판
ok(/방을 연/.test((await as(2, `select public.play_round('${code}','B',0)`)).e), '시작은 방을 연 사람만');
r = (await as(1, `select public.play_round('${code}','A',0)`)).r; const r2 = (await as(1, `select public.play_round('${code}','A',0)`)).r;
ok(r.round === 1 && r2.round === 1 && r.seed === r2.seed, '두 번 눌려도 한 판');
const done = async (u, k, n, res) => (await as(u, `select public.play_done('${code}','${k}',${n},'${res}')`));
await long();
ok((await done(1, 'A', 1, 'win')).r === 'wait', '상대가 있으면 이겼다는 말만으로는 안 적음');
ok((await done(3, 'C', 1, 'win')).r === 'old', '구경하는 사람의 말은 안 받음');
ok(/들어와 있지/.test((await done(3, 'B', 1, 'lose')).e), '남의 자리로 못 알림');
ok((await done(2, 'B', 1, 'lose')).r === 'saved' && (await done(2, 'B', 1, 'win')).r === 'saved' && await raw('select count(*)::int from public.play_results') === 2, '진 쪽이 알리면 한 번만 적힘');
const round = async (n) => { await as(1, `select public.play_round('${code}','A',${n - 1})`); await long(); };
const top = async (u = 4) => (await as(u, `select public.play_ranks('nehemiah2')`)).r;
for (let n = 2; n <= 5; n++) { await round(n); await done(2, 'B', n, 'lose'); }
let k = await top(1); ok(k.top.length === 1 && k.top[0].wins === 3 && k.top[0].me && k.mine[0].wins === 3, '같은 상대는 하루 세 번까지', k);
await db.exec(`update public.play_results set ended_at = ended_at - interval '1 day' where round <= 3`); ok((await top()).top[0].wins === 5, '날이 바뀌면 다시 셈');
await as(1, `select public.play_round('${code}','A',5)`); await done(1, 'A', 6, 'lose'); ok((await top()).top.length === 1, '30초가 안 된 판은 안 셈');
await round(7); ok((await done(1, 'A', 7, 'draw')).r === 'wait' && (await done(1, 'A', 7, 'draw')).r === 'wait' && (await done(2, 'B', 7, 'draw')).r === 'saved', '비김은 두 사람이 모두');
await round(8); await ago('B', 30); ok((await done(1, 'A', 8, 'win')).r === 'saved', '상대 소식이 끊기면 이긴 쪽의 말을 받음');
// 교적 키가 바뀌어도 순위가 이어짐
await db.exec(`update public.gyojeok set member_key='A2' where member_key='A'; update public.play_results set member_key='A2' where member_key='A'`); ok((await top()).top[0].name === '가짜가' && (await top()).top[0].wins === 6, '교적 키가 바뀌어도 이어짐', await top());
await db.exec(`update public.gyojeok set member_key='A' where member_key='A2'; update public.play_results set member_key='A' where member_key='A2'`);
// 채팅
const say = async (t, u = 3, key = 'C') => { await db.exec(`update public.play_seats set said_at = null`); return (await as(u, `select public.play_say('${code}','${key}','${t}')`)).r; };
for (const t of ['시발', '시 발', '시1발', '씨발아', 'ㅅㅂ', '병신', '개새끼', '미친', 'fuck']) ok(/고운/.test(await say(t)), '거름: ' + t);
for (const t of ['010-1234-5678', '01012345678', 'www.a.com']) ok(/전화번호/.test(await say(t)), '거름: ' + t);
for (const t of ['다시 발표해 주세요', '시발점', '출발!', '느헤미야 이겨라', '병 신도', '여섯 시 발사', '와 대박', '잘한다 2번 선수', '씨 뿌리는 비유', '새로 시작']) ok(await say(t) === '', '통과: ' + t, await say(t));
ok(/40자/.test(await say('가'.repeat(41))), '40자까지'); await say('이겨라'); ok(/천천히/.test((await as(3, `select public.play_say('${code}','C','또')`)).r), '너무 빠르면 막음');
const p = (await db.query(`select * from public.pings where e='say' order by id desc limit 1`)).rows[0]; ok(p.p.name === '가짜다' && p.p.text === '이겨라' && p.priv === true && !p.p.key, '서버가 이름을 붙여 비공개 채널로', p);
ok(/들어와 있지/.test((await as(4, `select public.play_say('${code}','D','안녕')`)).e), '방 밖에서는 못 씀');
// 참가비: 달란트를 쓰는 아이만 한 판에 1, 모자라면 아무도 안 내고 시작도 안 됨
const money = (k) => raw(`select coalesce((select money from public.play_wallets where member_key='${k}'), 0)`), go = (n) => as(1, `select public.play_round('${code}','A',${n})`);
ok(await raw('select count(*)::int from public.play_money_log') === 0, '어른끼리는 내지 않음');
await db.exec(`insert into public.t_gets values ('A'),('B'); update public.play_seats set seen_at = now(); select public.play_money_add('A', 5, 'shop', '')`);
r = (await go(8)).r; ok(r.short?.[0] === 'guest' && await money('A') === 5 && await raw(`select round from public.play_rooms where code='${code}'`) === 8, '상대가 모자라면 시작 안 되고 내 것도 그대로', r);
ok((await raw(`select p from public.pings where e='short' order by id desc limit 1`)).short[0] === 'guest', '모자란 쪽을 방에 알림');
await db.exec(`select public.play_money_add('B', 1, 'shop', '')`); r = (await go(8)).r; await go(8);
ok(r.round === 9 && await money('A') === 4 && await money('B') === 0, '둘 다 1씩, 두 번 눌려도 한 번', [r, await money('A'), await money('B')]);
await db.exec(`update public.play_shop_config set is_open = false`); r = (await go(9)).r; ok(r.round === 10 && await money('A') === 4, '마켓이 닫혀 있으면 내지 않음', r);
await db.exec(`update public.play_shop_config set is_open = true; delete from public.t_gets where k='B'`); r = (await go(10)).r; ok(r.round === 11 && await money('A') === 3 && await money('B') === 0, '아이와 어른이 겨루면 아이만', r);
await db.exec(`select public.play_money_add('A', -3, 'x', '')`); ok((await go(11)).r.short?.[0] === 'host', '연 사람이 모자라도 시작 안 됨');
await db.exec('delete from public.t_gets');
// 나가기 · 자리 잇기
await ago('B', 50); r = (await as(4, `select public.play_enter('${code}','D','guest')`)).r; ok(r.role === 'guest', '상대가 사라진 자리에 다른 사람이 앉음', r);
ok(/들어와 있지/.test((await as(2, `select public.play_beat('${code}','B')`)).e), '밀려난 사람은 자리가 없음');
ok((await as(4, `select public.play_beat('${code}','D', true)`)).r.role === 'guest', '아직 있어요');
await as(4, `select public.play_leave('${code}','D')`); ok(!(await as(1, `select public.play_beat('${code}','A')`)).r.seats.some((s) => s.role === 'guest'), '나가면 빈자리');
await as(1, `select public.play_leave('${code}','A')`); ok((await as(4, 'select public.play_home()')).r.rooms.length === 0, '방을 연 사람이 나가면 닫힘');
ok(/닫힌/.test((await as(4, `select public.play_enter('${code}','D','guest')`)).e), '닫힌 방에는 못 들어감');
const c2 = (await as(1, `select public.play_open('nehemiah2', 0, 'A')`)).r; await ago('A', 70); ok((await as(4, 'select public.play_home()')).r.rooms.length === 0 && /닫힌/.test((await as(4, `select public.play_enter('${c2}','D','guest')`)).e), '연 사람이 사라진 방은 목록에서 빠짐');
await db.exec(`update public.play_games set active = false`); ok(/없는 게임/.test((await as(1, `select public.play_open('nehemiah2', 0, 'A')`)).e), '닫으면 개설 안 됨');
console.log(fail ? `FAIL ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0);
