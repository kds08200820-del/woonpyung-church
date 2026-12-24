// 재정 화면의 기부금영수증 신청자(20261224_1400) 시험. 가짜 자료만(PGlite).  node tools/sqltest/run-all.mjs finance_tax
import { PGlite } from '@electric-sql/pglite'; import fs from 'fs';
const rd = (f) => fs.readFileSync(process.argv[2] + '/' + f, 'utf8').replace(/\r\n/g, '\n');
const S = rd('supabase/20261224_1400_finance_tax_requests.sql'), S2 = rd('supabase/20261224_1500_receipt_mail.sql'), db = new PGlite();
let pass = 0, fail = 0, last; const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x === undefined ? last : x)); } };
const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$; create table auth.users(id uuid primary key, email text); create table public.donation_receipts(id bigint, fy int); insert into public.donation_receipts values (1, 2025); insert into auth.users values ('${id(1)}','a@example.test'),('${id(2)}',null); grant usage on schema auth, public to anon, authenticated;
  create table public.admins(uid uuid); create table public.member_links(user_id uuid primary key, member_key text, member_name text, can_finance boolean default false);
  create table public.gyojeok(name text, member_key text, spouse text, spouse_key text); create table public.schema_log(file text primary key, applied_at timestamptz);
  create table public.tax_requests(id bigint generated always as identity, user_id uuid, name text, phone text, address text, birth text, rrn_front text, fy int, scope text, spouse_name text, created_at timestamptz default now());
  create function public.is_finance() returns boolean language sql security definer stable as $$ select exists(select 1 from public.admins where uid=auth.uid()) or exists(select 1 from public.member_links where user_id=auth.uid() and can_finance) $$;
  insert into public.member_links values ('${id(1)}','가|19800101','가',false),('${id(2)}',null,null,false),('${id(8)}',null,null,true);
  insert into public.gyojeok values ('가','가|19800101','나','나|19820202'),('나','나|19820202','가','가|19800101'),('다','다|19700303',null,null);`);
const req = (u, n, b, fy, at) => db.query(`insert into public.tax_requests(user_id,name,phone,address,birth,rrn_front,fy,created_at) values ($1,$2,'0','주소',$3,'2******',$4,$5)`, [u, n, b, fy, at]);
await req(id(1), '가', '19800101', null, '2026-12-18T08:42:00Z'); await req(id(1), '나', '1982-02-02', null, '2027-01-05T00:00:00Z'); await req(id(1), '마', '19800101', 2025, '2027-01-06T00:00:00Z');
await req(id(2), '다', '1970-03-03', 2026, '2027-01-07T00:00:00Z'); await req(id(2), '라', '19990909', 2026, '2027-01-08T00:00:00Z');
await db.exec(S); await db.exec(S);
const as = async (u, r = 'authenticated') => { await db.exec(`select set_config('test.uid','${u}',false); set role ${r}`); try { return last = (await db.query('select public.finance_tax_requests() r')).rows[0].r; } catch (e) { last = e.message; return { err: e.message }; } finally { await db.exec('reset role'); } };
ok('일반 성도 · 비로그인 막힘', (await as(id(1))).err && (await as('', 'anon')).err);
const L = await as(id(8)), by = (n) => L.find((x) => x.name === n);
ok('재정 권한자에게 다섯 건, 새 신청부터', L.length === 5 && L[0].name === '라');
ok('옛 신청 연도: 12월은 그해, 1월은 지난해', by('가').fy === 2026 && by('나').fy === 2026 && by('마').fy === 2025);
ok('연결된 교적', by('가').key === '가|19800101' && by('가').linked && by('가').same);
ok('받는 분이 배우자면 배우자의 교적', by('나').key === '나|19820202' && by('나').same);
ok('이름이 다르면 표시', by('마').linked && by('마').same === false);
ok('연결 없는 계정: 이름 · 생년월일이 맞을 때만', by('다').key === '다|19700303' && !by('다').linked && by('라').key === null);
await db.exec(S2); await db.exec(S2);
ok('메일판: 일반 성도 막힘', (await as(id(1))).err);
const M2 = await as(id(8)); ok('메일판: 주소를 붙이고 나머지는 같다', JSON.stringify(M2.map(({ email, ...r }) => r)) === JSON.stringify(L) && M2.find((x) => x.name === '가').email === 'a@example.test' && M2.find((x) => x.name === '다').email === '');
ok('발급대장 새 칸은 비어 있음', (await db.query('select mailed_to, mailed_at, fy from public.donation_receipts')).rows.every((r) => r.mailed_to === null && r.mailed_at === null && r.fy === 2025));
// Apps Script 발송 함수 — 가짜 MailApp 으로 돌린다(실제 메일은 나가지 않는다)
const sent = []; let canFin = true;
const G = new Function('PropertiesService', 'UrlFetchApp', 'MailApp', 'Utilities', 'ContentService', 'Logger', rd('apps-script/finance-api.gs') + ';return doPost;')(
  { getScriptProperties: () => ({ getProperty: () => 'k' }) },
  { fetch: (u, o) => { const r = (c, b) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(b) }); return /auth.v1.user/.test(u) ? (/good/.test(o.headers.Authorization) ? r(200, { id: 'u', email: 'x' }) : r(401, {})) : /admins/.test(u) ? r(200, []) : r(200, [{ can_finance: canFin }]); } },
  { sendEmail: (m) => sent.push(m), getRemainingDailyQuota: () => 99 }, { base64Decode: (s) => [...Buffer.from(s, 'base64')], newBlob: (b, t, n) => ({ b, t, n }) },
  { createTextOutput: (t) => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 1 } }, { log() { } });
const post = (o) => JSON.parse(G({ postData: { contents: JSON.stringify(o) } }).t), pdf = Buffer.from('%PDF-1.7' + ' '.repeat(2000)).toString('base64');
const m = { action: 'sendReceipt', token: 'good', to: 'a@example.test', no: '2026-0001', fy: 2026, name: '가', pdf };
ok('로그인 · 재정 권한 없으면 안 보냄', !post({ ...m, token: 'bad' }).ok && (canFin = false, !post(m).ok) && (canFin = true) && sent.length === 0);
ok('주소 여러 개 · 줄바꿈 · PDF 아닌 것은 안 보냄', ['a@b.co,c@d.co', 'a@b.co\nBcc: c@d.co', ''].every((to) => !post({ ...m, to }).ok) && !post({ ...m, pdf: 'AAAA' }).ok && sent.length === 0);
ok('보내기', post(m).ok && sent.length === 1 && sent[0].to === m.to && sent[0].attachments[0].n === '기부금영수증_2026_가.pdf' && post({ action: 'mailReady', token: 'good' }).left === 99, sent.map((x) => x.subject));
// 가족(배우자 · 자녀)
await db.exec(`alter table public.gyojeok add column id bigint generated always as identity; alter table public.gyojeok add column head text; alter table public.gyojeok add column relation text; alter table public.gyojeok add column birth date;
  create function public.my_member_keys() returns setof text language sql security definer stable as $$ select member_key from public.member_links where user_id=auth.uid() and coalesce(member_key,'')<>'' $$;
  update public.gyojeok set head='가', relation=case name when '가' then '세대주' else '배우자' end where name in ('가','나');
  insert into public.gyojeok(name,member_key,head,relation,birth) values ('딸이','딸이|20100101','가','장녀','2010-01-01'),('아들이','아들이|20080101','가','장남','2008-01-01'),('손주','손주|20250101','가','손자','2025-01-01'),('할머니','할머니|19500101','가','모','1950-01-01'),('남의딸','남의딸|20110101','다','장녀','2011-01-01');`);
const S3 = rd('supabase/20261224_1600_tax_family_children.sql'); await db.exec(S3); await db.exec(S3);
const mine = async (u, q = 'select key, name, rel from public.my_tax_family()') => { await db.exec(`select set_config('test.uid','${u}',false); set role ${u ? 'authenticated' : 'anon'}`); try { return (await db.query(q)).rows; } catch (e) { return { err: e.message }; } finally { await db.exec('reset role'); } };
ok('신청 화면: 배우자, 자녀는 나이 차례. 손주 · 부모 · 남의 자녀는 없음', (await mine(id(1))).map((r) => r.name + r.rel).join() === '나배우자,아들이자녀,딸이자녀', await mine(id(1)));
ok('연결 없는 계정은 빈 목록 · 비로그인 막힘 · 속 함수는 직접 못 부름', (await mine(id(2))).length === 0 && (await mine('')).err && (await mine(id(1), `select * from public.tax_family('다|19700303')`)).err);
await db.exec(`update public.tax_requests set scope='family' where name in ('가','나'); update public.tax_requests set family_keys=array['딸이|20100101','남의딸|20110101'] where name='나'`);
const M3 = await as(id(8)), fam = (n) => M3.find((x) => x.name === n).family.map((f) => f.name).join();
ok('고르지 않은 옛 신청은 가족 모두', fam('가') === '나,아들이,딸이', fam('가'));
ok('고른 자녀만, 남의 식구는 버림, 받는 분이 배우자면 신청한 본인도', fam('나') === '가,딸이', fam('나'));
ok('나머지 칸은 전과 같음', JSON.stringify(M3.map(({ family, scope, ...r }) => r)) === JSON.stringify(M2.map(({ scope, ...r }) => r)) && fam('마') === '');
ok('자녀 계정에는 부모가 안 나옴', (await db.exec(`update public.member_links set member_key='딸이|20100101' where user_id='${id(2)}'`), await mine(id(2))).length === 0);
console.log('통과 ' + pass + ' · 실패 ' + fail); await db.close(); process.exit(fail ? 1 : 0);
