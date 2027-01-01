// 권한 관리 「+ 권한 추가」의 교사(2026-12-12) 화면 시험 — 가짜 자료만(jsdom).
//   빈 폴더에서 npm i jsdom 후 이 파일을 그 폴더로 복사해
//   node teacher_role_ui.test.mjs <저장소 경로>
//   보는 것: js/gyojeok.js 권한 관리 표 · js/teacher-res.js 교사 전용 안내 글
import { JSDOM } from 'jsdom'; import fs from 'fs';
const ROOT = process.argv[2];
const src = f => fs.readFileSync(ROOT + '/js/' + f, 'utf8');
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
const wait = async n => { for (let i = 0; i < n; i++) await tick(); };
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
function win() {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="gjRoot"></div></body></html>', { url: 'http://localhost/gyojeok.html', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window; w.__calls = []; w.__asked = []; w.confirm = m => { w.__asked.push(m); return true; }; w.alert = () => { }; w.console.log = () => { };
  return w;
}
function wpf(w, answers) {
  w.FINANCE_API_URL = 'x';
  w.WPF = {
    token: () => 't',
    call: (a, p) => {
      w.__calls.push([a, p]);
      const v = typeof answers[a] === 'function' ? answers[a](p) : answers[a];
      return v instanceof Error || v === undefined ? Promise.reject(v || new Error('404 ' + a)) : Promise.resolve(JSON.parse(JSON.stringify(v)));
    }
  };
}
const base = { isAdmin: false, canFinance: false, canBroadcast: false, canAccompany: false, canPastor: false, canSession: false, canPetition: false };
const NEW_USERS = [
  { ...base, uid: 'u1', name: '성도갑', email: 'u1@example.test', status: '정회원', canTeach: false, ssRole: '' },
  { ...base, uid: 'u2', name: '교사을', email: 'u2@example.test', status: '정회원', canTeach: true, ssRole: '' },
  { ...base, uid: 'u3', name: '부장병', email: 'u3@example.test', status: '정회원', canTeach: false, ssRole: '부장' },
  { ...base, uid: 'u4', name: '교사정', email: 'u4@example.test', status: '정회원', canTeach: false, ssRole: '교사' },
  { ...base, uid: 'u5', name: '어린이무', email: 'u5@example.test', status: '정회원', canTeach: false, ssRole: '어린이' },
];
async function open(users, extra) {
  const w = win();
  wpf(w, Object.assign({ listAccess: { ok: true, users }, listGyojeok: { ok: true, members: [] }, listMatchRequests: { ok: true, requests: [] }, setWorshipRole: { ok: true } }, extra || {}));
  w.eval(src('gyojeok.js')); await wait(3);
  w.document.querySelector('.fin-tabs button[data-t="access"]').click(); await wait(5);
  return w;
}
const row = (w, uid) => w.document.querySelector('tr[data-uid="' + uid + '"]');
const opts = (tr) => Array.from(tr.querySelectorAll('.role-add option')).map(o => o.textContent);
const pills = (tr) => Array.from(tr.querySelectorAll('.fin-pill.role')).map(p => p.firstChild.textContent);

