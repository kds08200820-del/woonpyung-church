// 이번 주 미션 연속 · 비연속 + 필사로 세기 — 가짜 자료만(PGlite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const repo = process.argv[2] || '.';
const db = new PGlite();
let fail = 0;
const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const sql = (f) => fs.readFileSync(path.join(repo, 'supabase', f), 'utf8');
const fn = (f, n) => { const m = sql(f).match(new RegExp(`create or replace function public\\.${n}\\([\\s\\S]*?\\$\\$;`)); if (!m) throw new Error(n); return m[0]; };
await db.exec(`
create role anon nologin; create role authenticated nologin;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.clock(d date); insert into public.clock values ('2026-12-28');
create function public.kst_today() returns date language sql stable as 'select d from public.clock';
create function public.is_ss_teacher() returns boolean language sql stable as $$ select current_setting('t.teacher', true) = '1' $$;
create table public.ss_missions(id bigint generated always as identity primary key, week_start date not null unique, title text not null, description text,
  amount int not null default 3, photo_count int default 1, daily_days int not null default 0, created_by text);
create table public.ss_submissions(id bigserial primary key, member_key text, child_name text, stype text, sub_date date, mission_id bigint, lesson smallint);
create table public.ss_talents(id bigserial primary key, member_key text, child_name text, amount int, reason text, talent_date date, created_by text, submission_id bigint);
create table public.ss_talent_items(id int, name text, amount int); insert into public.ss_talent_items values (1,'QT 인증', 5), (2,'필사 인증', 5);
create table public.garden_churches(id uuid primary key, timezone text);
create function public.garden_ss_kids(p uuid) returns table(member_key text, name text, self boolean) language sql stable as $$ select 'A'::text, '가짜A'::text, true $$;
`);
await db.exec(fn('20260823_1500_ss_weekly_mission.sql', 'ss_week_start'));
await db.exec(fn('20260906_1420_ss_mission_daily.sql', 'ss_current_mission'));
await db.exec(fn('20261207_1500_ss_pilsa_unlimited.sql', 'ss_submission_one_per_day'));
await db.exec(fn('20261207_1600_ss_pilsa_talent_per_lesson.sql', 'ss_submission_auto_talent'));
await db.exec(fn('20261207_1600_ss_pilsa_talent_per_lesson.sql', 'ss_submission_revoke_talent'));
await db.exec(`
create trigger ss_submissions_one_per_day before insert on public.ss_submissions for each row execute function public.ss_submission_one_per_day();
create trigger ss_submissions_auto_talent after insert on public.ss_submissions for each row execute function public.ss_submission_auto_talent();
create trigger ss_submissions_revoke_talent after delete on public.ss_submissions for each row execute function public.ss_submission_revoke_talent();`);
await db.exec(sql('20261115_1800_ss_qt_streak.sql'));
await db.exec(sql('20261226_2230_ss_qt_week_mission.sql'));

const one = async (q) => (await db.query(q)).rows[0];
const day = (d) => db.exec(`update public.clock set d = '${d}'`);
const up = async (k, t = '필사', lesson = null) => { try { await db.query('insert into public.ss_submissions(member_key, child_name, stype, lesson) values ($1, $2, $3, $4)', [k, '가짜' + k, t, lesson]); return ''; } catch (e) { return e.message; } };
const sum = async (k) => (await one(`select coalesce(sum(amount),0)::int s from public.ss_talents where member_key = '${k}'`)).s;
const bonus = async (k, m) => (await one(`select coalesce(sum(amount),0)::int n from public.ss_talents where member_key = '${k}' and mission_id = ${m}`)).n;
const prog = async (k, m) => (await one(`select public.ss_mission_progress('${k}', ${m}) n`)).n;
const mission = async (ws, f) => (await one(`insert into public.ss_missions(week_start,title,amount,daily_days,by_pilsa,consecutive) values ('${ws}','${f.t || '가짜 미션'}',${f.a || 10},${f.n},${!!f.p},${!!f.c}) returning id`)).id;

// 옛 방식으로 이미 받은 미션 사진(12/13 주)
const old = (await one(`insert into public.ss_missions(week_start,title,amount,daily_days) values ('2026-12-13','옛 연속미션',10,2) returning id`)).id;
await day('2026-12-13'); await up('O', '미션'); await day('2026-12-15'); await up('O', '미션');
ok(await sum('O') === 10, '(고치기 전) 옛 연속미션은 날을 걸러도 지급되었음', await sum('O'));
// 이번 주 미션을 정하기 전에 올린 필사
await day('2026-12-27'); await up('B', '필사', 1); await up('B', '필사', 2); await up('B', '필사', 3);

const F = '20261228_1800_ss_mission_consecutive.sql';
await day('2026-12-28'); await db.exec(sql(F)); await db.exec(sql(F));
const M = (await one("select * from public.ss_missions where week_start = '2026-12-27'"));
ok(M.daily_days === 3 && M.amount === 10 && M.by_pilsa && !M.consecutive, '이번 주 미션: 필사 3회 · 비연속 · 10달란트', M);
const cur = (await one('select public.ss_current_mission() j')).j;
ok(cur.by_pilsa === true && cur.consecutive === false && cur.daily_days === 3, '화면에 연속 여부와 필사 여부를 알려 줌', cur);
ok(await sum('B') === 25, '미션 전에 이번 주 3회를 이미 채운 어린이: 5×3 + 10, 두 번 실행해도 한 번', await sum('B'));

