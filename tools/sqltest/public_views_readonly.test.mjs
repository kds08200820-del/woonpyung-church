// 공개 뷰가 읽기 전용인지 — 가짜 자료만(PGlite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const repo = process.argv[2] || '.';
const db = new PGlite();
let fail = 0;
const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const sql = (f) => fs.readFileSync(path.join(repo, 'supabase', f), 'utf8');
const pick = (f, re) => { const m = sql(f).match(re); if (!m) throw new Error('뷰를 못 찾음: ' + f); return m[0]; };
const VIEWS = ['qt_published', 'bulletins_public', 'worship_schedule', 'worship_published', 'album_feed'];
// 새 표·뷰에 모든 권한이 저절로 붙는 기본값까지 흉내 낸다
await db.exec(`
create role anon nologin; create role authenticated nologin;
alter default privileges in schema public grant all on tables to anon, authenticated;
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.sermons(id bigserial primary key, sermon_date date, service text, title text, scripture text, hymns text, gyodok text, preacher text, qt_bible_text text, bible_text text, content text, prayer text, media_url text);
create table public.bulletins(id uuid primary key default gen_random_uuid(), bdate date, title text, scripture text, preacher text, data jsonb default '{}', published boolean default false, updated_at timestamptz default now());
create table public.album_photos(id bigserial primary key, title text, created_at timestamptz default now());
create table public.album_likes(photo_id bigint); create table public.album_comments(photo_id bigint);
alter table public.sermons enable row level security; alter table public.bulletins enable row level security;
insert into public.sermons(sermon_date, service, title) values (current_date - 1, '매일 QT', '가짜 큐티');
insert into public.bulletins(bdate, title, published) values (current_date - 1, '가짜 주보', true);
insert into public.album_photos(title) values ('가짜 사진');
`);
await db.exec(pick('20261112_1100_qt_published_media_url.sql', /^create or replace view public\.qt_published[\s\S]*?;/m));
await db.exec(pick('bulletins.sql', /^create view public\.bulletins_public[\s\S]*?;/m));
await db.exec(pick('20260926_1500_worship_published.sql', /^create view public\.worship_published[\s\S]*?;/m));
await db.exec(pick('20260926_1500_worship_published.sql', /^create view public\.worship_schedule[\s\S]*?;/m));
await db.exec(pick('album_link.sql', /^create view public\.album_feed[\s\S]*?;/m));
await db.exec('revoke all on public.worship_published from anon');
const as = async (role, q) => { await db.exec('begin; set local role ' + role); try { const r = await db.query(q); return { n: r.affectedRows ?? 0, rows: r.rows }; } catch (e) { return { err: e.message }; } finally { await db.exec('rollback'); } };
const F = '20261226_1300_public_views_readonly.sql';
await db.exec(sql(F)); await db.exec(sql(F));
for (const v of VIEWS) for (const r of ['anon', 'authenticated']) {
  const p = (await db.query(`select has_table_privilege('${r}','public.${v}','insert') i, has_table_privilege('${r}','public.${v}','update') u, has_table_privilege('${r}','public.${v}','delete') d, has_table_privilege('${r}','public.${v}','select') s`)).rows[0];
  ok(!p.i && !p.u && !p.d, `${v} · ${r}: 쓰기 없음`, p);
  ok(p.s === !(v === 'worship_published' && r === 'anon'), `${v} · ${r}: 읽기는 그대로`, p);
}
for (const v of ['qt_published', 'bulletins_public']) {
  ok((await as('anon', `select title from public.${v}`)).rows?.length === 1, `${v}: 비회원이 읽힌다`);
  for (const q of [`update public.${v} set title = 'x'`, `delete from public.${v}`]) ok(/permission denied/.test((await as('anon', q)).err || ''), `${v}: ${q.split(' ')[0]} 거절`);
}
ok((await db.query('select count(*)::int n from public.schema_log')).rows[0].n === 1, '실행 기록 한 줄');
process.exit(fail ? 1 : 0);
