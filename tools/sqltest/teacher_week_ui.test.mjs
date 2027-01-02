// 이번 주 교사용 주보(2027-01-02) 화면 시험 — 가짜 자료만(jsdom).
//   빈 폴더에서 npm i jsdom 후 이 파일을 그 폴더로 복사해  node teacher_week_ui.test.mjs <저장소 경로>
import { JSDOM } from 'jsdom'; import fs from 'fs';
const ROOT = process.argv[2], src = fs.readFileSync(ROOT + '/js/teacher-res.js', 'utf8');
const tick = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log(c ? '  ok' : '  FAIL', m); };
const P = '2701_hk/01_주차별예배자료/';
const R = (id, title) => ({ id, category: 'teacher-ss', title, path: 'https://files.test/f/resources/u/' + id + '.pdf', size: 10 });
const rows = [R(1, P + '1과 가/2027년_1과_교사용_미로정답과진행안_20270103.pdf'), R(2, P + '1과 가/MIT/1과_MIT.pdf'), R(3, P + '2과 나/2027년_2과_교사용_정답_20270110.pdf'),
  R(4, P + '2과 나/2027년_2과_학생용_20270110.pdf'), R(5, '2702_hk/01_주차별예배자료/6과 다/2027년_6과_교사용_정답_20270207.pdf'), R(6, P + '2과 나/2027년_2과_교사용_정답_20270110.pptx')];
async function open({ ctx, teacher = true, admin = false, login = true, hash = '', now = '2027-01-02T09:00:00Z', list = rows }) {
  const dom = new JSDOM('<body><section class="page-hero"></section><section id="teacher"><div class="tr-area"><div id="teacherSS"></div></div><div class="tr-area"><div id="teacherYouth"></div></div></section></body>', { url: 'http://localhost/library.html' + hash, runScripts: 'dangerously' });
  const w = dom.window; w.SUPABASE_URL = 'https://x.supabase.co'; w.SUPABASE_ANON_KEY = 'k'; w.R2_UPLOAD_URL = 'https://files.test'; w.__m = [];
  if (login) w.localStorage.setItem('sb-x-auth-token', JSON.stringify({ access_token: 't', user: { id: 'u' } }));
  const t0 = Date.parse(now); w.Date.now = () => t0;
  w.ChurchUpload = { signUrls: async u => ({ [u[0]]: u[0].replace('/f/', '/p/') + '?s=1' }) };
  w.WPCYoram = { mount: (el, o) => { w.__m.push(o); return { destroy() { } }; } };
  w.fetch = async u => { const d = /admins/.test(u) ? (admin ? [{ uid: 'u' }] : []) : /is_ss_teacher/.test(u) ? teacher : /ss_context/.test(u) ? ctx : /resources/.test(u) ? list : {}; return { ok: true, status: 200, text: async () => JSON.stringify(d) }; };
  w.eval(src); await tick(60); return w;
}
const E = { isTeacher: true, dept: '유초등부' };
let w = await open({ ctx: E });
ok(w.__m.length === 1 && /\/p\/.*\/1\.pdf\?s=1$/.test(w.__m[0].url), '토요일: 내일(1월 3일) 교사용을 서명 주소로 편다');
ok(w.document.querySelector('.page-hero').nextElementSibling.id === 'teacherWeek', '자료실로 들어오면 맨 위');
w.document.querySelector('.tr-open').click(); ok(w.__m.length === 1, '폴더를 열어도 다시 펴지 않음');
w = await open({ ctx: E, hash: '#teacher' }); ok(w.document.querySelector('#teacher #teacherWeek'), '교사자료실로 들어오면 그 안');
w = await open({ ctx: E, now: '2027-01-03T14:00:00Z' }); ok(/\/1\.pdf/.test(w.__m[0].url), '주일 밤 11시: 아직 그 주 것');
w = await open({ ctx: E, now: '2027-01-03T15:30:00Z' }); ok(/\/3\.pdf/.test(w.__m[0].url), '월요일: 다음 주일 것(학생용 · PPT 는 고르지 않음)');
w = await open({ ctx: E, now: '2027-02-05T00:00:00Z' }); ok(/\/5\.pdf/.test(w.__m[0].url), '2월: 2702 폴더');
w = await open({ ctx: E, now: '2027-01-13T00:00:00Z' }); ok(!w.__m.length && /1월 17일 주일 교사용 주보가 아직/.test(w.document.body.textContent), '없는 주: 지난 것 대신 안내');
w = await open({ ctx: { isTeacher: true, dept: '유초등부,중등부' } }); ok(w.__m.length === 1, '두 부서 담당도 봄');
w = await open({ ctx: { isTeacher: true, dept: '고등부' } }); ok(!w.document.getElementById('teacherWeek') && w.document.querySelector('.tr-box'), '고등부 교사: 주보 칸 없음, 자료실은 그대로');
w = await open({ ctx: { isTeacher: true, dept: '' } }); ok(!w.document.getElementById('teacherWeek'), '담당 부서 없는 교사: 없음');
w = await open({ ctx: { isTeacher: false, dept: '' }, teacher: false }); ok(!w.document.getElementById('teacherWeek'), '교인: 없음');
w = await open({ login: false }); ok(!w.document.getElementById('teacherWeek'), '로그인 전: 없음');
w = await open({ admin: true }); ok(w.__m.length === 1, '관리자: 봄');
console.log(fail ? 'FAIL ' + fail : 'PASS'); process.exit(fail ? 1 : 0);
