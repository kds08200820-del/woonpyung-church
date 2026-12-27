// 재정부장 송금 안내(2026-12-13) 화면 시험 — 가짜 자료만(jsdom). 계좌는 모두 지어낸 것.
//   빈 폴더에서 npm i jsdom 후 이 파일을 그 폴더로 복사해
//   node fin_transfers_ui.test.mjs <저장소 경로>
//   보는 것: 권한 관리 「재정부장」(js/gyojeok.js) · 대시보드 카드 · 지급 완료 창 · 계좌 장부(js/fin-transfers.js)
//            · 지출결의서 「지급 완료로 적기」가 창을 여는지(js/finance-weekly.js)
import { JSDOM } from 'jsdom'; import fs from 'fs';
const ROOT = process.argv[2];
const src = f => fs.readFileSync(ROOT + '/js/' + f, 'utf8');
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
const wait = async n => { for (let i = 0; i < n; i++) await tick(); };
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };

function win(body, url) {
  const dom = new JSDOM('<!doctype html><html><head></head><body>' + (body || '') + '</body></html>', { url: url || 'http://localhost/dashboard.html', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window; w.__fetch = []; w.__asked = []; w.__alerts = [];
  w.confirm = m => { w.__asked.push(m); return true; }; w.alert = m => { w.__alerts.push(String(m)); }; w.prompt = () => w.__promptAnswer == null ? '' : w.__promptAnswer;
  w.console.log = () => { };
  w.SUPABASE_URL = 'https://abcd.supabase.co'; w.SUPABASE_ANON_KEY = 'anon';
  w.localStorage.setItem('sb-abcd-auth-token', JSON.stringify({ access_token: 'tok' }));
  return w;
}
// fetch 가짜: routes = { 'rpc/fin_transfer_list': body | fn(params, url) }
function stubFetch(w, routes) {
  w.fetch = (url, opt) => {
    const u = String(url).replace('https://abcd.supabase.co/rest/v1/', '');
    const body = opt && opt.body ? JSON.parse(opt.body) : null;
    w.__fetch.push({ u, body, method: (opt && opt.method) || 'GET' });
    const key = Object.keys(routes).find(k => u.startsWith(k));
    let v = key ? routes[key] : undefined;
    if (typeof v === 'function') v = v(body, u);
    if (v === undefined) return Promise.resolve({ ok: false, status: 404, text: () => Promise.resolve(JSON.stringify({ code: 'PGRST202', message: 'Could not find ' + u })) });
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(v)) });
  };
}
const calls = (w, k) => w.__fetch.filter(c => c.u.startsWith(k));

// ── 1) 권한 관리에 「재정부장」 ──────────────────────────────────────
{
  const base = { isAdmin: false, canFinance: false, canBroadcast: false, canAccompany: false, canPastor: false, canSession: false, canPetition: false, canTeach: false, ssRole: '' };
  async function open(users) {
    const w = win('<div id="gjRoot"></div>', 'http://localhost/gyojeok.html'); w.__calls = [];
    w.FINANCE_API_URL = 'x';
    const ans = { listAccess: { ok: true, users }, listGyojeok: { ok: true, members: [] }, listMatchRequests: { ok: true, requests: [] }, setWorshipRole: { ok: true } };
    w.WPF = { token: () => 't', call: (a, p) => { w.__calls.push([a, p]); const v = ans[a]; return v === undefined ? Promise.reject(new Error('404 ' + a)) : Promise.resolve(JSON.parse(JSON.stringify(v))); } };
    w.eval(src('gyojeok.js')); await wait(3);
    w.document.querySelector('.fin-tabs button[data-t="access"]').click(); await wait(5);
    return w;
  }
  const opts = tr => Array.from(tr.querySelectorAll('.role-add option')).map(o => o.textContent);
  const w = await open([{ ...base, uid: 'u1', name: '박부장', email: 'a@example.test', status: '정회원', canTreasurer: false }]);
  const r1 = w.document.querySelector('tr[data-uid="u1"]');
  ok(opts(r1).includes('재정부장'), '권한 추가 목록에 「재정부장」: ' + opts(r1).join(','));
  const sel = r1.querySelector('.role-add'); sel.value = 'canTreasurer'; sel.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(4);
  const c = w.__calls.filter(x => x[0] === 'setWorshipRole')[0];
  ok(c && c[1].targetUid === 'u1' && c[1].role === 'treasurer' && c[1].on === true, '재정부장을 고르면 setWorshipRole(role treasurer, on true)');
  ok(Array.from(r1.querySelectorAll('.fin-pill.role')).some(p => /재정부장/.test(p.textContent)), '준 뒤 「재정부장」 배지');
  const w2 = await open([{ ...base, uid: 'u1', name: '박부장', email: 'a@example.test', status: '정회원' }]);   // SQL 실행 전(칸 없음)
  ok(!opts(w2.document.querySelector('tr[data-uid="u1"]')).includes('재정부장'), 'SQL 실행 전에는 목록에 없음');
  ok(/재정부장<\/b>은 재정관리에서/.test(w.document.body.innerHTML), '도움말에 재정부장 설명');
}

