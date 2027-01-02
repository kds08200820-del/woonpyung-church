// 주보용 달란트 읽기: 미션 성공을 지급 기록으로 세는지 — 서버 함수(PGlite)와 주보 만들기 화면(jsdom), 가짜 자료
import { PGlite } from '@electric-sql/pglite'; import { JSDOM } from 'jsdom'; import fs from 'fs'; import crypto from 'crypto';
const repo = process.argv[2] || '.', rd = (f) => fs.readFileSync(repo + '/' + f, 'utf8').replace(/\r\n/g, '\n');
let fail = 0; const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const SUBS = [[1, 'a', '필사'], [2, 'a', '필사'], [3, 'a', '필사'], [4, 'b', 'QT'], [5, 'c', '미션'], [6, 'd', '필사'], [7, 'e', '필사']];
// 인증, 금액, 미션, 연속QT : a 필사 미션 · b QT 미션 · c 사진 미션 · d 미션 취소(0) · e 필사만
const TAL = [['a', 1, 5, null, null], ['a', null, 10, 9, null], ['b', null, 10, null, 2], ['c', 5, 5, null, null], ['d', null, 0, 9, null], ['d', 6, 5, null, null], ['e', 7, 5, null, null]];
const want = { a: 1, b: 1, c: 1, d: 0, e: 0 };

const db = new PGlite(), key = 'k'.repeat(40);
await db.exec(`create role anon; create role authenticated;
create schema auth; create function auth.uid() returns uuid language sql as 'select null::uuid';
create table admins(uid uuid); create table schema_log(file text primary key, applied_at timestamptz default now());
create table gyojeok(name text, member_key text, ss_role text);
create table ss_submissions(id bigint, member_key text, stype text, sub_date date);
create table ss_talents(member_key text, submission_id bigint, amount int, mission_id bigint, qt_streak_id bigint, talent_date date);`);
await db.exec(rd('supabase/20261115_2230_ss_bulletin_api.sql'));
for (const k of Object.keys(want)) await db.query(`insert into gyojeok values ($1,$1,'어린이')`, [k]);
await db.exec(`insert into gyojeok values ('중','z','중학생')`);
for (const s of SUBS) await db.query(`insert into ss_submissions values ($1,$2,$3,'2026-12-29')`, s);
for (const t of TAL) await db.query(`insert into ss_talents values ($1,$2,$3,$4,$5,'2026-12-29')`, t);
await db.exec(`insert into ss_talents values ('e',null,10,8,null,'2026-12-20')`);   // 지난 주 미션
await db.query(`insert into api_keys(label,scope,key_hash) values ('가짜','ss_bulletin',$1)`, [crypto.createHash('sha256').update(key).digest('hex')]);
const call = async () => (await db.query(`select ss_bulletin_talents($1,'2026-12-27','2027-01-02') r`, [key])).rows[0].r.rows;
const before = await call();
const SQL = rd('supabase/20270102_1840_ss_bulletin_mission.sql'); await db.exec(SQL); await db.exec(SQL);
const after = await call();
ok(after.length === 5 && after.every((r) => r.mission === want[r.name]), '서버: 필사 · QT · 사진 미션 성공만 세고 취소와 지난 주는 뺌', after);
ok(after[0].pilsa === 3, '서버: 필사 횟수', after[0]);
ok(before.every((b, i) => ['name', 'weekly', 'total', 'qt'].every((k) => b[k] === after[i][k])), '서버: 전에 있던 칸은 그대로', [before, after]);
let denied = false; try { await db.query(`select ss_bulletin_talents('${'x'.repeat(40)}','2026-12-27','2027-01-02')`); } catch { denied = true; }
ok(denied, '서버: 틀린 열쇠는 막힘');

// 화면: 불러오기와 표 그리기만 떼어 시험
const J = rd('js/ss-bulletin.js'), cut = (a, b) => { const i = J.indexOf(a), j = J.indexOf(b, i); if (i < 0 || j < 0) throw new Error(a); return J.slice(i, j); };
const w = new JSDOM('', { runScripts: 'outside-only' }).window;
w.R = { ctx: { isTeacher: true }, st: Object.keys(want).map((k) => ({ member_key: k, name: k, ss_role: '어린이', total: 1 })),
  tal: TAL.map(([member_key, submission_id, amount, mission_id, qt_streak_id]) => ({ member_key, submission_id, amount, mission_id, qt_streak_id })),
  sub: SUBS.map(([id, member_key, stype]) => ({ id, member_key, stype })) };
w.eval(`var S={date:'2027-01-03',talGroup:'어린이',talMode:'table'};function token(){return 1}function status(){}function addDays(){return 'x'}function md(x){return x}function esc(x){return String(x)}
function api(p){return Promise.resolve(p.indexOf('ss_context')>0?R.ctx:p.indexOf('ss_students')>0?R.st:p.indexOf('ss_talents')===0?R.tal:R.sub)}
` + cut('  var T = {', '  /* ── 그리기') + cut('  function talentHTML()', '  function lay2()') + ';window.X={loadTalents,talentRows,talentHTML,S};');
await w.X.loadTalents();
const rows = w.X.talentRows(), html = w.X.talentHTML();
ok(rows.every((r) => r.mission === want[r.name]), '화면: 서버와 같은 셈', rows);
ok(html.includes('미션 성공 3명') && (html.match(/>성공</g) || []).length === 3, '화면: 표와 요약에 성공 세 명', html);
console.log(fail ? `FAIL ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0);
