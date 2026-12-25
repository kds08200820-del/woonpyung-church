// 2027 예산 넣기(20261129_2300) 마이그레이션 시험 — PGlite. 교인 자료 없음(예산 계정표 + 가짜 전표 2건 + 정기 지출 예).
//   빈 폴더에서 npm i @electric-sql/pglite@0.2 후
//   node budget_2027.test.mjs <저장소 경로> [실행 전 budget 목록 파일(코드|이름|구분|예산;…)]
//   목록 파일을 주지 않으면 바로 앞 예산 SQL(20261110_1700, 오직 3기 예산)을 가짜 DB 에 돌린 결과를 「실행 전」으로 쓴다
//   (2026-12-25: 파일이 있어야만 돌아서 자동 검사가 11/30 부터 늘 실패했다).
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';

const [ROOT, BEFORE] = process.argv.slice(2);
// 오직에 없던 홈페이지 계정 7개(20261110_1700 의 3) 에 적힌 이름 · 그때 예산) — 그 SQL 이 예산만 0 으로 만든다
const HOME_ONLY = [['2030400', '강습회', 0], ['2050600', '적십자비', 100000], ['2060300', '시설비', 10000000], ['2070300', '인쇄비', 1000000],
  ['2070400', '신문광고비', 0], ['2090500', '당회 재정부', 500000], ['2090900', '기관선교비', 300000]];
async function budgetBefore() {
  if (BEFORE) return fs.readFileSync(BEFORE, 'utf8').trim().split(';').map((p) => { const [code, name, atype, b] = p.split('|'); return { code, name, atype, budget: Number(b) }; });
  const d = new PGlite();
  await d.exec(`create table public.budget (id bigint generated always as identity primary key, code text, name text, atype text,
    prev_budget bigint default 0, prev_actual bigint default 0, budget bigint default 0);
  insert into public.budget (code, name, atype, budget) values ${HOME_ONLY.map(([c, n, b]) => `('${c}', '${n}', '지출', ${b})`).join(', ')};`);
  await d.exec(fs.readFileSync(path.join(ROOT, 'supabase/20261110_1700_budget_sync_ohjic.sql'), 'utf8'));
  const rows = (await d.query('select code, name, atype, budget from public.budget order by id')).rows;
  await d.close();
  return rows.map((r) => ({ ...r, budget: Number(r.budget) }));
}
const before = await budgetBefore();
const sql = fs.readFileSync(path.join(ROOT, 'supabase/20261129_2300_budget_2027.sql'), 'utf8');
const db = new PGlite();
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } }
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

await db.exec(`create role anon; create role authenticated;
create function public.is_finance() returns boolean language sql as 'select true';
create table public.budget (id bigint generated always as identity primary key, code text, name text, atype text,
  prev_budget bigint default 0, prev_actual bigint default 0, budget bigint default 0);
create table public.offerings (id bigint generated always as identity primary key, offer_date date, category text, amount integer);
create table public.expenses (id bigint generated always as identity primary key, exp_date date, account text, amount integer);
create table public.app_settings (key text primary key, value text, updated_at timestamptz default now());`);
for (const r of before) await db.exec(`insert into public.budget (code, name, atype, prev_budget, prev_actual, budget) values (${q(r.code)}, ${q(r.name)}, ${q(r.atype)}, 111, 222, ${r.budget});`);
// 보고서에 없는 계정의 장부: 시설비 2026 회기 30만 + 회기 밖 99만(빠져야 함)
await db.exec(`insert into public.expenses (exp_date, account, amount) values ('2026-03-01', '시설비', 300000), ('2025-11-30', '시설비', 990000);
insert into public.offerings (offer_date, category, amount) values ('2026-05-01', '헌신예배', 50000);`);
const claims = [
  { id: 'd1', kind: '선교', fy: 2026, week: 0, gwan: '기관보조', hang: '구제선교위원회', text: '선교', amount: 0, on: true },
  { id: 'd2', kind: '정기', fy: 2026, week: 1, gwan: '목회비', hang: '목사사례비', text: '목사 사례비', amount: 2000000, on: true, note: '담임목사' },
  { id: 'd17', kind: '할부', week: 3, gwan: '관리비', hang: '자동차할부', text: '스타리아', amount: 583994, start: '2023-12', total: 60, on: true },
  { id: 'd26', kind: '정기', fy: 2026, week: 4, gwan: '사무 관리비', hang: '프로그램 및 IT 서비스 사용 비용', text: '구글 One', amount: 29600, on: true },
  { id: 'cmwtvjiid', kind: '정기', fy: '2026', week: 3, gwan: '시설관리비(시설 유지보수비)', hang: '설비 교체 적립금', text: '적립', amount: 100000, on: true },
  { id: 'dx', kind: '정기', fy: 2026, week: 2, gwan: '목회비', hang: '도서비', text: '꺼 둔 줄', amount: 1, on: false },
];
await db.exec(`insert into public.app_settings (key, value) values ('recurring_claims', ${q(JSON.stringify(claims))});`);

