// 지출결의서 「저장하기」 · 따로 출력 · 「지출에 적용하기」 · 받는 분별 지급 합계(2026-12-25) 화면 시험 — 가짜 자료만(jsdom).
//   이름 · 계좌 · 금액은 모두 지어낸 것.
//   빈 폴더에서 npm i jsdom 후 이 파일을 그 폴더로 복사해
//   node fin_petition_apply_ui.test.mjs <저장소 경로>
//   보는 것(js/finance-weekly.js · js/fin-transfers.js):
//     · 결의서 화면에 「저장하기」가 있고, 누르면 기다리지 않고 저장한다(고친 것이 없으면 다시 쓰지 않는다 · 실패하면 다시 누를 수 있다)
//     · 결의서 · 재정보고서 화면 모두 「지출결의서 인쇄」「재정보고서 인쇄」「일괄 출력」이 있고 저마다 자기 쪽만 찍는다
//     · 「지출에 적용하기」는 먼저 저장한 뒤 그 주일로 적용 창을 연다 · 화면에 「아직 적용하지 않은 것」이 나온다
//     · 받는 분마다 합계와 계좌가 화면 표와 인쇄 쪽에 나온다(비고 마지막 낱말 · 청원 계좌 · 계좌 장부)
//     · 계좌 장부를 읽지 못해도(파일이 안 와도) 결의서 화면은 그려진다
import { JSDOM } from 'jsdom'; import fs from 'fs';
const ROOT = process.argv[2];
const src = f => fs.readFileSync(ROOT + '/js/' + f, 'utf8');
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
const wait = async n => { for (let i = 0; i < n; i++) await tick(); };
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };

const SUN = '2026-12-27';
const B = (code, name, b) => ({ '계정코드': code, '계정이름': name, '구분': '지출', '예산': b });
const budget = [B('5010000', '사무 관리비', 0), B('5010100', 'AI 구독료', 1800000), B('5010200', '사무용품비', 300000), B('5020000', '교육비', 0), B('5020100', '교재비', 2100000)];
const saved = () => ({ at: '2026-12-25 10:31', over: {}, order: [], rows: [
  { k: 'k1', src: 'm', gwan: '사무 관리비', hang: 'AI 구독료', text: 'AI 구독료', amount: 150000, note: '담임목사' },
  { k: 'k2', src: 'm', gwan: '사무 관리비', hang: '사무용품비', text: '주보', amount: 180000, note: '담임목사' },
  { k: 'k3', src: 'm', gwan: '교육비', hang: '교재비', text: '공과 교재', amount: 50000, note: '교육부 가짜갑' },
  { k: 'k4', src: 'm', gwan: '교육비', hang: '교재비', text: '간식', amount: 20000, note: '' }] });
const online = [{ id: 11, status: 'approved', week_sunday: SUN, dept: '교육부', requester_name: '가짜갑', gwan: '교육비', hang: '교재비', item: '큐티 교재', amount: 90790, receipts: [], pay_bank: '농협', pay_account: '302-0000-1111-22', pay_holder: '가짜갑' }];
const BOOK = [{ name: '담임목사', bank: '농협', account_no: '351-0000-2222-33', holder: '가짜목사' }, { name: '가짜갑', bank: '농협', account_no: '302-0000-1111-22', holder: '가짜갑' }];