// ── 2) 대시보드 카드 ────────────────────────────────────────────────
const P = (id, o) => Object.assign({ id, week_sunday: '2026-12-13', src: 'k' + id, payee: '', name: '', memo: '', hang: '', amount: 0, petition_id: null, bank: '', account_no: '', holder: '', from_book: false }, o);
const DATA = {
  ok: true, show: true, treasurer: true, admin: false, finance: false,
  pending: [
    P(1, { payee: '담임목사', memo: '구독료', hang: '프로그램', amount: 29600, bank: '가짜은행', account_no: '999-000-1111', holder: '가짜이름', from_book: true }),
    P(2, { payee: '담임목사', memo: '도서비', amount: 30000, bank: '가짜은행', account_no: '999-000-1111', holder: '가짜이름', from_book: true }),
    P(3, { payee: '원로목사', memo: '사례', amount: 100000 }),
    P(4, { src: 'o:7', payee: '중고등부 홍길동', name: '홍길동', memo: '간식', amount: 50000, petition_id: 7, bank: '테스트은행', account_no: '000-111-2222', holder: '홍길동' })
  ],
  done: [{ id: 9, week_sunday: '2026-12-06', payee: '구제선교위원회', name: '', memo: '선교비', amount: 70000, status: 'done', note: '', done_at: '2026-12-07T01:00:00Z', bank: '가짜은행', account_no: '123-456', holder: '위원회', done_by_name: '박부장' },
         { id: 8, week_sunday: '2026-12-06', payee: '전기', name: '', memo: '전기요금', amount: 50000, status: 'cancelled', note: '자동이체', done_at: '2026-12-07T01:00:00Z', bank: '', account_no: '', holder: '', done_by_name: '박부장' }]
};
{
  const w = win('<div id="myTransfers"></div>');
  stubFetch(w, { 'rpc/fin_transfer_list': DATA, 'rpc/fin_transfer_set': 2, 'rpc/fin_transfer_account': { ok: true, saved: true } });
  w.eval(src('fin-transfers.js'));
  const el = w.document.getElementById('myTransfers');
  w.FinTransfers.card(el, { data: JSON.parse(JSON.stringify(DATA)) });
  const grps = el.querySelectorAll('.ft-grp');
  ok(grps.length === 3, '받는 분별로 묶음 3개(담임목사 2줄 · 원로목사 · 홍길동)');
  ok(!el.querySelector('.ft-grp .ft-grp') && !el.querySelector('.ft-grp .ft-arch'), '묶음 칸이 겹치지 않음(송금 내역은 칸 밖)');
  ok(!el.querySelector('[data-f="holder"]').value, '예금주 칸은 비워 둠(직함을 예금주로 채우지 않음)');
  ok(/보낼 것 <b>4건<\/b> · 합계 <b>209,600원/.test(el.innerHTML), '보낼 것 4건 · 합계');
  const g1 = grps[0];
  ok(/담임목사/.test(g1.querySelector('.ft-top').textContent) && /59,600원/.test(g1.querySelector('.ft-top').textContent), '담임목사 두 줄 합계 59,600원');
  const toss = g1.querySelector('a[data-act="toss"]');
  ok(toss && toss.getAttribute('href') === 'supertoss://send?bank=' + encodeURIComponent('가짜은행') + '&accountNo=9990001111&amount=59600', '토스 링크: 은행 · 계좌(숫자) · 합계 금액');
  ok(/계좌 장부/.test(g1.querySelector('.ft-acct').textContent), '계좌 출처: 계좌 장부');
  ok(grps[1].querySelector('.ft-miss') && !grps[1].querySelector('a[data-act="toss"]'), '원로목사: 계좌 없음 → 계좌 적기 칸, 토스 단추 없음');
  ok(/청원 계좌/.test(grps[2].querySelector('.ft-acct').textContent), '청원 줄: 청원 계좌');
  ok(el.querySelectorAll('.ft-tbl tbody tr').length === 2 && /뺌/.test(el.querySelector('.ft-tbl').textContent), '송금 내역 2줄(송금 완료 · 뺌)');
  // 송금 완료(묶음 두 줄 한꺼번에)
  g1.querySelector('[data-act="done"]').click(); await wait(4);
  const sc = calls(w, 'rpc/fin_transfer_set')[0];
  ok(sc && JSON.stringify(sc.body.p_ids) === '[1,2]' && sc.body.p_status === 'done', '송금 완료 → fin_transfer_set([1,2], done)');
  ok(/59,600원을 보내셨습니까/.test(w.__asked[0] || ''), '송금 완료 전에 금액을 묻는다');
  ok(calls(w, 'rpc/fin_transfer_list').length === 1, '완료 뒤 다시 불러옴');
  // 계좌 적기(원로목사)
  const miss = el.querySelectorAll('.ft-grp')[1].querySelector('.ft-miss');
  miss.querySelector('[data-f="bank"]').value = '가짜은행'; miss.querySelector('[data-f="acct"]').value = '111-222-333'; miss.querySelector('[data-f="holder"]').value = '가짜원로';
  miss.querySelector('[data-act="acct"]').click(); await wait(4);
  const ac = calls(w, 'rpc/fin_transfer_account')[0];
  ok(ac && ac.body.p_id === 3 && ac.body.p_bank === '가짜은행' && ac.body.p_account === '111-222-333' && ac.body.p_holder === '가짜원로' && ac.body.p_save === true, '계좌 적기 → fin_transfer_account(장부에도)');
  // 빼기(까닭)
  w.__promptAnswer = '현금으로 드림';
  el.querySelectorAll('.ft-grp')[2].querySelector('[data-act="cancel"]').click(); await wait(4);
  const cc = calls(w, 'rpc/fin_transfer_set').find(c => c.body.p_status === 'cancelled');
  ok(cc && JSON.stringify(cc.body.p_ids) === '[4]' && cc.body.p_note === '현금으로 드림', '빼기 → cancelled + 까닭');
  // 한 줄만 빼기
  el.querySelectorAll('.ft-grp')[0].querySelector('[data-act="cancel1"]').click(); await wait(4);
  ok(calls(w, 'rpc/fin_transfer_set').some(c => c.body.p_status === 'cancelled' && JSON.stringify(c.body.p_ids) === '[1]'), '묶음 안 한 줄만 빼기');
  // 되돌리기
  el.querySelector('[data-act="undo"]').click(); await wait(4);
  ok(calls(w, 'rpc/fin_transfer_set').some(c => c.body.p_status === 'pending' && JSON.stringify(c.body.p_ids) === '[9]'), '내역에서 되돌리기 → pending');
  // 빈 칸으로 계좌 적기 → 막힘
  const before = calls(w, 'rpc/fin_transfer_account').length;
  const miss2 = el.querySelectorAll('.ft-grp')[1].querySelector('.ft-miss');
  miss2.querySelector('[data-f="bank"]').value = ''; miss2.querySelector('[data-act="acct"]').click(); await wait(2);
  ok(calls(w, 'rpc/fin_transfer_account').length === before && /모두 적어/.test(w.__alerts.slice(-1)[0] || ''), '은행이 비면 보내지 않음');
}
{ // 관리자(재정부장 아님) · 보낼 것 없음 → 그리지 않음 / 재정부장 · 보낼 것 없음 → 빈 안내
  const w = win('<div id="a"></div><div id="b"></div>');
  stubFetch(w, {}); w.eval(src('fin-transfers.js'));
  w.FinTransfers.card(w.document.getElementById('a'), { data: { ok: true, show: true, treasurer: false, admin: true, pending: [], done: [] } });
  ok(w.document.getElementById('a').innerHTML === '', '관리자 · 보낼 것 없음 → 카드 없음');
  w.FinTransfers.card(w.document.getElementById('b'), { data: { ok: true, show: true, treasurer: true, admin: false, pending: [], done: [] } });
  ok(/지금 보낼 것이 없습니다/.test(w.document.getElementById('b').textContent), '재정부장 · 보낼 것 없음 → 빈 안내');
  ok(w.FinTransfers._findBook([{ name: '홍길동', bank: 'x' }], '교육부  홍길동').name === '홍길동', '장부 찾기: 마지막 낱말');
}

