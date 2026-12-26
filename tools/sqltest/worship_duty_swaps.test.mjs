// 나의 봉사 — 봉사 교체(20261224_0800) · 식탁교제 신청(20261224_0830) 시험. 가짜 자료만(PGlite).
//   node tools/sqltest/run-all.mjs worship_duty
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const ROOT = process.argv[2];
const read = (f) => fs.readFileSync(path.join(ROOT, 'supabase', f), 'utf8');
const S1 = read('20261224_0800_worship_duty_swaps.sql'), S2 = read('20261224_0830_fellowship_meals.sql'), S3 = read('20261224_0930_fellowship_paper_signup.sql'), S4 = read('20261224_1000_fellowship_manager_role.sql'), S5 = read('20261226_2300_fellowship_month_notice.sql');
const db = new PGlite();
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } }
const N = ['가', '나', '다', '라', '마', '바', '사', '아'], id = {};
N.forEach((n, i) => { id[n] = `${String(i + 1).repeat(8)}-1111-4111-8111-111111111111`; });
const ADM = '99999999-1111-4111-8111-111111111111';
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create table public.admins (uid uuid primary key);
  create table public.gyojeok (id serial primary key, name text, member_key text);
  create table public.member_links (user_id uuid primary key, member_key text, member_name text, member_status text, updated_at timestamptz, can_finance boolean default false, can_broadcast boolean default false, can_accompany boolean default false, can_pastor boolean default false, can_session boolean default false, can_petition boolean default false, can_teach boolean default false, can_treasurer boolean default false);
  alter table public.gyojeok add column ss_role text;
  create table public.profiles (id uuid primary key, name text, email text);
  create table public.sermons (id serial primary key, sermon_date date, service text, title text, scripture text, created_at timestamptz default now());
  create table public.schema_log (file text primary key, applied_at timestamptz default now(), note text);