function make(view, o) {
  o = o || {};
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="panel"></div></body></html>', { url: 'http://localhost/finance.html', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window; w.__alerts = []; w.__printed = [];
  w.confirm = () => true; w.alert = m => { w.__alerts.push(String(m)); }; w.console.log = () => { };
  Object.defineProperty(w.HTMLImageElement.prototype, 'complete', { get: () => true });   // jsdom 은 그림을 읽지 않는다 → 인쇄가 로고를 기다리지 않게
  w.print = () => { const h = w.document.getElementById('wkPrintHost'); w.__printed.push({ land: h.querySelectorAll('.wk-land').length, pet: h.querySelectorAll('.wk-pet').length }); };
  w.SUPABASE_URL = 'https://abcd.supabase.co'; w.SUPABASE_ANON_KEY = 'anon';
  w.localStorage.setItem('sb-abcd-auth-token', JSON.stringify({ access_token: 'tok' }));
  w.fetch = url => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(/fin_payee_book/.test(String(url)) ? BOOK : [])) });
  if (!o.noBook) w.eval(src('fin-transfers.js'));   // noBook: 장부 파일이 끝내 오지 않는 경우(jsdom 은 바깥 스크립트를 읽지 않는다)
  w.eval(src('finance-weekly.js'));
  const calls = [], saves = [], auto = [];
  const settings = { recurring_claims: '[]' }; settings['petition_' + SUN] = JSON.stringify(o.saved || saved());
  const X = {
    view, M: { settings, vouchers: [], budget, accounts: [] },
    fy: () => 2027, fyRange: () => ({ from: '2026-12-01', to: '2027-11-30' }), carryInfo: () => ({ value: 0, from: '2026-12-01' }), balanceBefore: () => 0,
    fmtD: d => String(d || '').slice(0, 10), today: () => '2026-12-25', won: n => (Number(n) || 0).toLocaleString('ko-KR'),
    esc: s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    call: (a, p) => {
      calls.push({ a, p });
      if (a === 'listPetitions') return Promise.resolve({ ok: true, rows: online });
      if (a === 'settingHistory') return Promise.resolve({ ok: true, hist: [], current: { value: settings['petition_' + SUN] } });
      if (a === 'listWeekExpenses') return Promise.resolve({ ok: true, rows: o.have || [] });
      return Promise.resolve({ ok: true });
    },
    save: (k, v) => { saves.push({ k, v }); if (w.__failSave) return Promise.reject(new Error('시험용 실패')); settings[k] = v; return Promise.resolve({ ok: true }); },
    load: () => Promise.resolve(),
    autoExpense: (sun, after, opt) => { auto.push({ sun, opt, savesBefore: saves.length }); }
  };
  w.FinWeekly.setWeek(SUN);
  w.FinWeekly.render(w.document.getElementById('panel'), X);
  return { w, d: w.document, X, calls, saves, auto, settings };
}
const txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
const input = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };

// ── 1) 저장하기 ──
{
  const { w, d, saves, settings } = make('petition');
  await wait(10);
  const btns = d.querySelectorAll('[data-savenow]');
  ok(btns.length === 2 && txt(btns[0]) === '저장하기', '결의서 화면에 「저장하기」 단추(위 · 아래)');
  btns[0].click(); await wait(3);
  ok(saves.length === 0 && txt(d.querySelector('[data-savenow]')) === '저장되어 있습니다', '고친 것이 없으면 다시 쓰지 않음(저장되어 있습니다)');
  input(w, d.querySelector('tr[data-key="k1"] input[data-k=amount]'), '160,000');
  d.querySelector('[data-savenow]').click();
  ok(saves.length === 1, '고치고 누르면 기다리지 않고 바로 저장(0.8초 저절로 저장을 기다리지 않음)');
  await wait(3);
  ok(JSON.parse(settings['petition_' + SUN]).rows[0].amount === 160000, '고친 금액이 저장됨');
  ok(/^저장됨 /.test(txt(d.querySelector('.wk-st'))) && txt(d.querySelector('[data-savenow]')) === '저장했습니다', '「저장됨 시각」 · 단추에 「저장했습니다」');
  await tick(1000);
  ok(saves.length === 1, '바로 저장한 뒤 저절로 저장이 한 번 더 나가지 않음');
  // 실패 → 다시 누르면 저장
  w.__failSave = true; input(w, d.querySelector('tr[data-key="k1"] input[data-k=amount]'), '150,000');
  d.querySelector('[data-savenow]').click(); await wait(4);
  ok(w.__alerts.some(a => /저장하지 못했습니다/.test(a)) && !d.querySelector('[data-savenow]').disabled, '저장 실패: 알림 · 단추는 다시 누를 수 있음');
  w.__failSave = false; d.querySelector('[data-savenow]').click(); await wait(4);
  ok(JSON.parse(settings['petition_' + SUN]).rows[0].amount === 150000, '다시 누르면 저장됨');
}