// ── 3) 지급 완료 창 ─────────────────────────────────────────────────
{
  const w = win('', 'http://localhost/finance.html');
  let queued = null;
  stubFetch(w, {
    'fin_payee_book': [{ name: '담임목사', bank: '가짜은행', account_no: '999-000-1111', holder: '가짜이름' }],
    'fin_transfers': [{ src: 'kDone', status: 'done' }, { src: 'kSent', status: 'pending' }],
    'rpc/fin_transfers_queue': (b) => { queued = b; return { ok: true, added: b.p_items.length, updated: 0, skipped: 0 }; }
  });
  w.eval(src('fin-transfers.js'));
  let marked = 0, doneCb = 0;
  const rows = [
    { src: 'c:d1', payee: '담임목사', name: '담임목사', memo: '구독료', hang: '프로그램', amount: 29600 },
    { src: 'kA', payee: '원로목사', name: '원로목사', memo: '사례', amount: 100000 },
    { src: 'o:7', payee: '중고등부 홍길동', name: '홍길동', memo: '간식', amount: 50000, petition_id: 7, bank: '테스트은행', account_no: '000-111-2222', holder: '홍길동' },
    { src: 'kDone', payee: '구제선교위원회', name: '구제선교위원회', memo: '선교비', amount: 70000 },
    { src: 'kSent', payee: '전기', name: '전기', memo: '전기요금', amount: 40000 },
    { src: 'kZero', payee: '없음', memo: '0원', amount: 0 }
  ];
  const held = [{ src: 'kSent', payee: '담임목사', memo: '선물', amount: 800000, why: '선지급 완료' }];
  w.FinTransfers.queueDialog({ week: '2026-12-13', rows, held, onlineCount: 1, onlineSum: 50000, markPaid: () => { marked++; return Promise.resolve({ ok: true, count: 1 }); }, done: () => { doneCb++; } });
  await wait(5);
  const dlg = w.document.querySelector('.ft-dlg');
  const trs = dlg.querySelectorAll('tbody tr');
  ok(trs.length === 5, '0원 줄은 빼고 5줄');
  ok(/보내지 않는 줄: 담임목사 선물 800,000원 \(선지급 완료\).*앞서 보낸 송금 안내가 남아/.test(dlg.querySelector('[data-held]').textContent), '선지급 줄은 보내지 않는 줄로 보임 · 앞서 보낸 안내가 남으면 알림');
  const box = i => trs[i].querySelector('input[type=checkbox]');
  ok(box(0).checked && box(1).checked && box(2).checked, '새 줄은 기본으로 고름');
  ok(box(3).disabled && /송금 완료/.test(trs[3].textContent), '이미 송금 완료된 줄은 못 고름');
  ok(!box(4).checked && /이미 보냄/.test(trs[4].textContent), '이미 보낸 줄은 기본으로 끔');
  ok(/가짜은행 999-000-1111/.test(trs[0].textContent) && /계좌 장부/.test(trs[0].textContent), '담임목사: 장부 계좌가 보임');
  ok(/계좌 없음/.test(trs[1].textContent), '원로목사: 계좌 없음 안내');
  ok(/청원 계좌/.test(trs[2].textContent), '청원 줄: 청원 계좌');
  ok(/송금 안내 <b>3건<\/b> · 179,600원/.test(dlg.querySelector('[data-tot]').innerHTML), '고른 합계 3건 179,600원');
  box(1).checked = false; box(1).dispatchEvent(new w.Event('change'));
  ok(/2건<\/b> · 79,600원/.test(dlg.querySelector('[data-tot]').innerHTML), '끄면 합계가 바뀜');
  dlg.querySelector('[data-go]').click(); await wait(6);
  ok(marked === 1, '온라인 청원 지급 완료를 먼저 적음');
  ok(queued && queued.p_week === '2026-12-13' && queued.p_items.map(i => i.src).join(',') === 'c:d1,o:7', '고른 줄만 보냄(c:d1, o:7)');
  const o7 = queued && queued.p_items.find(i => i.src === 'o:7');
  ok(o7 && o7.petition_id === 7 && o7.account_no === '000-111-2222' && o7.name === '홍길동', '청원 줄은 청원 번호 · 계좌와 함께');
  ok(doneCb === 1 && !w.document.querySelector('.ft-dlg'), '끝나면 창이 닫히고 화면을 다시 그림');
  ok(/지급 완료로 적었습니다/.test(w.__alerts.join('\n')) && /송금 안내 2건/.test(w.__alerts.join('\n')), '끝 안내: 지급 완료 · 송금 안내 2건');
}
{ // SQL 실행 전(표 없음): 지급 완료만
  const w = win('', 'http://localhost/finance.html');
  stubFetch(w, {}); w.eval(src('fin-transfers.js'));
  let marked = 0;
  w.FinTransfers.queueDialog({ week: '2026-12-13', rows: [{ src: 'kA', payee: '원로목사', memo: '사례', amount: 1000 }], onlineCount: 1, onlineSum: 1000, markPaid: () => { marked++; return Promise.resolve({ ok: true, count: 1 }); } });
  await wait(5);
  const dlg = w.document.querySelector('.ft-dlg');
  ok(/SQL\(20261213_1300\) 실행 뒤/.test(dlg.textContent) && !dlg.querySelector('tbody'), 'SQL 전: 안내만 · 줄 목록 없음');
  dlg.querySelector('[data-go]').click(); await wait(5);
  ok(marked === 1 && !calls(w, 'rpc/fin_transfers_queue').length, 'SQL 전: 지급 완료만 적고 송금 안내는 보내지 않음');
}