{ // (가) 새 SQL 뒤: 「+ 권한 추가」에 교사가 있다
  const w = await open(NEW_USERS);
  const r1 = row(w, 'u1');
  ok(opts(r1).includes('교사'), '권한 추가 목록에 「교사」가 있음: ' + opts(r1).join(','));
  ok(opts(r1).indexOf('교사') === opts(r1).indexOf('반주자') + 1, '교사는 반주자 다음 자리');
  // 고르면 서버로 role=teacher, on=true
  const sel = r1.querySelector('.role-add'); sel.value = 'canTeach'; sel.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(4);
  const c = w.__calls.filter(x => x[0] === 'setWorshipRole')[0];
  ok(c && c[1].targetUid === 'u1' && c[1].role === 'teacher' && c[1].on === true, '교사를 고르면 setWorshipRole(role teacher, on true)');
  ok(pills(r1).includes('교사') && !opts(r1).includes('교사'), '준 뒤: 「교사」 배지가 생기고 목록에서 빠짐');
  ok(/교사 부여됨/.test(w.document.getElementById('gj_msg').textContent), '준 뒤: 「✓ 성도갑 · 교사 부여됨」 안내');
}
{ // (가-2) 식탁교제 담당(2026-12-24, 20261224_1000): SQL 뒤에만 목록에 있고 role=fellowship 으로 간다
  const w = await open([{ ...NEW_USERS[0], canFellowship: false }]); const r1 = row(w, 'u1');
  const sel = r1.querySelector('.role-add'); sel.value = 'canFellowship'; sel.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(4);
  const c = w.__calls.filter(x => x[0] === 'setWorshipRole')[0];
  ok(c && c[1].role === 'fellowship' && c[1].on === true && pills(r1).includes('식탁교제 담당'), '식탁교제 담당을 고르면 role fellowship · 배지가 생김');
  ok(!opts(row(await open(NEW_USERS), 'u1')).includes('식탁교제 담당'), 'SQL 실행 전에는 목록에 없음');
}
{ // (가-2-2) 인쇄실(2027-01-01): 주인에게만 보이고 setPrintRoom 으로 간다
  const w = await open(NEW_USERS, { printRoomAccess: { owner: true, read: true, me: 'u5', uids: ['u2'] }, setPrintRoom: { ok: true } }); const r1 = row(w, 'u1'), r2 = row(w, 'u2');
  ok(opts(r1).includes('인쇄실') && pills(r2).includes('인쇄실') && !opts(row(w, 'u5')).includes('인쇄실'), '주인: 인쇄실을 줄 수 있고, 받은 분은 배지, 주인 자신에게는 없음');
  const sel = r1.querySelector('.role-add'); sel.value = 'canPrint'; sel.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(4);
  r2.querySelector('.fin-pill.role[data-k="canPrint"] .role-x').click(); await wait(4);
  const c = w.__calls.filter(x => x[0] === 'setPrintRoom').map(x => x[1].targetUid + x[1].on).join();
  ok(c === 'u1true,u2false' && pills(r1).includes('인쇄실') && !pills(r2).includes('인쇄실'), '주기 · 빼기: ' + c);
  const w2 = await open(NEW_USERS, { printRoomAccess: { owner: false, read: false, me: 'u9', uids: [] } });
  ok(!opts(row(w2, 'u1')).includes('인쇄실') && !opts(row(await open(NEW_USERS), 'u1')).includes('인쇄실'), '다른 관리자 · SQL 전: 인쇄실이 안 보임');
}
{ // (가-3) 명단으로 권한 주기(2026-12-24, 성가대원)
  const U = NEW_USERS.map(u => ({ ...u, canChoir: u.uid === 'u2' })); U.push({ ...U[4], uid: 'u6' });
  const w = await open(U), $ = s => w.document.querySelector(s), names = $('#gbNames');
  ok($('#gbRole').value === 'canChoir' && $('#gbGo').disabled, '명단 상자: 성가대원이 골라져 있고 단추는 꺼짐');
  ok(!Array.from($('#gbRole').options).some(o => /관리자|재정권한/.test(o.textContent)), '관리자 · 재정권한은 명단으로 못 줌');
  names.value = '성도갑, 교사을,\n부장병, 어린이무, 없는이, 성도갑,'; names.oninput(); const t = $('#gbList').textContent;
  ok(/줄 분 2명: 성도갑, 부장병/.test(t) && /이미 있는 분 1명: 교사을/.test(t) && /직접 주실 분 1명: 어린이무/.test(t) && /없는 이름.*1명: 없는이/.test(t), '맞춰 보기: ' + t);
  ok(!w.__calls.some(x => x[0] === 'setWorshipRole'), '누르기 전에는 저장하지 않음');
  $('#gbGo').click(); await wait(6);
  const c = w.__calls.filter(x => x[0] === 'setWorshipRole').map(x => x[1]);
  ok(c.length === 2 && c.every(x => x.role === 'choir' && x.on === true) && c.map(x => x.targetUid).join() === 'u1,u3', '맞는 두 분에게만 role choir');
  ok(pills(row(w, 'u1')).includes('성가대원') && /2명에게 주었습니다/.test($('#gbMsg').textContent) && $('#gbGo').disabled, '배지가 생기고 결과 안내');
  const w2 = await open(U, { setWorshipRole: p => p.targetUid === 'u1' ? { ok: false, error: '거부' } : { ok: true } });
  w2.document.querySelector('#gbNames').value = '성도갑 부장병'; w2.document.querySelector('#gbNames').oninput(); w2.document.querySelector('#gbGo').click(); await wait(6);
  ok(/1명에게 주었습니다. 저장하지 못한 분: 성도갑/.test(w2.document.querySelector('#gbMsg').textContent) && !pills(row(w2, 'u1')).includes('성가대원'), '거부된 분은 이름을 알려 줌');
}
{ // (나) 이미 교사 권한이 있는 분: 배지의 × 로 뺀다
  const w = await open(NEW_USERS);
  const r2 = row(w, 'u2');
  ok(pills(r2).includes('교사') && !opts(r2).includes('교사'), '교사 권한 있는 분: 배지 · 목록에 없음');
  r2.querySelector('.fin-pill.role[data-k="canTeach"] .role-x').click(); await wait(4);
  const c = w.__calls.filter(x => x[0] === 'setWorshipRole')[0];
  ok(/교사’ 권한을 뺄까요/.test(w.__asked.join()) && c && c[1].role === 'teacher' && c[1].on === false, '× → 물어본 뒤 setWorshipRole(role teacher, on false)');
  ok(!pills(r2).includes('교사') && opts(r2).includes('교사'), '뺀 뒤: 배지 없어지고 목록에 다시 나옴');
}
{ // (다) 교적 직분으로 교사인 분: 뺄 수 없는 「교사(교적)」 표시, 교사는 따로 권하지 않음
  const w = await open(NEW_USERS);
  const r3 = row(w, 'u3'), r4 = row(w, 'u4'), r5 = row(w, 'u5');
  const s3 = r3.querySelector('.fin-pill.ss-role'), s4 = r4.querySelector('.fin-pill.ss-role');
  ok(s3 && s3.textContent === '교사(교적 · 부장)' && !s3.querySelector('.role-x'), '교적 부장: 「교사(교적 · 부장)」 · × 없음');
  ok(s4 && s4.textContent === '교사(교적)', '교적 교사: 「교사(교적)」');
  ok(!opts(r3).includes('교사') && !opts(r4).includes('교사'), '교적 교사 · 부장: 목록에 교사 없음');
  ok(!r5.querySelector('.fin-pill.ss-role') && opts(r5).includes('교사'), '교적 어린이: 교적 표시 없고 교사를 줄 수 있음');
}
{ // (라) 실패하면 배지를 그리지 않고 사유를 보인다
  const w = await open(NEW_USERS, { setWorshipRole: { ok: false, error: '알 수 없는 권한입니다.' } });
  const r1 = row(w, 'u1'), sel = r1.querySelector('.role-add');
  sel.value = 'canTeach'; sel.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(4);
  ok(!pills(r1).includes('교사') && opts(r1).includes('교사') && /알 수 없는 권한/.test(w.document.getElementById('gj_msg').textContent), '거부되면 배지 없음 · 사유 표시');
}
{ // (마) SQL 실행 전(canTeach · ssRole 없음): 교사를 목록에 내지 않는다(눌러도 저장 안 되는 단추를 감춤)
  const OLD = NEW_USERS.map(u => { const x = { ...u }; delete x.canTeach; delete x.ssRole; return x; });
  const w = await open(OLD);
  ok(!opts(row(w, 'u1')).includes('교사') && opts(row(w, 'u1')).includes('반주자') && !w.document.querySelector('.fin-pill.ss-role'), 'SQL 실행 전: 교사 없음 · 다른 권한은 그대로');
}
{ // (바) 도움말에 교사 설명
  const w = await open(NEW_USERS);
  ok(/<b>교사<\/b>는 자료실의 교사자료실/.test(w.document.getElementById('gjPanel').innerHTML), '권한 칸 설명에 교사 안내');
}
{ // (사) 교사자료실의 교사 전용 안내 — 권한을 부탁하라는 글
  const t = src('teacher-res.js');
  ok(/권한 관리에서 교사 권한을 받은 분/.test(t) && /교사 권한을 부탁해 주세요/.test(t), '교사자료실 안내 글: 교사 권한 받는 길을 알림');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