// ── 2) 따로 출력 ──
for (const view of ['petition', 'report']) {
  const { w, d } = make(view);
  await wait(10);
  const lab = id => txt(d.getElementById(id));
  ok(/지출결의서 인쇄/.test(lab('wkPrintPet')) && /재정보고서 인쇄/.test(lab('wkPrint')) && /일괄 출력/.test(lab('wkPrintAll')), view + ' 화면: 지출결의서 인쇄 · 재정보고서 인쇄 · 일괄 출력');
  const land = d.querySelectorAll('.wk-page.wk-land').length, pet = d.querySelectorAll('.wk-page.wk-pet').length;
  for (const id of ['wkPrintPet', 'wkPrint', 'wkPrintAll']) { d.getElementById(id).click(); await tick(200); }
  const p = w.__printed;
  ok(p.length === 3 && p[0].land === 0 && p[0].pet === pet && pet >= 1, view + ': 지출결의서 인쇄 = 결의서 쪽만(' + JSON.stringify(p[0]) + ')');
  ok(p[1] && p[1].land === land && p[1].pet === 0 && land >= 2, view + ': 재정보고서 인쇄 = 보고서 쪽만(' + JSON.stringify(p[1]) + ')');
  ok(p[2] && p[2].land === land && p[2].pet === pet, view + ': 일괄 출력 = 모두');
  ok(!!d.getElementById('wkApply') === (view === 'petition'), view + ': 「지출에 적용하기」는 결의서 화면에만');
}

// ── 3) 지출에 적용하기 · 적용 상태 ──
{
  const have = [{ '전표ID': 'E1', '일자': SUN, '계정': 'AI 구독료', '금액': 150000, '적요': 'AI 구독료', '헌금자': '담임목사', '연결': 'wk:' + SUN + '|k1' }];
  const { w, d, saves, auto, calls } = make('petition', { have });
  await wait(10);
  ok(/아직 지출에 적용하지 않은 것이 4건/.test(txt(d.getElementById('wkLed'))), '상태 줄: 아직 적용하지 않은 것 4건(5줄 가운데 1줄은 이미 전표)');
  ok(calls.filter(c => c.a === 'listWeekExpenses').length === 1 && calls.filter(c => c.a === 'listWeekExpenses')[0].p.from === SUN, '그 주 지출 전표는 화면을 열 때 한 번만 읽음');
  input(w, d.querySelector('tr[data-key="k1"] input[data-k=amount]'), '170,000'); await tick(400);
  ok(/적용하지 않은 것이 5건/.test(txt(d.getElementById('wkLed'))) && /고칠 것 1/.test(txt(d.getElementById('wkLed'))), '금액을 고치면 상태 줄이 따라 바뀜(고칠 것 1)');
  ok(calls.filter(c => c.a === 'listWeekExpenses').length === 1, '고치는 동안 서버를 다시 부르지 않음');
  const n0 = saves.length;
  d.getElementById('wkApply').click(); await wait(4);
  ok(auto.length === 1 && auto[0].sun === SUN && auto[0].savesBefore === n0 + 1, '적용하기: 먼저 결의서를 저장한 뒤 그 주일로 적용 창을 엶');
  ok(auto[0].opt && /적용/.test(auto[0].opt.title) && auto[0].opt.go === '적용', '적용 창 제목 · 단추 글');
  // 저장하지 못하면 적용하지 않는다
  w.__failSave = true; input(w, d.querySelector('tr[data-key="k1"] input[data-k=amount]'), '180,000');
  d.getElementById('wkApply').click(); await wait(4);
  ok(auto.length === 1 && !d.getElementById('wkApply').disabled, '저장하지 못하면 적용 창을 열지 않음');
  // 계산만 따로: 이미 들어간 전표 · 고칠 것 · 새로 넣을 것
  w.__failSave = false;
  const m2 = make('petition', { have }); await wait(10);
  const P = await m2.w.FinWeekly.planWeek(m2.X, SUN);
  ok(P.same.length === 1 && P.add.length === 4 && !P.upd.length && !P.del.length, 'planWeek: 이미 1 · 새로 4 (금액 없는 줄 · 계정 없는 줄은 없음)');
}