// ── 4) 계좌 장부 ───────────────────────────────────────────────────
{
  const w = win('', 'http://localhost/finance.html');
  stubFetch(w, { 'fin_payee_book': [{ id: 1, name: '홍길동', bank: '테스트은행', account_no: '000-111-2222', holder: '홍길동', source: 'petition' }], 'rpc/fin_book_save': 5 });
  w.eval(src('fin-transfers.js'));
  let saved = 0;
  w.FinTransfers.bookDialog({ extraNames: ['구제선교위원회', '교육부 홍길동'], onSaved: () => { saved++; } });
  await wait(5);
  const names = Array.from(w.document.querySelectorAll('.ft-dlg tr[data-name]')).map(t => t.getAttribute('data-name'));
  ok(names.join(',') === '담임목사,원로목사,홍길동,구제선교위원회', '장부 이름: 담임목사 · 원로목사 늘 보임 + 장부 + 결의서 비고(이미 찾히는 이름은 뺌): ' + names.join(','));
  const tr = w.document.querySelector('.ft-dlg tr[data-name="원로목사"]');
  ok(/계좌 없음/.test(tr.textContent), '원로목사: 계좌 없음 표시');
  tr.querySelector('[data-save]').click(); await wait(2);
  ok(!calls(w, 'rpc/fin_book_save').length && /모두 적어/.test(w.document.querySelector('.ft-dlg [data-msg]').textContent), '빈 칸이면 저장하지 않음');
  tr.querySelector('[data-f="bank"]').value = '가짜은행'; tr.querySelector('[data-f="acct"]').value = '111-222-333'; tr.querySelector('[data-f="holder"]').value = '가짜원로';
  tr.querySelector('[data-save]').click(); await wait(5);
  const bs = calls(w, 'rpc/fin_book_save')[0];
  ok(bs && bs.body.p_name === '원로목사' && bs.body.p_bank === '가짜은행' && bs.body.p_account === '111-222-333' && bs.body.p_holder === '가짜원로', '저장 → fin_book_save(원로목사, …)');
  ok(saved === 1, '저장 뒤 알림(onSaved)');
  const nw = w.document.querySelector('.ft-dlg tr[data-new]');
  nw.querySelector('[data-f="name"]').value = '새사람'; nw.querySelector('[data-f="bank"]').value = '가짜은행'; nw.querySelector('[data-f="acct"]').value = '555-666'; nw.querySelector('[data-f="holder"]').value = '새사람';
  nw.querySelector('[data-save]').click(); await wait(5);
  ok(calls(w, 'rpc/fin_book_save').some(c => c.body.p_name === '새사람'), '새 이름 더하기');
}

