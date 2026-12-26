// 식탁교제 한 달 전 공지 · 여러 날 정하기 · 지난 기록(20261226_2300) 시험. 가짜 자료만(PGlite).
//   node tools/sqltest/run-all.mjs fellowship_month
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const read = (f) => fs.readFileSync(path.join(process.argv[2], 'supabase', f), 'utf8');
const S = read('20261226_2300_fellowship_month_notice.sql');
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } };
const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`, ADM = id(9), MGR = id(1), MEM = id(2), NEW = id(3), OTH = id(4);
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create table public.admins (uid uuid primary key);
  create table public.gyojeok (id serial primary key, name text, member_key text, ss_role text);
  create table public.member_links (user_id uuid primary key, member_key text, member_name text, member_status text, updated_at timestamptz,
    can_finance boolean, can_broadcast boolean, can_accompany boolean, can_pastor boolean, can_session boolean, can_petition boolean, can_teach boolean, can_treasurer boolean);
  create table public.profiles (id uuid primary key, name text, email text);
  create table public.schema_log (file text primary key, applied_at timestamptz default now(), note text);
  create function public.rep_person_name(t text) returns text language sql immutable as $$ select regexp_replace(btrim(t), '\\s.*$', '') $$;`);
for (const f of ['20261224_0830_fellowship_meals.sql', '20261224_0930_fellowship_paper_signup.sql', '20261224_1000_fellowship_manager_role.sql']) await db.exec(read(f));
await db.exec(S); await db.exec(S);
await db.exec(`insert into public.admins values ('${ADM}');
  insert into public.member_links(user_id, member_name, member_status, can_fellowship) values
   ('${MGR}','시험담당','정회원',true), ('${MEM}','시험성도','정회원',false), ('${OTH}','시험다른','정회원',false), ('${NEW}','시험준회','준회원',false);`);
ok('파괴적 구문 없음', !/\b(drop\s+\w+|delete\s+from|truncate)\b/i.test(S.replace(/--.*$/gm, ''))); ok('되돌리기 주석', /되돌리기/.test(S));

const q1 = async (q) => (await db.query(q)).rows[0];
const as = async (uid, q, p, role = 'authenticated') => {
  await db.exec(`select set_config('test.uid','${uid || ''}',false); set role ${role};`);
  try { return (await db.query(q, p)).rows[0].r; } catch (e) { return { err: e.message }; } finally { await db.exec('reset role'); }
};
const board = (u) => as(u, 'select public.fellowship_board() r'), notice = (u) => as(u, 'select public.fellowship_notice() r', [], u ? 'authenticated' : 'anon');
const hist = (u, y) => as(u, 'select public.fellowship_history($1::int) r', [y ?? null]);
const fa = (u, a, i) => as(u, 'select public.fellowship_apply($1,$2::jsonb) r', [a, JSON.stringify(i)]);
const T = (await q1(`select (now() at time zone 'Asia/Seoul')::date::text d`)).d;
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const sun = (n) => { let d = add(T, n); while (new Date(d + 'T00:00:00Z').getUTCDay() !== 0) d = add(d, 1); return d; };
const NEAR = sun(7), FAR = sun(60), FAR2 = sun(100);

// 여러 날을 한 번에
ok('성도는 여러 날 못 넣음', (await fa(MEM, 'days_add', { days: [NEAR] })).err);
ok('주일이 아닌 날이 섞이면 모두 안 들어감', (await fa(MGR, 'days_add', { days: [NEAR, add(FAR, 1)] })).err && (await board(MGR)).days.length === 0);
ok('지난 날 막힘', (await fa(MGR, 'days_add', { days: [sun(-20)] })).err); ok('빈 목록 막힘', (await fa(MGR, 'days_add', { days: [] })).err);
ok('너무 먼 날 막힘', (await fa(MGR, 'days_add', { days: [sun(900)] })).err); ok('60개까지', (await fa(MGR, 'days_add', { days: Array(61).fill(NEAR) })).err);
ok('담당이 여러 달을 한 번에', await fa(MGR, 'days_add', { days: [NEAR, FAR, FAR2, FAR2], note: '60인분' }) === 'added');
let b = await board(MGR);
ok('담당은 정한 날 모두 봄', b.days.map((d) => d.day).join() === [NEAR, FAR, FAR2].join() && b.days[0].open === true && b.days[1].open === false && b.days[0].note === '60인분', b.days);
await fa(MGR, 'days_add', { days: [FAR] });
ok('안내를 비우고 다시 넣어도 적어 둔 안내는 남음', (await board(MGR)).days[1].note === '60인분');

