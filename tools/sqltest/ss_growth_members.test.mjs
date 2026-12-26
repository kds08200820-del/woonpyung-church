// 주일학교 아이들 이름·인증 사진은 로그인한 교인만 — 가짜 자료만(PGlite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const repo = process.argv[2] || '.';
const db = new PGlite();
let fail = 0;
const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const sql = (f) => fs.readFileSync(path.join(repo, 'supabase', f), 'utf8');
const U = { full: 1, semi: 2, teacher: 3, admin: 4, owner: 5 };
const id = (n) => `00000000-0000-0000-0000-00000000000${n}`;
await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth; grant usage on schema auth to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.admins(uid uuid); create table public.member_links(user_id uuid, member_status text, can_teach boolean default false);
alter table public.admins enable row level security; alter table public.member_links enable row level security;
create function public.is_ss_teacher() returns boolean language sql security definer stable set search_path = public as $$
  select exists(select 1 from public.member_links l where l.user_id = auth.uid() and l.can_teach) or exists(select 1 from public.admins a where a.uid = auth.uid()) $$;
create table public.ss_submissions(id bigserial primary key, child_name text, stype text, sub_date date, photo_url text, photos jsonb, liked_by jsonb, liked_uids jsonb, confirmed_by text);
alter table public.ss_submissions enable row level security;
create table public.album_photos(id bigserial primary key, category text, url text, user_id uuid, title text);
create table public.album_likes(photo_id bigint, user_id uuid); create table public.album_comments(photo_id bigint, body text);
alter table public.album_photos enable row level security; alter table public.album_likes enable row level security; alter table public.album_comments enable row level security;
create policy album_select_all on public.album_photos for select using (true);
create policy album_insert_own on public.album_photos for insert with check (auth.uid() = user_id);
create policy album_update_own on public.album_photos for update using (auth.uid() = user_id);
create policy l on public.album_likes for select using (true); create policy c on public.album_comments for select using (true);
insert into public.member_links values ('${id(1)}','정회원',false),('${id(2)}','준회원',false),('${id(3)}','준회원',true),('${id(5)}','준회원',false);
insert into public.admins values ('${id(4)}');
insert into public.ss_submissions(child_name, stype, sub_date, photo_url, liked_uids) select '가짜아이'||g, 'QT', date '2026-12-01' + g, 'https://x.test/f/ss-cert/'||g||'.jpg', case when g = 3 then '["${id(1)}"]'::jsonb end from generate_series(1,3) g;
insert into public.album_photos(category,url,user_id,title) values ('주일학교','https://x.test/f/ss-cert/1.jpg','${id(5)}','주일학교 · 가짜아이1 QT 인증'),('행사','https://x.test/f/album/a.jpg','${id(3)}','가짜 행사'),('영상',null,'${id(3)}','링크 글');
insert into public.album_likes values (2,'${id(1)}'),(2,'${id(2)}'); insert into public.album_comments values (2,'가짜 댓글');
`);
await db.exec(sql('20260904_0130_ss_growth_feed_paging.sql'));
await db.exec(sql('album_link.sql').match(/^create view public\.album_feed[\s\S]*?;/m)[0].replace('p.*', 'p.id, p.category, p.url, p.user_id, p.title'));
await db.exec('revoke insert, update, delete, truncate, references, trigger on public.album_feed from public, anon, authenticated');
const as = async (who, q) => {
  await db.exec(`begin; set local role ${who === 'anon' ? 'anon' : 'authenticated'}; set local request.jwt.claim.sub = '${who === 'anon' ? '' : id(U[who])}'`);
  try { const r = await db.query(q); return { rows: r.rows, n: r.affectedRows }; } catch (e) { return { err: e.message, code: e.code }; } finally { await db.exec('rollback'); }
};
const FEED = 'select public.ss_growth_feed(60, 0) j', cert = (v) => `select count(*)::int n from public.${v} where url like '%/f/ss-cert/%'`, rest = (v) => `select count(*)::int n from public.${v} where coalesce(url,'') not like '%/f/ss-cert/%'`;
const before = (await as('full', FEED)).rows[0].j;
ok((await as('anon', FEED)).rows?.[0].j.length === 3 && (await as('anon', cert('album_feed'))).rows[0].n === 1, '(고치기 전) 비회원에게 보였다');
const F = '20261226_1500_ss_growth_members.sql';
await db.exec(sql(F)); await db.exec(sql(F));

ok(/permission denied/.test((await as('anon', FEED)).err || ''), '비회원: 기록 거절', await as('anon', FEED));
for (const w of ['semi', 'owner']) ok((await as(w, FEED)).code === '42501', `준회원(${w}): 기록 거절`, await as(w, FEED));
for (const w of ['full', 'teacher', 'admin']) ok((await as(w, FEED)).rows?.[0].j.length === 3, `${w}: 기록 보임`);
ok(JSON.stringify((await as('full', FEED)).rows[0].j) === JSON.stringify(before), '정회원이 받는 내용은 고치기 전과 같음');
ok((await as('full', 'select public.ss_growth_feed(1, 1) j')).rows[0].j[0].name === '가짜아이2', '넘김도 그대로');
ok((await as('full', 'select public.ss_growth_feed() j')).rows?.[0].j.length === 3, '인자 없이 불러도 됨');
for (const v of ['album_feed', 'album_photos']) {
  for (const [w, n] of [['anon', 0], ['semi', 0], ['owner', 1], ['full', 1], ['teacher', 1], ['admin', 1]]) ok((await as(w, cert(v))).rows?.[0].n === n, `${v} · ${w}: 인증 사진 ${n}`, await as(w, cert(v)));
  for (const w of ['anon', 'semi', 'full']) ok((await as(w, rest(v))).rows?.[0].n === 2, `${v} · ${w}: 다른 글은 그대로`, await as(w, rest(v)));
}
const cnt = (await as('anon', 'select like_count l, comment_count c from public.album_feed where id = 2')).rows?.[0];
ok(cnt?.l === 2 && cnt?.c === 1, '비회원에게도 좋아요·댓글 수는 그대로', cnt);
ok((await as('anon', 'select child_name from public.ss_submissions')).rows?.length === 0, '비회원: 원래 표도 0건');
ok(/permission denied|cannot|not/.test((await as('full', "update public.album_feed set title = 'x'")).err || ''), 'album_feed 는 여전히 읽기 전용');
const up = await as('full', `insert into public.album_photos(category,url,user_id) values ('주일학교','https://x.test/f/ss-cert/9.jpg','${id(1)}')`);
ok(up.n === 1, '소식에 올리기는 그대로 됨', up);
ok((await db.query('select count(*)::int n from public.schema_log')).rows[0].n === 1, '실행 기록 한 줄');
console.log(fail ? `실패 ${fail}` : '모두 통과');
process.exit(fail ? 1 : 0);
