// 가족의 범위(20261226_2000): 영수증 합산은 고른 대로 · 자녀 헌금은 부모만. 가짜 자료만(PGlite)
import { PGlite } from '@electric-sql/pglite'; import fs from 'fs';
const root = process.argv[2] || '.', rd = (f) => fs.readFileSync(root + '/' + f, 'utf8').replace(/\r\n/g, '\n'), db = new PGlite();
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x)); } };
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = [ // 이름, 생년, 세대주, 관계, 배우자, 주일학교
  ['아빠', '1975-01-01', '아빠', '세대주', '엄마', ''], ['엄마', '1977-01-01', '아빠', '배우자', '아빠', ''], ['큰애', '2000-01-01', '아빠', '장남', '', ''], ['막내', '2014-01-01', '아빠', '장녀', '', '어린이'],
  ['스물', '2006-01-01', '아빠', '차남', '', '고등학생'], ['할머니', '1950-01-01', '아빠', '모', '', ''], ['분가', '1998-01-01', '분가', '세대주', '새댁', ''], ['새댁', '1999-01-01', '분가', '배우자', '분가', ''],
  ['동명', '1960-01-01', '동명', '세대주', '짝', ''], ['짝', '1961-01-01', '동명', '배우자', '동명', ''], ['동명', '1980-05-05', '동명', '세대주', '', ''], ['남의애', '2013-01-01', '동명', '장남', '', '어린이']];