// 비연속 필사
await up('A', '필사', 1); ok(await sum('A') === 5 && await prog('A', M.id) === 1, '1회: 필사 달란트만');
await up('A', '필사', 1); ok(await prog('A', M.id) === 1, '같은 날 같은 과를 또 올리면 1회');
await day('2026-12-30'); await up('A', '필사', 2); ok(await prog('A', M.id) === 2 && await bonus('A', M.id) === 0, '하루 걸러 2회: 아직');
let td = (await one("select public.garden_ss_todo(null, null) j")).j;
ok(td.mission.by_pilsa === true && td.kids[0].mission_n === 2 && td.kids[0].mission_today === false, '신앙정원 할 일: 2회째', td);
await day('2027-01-02'); await up('A', '필사', 3); ok(await bonus('A', M.id) === 10 && await sum('A') === 25, '날을 걸러 토요일에 3회째: 추가 10', await sum('A'));
await up('A', '필사', 4); ok(await bonus('A', M.id) === 10, '4회째: 추가는 한 번만');
await db.exec("delete from public.ss_submissions where member_key='A' and lesson in (3,4)");
ok(await bonus('A', M.id) === 0 && await sum('A') === 10, '지워서 2회가 되면 추가 취소', await sum('A'));
await up('A', '필사', 5); ok(await bonus('A', M.id) === 10 && await sum('A') === 25, '다시 채우면 되살아남', await sum('A'));
ok(/필사 인증으로/.test(await up('C', '미션')), '예전 화면에서 미션 사진: 필사로 안내');
await up('C', '필사', 1); await up('C', '필사', 2);
await day('2027-01-03'); await up('C', '필사', 3); ok(await bonus('C', M.id) === 0, '다음 주 필사는 지난주 미션에 세지 않음');

// 연속 필사 (1/3 주)
const S = await mission('2027-01-03', { n: 3, p: 1, c: 1 });
const run = async (k, days) => { for (const d of days) { await day(`2027-01-0${d}`); await up(k, '필사', d); } };
await run('D', [3, 4]); await up('D', '필사', 20); ok(await prog('D', S) === 2 && await bonus('D', S) === 0, '연속: 하루에 두 번 올려도 하루');
await run('D', [6, 7]); ok(await prog('D', S) === 2 && await bonus('D', S) === 0, '연속: 거르면 다시 1일째부터');
await run('D', [8]); ok(await bonus('D', S) === 10, '연속 3일을 채우면 지급');
await run('E', [3, 5, 7]); ok(await bonus('E', S) === 0, '걸러서 3일은 연속이 아님');
await db.exec(`update public.ss_missions set consecutive = false where id = ${S}`);
ok(await bonus('E', S) === 10 && await bonus('D', S) === 10, '도중에 비연속으로 바꾸면 채운 어린이에게 바로 지급, 두 번은 안 줌');

// 미션 사진 여러 번 (1/10 주 연속 · 1/17 주 비연속)
const P = await mission('2027-01-10', { n: 2, c: 1 });
await day('2027-01-10'); await up('F', '미션'); ok(/하루에 1장/.test(await up('F', '미션')), '미션 사진은 하루 1장');
await day('2027-01-12'); ok(await up('F', '미션') === '' && await sum('F') === 0, '연속 사진: 거르면 아직');
await day('2027-01-13'); ok(await up('F', '미션') === '' && await sum('F') === 10, '연속 사진: 이어서 2일이면 지급', await sum('F'));
await day('2027-01-14'); ok(/이미 성공/.test(await up('F', '미션')), '채운 뒤에는 더 못 올림');
const Q = await mission('2027-01-17', { n: 2 });
await day('2027-01-17'); await up('G', '미션'); await day('2027-01-20'); await up('G', '미션'); ok(await sum('G') === 10 && await bonus('G', Q) === 10, '비연속 사진: 걸러도 지급');
await db.exec(`delete from public.ss_submissions where member_key='G' and sub_date='2027-01-17'`); await day('2027-01-21'); await up('G', '미션');
ok(await sum('G') === 10, '앞의 것을 지우고 다시 올려도 두 번 주지 않음', await sum('G'));

// 그대로인 것
await db.exec(`update public.ss_missions set title = '옛 연속미션(고침)' where id = ${old}`); ok(await sum('O') === 10, '옛 방식으로 받은 미션은 또 주지 않음', await sum('O'));
await mission('2027-01-24', { n: 0, a: 3 }); await day('2027-01-24'); await up('H', '미션'); ok(await sum('H') === 3 && /이미 올렸/.test(await up('H', '미션')), '한 번에 하는 미션은 전과 같음');
await db.exec(`insert into public.ss_missions(week_start,title,amount,daily_days,by_qt) values ('2027-01-31','QT',10,7,true)`);
for (let i = 0; i < 7; i++) { await day(i ? `2027-02-0${i}` : '2027-01-31'); await up('I', 'QT'); } ok(await sum('I') === 45, 'QT 7일 연속은 전과 같음', await sum('I'));
for (const f of ['ss_mission_progress(text,bigint)', 'ss_mission_goal_sync(text,text,bigint,date,boolean)', 'garden_ss_todo(uuid,uuid)'])
  ok((await one(`select has_function_privilege('authenticated','public.${f}','execute') p`)).p === false, '밖에서 못 부름: ' + f);
console.log(fail ? `실패 ${fail}` : '모두 통과');
process.exit(fail ? 1 : 0);