const leafOf = (t) => before.filter((r) => r.atype === t && !/0000$/.test(r.code)).reduce((s, r) => s + r.budget, 0);
ok('실행 전 = 2026 예산(수입 · 지출 각 1억 8천만)', leafOf('수입') === 180000000 && leafOf('지출') === 180000000, [before.length, leafOf('수입'), leafOf('지출')]);
ok('파괴적 구문 없음', !/\b(drop|delete|truncate)\b/i.test(sql.replace(/--.*$/gm, '')));
const nBefore = before.length;
for (let run = 1; run <= 2; run++) {
  await db.exec(sql);
  const rows = (await db.query('select * from public.budget order by code')).rows;
  const by = {}; rows.forEach((r) => { (by[r.code] = by[r.code] || []).push(r); });
  ok(`run${run} 코드 중복 없음`, Object.values(by).every((a) => a.length === 1));
  ok(`run${run} 행 수 = 이전 + 새 계정 4`, rows.length === nBefore + 4, rows.length);
  const leaf = (t) => rows.filter((r) => r.atype === t && !/0000$/.test(r.code)).reduce((s, r) => s + Number(r.budget), 0);
  ok(`run${run} 수입 예산 합 166,800,000`, leaf('수입') === 166800000, leaf('수입'));
  ok(`run${run} 지출 예산 합 175,000,000`, leaf('지출') === 175000000, leaf('지출'));
  const g = (c) => Number(by[c][0].budget);
  ok(`run${run} 사택비 1,200만`, g('2160100') === 12000000 && g('2160000') === 12000000 && by['2160000'][0].name === '사택비');
  ok(`run${run} 예비비 188만`, g('2110200') === 1880000);
  ok(`run${run} AI 구독료 · 복사기`, g('2070800') === 1800000 && g('2081300') === 720000 && by['2070800'][0].name === 'AI 구독료');
  ok(`run${run} 지운 계정은 0 으로 남음`, ['2080400', '2060800', '2130400', '2140400'].every((c) => by[c] && g(c) === 0));
  ok(`run${run} 남·여전도회 · 권사회 각 10만`, g('2040100') === 100000 && g('2040200') === 100000 && g('2041000') === 100000);
  ok(`run${run} 항 줄 = 목 합`, rows.filter((r) => /0000$/.test(r.code)).every((gr) => Number(gr.budget) === rows.filter((k) => k.code.slice(0, 3) === gr.code.slice(0, 3) && !/0000$/.test(k.code)).reduce((s, k) => s + Number(k.budget), 0)));
  ok(`run${run} 전년 예산 = 2026 예산`, Number(by['2010200'][0].prev_budget) === 4100000 && Number(by['2080400'][0].prev_budget) === 5000000);
  ok(`run${run} 전년 결산(보고서)`, Number(by['1010100'][0].prev_actual) === 58463400);
  ok(`run${run} 전년 결산(장부, 회기 안만)`, Number(by['2060300'][0].prev_actual) === 300000 && Number(by['1010200'][0].prev_actual) === 50000, [by['2060300'][0].prev_actual, by['1010200'][0].prev_actual]);
  const snap = (await db.query("select * from public.fin_budget_snap where fy = 2026")).rows;
  ok(`run${run} 2026 보관본 = 실행 전`, snap.length === nBefore && snap.every((s) => { const b = before.find((x) => x.code === s.code); return b && Number(s.budget) === b.budget && Number(s.prev_budget) === 111; }), snap.length);
  const cl = JSON.parse((await db.query("select value from public.app_settings where key = 'recurring_claims'")).rows[0].value);
  const y = cl.filter((c) => String(c.fy) === '2027');
  ok(`run${run} 예전 줄 그대로`, cl.slice(0, claims.length).every((c, i) => JSON.stringify(c) === JSON.stringify(cl[i])) && cl[0].id === 'd1');
  ok(`run${run} 2027 정기 = 이월 2 + 새 3`, y.length === 5, y.map((c) => c.id));
  ok(`run${run} 이월 줄에 from · 비고`, y.find((c) => c.id === 'y27d2' && c.from === 'd2' && c.note === '담임목사' && c.amount === 2000000));
  ok(`run${run} 구글 · 적립금 · 꺼 둔 줄 · 할부는 이월 안 함`, !y.some((c) => ['d26', 'cmwtvjiid', 'dx', 'd17'].includes(c.from)));
  ok(`run${run} 사택 상환 3주`, y.find((c) => c.id === 'y27house' && c.on === true && c.week === 3 && c.amount === 1000000));
}
// 되돌리기(주석의 update)
await db.exec(`update public.budget b set code = k.code, name = k.name, atype = k.atype, budget = k.budget, prev_budget = k.prev_budget, prev_actual = k.prev_actual
  from public.budget_backup_20261129 k where k.id = b.id;`);
const back = (await db.query('select * from public.budget where id in (select id from public.budget_backup_20261129)')).rows;
ok('되돌리기: 원래 예산', before.every((r) => { const x = back.find((y) => y.code === r.code); return x && Number(x.budget) === r.budget && Number(x.prev_actual) === 222; }));
console.log(`pass ${pass} fail ${fail}`);
process.exit(fail ? 1 : 0);