const key = (r) => r[0] + '|' + r[1].replace(/-/g, ''), K = Object.fromEntries(P.map((r) => [r[0], key(r)])); K['동명'] = '동명|19600101';
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table auth.users(id uuid primary key, email text); create table public.admins(uid uuid); create table public.schema_log(file text primary key, applied_at timestamptz);
  create table public.member_links(user_id uuid primary key, member_key text, member_name text, spouse_key text, can_finance boolean default false);
  create table public.gyojeok(id bigint generated always as identity, name text, birth date, member_key text, head text, relation text, spouse text, spouse_key text, ss_role text, ss_sort int, origin_head text);
  create table public.offerings(offer_date date, category text, service text, amount bigint, member_key text);
  create table public.tax_requests(id bigint generated always as identity, user_id uuid, name text, phone text, address text, birth text, rrn_front text, fy int, scope text, spouse_name text, created_at timestamptz default now());
  create function public.my_member_keys() returns setof text language sql security definer stable as $$ select member_key from public.member_links where user_id=auth.uid() union select spouse_key from public.member_links where user_id=auth.uid() and spouse_key is not null $$;
  create function public.is_finance() returns boolean language sql security definer stable as $$ select coalesce((select can_finance from public.member_links where user_id=auth.uid()), false) $$;
  create function public.ss_student_roles() returns text[] language sql immutable as $$ select array['어린이','중학생','고등학생']::text[] $$;
  grant usage on schema public, auth to anon, authenticated;`);
for (const [i, r] of P.entries()) {
  const sk = r[4] ? key(P.find((x) => x[0] === r[4])) : null;
  await db.query('insert into public.gyojeok(name,birth,member_key,head,relation,spouse,spouse_key,ss_role,origin_head) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [r[0], r[1], key(r), r[2], r[3], r[4], sk, r[5], r[0] === '분가' ? '아빠' : null]);
  await db.query('insert into public.member_links values ($1,$2,$3,$4,false)', [id(i), key(r), r[0], sk]); await db.query("insert into public.offerings values ('2026-01-04','십일조','주일',1000,$1)", [key(r)]);
}
await db.query('insert into public.member_links values ($1,null,null,null,true)', [id(99)]);
const guard = rd('supabase/sunday_school_guardian.sql'), order = rd('supabase/20260918_0100_ss_child_order.sql');
const fn = (s, n) => s.match(new RegExp(`create or replace function public\\.${n}\\([\\s\\S]*?\\n\\$\\$;`))[0];
await db.exec(fn(order, 'ss_my_children') + fn(guard, 'ss_child_offerings') + rd('supabase/20261224_1600_tax_family_children.sql'));
const who = (n) => n === '재정' ? id(99) : id(P.findIndex((r) => r[0] === n));
const as = async (n, q) => { await db.exec(`select set_config('test.uid','${n ? who(n) : ''}',false); set role ${n ? 'authenticated' : 'anon'}`); try { return (await db.query(q)).rows; } catch (e) { return { err: e.message }; } finally { await db.exec('reset role'); } };
const off = async (n, c) => { const r = await as(n, `select public.ss_child_offerings('${K[c]}') j`); return r.err ? 'err' : r[0].j.length; };
ok('(고치기 전) 형과 할머니도 막내의 헌금을 봄', await off('큰애', '막내') === 1 && await off('할머니', '막내') === 1);
const F = rd('supabase/20261226_2000_family_scope.sql'); await db.exec(F); await db.exec(F);
const fam = async (n) => { const r = await as(n, 'select name, rel from public.my_tax_family()'); return r.err || r.map((x) => x.name + ':' + x.rel).join(); };
for (const [n, want] of [['아빠', '엄마:배우자,큰애:자녀,스물:자녀,막내:자녀,할머니:부모'], ['엄마', '아빠:배우자,큰애:자녀,스물:자녀,막내:자녀,할머니:부모'], ['큰애', '아빠:부모,엄마:부모'], ['할머니', '아빠:자녀'], ['분가', '새댁:배우자'], ['새댁', '분가:배우자'], ['동명', '짝:배우자'], ['남의애', '']])
  ok('고를 수 있는 가족 ' + n, await fam(n) === want, await fam(n));
ok('비로그인 막힘 · 속 함수 직접 못 부름', (await as('', 'select * from public.my_tax_family()')).err && (await as('아빠', `select * from public.tax_family('${K['아빠']}')`)).err);
const req = (n, keys, scope = 'family') => db.query("insert into public.tax_requests(user_id,name,phone,address,birth,rrn_front,fy,scope,family_keys) values ($1,$2,'0','a','1','1******',2026,$3,$4)", [who(n), n, scope, keys]);
await req('큰애', [K['엄마']]); await req('엄마', [K['아빠']]); await req('아빠', [K['엄마'], K['큰애'], K['분가'], K['남의애']]); await req('분가', [K['아빠']]); await req('할머니', [K['아빠']]); await req('스물', null, 'self');
const L = (await as('재정', 'select public.finance_tax_requests() j'))[0].j, got = (n) => L.find((x) => x.name === n).family.map((f) => f.name).join();
ok('자녀가 고른 어머니만', got('큰애') === '엄마', got('큰애')); ok('아내가 고른 남편', got('엄마') === '아빠'); ok('고른 두 사람만, 분가한 자녀와 남은 빠짐', got('아빠') === '엄마,큰애', got('아빠'));
ok('분가한 자녀가 부모를 넣어도 버림', got('분가') === ''); ok('어머니가 고른 아들', got('할머니') === '아빠'); ok('나만', got('스물') === '');
await db.exec('update public.tax_requests set family_keys = null'); const L2 = (await as('재정', 'select public.finance_tax_requests() j'))[0].j;
ok('고른 기록이 없는 옛 신청은 전처럼 배우자 · 자녀', L2.find((x) => x.name === '아빠').family.map((f) => f.name).join() === '엄마,큰애,스물,막내');
ok('일반 교인은 신청 목록 못 봄', (await as('아빠', 'select public.finance_tax_requests()')).err);
for (const [n, c, want] of [['아빠', '막내', 1], ['엄마', '막내', 1], ['큰애', '막내', 0], ['할머니', '막내', 0], ['분가', '막내', 0], ['아빠', '큰애', 0], ['아빠', '스물', 0], ['막내', '큰애', 0], ['동명', '남의애', 0]])
  ok(`헌금 보기 ${n} → ${c} ${want}`, await off(n, c) === want, await off(n, c));
ok('비로그인은 헌금 함수를 못 부름', await off('', '막내') === 'err');
// 재정 화면의 familyOf 가 DB 와 같은 답을 내는지
const js = rd('js/finance.js'), src = js.slice(js.indexOf('  function familyOf(me) {'), js.indexOf('  function methodK('));
const members = P.map((r) => ({ key: key(r), name: r[0], birth: r[1], head: r[2], rel: r[3], spouse: r[4], spouseKey: r[4] ? key(P.find((x) => x[0] === r[4])) : '' })), M = { members };
const familyOf = new Function('M', 'memByKey', src + ';return familyOf;')(M, (k) => members.find((m) => m.key === k) || null);
for (const m of members) { const a = familyOf(m).map((x) => x.name + ':' + x.rel).join(), b = (await db.query('select name, rel from public.tax_family($1)', [m.key])).rows.map((x) => x.name + ':' + x.rel).join(); ok('화면과 DB 가 같음 ' + m.key, a === b, [a, b]); }
console.log('통과 ' + pass + ' · 실패 ' + fail); await db.close(); process.exit(fail ? 1 : 0);