`);
for (const f of ['church_settings.sql', '20261114_0930_worship_rep_prayers.sql', '20261128_1500_rep_prayer_person_override.sql', '20261220_0550_rep_prayer_substitute.sql']) await db.exec(read(f));
await db.exec(`insert into public.admins values ('${ADM}');` + N.map((n) => `insert into auth.users values ('${id[n]}'); insert into public.gyojeok(name,member_key) values ('시험${n}','시험${n}|1960'); insert into public.member_links values ('${id[n]}','시험${n}|1960','시험${n}','정회원');`).join(''));
await db.exec(S1); await db.exec(S1); await db.exec(S2); await db.exec(S2); await db.exec(S3); await db.exec(S3); await db.exec(S4); await db.exec(S4); await db.exec(S5);
for (const s of [S1, S2, S3.replace('alter column user_id drop not null', ''), S4]) { ok('파괴적 구문 없음', !/\b(drop\s+\w+|delete\s+from|truncate)\b/i.test(s.replace(/--.*$/gm, ''))); ok('되돌리기 주석', /되돌리기/.test(s)); }

const q1 = async (q) => (await db.query(q)).rows[0];
const today = (await q1(`select (now() at time zone 'Asia/Seoul')::date::text d`)).d;
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const as = async (uid, q, p, role = 'authenticated') => {
  await db.exec(`select set_config('test.uid','${uid || ''}',false); set role ${role};`);
  try { return (await db.query(q, p)).rows[0].r; } catch (e) { return { err: e.message }; } finally { await db.exec('reset role'); }
};
const duties = (n) => as(id[n], 'select public.my_worship_duties() r');
const choices = (n, k, d) => as(id[n], 'select public.worship_choices($1,$2::date) r', [k, d]);
const ex = (n, a, i) => as(id[n], 'select public.worship_exchange($1,$2::jsonb) r', [a, JSON.stringify(i)]);
const doc = async () => (await q1(`select data from public.church_settings where key='committees'`)).data;

// 마감일
const cut = async (k, d) => (await q1(`select worship_private.cutoff('${k}','${d}')::text c`)).c;
ok('2월 헌금 마감 = 1월 셋째 주일', await cut('offering', '2027-02-01') === '2027-01-17');
ok('달 첫날이 주일일 때도 셋째 주일', await cut('guide', '2026-12-01') === '2026-11-15');
ok('기도 마감 = 14일 전', await cut('prayer', '2027-02-14') === '2027-01-31');

// 명단: 이번 달부터 6달
const ym = (k) => { const d = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 + k, 1)); return d.toISOString().slice(0, 7); };
const suns = (m) => { const o = []; for (let i = 1; i <= 31; i++) { const d = new Date(m + '-' + String(i).padStart(2, '0') + 'T00:00:00Z'); if (!isNaN(d) && d.toISOString().slice(0, 7) === m && d.getUTCDay() === 0) o.push(d.toISOString().slice(0, 10)); } return o; };
const M = [0, 1, 2, 3, 4, 5].map(ym);
const base = { months: M.map((m, i) => ({ month: m, offering: ['', '', '시험가 시험나', '시험다 시험라', '', '시험가'][i], guide: '', parking: '', prayer: [] })) };
const setDoc = (d) => db.query(`insert into public.church_settings(key,data) values('committees',$1) on conflict (key) do update set data=excluded.data`, [JSON.stringify(d)]);
await setDoc(base);
const A = M[2] + '-01', B = M[3] + '-01';
ok('비로그인 막힘', (await as('', 'select public.my_worship_duties() r', [], 'anon')).err);
ok('표 직접 읽기 막힘', (await as(id['가'], 'select count(*) r from worship_private.swaps')).err);
let d = await duties('가');
ok('연간 일정', d.linked && d.annual.length === 2 && d.annual[0].kind === 'offering', d);
let c = await choices('가', 'offering', A);
ok('교체 상대 = 다음 달 두 분', c.length === 2 && c[0].name === '시험다' && c[1].name === '시험라', c);
ok('뒤 달과도 교체 가능', (await choices('다', 'offering', B)).map((x) => x.name).join() === '시험가');
const lap = structuredClone(base); lap.months[5].guide = '시험다'; await setDoc(lap);
ok('겹치는 달은 빠짐', (await choices('다', 'offering', B)).length === 0);
await setDoc(base);
const inp = { kind: 'offering', date: A, targetDate: c[0].date, slot: c[0].slot, name: c[0].name, reason: '출타' };
ok('사유 없으면 막힘', (await ex('가', 'send', { ...inp, reason: ' ' })).err);
ok('요청 보냄', await ex('가', 'send', inp) === 'sent');
ok('두 번 못 보냄', (await ex('가', 'send', inp)).err);
ok('수락 전에는 명단 그대로', JSON.stringify(await doc()) === JSON.stringify((await q1(`select $j$${JSON.stringify(base)}$j$::jsonb j`)).j));
let r = (await duties('다')).requests[0];
ok('받은 분께 보임', r && !r.sent && r.reason === '출타' && r.state === 'pending', r);
ok('남에게는 안 보임', (await duties('라')).requests.length === 0);
ok('남은 수락 못함', (await ex('라', 'accept', { id: r.id })).err);
ok('보낸 분은 수락 못함', (await ex('가', 'accept', { id: r.id })).err);
ok('수락', await ex('다', 'accept', { id: r.id }) === 'accept');
let dd = await doc();
ok('한 달 전체가 맞바뀜', dd.months[2].offering === '시험다 시험나' && dd.months[3].offering === '시험가 시험라', dd.months);
ok('다시 수락 못함', (await ex('다', 'accept', { id: r.id })).err);

// 대표기도 — 자동 기도문이 미리 저장된 주일
const sun = (k) => { let x = add(today, k); while (new Date(x).getUTCDay() !== 0) x = add(x, 1); return x; };
const wk = (x) => Math.floor((+x.slice(8) - 1) / 7) + 1 + '주';
const P1 = sun(21), P2 = sun(35), P3 = sun(49), NEAR = sun(1);
const mk = (list, extra = {}) => { const o = {}; for (const [x, n] of list) { const m = x.slice(0, 7); (o[m] = o[m] || { month: m, offering: '', guide: '', parking: '', prayer: [], ...(extra[m] || {}) }).prayer.push({ week: wk(x), person: n + ' 권사' }); } return { months: Object.values(o) }; };
await setDoc(mk([[P1, '시험마'], [P2, '시험바'], [P3, '시험사'], [NEAR, '시험아']]));
await db.exec(`insert into public.worship_prayers(sdate,service,person,body,source,gen_person) values ('${P1}','주일 낮 예배','시험마 권사','기도문1','auto','시험마 권사'),('${P2}','주일 낮 예배','시험바 권사','기도문2','edit',null),('${P3}','주일 낮 예배','시험아 권사','','auto',null)`);
c = await choices('마', 'prayer', P1);
ok('자동 기도문이 있어도 교체 가능 · 따로 바꾼 주일은 빠짐', c.length === 1 && c[0].name === '시험바', c);
ok('14일 안쪽은 마감', (await choices('아', 'prayer', NEAR)).length === 0);
ok('대신 맡은 분 일정에 보임', (await duties('아')).annual.some((x) => x.date === P3) && !(await duties('사')).annual.length);
ok('일주일 안 봉사 알림', (await duties('아')).items.some((x) => x.date === NEAR && x.kind === 'prayer'));
await ex('마', 'send', { kind: 'prayer', date: P1, targetDate: P2, slot: c[0].slot, name: '시험바', reason: '여행' });
r = (await duties('바')).requests[0];
ok('기도 교체 수락', await ex('바', 'accept', { id: r.id }) === 'accept');
const wp = (await db.query(`select sdate::text d,person,body,gen_person g from public.worship_prayers where sdate in ('${P1}','${P2}') order by 1`)).rows;
ok('기도문은 그 주일에, 기도자만 바뀜', wp[0].person === '시험바 권사' && wp[0].body === '기도문1' && wp[0].g === '시험마 권사' && wp[1].person === '시험마 권사' && wp[1].g === '시험바 권사', wp);
ok('나의 대표기도에도 반영', (await as(id['바'], 'select public.my_rep_prayers() r')).items.some((x) => x.sdate === P1));

// 주차 — 그 주일만
const K1 = sun(3), K2 = add(K1, 7);
const pk = {}; for (const x of [K1, K2]) pk[x.slice(0, 7)] = 1;
await setDoc({ months: [...new Set([K1, K2].map((x) => x.slice(0, 7)))].map((m) => ({ month: m, offering: '', guide: '', prayer: [], parking: '시험가', parkingDates: { [K1]: K1.startsWith(m) ? '시험가 시험나' : '', [K2]: '시험다 시험라' } })) });
c = await choices('가', 'parking', K1);
ok('주차 상대', c.some((x) => x.name === '시험다' && x.date === K2), c);
const t1 = c.find((x) => x.name === '시험다' && x.date === K2);
if (t1) {
  await ex('가', 'send', { kind: 'parking', date: K1, targetDate: K2, slot: t1.slot, name: '시험다', reason: '근무' });
  ok('거절', await ex('다', 'decline', { id: (await duties('다')).requests.find((x) => x.state === 'pending').id }) === 'decline');
  await ex('가', 'send', { kind: 'parking', date: K1, targetDate: K2, slot: t1.slot, name: '시험다', reason: '근무' });
  ok('주차 수락', await ex('다', 'accept', { id: (await duties('다')).requests.find((x) => x.state === 'pending').id }) === 'accept');
  dd = await doc(); const g = (x) => dd.months.find((m) => m.month === x.slice(0, 7)).parkingDates[x];
  ok('주차는 그 주일만', g(K1) === '시험다 시험나' && g(K2) === '시험가 시험라', dd);
}

// 식탁교제
const board = (u) => as(u, 'select public.fellowship_board() r');
const fa = (u, a, i) => as(u, 'select public.fellowship_apply($1,$2::jsonb) r', [a, JSON.stringify(i)]);
const D = sun(7);
ok('비로그인 막힘(식탁)', (await as('', 'select public.fellowship_board() r', [], 'anon')).err);
ok('표 직접 읽기 막힘(식탁)', (await as(id['가'], 'select count(*) r from public.fellowship_signups')).err);
ok('성도는 날짜 못 넣음', (await fa(id['가'], 'day_add', { day: D })).err);
ok('주일이 아니면 막힘', (await fa(ADM, 'day_add', { day: add(D, 1) })).err);
ok('관리자 날짜 넣기', await fa(ADM, 'day_add', { day: D, note: '성탄' }) === 'added');
ok('없는 날 신청 막힘', (await fa(id['가'], 'signup', { day: add(D, 7), dishes: [{ dish: '잡채' }] })).err);
ok('빈 신청 막힘', (await fa(id['가'], 'signup', { day: D, dishes: [] })).err);
ok('신청', await fa(id['가'], 'signup', { day: D, dishes: [{ dish: '잡채' }, { dish: ' 시험  반찬 ', category: '나물·무침' }], memo: '20인분' }) === 'saved');
ok('같은 것 다시 = 메모만', await fa(id['가'], 'signup', { day: D, dishes: [{ dish: '잡채' }], memo: '30인분' }) === 'saved');
let b = await board(id['나']);
ok('다른 성도도 지금까지 신청을 봄', b.days.length === 1 && b.days[0].signups.length === 2 && b.days[0].signups.every((x) => !x.mine && x.name === '시험가'), b.days);
ok('새 반찬이 목록에 남음', b.dishes.some((x) => x.name === '시험 반찬' && x.category === '나물·무침'));
b = await board(id['가']);
ok('내가 했던 반찬', b.mine.length === 2 && b.mine.some((x) => x.dish === '잡채' && x.times === 1), b.mine);
const sg = b.days[0].signups.find((x) => x.dish === '잡채');
ok('메모 바뀜', sg.memo === '30인분');
ok('남의 신청 취소 못함', (await fa(id['나'], 'cancel', { id: sg.id })).err);
ok('취소', await fa(id['가'], 'cancel', { id: sg.id }) === 'cancelled' && (await board(id['가'])).days[0].signups.length === 1);
ok('취소 뒤 다시 신청', await fa(id['가'], 'signup', { day: D, dishes: [{ dish: '잡채' }] }) === 'saved');
ok('관리자는 교적 연결 없이도 관리', (await board(ADM)).admin === true && (await fa(ADM, 'signup', { day: D, dishes: [{ dish: '떡' }] })).err);
// 식탁교제 담당 권한
const role = (u, to, on, r = 'fellowship') => as(u, 'select public.set_worship_role($1::uuid,$2,$3) r', [to, r, on]);
await db.exec(`insert into public.profiles values ('${id['바']}', '시험바', 'x')`);
ok('권한 전: 날짜 못 넣음', (await fa(id['바'], 'day_add', { day: add(D, 7) })).err && (await board(id['바'])).admin === false);
ok('담당 지명은 관리자만', (await role(id['바'], id['바'], true)).ok === false && (await board(id['바'])).admin === false);
ok('관리자가 담당 지명', (await role(ADM, id['바'], true)).ok === true);
ok('모르는 권한 막힘', (await role(ADM, id['바'], true, 'x')).ok === false);
ok('권한 목록에 보임', (await as(ADM, 'select public.list_access() r')).find((x) => x.uid === id['바']).canFellowship === true);
ok('담당: 날짜 넣기 · 닫기', (await board(id['바'])).admin === true && await fa(id['바'], 'day_add', { day: add(D, 7) }) === 'added' && await fa(id['바'], 'day_close', { day: add(D, 7) }) === 'closed');
ok('담당: 종이 신청 · 취소', await fa(id['바'], 'signup', { day: D, person: '종이분', dishes: [{ dish: '전' }] }) === 'saved' && await fa(id['바'], 'cancel', { id: (await board(ADM)).days[0].signups.find((x) => x.name === '종이분').id }) === 'cancelled');
ok('담당은 다른 사람을 지명 못 함', (await role(id['바'], id['사'], true)).ok === false);
ok('권한 빼면 다시 막힘', (await role(ADM, id['바'], false)).ok === true && (await fa(id['바'], 'day_add', { day: add(D, 7) })).err);
ok('비로그인은 실행 못 함', !!(await as('', 'select public.set_worship_role($1::uuid,$2,true) r', [id['바'], 'fellowship'], 'anon')).err);
// 종이 신청 대신 넣기
const paper = (u, person, dishes, memo) => fa(u, 'signup', { day: D, person, dishes: dishes.map((dish) => ({ dish })), memo });
ok('성도는 대신 못 넣음', (await paper(id['가'], '시험나', ['떡'])).err);
ok('빈 이름 막힘', (await paper(ADM, ' ', ['떡'])).err);
ok('계정 있는 분', await paper(ADM, '시험나 권사', ['떡', '설거지'], '한 상자') === 'saved');
b = await board(id['나']);
ok('그분의 신청 · 했던 반찬으로 남음', b.days[0].signups.filter((x) => x.mine && x.paper && x.name === '시험나').length === 2 && b.mine.some((x) => x.dish === '떡'), b);
ok('본인이 취소도 가능', await fa(id['나'], 'cancel', { id: b.days[0].signups.find((x) => x.dish === '떡').id }) === 'cancelled');
ok('계정 없는 분', await paper(ADM, '없는분', ['식혜']) === 'saved' && await paper(ADM, '없는분', ['식혜'], '두 병') === 'saved');
b = await board(ADM);
const nb = b.days[0].signups.filter((x) => x.name === '없는분');
ok('같은 분 같은 반찬은 한 번만 · 메모 갱신', nb.length === 1 && nb[0].memo === '두 병' && nb[0].paper && nb[0].mine === false, nb);
ok('앱 신청은 종이 표시 없음', b.days[0].signups.some((x) => x.name === '시험가' && !x.paper));
await db.exec(`insert into public.gyojeok(name,member_key) values ('시험라','시험라|1999')`);
await paper(ADM, '시험라', ['빵']);
ok('같은 이름이 둘이면 이름만', (await q1(`select user_id u from public.fellowship_signups where dish='빵'`)).u === null);
ok('관리자가 취소', await fa(ADM, 'cancel', { id: nb[0].id }) === 'cancelled');
ok('하루 10가지까지', (await paper(ADM, '없는분', Array.from({ length: 10 }, (_, i) => '가지' + i))) === 'saved' && (await paper(ADM, '없는분', ['하나더'])).err);
await fa(ADM, 'day_close', { day: D });
ok('날짜 내리면 안 보임', (await board(id['가'])).days.length === 0 && (await fa(id['가'], 'signup', { day: D, dishes: [{ dish: '떡' }] })).err);
ok('실행 기록', (await q1('select count(*)::int c from public.schema_log')).c >= 2);
console.log(`통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
