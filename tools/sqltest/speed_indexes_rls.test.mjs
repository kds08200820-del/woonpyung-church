// 속도 SQL — 권한이 그대로인지(앞뒤 비교) · 색인 · 두 번 실행. 가짜 자료만(PGlite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const repo = process.argv[2] || '.';
const db = new PGlite();
let fail = 0;
const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
await db.exec(`
create role anon nologin; create role authenticated nologin; create schema auth; grant usage on schema auth to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.who(uid uuid, teacher boolean, fin boolean, mk text, kid text);
create function public.is_ss_teacher() returns boolean language sql stable security definer as $$ select exists(select 1 from public.who w where w.uid = auth.uid() and w.teacher) $$;
create function public.is_finance() returns boolean language sql stable security definer as $$ select exists(select 1 from public.who w where w.uid = auth.uid() and w.fin) $$;
create function public.my_member_keys() returns setof text language sql stable security definer as $$ select mk from public.who where uid = auth.uid() and mk is not null $$;
create function public.ss_my_children() returns table(member_key text, name text, birth date) language sql stable security definer as $$ select kid, ''::text, null::date from public.who where uid = auth.uid() and kid is not null $$;
create table public.sermons(id bigserial primary key, sermon_date date, service text, created_at timestamptz default now());
create table public.garden_ledger(id bigserial primary key);
create table public.ss_submissions(id bigserial primary key, member_key text);
create table public.ss_talents(id bigserial primary key, member_key text);
create table public.offerings(id bigserial primary key, member_key text);
create table public.qt_checks(id bigserial primary key, user_id uuid);
alter table public.ss_submissions enable row level security; alter table public.ss_talents enable row level security;
alter table public.offerings enable row level security; alter table public.qt_checks enable row level security;
create policy ss_submissions_select on public.ss_submissions for select using (is_ss_teacher() or member_key in (select my_member_keys()) or member_key in (select c.member_key from ss_my_children() c));
create policy ss_talents_select on public.ss_talents for select using (is_ss_teacher() or member_key in (select my_member_keys()) or member_key in (select c.member_key from ss_my_children() c));
create policy ss_talents_write on public.ss_talents for all using (is_ss_teacher()) with check (is_ss_teacher());
create policy offerings_select on public.offerings for select using (is_finance() or member_key in (select my_member_keys()));
create policy offerings_write on public.offerings for all using (is_finance()) with check (is_finance());
create policy qt_checks_own on public.qt_checks for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on all tables in schema public to anon, authenticated; grant usage on all sequences in schema public to anon, authenticated;
insert into public.who values
 ('00000000-0000-0000-0000-000000000001', true, false, null, null), ('00000000-0000-0000-0000-000000000002', false, true, null, null),
 ('00000000-0000-0000-0000-000000000003', false, false, 'A', 'K'), ('00000000-0000-0000-0000-000000000004', false, false, null, null);
insert into public.ss_submissions(member_key) values ('A'), ('B'), ('K'); insert into public.ss_talents(member_key) values ('A'), ('B'), ('K');
insert into public.offerings(member_key) values ('A'), ('B'), (null); insert into public.qt_checks(user_id) select uid from public.who;
`);
const T = ['ss_submissions', 'ss_talents', 'offerings', 'qt_checks'];
async function view() {
  const out = {};
  for (const u of ['', 1, 2, 3, 4]) for (const t of T) {
    const uid = u ? '00000000-0000-0000-0000-00000000000' + u : '';
    await db.exec(`begin; set local role ${u ? 'authenticated' : 'anon'}; set local "t.uid" = '${uid}'`);
    const r = (await db.query(`select id from public.${t} order by id`)).rows.map((x) => x.id).join(',');
    let w = 'ok';
    try { await db.exec(t === 'qt_checks' ? `insert into public.qt_checks(user_id) values ('00000000-0000-0000-0000-000000000003')` : `insert into public.${t}(member_key) values ('B')`); } catch (e) { w = 'no'; }
    await db.exec('rollback');
    out[`${u || '손님'} ${t}`] = r + ' / 쓰기 ' + w;
  }
  return out;
}
const before = await view();
const F = '20261228_1000_speed_indexes_rls.sql', src = fs.readFileSync(path.join(repo, 'supabase', F), 'utf8');
await db.exec(src); await db.exec(src);
const after = await view();
for (const k of Object.keys(before)) ok(before[k] === after[k], `${k}: ${before[k]}`, after[k]);
ok(before['1 ss_submissions'].startsWith('1,2,3') && before['3 ss_submissions'].startsWith('1,3 ') && before['4 ss_submissions'].startsWith(' /'), '시험 자료가 사람마다 다르게 보인다');
const idx = (await db.query(`select count(*)::int n from pg_indexes where indexname in ('sermons_date_idx', 'sermons_service_date_idx')`)).rows[0].n;
ok(idx === 2, '색인 두 개', idx);
ok((await db.query(`select 1 from public.schema_log where file = '${F}'`)).rows.length === 1, '실행 기록');
console.log(fail ? `FAIL ${fail}` : '모두 통과');
process.exit(fail ? 1 : 0);