// 한 달 전부터
b = await board(MEM);
ok('성도는 한 달 안의 날만', b.days.map((d) => d.day).join() === NEAR && b.admin === false, b.days);
let n = await notice('');
ok('비회원 공지는 날짜만', n.length === 1 && Object.keys(n[0]).sort().join() === 'day,from' && n[0].day === NEAR, n);
ok('성도 공지도 같음', JSON.stringify(await notice(MEM)) === JSON.stringify(n));
ok('한 달이 안 된 날은 성도가 신청 못 함', /한 달 전부터/.test((await fa(MEM, 'signup', { day: FAR, dishes: [{ dish: '잡채' }] })).err || ''));
ok('담당은 종이 신청을 미리 넣을 수 있음', await fa(MGR, 'signup', { day: FAR, person: '시험성도', dishes: [{ dish: '떡' }] }) === 'saved');
b = await board(MEM); ok('이미 신청된 날은 그 전에도 본인에게 보임', b.days.length === 2 && b.days[1].open === false); ok('남에게는 안 보임', (await board(OTH)).days.length === 1);
ok('성도 신청', await fa(MEM, 'signup', { day: NEAR, dishes: [{ dish: '잡채' }, { dish: '시험 반찬' }], memo: '20인분' }) === 'saved');
ok('담당 화면에 모임', (await board(MGR)).days[0].signups.map((s) => s.name + s.dish).sort().join() === '시험성도시험 반찬,시험성도잡채');
const edge = async (d) => { await db.exec(`insert into public.fellowship_days(day) values ('${d}') on conflict do nothing`); const r = (await notice('')).some((x) => x.day === d); await db.exec(`update public.fellowship_days set closed_at = now() where day = '${d}'`); return r; };
const M1 = (await q1(`select (max(g)::date)::text d from generate_series('${T}'::date + 20, '${T}'::date + 40, interval '1 day') g where (g::date - interval '1 month')::date <= '${T}'`)).d;
ok('딱 한 달 전 날부터 뜸', await edge(M1) === true); ok('하루 모자라면 안 뜸', await edge(add(M1, 1)) === false); ok('당일까지 뜸', await edge(T) === true); ok('지나면 내려감', await edge(add(T, -1)) === false);

// 권한
ok('비회원은 취합 못 봄', (await as('', 'select public.fellowship_board() r', [], 'anon')).err && (await as('', 'select public.fellowship_history(null) r', [], 'anon')).err && (await as('', `select public.fellowship_apply('days_add','{}') r`, [], 'anon')).err);
ok('비회원은 표도 못 읽음', (await as('', 'select count(*) r from public.fellowship_signups', [], 'anon')).err && (await as('', 'select count(*) r from public.fellowship_days', [], 'anon')).err);
ok('준회원은 이름 · 메뉴를 못 봄', JSON.stringify(await board(NEW)) === '{"admin": false, "linked": false}'.replace(/ /g, '') || (await board(NEW)).days === undefined);
ok('성도는 지난 기록 못 봄', (await hist(MEM)).err);

// 지난 기록
const Y = +T.slice(0, 4), L1 = `${Y - 1}-03-10`, L2 = `${Y - 1}-07-14`, L0 = `${Y - 2}-05-05`;
await db.exec(`insert into public.fellowship_days(day,note,closed_at) values ('${L1}','봄',null),('${L2}','',now()),('${L0}','',null),('${Y - 1}-09-01','',now());
  insert into public.fellowship_signups(day,user_id,person,category,dish,cancelled_at) values ('${L1}','${MEM}','시험성도','밥·면','잡채',null),('${L1}','${OTH}','시험다른','밥·면','떡국',now()),('${L2}','${OTH}','시험다른','국·찌개','미역국',null);`);
let h = await hist(MGR, Y - 1);
ok('작년 기록', h.year === Y - 1 && h.days.map((d) => d.day).join() === [L2, L1].join() && h.days[1].signups.length === 1 && h.days[1].signups[0].name === '시험성도', h);
ok('내린 날은 신청이 있을 때만', h.days[0].closed === true); ok('해 목록은 새 해부터', h.years[h.years.length - 1] === Y - 2 && h.years.includes(Y - 1), h.years);
ok('없는 해를 고르면 가장 가까운 해', (await hist(ADM, 1999)).year === h.years[0]);
ok('앞으로의 날은 기록에 없음', !(await hist(ADM, Y)).days.some((d) => d.day >= T));

// 바꾸면 공지도 바뀜
await fa(MGR, 'day_close', { day: NEAR }); ok('날을 내리면 공지도 내려감', (await notice('')).length === 0);
await fa(MGR, 'days_add', { days: [NEAR] }); ok('다시 넣으면 공지와 신청이 돌아옴', (await notice('')).length === 1 && (await board(MEM)).days[0].signups.length === 2);
ok('권한을 빼면 막힘', (await db.exec(`update public.member_links set can_fellowship=false where user_id='${MGR}'`), (await hist(MGR)).err && (await fa(MGR, 'days_add', { days: [FAR] })).err));
ok('실행 기록', (await q1(`select count(*)::int c from public.schema_log where file='20261226_2300_fellowship_month_notice.sql'`)).c === 1);
console.log(`통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
