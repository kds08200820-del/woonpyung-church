// 대시보드 이번 주 미션: 연속 · 비연속 고르기(교사단)와 진행 표시(어린이) — jsdom · 가짜 서버
import { JSDOM } from 'jsdom'; import fs from 'fs';
const SRC = fs.readFileSync((process.argv[2] || '.') + '/js/dashboard.js', 'utf8').replace(/\r\n/g, '\n');
let fail = 0; const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); if (i < 0 || j < 0) throw new Error(a); return SRC.slice(i, j); };
const CODE = `var TODAY='2026-12-30', CALLS=[], SRV={};
function todayStr(){return TODAY;} function pad2(n){return String(n).padStart(2,'0');} function monthKey(d){return String(d||'').slice(0,7);}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');}
function certThumb(){return '';} function certRemoveFiles(){} function ssFlash(el,o,t){el.querySelector('#ssMsg').textContent=t;}
function brFetch(p,o){CALLS.push([p,o&&o.method,o&&o.body?JSON.parse(o.body):null]);var k=Object.keys(SRV).filter(function(x){return p.indexOf(x)===0;})[0];var v=SRV[k];if(v===undefined)v=[];if(o&&o.method==='POST'&&p==='ss_submissions'&&SRV.onAdd)SRV.onAdd(JSON.parse(o.body));return Promise.resolve(v);}
` + cut('  function ssWeekStartStr()', '  /* 현황판(공지)') + cut('  var TYPE_COLOR', '  // 인증샷 목록') + cut('  function likeBtnStyle', '  /* ================= 자녀들의 교회생활');
const dom = new JSDOM('<div id="t"><p id="ssMsg"></p><div id="ssMissionBox"></div></div><div id="c"></div>', { runScripts: 'outside-only', url: 'https://d.test/' });
const w = dom.window, $ = (s) => w.document.querySelector(s);
w.ChurchUpload = { isReady: () => true, upload: async () => ({ url: 'https://x.test/a.jpg', key: 'a' }), remove() {} };
w.eval(CODE + ';window.T={loadSsMission,loadMyCerts,ssMsProgress,SRV,CALLS};');
const { T } = w;

const pr = (days, seq, today = '2026-12-30') => T.ssMsProgress(days.map((d) => ({ sub_date: '2026-12-' + d })), 3, seq, today);
ok(pr([27, 29], false) === 2 && pr([27, 29], true) === 1 && pr([27, 28], true) === 0 && pr([28, 29, 30], true) === 3 && pr([27, 27], false) === 1, '세는 법이 서버와 같음');

// 교사단: 새 미션
T.SRV['ss_missions?select'] = [];
T.loadSsMission($('#t'), {}, { memberName: '가짜교사' }); await wait();
$('#ssMsAdd').click();
const mode = $('#ssMsMode'), set = (v) => { mode.value = v; mode.onchange(); };
ok($('#ssMsSeqWrap').style.display === 'none', '한 번에 하는 미션이면 연속 선택은 감춤');
set('pilsa'); ok($('#ssMsSeqWrap').style.display === '' && $('#ssMsDayWrap').style.display === '' && $('#ssMsSeq').value === '0', '필사 여러 번: 연속 · 비연속과 횟수가 나오고 기본은 비연속');
set('qt'); ok($('#ssMsSeqWrap').style.display === 'none', 'QT 7일은 늘 연속이라 감춤');
set('pilsa'); $('#ssMsTitle').value = '필사'; $('#ssMsAmt').value = '10'; $('#ssMsSave').click(); await wait();
const b1 = T.CALLS.filter((c) => c[1] === 'POST').pop()[2];
ok(b1.by_pilsa === true && b1.consecutive === false && b1.daily_days === 3 && b1.amount === 10 && b1.by_qt === false, '비연속 3회 · 10달란트로 저장', b1);
// 고치기: 연속으로
T.SRV['ss_missions?select'] = [{ id: 9, week_start: '2026-12-27', title: '필사', amount: 10, photo_count: 1, daily_days: 3, by_pilsa: true, consecutive: false }];
T.loadSsMission($('#t'), {}, {}); await wait();
ok(/필사 3회/.test($('#ssMissionBox').textContent) && /비연속/.test($('#ssMissionBox').textContent), '정한 미션에 비연속 표시', $('#ssMissionBox').textContent);
$('#ssMsEdit').click(); ok($('#ssMsMode').value === 'pilsa' && $('#ssMsSeq').value === '0', '수정 화면에 고른 값이 그대로');
$('#ssMsSeq').value = '1'; $('#ssMsSave').click(); await wait();
const b2 = T.CALLS.filter((c) => c[1] === 'PATCH').pop()[2]; ok(b2.consecutive === true && b2.by_pilsa === true, '연속으로 바꿔 저장', b2);

