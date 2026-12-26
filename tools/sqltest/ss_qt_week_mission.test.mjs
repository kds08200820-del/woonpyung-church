// 「QT 7일 연속」 주간 미션: 매일 5 + 다 채우면 추가 10 — 가짜 자료만(PGlite)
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
create table public.clock(d date); insert into public.clock values ('2026-12-26');
create function public.kst_today() returns date language sql stable as 'select d from public.clock';
create function public.is_ss_teacher() returns boolean language sql stable as $$ select current_setting('t.teacher', true) = '1' $$;
create table public.ss_missions(id bigint generated always as identity primary key, week_start date not null unique, title text not null, description text,
  amount int not null default 3, photo_count int default 1, daily_days int not null default 0, created_by text);
create table public.ss_submissions(id bigserial primary key, member_key text, child_name text, stype text, sub_date date, mission_id bigint, lesson int);
create table public.ss_talents(id bigserial primary key, member_key text, child_name text, amount int, reason text, talent_date date, created_by text, submission_id bigint);
create table public.ss_talent_items(name text, amount int); insert into public.ss_talent_items values ('QT 인증', 5), ('필사 인증', 5);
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

const one = async (q) => (await db.query(q)).rows[0];
const day = (d) => db.exec(`update public.clock set d = '${d}'`);
const up = async (k, t = 'QT') => { try { await db.query('insert into public.ss_submissions(member_key, child_name, stype) values ($1, $2, $3)', [k, '가짜' + k, t]); return ''; } catch (e) { return e.message; } };
const sum = async (k) => (await one(`select coalesce(sum(amount),0)::int s from public.ss_talents where member_key = '${k}'`)).s;
const bonus = async (k) => (await one(`select count(*)::int n from public.ss_talents where member_key = '${k}' and qt_streak_id is not null`)).n;
const D = (n) => `2026-12-${20 + n}`;

// 지금 운영과 같은 모양: 연속미션 7일 · 10달란트, 어린이는 QT 인증으로 올림
await db.exec(`insert into public.ss_missions(week_start,title,amount,daily_days,created_by) values ('2026-09-06','기도 사진',10,3,'교사'), ('2026-12-20','QT일 주일 완주 하기!',10,7,'교사')`);
for (let i = 0; i < 7; i++) { await day(D(i)); await up('A'); if (i !== 3) await up('B'); if (i < 6) await up('C'); }
ok(await sum('A') === 35, '(고치기 전) 7일을 채워도 35뿐', await sum('A'));

const F = '20261226_2230_ss_qt_week_mission.sql';
await db.exec(sql(F)); await db.exec(sql(F));
ok(await sum('A') === 45 && await bonus('A') === 1, '이미 7일 채운 어린이: 하루 5 × 7 + 추가 10 = 45, 두 번 실행해도 한 번', await sum('A'));
ok(await sum('B') === 30, '하루 빠진 어린이: 추가 없음', await sum('B'));
ok(await sum('C') === 30, '6일째까지: 아직 추가 없음', await sum('C'));
ok(await up('C') === '' && await sum('C') === 45, '마지막 날 올리는 순간 추가 10', await sum('C'));
ok(/이미 올렸/.test(await up('C')) && await sum('C') === 45, '같은 날 또 올리면 거절, 달란트 그대로');
ok((await one('select public.ss_current_mission() j')).j === null, '「미션」 사진 칸은 나오지 않음');
const cur = (await one('select public.ss_qt_streak_current() j')).j;
ok(cur?.amount === 10 && cur.days === 7 && cur.start_date === '2026-12-20' && cur.end_date === '2026-12-26', '연속 QT 칸: 12/20~12/26 추가 10', cur);
ok(/QT 인증으로/.test(await up('B', '미션')), '예전 화면에서 미션 사진: QT 로 안내');
await db.exec(`delete from public.ss_submissions where member_key = 'C' and sub_date = '${D(6)}'`);
ok(await sum('C') === 30, '하루를 지우면 그날 5와 추가 10 회수', await sum('C'));
await up('C'); ok(await sum('C') === 45, '다시 올리면 다시 45');
ok((await one("select by_qt b from public.ss_missions where week_start = '2026-09-06'")).b === false, '지난 연속미션은 그대로');

// 다음 주: 선생님이 고르기 · 도중에 바꾸기 · 끄기
await day('2026-12-27'); await up('A');
await db.exec(`insert into public.ss_missions(week_start,title,amount,daily_days,by_qt,created_by) values ('2026-12-27','다음 주 QT',20,7,true,'교사')`);
for (let i = 1; i < 7; i++) { await day(i < 5 ? `2026-12-${27 + i}` : `2027-01-0${i - 4}`); await up('A'); }
ok(await sum('A') === 45 + 35 + 20, '해가 바뀌는 다음 주도 35 + 추가 20', await sum('A'));
await db.exec(`update public.ss_missions set amount = 30 where week_start = '2026-12-27'`);
ok(await sum('A') === 100, '나중에 달란트를 고쳐도 두 번 주지 않음', await sum('A'));
await db.exec(`update public.ss_missions set by_qt = false, daily_days = 2, title = '다른 미션' where week_start = '2026-12-27'`);
ok((await one('select public.ss_qt_streak_current() j')).j === null && (await one('select public.ss_current_mission() j')).j?.title === '다른 미션', '다른 방식으로 바꾸면 예전 미션 칸으로');
ok(await up('B', '미션') === '', '보통 미션은 전처럼 올라감');
ok((await one(`select has_function_privilege('authenticated','public.ss_qt_streak_grant_all(bigint)','execute') p`)).p === false, '지급 함수는 밖에서 못 부름');
ok((await one('select count(*)::int n from public.schema_log')).n === 1, '실행 기록 한 줄');
console.log(fail ? `실패 ${fail}` : '모두 통과');
process.exit(fail ? 1 : 0);