// ── 5) 지출결의서 「지급 완료로 적기」가 창을 연다 ─────────────────────
{
  const w = win('<div id="panel"></div>', 'http://localhost/finance.html');
  stubFetch(w, { 'fin_payee_book': [], 'fin_transfers': [] });
  w.eval(src('fin-transfers.js'));
  w.eval(src('finance-weekly.js'));
  const settings = { petition_2026_12_13: '' };
  const rowsSaved = { rows: [{ gwan: '목회비', hang: '원로목사', text: '사례', amount: 100000, note: '원로목사', k: 'kA' }, { gwan: '사무 관리비', hang: '전기', text: '전기요금', amount: 0, note: '', k: 'kZ' }], at: '', over: {}, order: [] };
  const X = {
    view: 'petition', M: { settings: { 'petition_2026-12-13': JSON.stringify(rowsSaved), recurring_claims: '[]' }, vouchers: [], budget: [] },
    fy: () => 2027, fyRange: () => ({ from: '2026-12-01', to: '2027-11-30' }), carryInfo: () => ({ amount: 0, from: '2026-12-01' }), balanceBefore: () => 0,
    fmtD: d => String(d || '').slice(0, 10), today: () => '2026-12-14', won: n => (Number(n) || 0).toLocaleString('ko-KR'), esc: s => String(s == null ? '' : s),
    call: (a) => {
      if (a === 'listPetitions') return Promise.resolve({ ok: true, rows: [{ id: 7, status: 'approved', week_sunday: '2026-12-13', dept: '중고등부', requester_name: '홍길동', gwan: '교육비', hang: '중고등부', item: '간식', amount: 50000, receipts: [], paid_at: null, pay_bank: '테스트은행', pay_account: '000-111-2222', pay_holder: '홍길동' }] });
      return Promise.resolve({ ok: true });
    },
    save: () => Promise.resolve({ ok: true }), load: () => Promise.resolve()
  };
  void settings;
  let err = null;
  try { w.FinWeekly.state && (w.FinWeekly.state.sunday = '2026-12-13'); w.FinWeekly.render(w.document.getElementById('panel'), X); } catch (e) { err = e; }
  await wait(8);
  ok(!err, '지출결의서 화면이 그려짐' + (err ? ': ' + err.message : ''));
  const pd = w.document.getElementById('wkPayDone'), bk = w.document.getElementById('wkBook');
  ok(pd && bk, '「지급 완료로 적기」 · 「받는 사람 계좌」 단추');
  if (pd) {
    pd.click(); await wait(8);
    const dlg = w.document.querySelector('.ft-dlg');
    ok(!!dlg, '지급 완료 → 송금 안내 창이 열림');
    const txt = dlg ? dlg.textContent : '';
    ok(/원로목사/.test(txt) && /중고등부 홍길동/.test(txt) && /테스트은행 000-111-2222/.test(txt), '창에 결의서 줄 · 청원 계좌: ' + txt.slice(0, 120));
    ok(dlg && dlg.querySelectorAll('tbody tr').length === 2, '0원 줄은 창에서 빠짐');
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