// 어린이: 비연속 필사
const rows = [{ id: 1, stype: '필사', sub_date: '2026-12-27', lesson: 1 }, { id: 2, stype: '필사', sub_date: '2026-12-29', lesson: 2 }, { id: 3, stype: '필사', sub_date: '2026-12-26', lesson: 9 }];
const ms = { id: 9, week_start: '2026-12-27', title: '말씀 필사 3회 하기!', amount: 10, photo_count: 1, daily_days: 3, by_pilsa: true, consecutive: false };
T.SRV['ss_submissions?select=*'] = rows; T.SRV['rpc/ss_current_mission'] = ms; T.SRV['rpc/ss_qt_streak_current'] = null;
T.SRV.onAdd = (b) => rows.unshift({ id: 4, stype: b.stype, sub_date: '2026-12-30', lesson: b.lesson });
T.loadMyCerts($('#c'), 'K', '가짜아이', null, {}); await wait();
ok(/2\/3회/.test($('#c').textContent) && /이어서 하지 않아도/.test($('#c').textContent), '지난주 것은 빼고 2/3회', $('#c').textContent.slice(0, 600));
const inp = $('#sscFile'); let clicked = 0; inp.click = () => { clicked++; };
$('#sscUpMs').click(); ok(clicked === 1 && /필사 인증 올리기/.test($('#sscUpMs').textContent), '미션 칸의 단추로 필사를 올림');
$('#sscLesson').value = '3'; Object.defineProperty(inp, 'files', { value: [new w.File(['x'], 'a.jpg', { type: 'image/jpeg' })] });
inp.onchange(); await wait(60);
const add = T.CALLS.filter((c) => c[0] === 'ss_submissions' && c[1] === 'POST').pop()[2];
ok(add.stype === '필사' && add.lesson === 3 && add.mission_id === undefined, '필사 인증으로 저장', add);
ok(/추가 달란트 10개 지급/.test($('#sscMsg').textContent), '3회째 안내가 다시 그린 뒤에도 남음', $('#sscMsg').textContent);
ok(/이번 주 미션 완료/.test($('#c').textContent) && !$('#sscUpMs') && $('#sscUpPil'), '완료 표시, 필사는 계속 올릴 수 있음');
// 어린이: 연속
Object.assign(ms, { consecutive: true }); rows.splice(0, 9, { id: 1, stype: '필사', sub_date: '2026-12-30', lesson: 1 }, { id: 2, stype: '필사', sub_date: '2026-12-28', lesson: 2 });
T.loadMyCerts($('#c'), 'K', '가짜아이', null, {}); await wait();
ok(/1\/3일/.test($('#c').textContent) && /오늘 인증 완료/.test($('#c').textContent) && /하루도 거르지 않고/.test($('#c').textContent), '연속: 거른 뒤에는 1일째', $('#c').textContent.slice(0, 600));
console.log(fail ? `실패 ${fail}` : '모두 통과');
process.exit(fail ? 1 : 0);