// ── 4) 받는 분별 지급 합계 ──
{
  const { d } = make('petition');
  await wait(10);
  const rows = [...d.querySelectorAll('#wkPayG tbody tr')].map(tr => [...tr.children].map(txt));
  const by = n => rows.find(r => r[0].indexOf(n) === 0);
  ok(rows.length === 3, '받는 분 3곳으로 묶임: ' + rows.map(r => r[0]).join(' / '));
  ok(by('담임목사') && by('담임목사')[2] === '330,000' && /351-0000-2222-33/.test(by('담임목사')[3]), '담임목사 2건 330,000 · 장부 계좌');
  ok(by('가짜갑') && /2건/.test(by('가짜갑')[0]) && by('가짜갑')[2] === '140,790' && /302-0000-1111-22 \(예금주 가짜갑\)/.test(by('가짜갑')[3]), '「교육부 가짜갑」 + 온라인 청원 → 가짜갑 2건 140,790 · 계좌 한 번만');
  ok(rows.some(r => /받는 분을 적지 않음/.test(r[0]) && r[2] === '20,000' && /계좌 없음/.test(r[3])), '비고가 빈 줄: 받는 분을 적지 않음 · 계좌 없음');
  ok(txt(d.querySelector('#wkPayG tfoot')).replace(/[^\d,]/g, '') === '490,790' && txt(d.getElementById('wkPetSum')) === '490,790', '받는 분별 합계의 합 = 결의서 합계');
  const pays = [...d.querySelectorAll('.wk-page.wk-pet .pays div')].map(txt);
  ok(/받는 분별 지급 내역/.test(txt(d.querySelector('.wk-page.wk-pet .pays b'))) && pays.length === 3, '인쇄 쪽: 받는 분별 지급 내역 3줄');
  ok(pays.some(p => /담임목사 2건\s*330,000원\s*농협 351-0000-2222-33/.test(p)), '인쇄 쪽: 담임목사 합계 · 계좌 — ' + pays[0]);
  ok(d.querySelectorAll('.wk-page.wk-pet:not(.wk-rcp)').length === 1, '결의서는 한 쪽');
}

// ── 5) 계좌 장부 파일이 오지 않아도 화면은 그려진다 ──
{
  const { d } = make('petition', { noBook: true });
  await wait(10);
  ok(d.querySelectorAll('.wk-page.wk-pet').length >= 1 && d.querySelectorAll('[data-savenow]').length === 2, '장부 없이도 결의서 화면 · 인쇄 쪽이 그려짐');
  const rows = [...d.querySelectorAll('#wkPayG tbody tr')].map(tr => [...tr.children].map(txt));
  ok(rows.some(r => r[0].indexOf('가짜갑') === 0 && /302-0000-1111-22/.test(r[3])), '장부가 없어도 청원에 적힌 계좌는 나옴');
}

