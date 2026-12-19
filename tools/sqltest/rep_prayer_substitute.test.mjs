// 대표기도 기도자 바꾸기(20261220_0550) 시험 — 가짜 자료만(PGlite).
//   node tools/sqltest/run-all.mjs rep_prayer_substitute
//   기도문은 그 주일 것으로 남고, 바뀐 기도자는 교적 매칭키로 맞추며, 명단이 아닌데 대신 맡은 주일은 그 주일 한 주 전부터만 보인다.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';

const ROOT = process.argv[2];
const read = (f) => fs.readFileSync(path.join(ROOT, 'supabase', f), 'utf8');
const sql = read('20261220_0550_rep_prayer_substitute.sql');
const db = new PGlite();
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } }

const ADM = '44444444-4444-4444-8444-444444444444', GA = '11111111-1111-4111-8111-111111111111',
  NA = '22222222-2222-4222-8222-222222222222', JO = '33333333-3333-4333-8333-333333333333',
  JO2 = '55555555-5555-4555-8555-555555555555', JANG = '66666666-6666-4666-8666-666666666666';

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create table public.admins (uid uuid primary key);
  create table public.member_links (user_id uuid primary key, member_key text, member_name text);
  create table public.sermons (id serial primary key, sermon_date date, service text, title text, scripture text, created_at timestamptz default now());
  create table public.schema_log (file text primary key, applied_at timestamptz default now(), note text);
`);
await db.exec(read('church_settings.sql'));
await db.exec(read('20261114_0930_worship_rep_prayers.sql'));
await db.exec(read('20261128_1500_rep_prayer_person_override.sql'));

const today = (await db.query(`select (now() at time zone 'Asia/Seoul')::date::text d`)).rows[0].d;
const sundays = (await db.query(`select (d::date)::text d, (d::date - '${today}'::date) k from generate_series('${today}'::date - 70, '${today}'::date + 400, interval '1 day') d where extract(dow from d) = 0 order by d`)).rows;
const nthOf = (d) => Math.floor((Number(d.slice(8, 10)) - 1) / 7) + 1;
const pick = (lo, hi, skip = []) => sundays.find((r) => r.k >= lo && r.k <= hi && !skip.includes(r.d)).d;
const NEAR = pick(1, 7);                      // 다가오는 주일(한 주 안)
const FAR = pick(14, 62);                     // 두 주 넘게 남은 주일
const W3 = pick(21, 62, [FAR]);
const W4 = pick(28, 62, [FAR, W3]);
const W5 = pick(35, 62, [FAR, W3, W4]);
const PAST = pick(-70, -14);
const months = {};
function put(d, person) { const ym = d.slice(0, 7); (months[ym] = months[ym] || { month: ym, offering: '', guide: '', parking: '', prayer: [] }).prayer.push({ week: nthOf(d) + '주', person }); }
put(NEAR, '테스트_가 권사'); put(FAR, '테스트_가 권사'); put(W3, '테스트_나 권사'); put(W4, '테스트_나 권사'); put(W5, '테스트_가 권사');
const LONE = sundays.filter((r) => r.k > 200 && !months[r.d.slice(0, 7)])[0].d;   // 명단이 없는 달의 먼 주일
months['2026-99'] = { month: '2026-99', prayer: [{ week: '1주', person: '테스트_가 권사' }] };   // 잘못된 달 — 무시돼야 함
const committees = JSON.stringify({ months: Object.values(months) }).replace(/'/g, "''");

await db.exec(`
  insert into auth.users values ('${ADM}'), ('${GA}'), ('${NA}'), ('${JO}'), ('${JO2}'), ('${JANG}');
  insert into public.admins values ('${ADM}');
  insert into public.member_links (user_id, member_key, member_name) values
    ('${GA}', '테스트_가|19600101', '테스트_가'), ('${NA}', '테스트_나|19610101', '테스트_나'),
    ('${JO}', '테스트_조|19580101', '테스트_조'), ('${JO2}', '테스트_조|19900101', '테스트_조'),
    ('${JANG}', '', '테스트_장');
  insert into public.church_settings (key, data) values ('committees', '${committees}'::jsonb);
  insert into public.sermons (sermon_date, service, title, scripture) values ('${NEAR}', '주일 낮 예배', '테스트_설교', '미가 6:6-8');
