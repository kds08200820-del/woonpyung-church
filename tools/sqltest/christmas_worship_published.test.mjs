// 성탄절예배가 오늘의 예배 뷰(worship_published)에 보이는지 — 가짜 자료만(PGlite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const repo = process.argv[2] || '.';
const db = new PGlite();
let fail = 0;
const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const sql = (f) => fs.readFileSync(path.join(repo, 'supabase', f), 'utf8');
await db.exec(`
create role anon nologin; create role authenticated nologin;
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.sermons(id bigserial primary key, sermon_date date, service text, title text, scripture text, hymns text, gyodok text, preacher text, summary text, worship_order text, content text);
`);
const s11 = sql('20261011_1000_worship_song_images.sql');
await db.exec(s11);
await db.exec(sql('20260930_1100_worship_summary.sql'));
await db.exec('grant select on public.worship_published to anon');
const wo = JSON.stringify([{ label: '찬송', items: [{ b: 'h', n: 122 }], aud: 'all' }, { label: '설교 전 기도', body: '비밀', aud: 'pastor' }, { label: '말씀강해', aud: 'all' }]);
await db.query(`insert into public.sermons(sermon_date, service, title, worship_order) values
 (current_date - 1, '성탄절예배', '성탄', $1), (current_date + 5, '성탄절예배', '앞날', null), (current_date - 1, '주일 낮 예배', '주일', $1), (current_date - 1, '기타', '기타', null)`, [wo]);
const list = async () => (await db.query('select service, title from public.worship_published order by title')).rows.map((r) => r.title).join(',');
ok(await list() === '주일', '실행 전에는 성탄절예배가 안 보인다', await list());
const F = '20261225_0850_christmas_worship_published.sql';
await db.exec(sql(F)); await db.exec(sql(F));
ok(await list() === '성탄,주일', '성탄절예배가 보이고, 앞날·기타는 그대로 안 보인다', await list());
const c = (await db.query("select conti from public.worship_published where title = '성탄'")).rows[0].conti;
ok(c.length === 2 && !JSON.stringify(c).includes('비밀'), '목회자 블록은 나가지 않는다', c);
ok((await db.query("select has_table_privilege('anon', 'public.worship_published', 'select') p")).rows[0].p, '읽기 권한 그대로');
ok((await db.query('select count(*)::int n from public.schema_log')).rows[0].n === 1, '실행 기록 한 줄');
process.exit(fail ? 1 : 0);
