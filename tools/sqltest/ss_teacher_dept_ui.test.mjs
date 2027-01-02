// 교사 대시보드 학생 명단 — 담당 부서부터 열리고 전체도 볼 수 있음(jsdom · 가짜 서버)
import { JSDOM } from 'jsdom'; import fs from 'fs';
const SRC = fs.readFileSync((process.argv[2] || '.') + '/js/dashboard.js', 'utf8').replace(/\r\n/g, '\n');
let fail = 0; const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); if (i < 0 || j < 0) throw new Error(a); return SRC.slice(i, j); };
const CODE = `var KIDS=[['가짜초','어린이',3],['가짜중','중학생',5],['가짜고','고등학생',0]].map(function(x){return {name:x[0],member_key:x[0]+'|',ss_role:x[1],total:x[2]};});
function esc(s){return String(s==null?'':s);} function won(n){return String(n);} function statCard(a,b){return '<i>'+a+b+'</i>';} function brFetch(){return Promise.resolve(KIDS);}
function ssTalentModal(el,c,m,s){window.OPENED=s.name;} function ssChildDetail(){} function ssItemManager(){} function ssBulkModal(el,c,m,list){window.BULK=list.map(function(x){return x.name;}).join();}
` + cut('  var SS_LEVELS', '  function loadSundaySchool') + cut('  function loadSsStudents', '  function ssTalentModal');
const w = new JSDOM('', { runScripts: 'outside-only', url: 'https://d.test/' }).window; w.eval(CODE + ';window.L=loadSsStudents;');
const open = async (dept, title) => { const e = w.document.createElement('div'); e.innerHTML = '<div id="ssStats"></div><div id="ssStudentsBox"></div>'; w.L(e, { dept, title }, {}); await new Promise((r) => setTimeout(r, 10)); return e; };
const names = (e) => [...e.querySelectorAll('.ss-st-name')].map((a) => a.textContent).join(), tab = async (e, v) => { [...e.querySelectorAll('.ss-lv-tab')].find((b) => b.dataset.lv === v).click(); await new Promise((r) => setTimeout(r, 10)); };
const a = await open('고등부'), b = await open('유초등부,중등부'), c = await open('');
ok(names(a) === '가짜고', '고등부 담당: 고등부만', names(a));
ok(names(b) === '가짜중,가짜초', '두 부서 담당: 두 부서', names(b));
ok(names(c) === '가짜고,가짜중,가짜초', '담당 없음: 전체', names(c));
ok(names(await open('중등부', '행정 간사')) === '가짜고,가짜중,가짜초', '행정 간사: 전체부터');
b.querySelector('#ssBulkBtn').click(); ok(w.BULK === '가짜초,가짜중', '일괄 지급도 보이는 부서만', w.BULK);
await tab(a, ''); ok(names(a) === '가짜고,가짜중,가짜초', '전체를 누르면 모두', names(a));
await tab(a, '중학생'); ok(names(a) === '가짜중', '중등부를 누르면 중등부', names(a));
a.querySelector('.ss-st-open').click(); ok(w.OPENED === '가짜중', '고른 학생의 내역이 열림', w.OPENED);
console.log(fail ? `실패 ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0);