`);

ok('파괴적 구문 없음', !/\b(drop\s+(table|column|function)|delete\s+from|truncate)\b/i.test(sql.replace(/--.*$/gm, '')));
ok('ADD COLUMN 은 nullable(기본값·not null 없음)', /add column if not exists gen_person text;/.test(sql) && /add column if not exists person_key text;/.test(sql));
ok('되돌리는 방법 주석', /되돌리기/.test(sql));

const as = async (role, uid) => { await db.exec(`set session authorization postgres; select set_config('test.uid', '${uid || ''}', false); set role ${role};`); };
const back = async () => { await db.exec(`reset role; set session authorization postgres;`); };
const mine = async (uid) => { await as('authenticated', uid); try { return (await db.query(`select public.my_rep_prayers() as r`)).rows[0].r; } finally { await back(); } };
const runs = async (role, uid, q) => { await as(role, uid); try { return (await db.query(q)).rows; } finally { await back(); } };
const fails = async (role, uid, q) => { await as(role, uid); try { await db.query(q); return false; } catch (e) { return String(e.message); } finally { await back(); } };
const dates = (r) => r.items.map((x) => x.sdate).sort();

// 옛 줄(칼럼 생기기 전) — 가 권사 NEAR 자동 기도문이 이미 있다
await db.exec(`insert into public.worship_prayers (sdate, person, body, source) values ('${NEAR}', '테스트_가 권사', '테스트_가 NEAR 기도문', 'auto')`);

for (let run = 1; run <= 2; run++) {
  await db.exec(sql);
  const T = `run${run} `;
  const cols = (await db.query(`select column_name, is_nullable, column_default from information_schema.columns where table_schema = 'public' and table_name = 'worship_prayers' and column_name in ('gen_person', 'person_key') order by 1`)).rows;
  ok(T + '새 칼럼 둘, 비워 둘 수 있음', cols.length === 2 && cols.every((c) => c.is_nullable === 'YES' && c.column_default === null), cols);
  ok(T + '옛 줄 기도문 그대로', (await db.query(`select count(*)::int n from public.worship_prayers where sdate = '${NEAR}' and body = '테스트_가 NEAR 기도문'`)).rows[0].n === 1);

  if (run === 1) {
    // ── 바꾸기 전: 가 권사 = 명단 차례(NEAR 저장분 + FAR·W5 차례) ──
    const g = await mine(GA);
    ok(T + '가: NEAR 기도문 + FAR·W5 차례(잘못된 달 무시)', JSON.stringify(dates(g)) === JSON.stringify([NEAR, FAR, W5].sort()) && g.items.find((x) => x.sdate === NEAR).body === '테스트_가 NEAR 기도문', g.items);
    ok(T + 'NEAR 에 그 주일 설교', g.items.find((x) => x.sdate === NEAR).title === '테스트_설교');
    const j = await mine(JO);
    ok(T + '조: 아직 아무것도 없음', j.ok && j.items.length === 0, j);

    // ── 관리자가 NEAR 기도자를 조 권사(교적에서 고름)로 바꿈 — 기도문은 그대로, 만든 이름은 가 권사 ──
    await runs('authenticated', ADM, `update public.worship_prayers set person = '테스트_조 권사', person_key = '테스트_조|19580101', gen_person = '테스트_가 권사', updated_at = now() where sdate = '${NEAR}' and service = '주일 낮 예배'`);
  }

  const j2 = await mine(JO);
  const near = j2.items.find((x) => x.sdate === NEAR);
  ok(T + '조(바뀐 기도자): 다가오는 주일 기도문이 보임', near && near.body === '테스트_가 NEAR 기도문' && near.person === '테스트_조 권사' && near.title === '테스트_설교', j2.items);
  ok(T + '조2(같은 이름, 다른 교적): 안 보임', (await mine(JO2)).items.length === 0);
  const g2 = await mine(GA);
  ok(T + '가(명단의 예전 기도자): NEAR 빠짐, 남은 차례만', !g2.items.some((x) => x.sdate === NEAR) && JSON.stringify(dates(g2)) === JSON.stringify(run === 1 ? [FAR, W5].sort() : []), g2.items);

  if (run === 1) {
    await runs('authenticated', ADM, `insert into public.worship_prayers (sdate, person, body, source, person_key, gen_person) values
        ('${FAR}', '테스트_조 권사', '테스트_조 FAR 기도문', 'edit', '테스트_조|19580101', '테스트_가 권사'),
        ('${PAST}', '테스트_조 권사', '테스트_조 지난 기도문', 'auto', '테스트_조|19580101', '테스트_조 권사'),
        ('${W3}', '테스트_나 권사', '테스트_나 W3 기도문', 'auto', null, null),
        ('${W4}', '테스트_나 권사', '테스트_나 W4 기도문', 'edit', '테스트_나|옛키', null),
        ('${W5}', '테스트_장 장로', '', 'auto', null, null),
        ('${LONE}', '테스트_조 권사', '테스트_조 먼 기도문', 'import', '테스트_조|19580101', null)
      on conflict (sdate, service) do update set person = excluded.person, body = excluded.body, source = excluded.source,
        person_key = excluded.person_key, gen_person = excluded.gen_person`);
  }

  const j3 = await mine(JO);
  ok(T + '조: 두 주 넘게 남은 대신 기도(FAR)는 아직 안 보임', !j3.items.some((x) => x.sdate === FAR), j3.items);
  ok(T + '조: 지난 기도문·명단 없는 달의 기도문은 보임', j3.items.some((x) => x.sdate === PAST && x.body) && j3.items.some((x) => x.sdate === LONE), j3.items);
  ok(T + '조: NEAR·PAST·LONE 셋', JSON.stringify(dates(j3)) === JSON.stringify([NEAR, PAST, LONE].sort()), dates(j3));
  ok(T + '조2: 여전히 없음', (await mine(JO2)).items.length === 0);
  const g3 = await mine(GA);
  ok(T + '가: FAR·W5 는 다른 분이 맡아 빠짐(기도문 없는 장로 줄도)', g3.items.length === 0, g3.items);
  const n3 = await mine(NA);
  ok(T + '나: 키 없는 줄(W3)·주인 없는 옛 키 줄(W4)은 이름으로 맞춤', JSON.stringify(dates(n3)) === JSON.stringify([W3, W4].sort()) && n3.items.every((x) => x.body), n3.items);
  const jg = await mine(JANG);
  ok(T + '장로(교적 키 없음): 빈 기도문 줄은 안 보임', jg.ok && jg.items.length === 0, jg);

  // ── 권한 ──
  ok(T + '성도는 새 칼럼도 못 씀', !!(await fails('authenticated', GA, `update public.worship_prayers set person_key = 'x'`)) || (await runs('authenticated', GA, `select count(*)::int n from public.worship_prayers`))[0].n === 0);
  ok(T + '비로그인은 함수 못 부름', !!(await fails('anon', '', 'select public.my_rep_prayers()')));
}

ok('실행 기록(schema_log) 한 줄', (await db.query(`select count(*)::int n from public.schema_log where file = '20261220_0550_rep_prayer_substitute.sql'`)).rows[0].n === 1);

console.log(`pass ${pass} fail ${fail}`);
process.exit(fail ? 1 : 0);