// ── 6) 마이너스 줄 · 선지급 완료 (2026-12-27) ──
{
  const row = (k, text, amount, note, x) => Object.assign({ k, src: 'm', gwan: '사무 관리비', hang: '사무용품비', text, amount, note }, x);
  const pick = (d, n) => { const r = [...d.querySelectorAll('#wkPayG tbody tr')].map(tr => [...tr.children].map(txt)).find(r => r[0].indexOf(n) === 0); return r || []; };
  const openPay = async (w, d) => {   // 「지급 완료로 적기」 → 창에 넘어간 줄을 본다
    let got = null; w.FinTransfers.queueDialog = q => { got = q; };
    d.getElementById('wkPayDone').click(); await wait(2); return got;
  };
  const toggle = (w, el, on) => { el.checked = on; el.dispatchEvent(new w.Event('change', { bubbles: true })); };

  // 마이너스 줄
  const A = make('petition', { saved: { at: '', over: {}, order: [], rows: [row('a1', '주보', 180000, '담임목사'), row('a2', '선물', 800000, '담임목사'), row('a3', '선물 지급함', -800000, '담임목사')] } });
  A.X.today = () => SUN; await wait(10);
  ok(pick(A.d, '담임목사')[2] === '180,000' && /3건/.test(pick(A.d, '담임목사')[0]), '마이너스 줄이 받는 분별 합계에서 빠짐: ' + pick(A.d, '담임목사').slice(0, 3).join(' | '));
  ok(/담임목사 3건\s*180,000원/.test(txt(A.d.querySelector('.wk-page.wk-pet .pays'))), '인쇄 쪽도 마이너스 줄을 뺀 180,000원');
  ok(txt(A.d.querySelector('#wkPayG tfoot')).replace(/[^\d,]/g, '') === txt(A.d.getElementById('wkPetSum')), '받는 분별 합계의 합 = 결의서 합계');
  let q = await openPay(A.w, A.d);
  ok(q && q.rows.filter(r => r.payee === '담임목사').map(r => r.amount).join() === '180000' && q.held.length === 1, '송금 안내: 상쇄된 800,000원 줄은 보내지 않음');
  ok(A.d.querySelector('tr[data-key="a3"] [data-prel]').hidden && !A.d.querySelector('tr[data-key="a2"] [data-prel]').hidden, '마이너스 줄에는 선지급 칸이 없음');
  toggle(A.w, A.d.querySelector('tr[data-key="a2"] [data-pre]'), true); await wait(3);
  ok(/두 번 빠졌습니다/.test(pick(A.d, '담임목사')[1]), '선지급 표시 + 같은 금액 마이너스 줄: 두 번 빠졌다고 알림');
  // 일부만 뺀 줄
  const C = make('petition', { saved: { at: '', over: {}, order: [], rows: [row('c1', '가', 100000, '담임목사'), row('c2', '나', 300000, '담임목사'), row('c3', '일부 드림', -120000, '담임목사')] } });
  C.X.today = () => SUN; await wait(10);
  q = await openPay(C.w, C.d);
  const mine = q.rows.filter(r => r.payee === '담임목사');
  ok(mine.length === 2 && mine.reduce((a, r) => a + r.amount, 0) === 280000 && pick(C.d, '담임목사')[2] === '280,000' && mine.some(r => r.src === 'c2' && r.amount === 180000), '일부만 뺀 줄: 안내 합계 = 이체할 금액 280,000 (줄 열쇠 그대로)');

  // 선지급 완료 체크
  const S = make('petition', { saved: { at: '', over: {}, order: [], rows: [row('s1', '주보', 180000, '담임목사'), row('s2', '선물', 800000, '담임목사')] } });
  S.X.today = () => SUN; await wait(10);
  const rate0 = txt(S.d.querySelector('tr[data-key="s2"] td.rate')), sum0 = txt(S.d.getElementById('wkPetSum'));
  toggle(S.w, S.d.querySelector('tr[data-key="s2"] [data-pre]'), true); await wait(6);
  ok(pick(S.d, '담임목사')[2].startsWith('180,000') && /선지급 800,000 뺌/.test(pick(S.d, '담임목사')[2]), '선지급 줄은 이체할 금액에서 빠짐');
  ok(txt(S.d.querySelector('tr[data-key="s2"] td.rate')) === rate0 && txt(S.d.getElementById('wkPetSum')) === sum0, '결의서 합계 · 집행률은 그대로');
  ok(JSON.parse(S.settings['petition_' + SUN]).rows[1].prepaid === true, '표시가 결의서와 함께 저장됨');
  const page = txt(S.d.querySelector('.wk-page.wk-pet'));
  ok(/\[선지급\] 선물/.test(page) && /이체할 금액 합계\s*270,790원/.test(page), '인쇄 쪽: [선지급] 표시 · 이체할 금액 합계');
  toggle(S.w, S.d.querySelector('[data-preo="11"]'), true); await wait(6);
  ok(JSON.parse(S.settings['petition_' + SUN]).over[11].prepaid === true && pick(S.d, '가짜갑')[2].startsWith('0'), '온라인 청원도 선지급 표시 · 이체할 금액 0');
  ok(!/고침<\/span>/.test(S.d.querySelector('tr[data-o="11"]').innerHTML), '선지급 표시만으로는 청원에 「고침」이 붙지 않음');
  const P = await S.w.FinWeekly.planWeek(S.X, SUN);
  ok(P.add.length === 3, '지출 전표에는 선지급 줄도 그대로 들어감');
  q = await openPay(S.w, S.d);
  ok(q.rows.map(r => r.amount).join() === '180000' && q.held.length === 2 && q.held.every(h => h.why === '선지급 완료'), '송금 안내: 선지급 줄은 보내지 않음');
  toggle(S.w, S.d.querySelector('[data-preo="11"]'), false); toggle(S.w, S.d.querySelector('tr[data-key="s2"] [data-pre]'), false); await wait(6);
  const back = JSON.parse(S.settings['petition_' + SUN]);
  ok(!('prepaid' in back.rows[1]) && !back.over[11] && pick(S.d, '담임목사')[2] === '980,000', '끄면 처음대로');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
