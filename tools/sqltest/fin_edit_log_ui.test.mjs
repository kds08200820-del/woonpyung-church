// 재정 수정 기록 · 온라인 표시 · 재정보고서 보이기(2026-12-13) 화면 시험 — 가짜 자료만(jsdom). 이름 · 금액은 모두 지어낸 것.
//   빈 폴더에서 npm i jsdom 후 이 파일을 그 폴더로 복사해
//   node fin_edit_log_ui.test.mjs <저장소 경로>
//   보는 것: 헌금전표입력 · 일반전표입력 목록의 「고침 · 누가 · 언제」 · 「고친 · 지운 기록」 · 온라인 표시(js/finance.js)
//            지출결의서 줄마다 고친 기록 · 결의서 화면에 재정보고서 쪽 · 계정 없는 줄도 종이에(js/finance-weekly.js)
import { JSDOM } from 'jsdom'; import fs from 'fs'; import { createRequire } from 'module';
// 화면은 보는 사람 컴퓨터의 시각으로 적는다 → 한국 시각으로 고정(GitHub 자동 검사는 세계 표준시라 9시간 어긋났다, 2026-12-25)
process.env.TZ = 'Asia/Seoul';
const ROOT = process.argv[2];
const src = f => fs.readFileSync(ROOT + '/js/' + f, 'utf8');
// jsdom 안의 JSZip 은 비동기 차례(setImmediate 흉내)가 돌지 않아 멈춘다 → 저장소의 jszip.min.js 를 Node 쪽에서 불러 창에 넣는다
const JSZip = createRequire(import.meta.url)(ROOT + '/js/jszip.min.js');
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
const wait = async n => { for (let i = 0; i < n; i++) await tick(); };
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
function win(body, url) {
  const dom = new JSDOM('<!doctype html><html><head></head><body>' + (body || '') + '</body></html>', { url: url || 'http://localhost/finance.html', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window; w.__alerts = [];
  w.confirm = () => true; w.alert = m => { w.__alerts.push(String(m)); };
  w.console.log = () => { };
  if (!w.TextDecoder) w.TextDecoder = TextDecoder;   // 브라우저에는 다 있지만 jsdom 25 에는 없다 → .csv 를 못 읽었다
  return w;
}
const pad = n => String(n).padStart(2, '0');
const now = new Date(), TODAY = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());

// ── 1) 헌금전표입력 · 일반전표입력 목록 (finance.js) ──────────────────
{
  const w = win('<div id="finRoot"></div>');
  w.FINANCE_API_URL = 'x';
  const V = (id, o) => Object.assign({ '전표ID': id, '일자': TODAY, '구분': '수입', '종류': '헌금', '계정': '십일조', '예배': '주일 낮', '헌금자': '가짜' + id, '매칭키': '', '금액': 10000, '수단': '현금', '적요': '', '입력자': '', '입력일': '', '수정자': '', '수정일': '', '출처': '' }, o);
  const vouchers = [
    V('O1', {}),
    V('O2', { '수단': '통장', '출처': 'excel', '금액': 20000, '수정자': '최재정', '수정일': TODAY + 'T15:02:00+09:00' }),
    V('O3', { '적요': '봉투 스캔', '금액': 30000 }),
    V('O5', { '수단': '통장', '출처': 'bank', '적요': '모바일 입금: 가짜O5십일조', '금액': 40000 }),
    V('E7', { '구분': '지출', '종류': '일반', '계정': '비품비', '헌금자': '관리부', '수단': '계좌', '금액': 43000, '수정자': '김재정', '수정일': TODAY + 'T16:10:00+09:00' })
  ];
  const calls = [];
  w.WPF = {
    token: () => 'tok',
    call: (a, p) => {
      calls.push({ a, p });
      if (a === 'me') return Promise.resolve({ canFinance: true, isAdmin: true });
      if (a === 'masters') return Promise.resolve({ members: [], accounts: [{ '구분': '수입', '분류': '헌금', '계정명': '십일조', '계정코드': '1010100' }, { '구분': '지출', '분류': '시설관리비', '계정명': '비품비', '계정코드': '2060200' }], services: [{ name: '주일 낮' }] });
      if (a === 'getSettings') return Promise.resolve({ ok: true, settings: {}, at: {} });
      if (a === 'listVouchers') return Promise.resolve({ ok: true, vouchers });
      if (a === 'budget') return Promise.resolve({ ok: true, budget: [] });
      if (a === 'editLog') {
        if (p.ids) return Promise.resolve({ ok: true, rows: [
          { at: TODAY + 'T14:00:00+09:00', actor_name: '김재정', action: 'insert', row_id: 2, changes: null },
          { at: TODAY + 'T15:02:00+09:00', actor_name: '최재정', action: 'update', row_id: 2, changes: { amount: [10000, 20000], method: ['현금', '통장'] } }] });
        return Promise.resolve({ ok: true, rows: [
          { at: TODAY + 'T15:02:00+09:00', actor_name: '최재정', action: 'update', row_id: 2, changes: { amount: [10000, 20000] } },
          { at: TODAY + 'T15:30:00+09:00', actor_name: '최재정', action: 'delete', row_id: 9, changes: { category: '감사헌금', giver: '가짜아홉', amount: 50000, memo: '' } }] });
      }
      if (a === 'updateVoucher') return Promise.resolve({ ok: true });
      return Promise.resolve({ ok: true });
    }
  };
  let err = null;
  try { w.eval(src('finance.js')); } catch (e) { err = e; }
  await wait(10);
  ok(!err, 'finance.js 가 뜸' + (err ? ': ' + err.message : ''));
  const off = w.document.querySelector('[data-t="offering"]');
  ok(!!off, '헌금전표입력 메뉴');
  off && off.click(); await wait(12);
  const rows = [...w.document.querySelectorAll('#finPanel tbody tr')].filter(tr => tr.querySelector('.rowck'));
  ok(rows.length === 4, '그날 헌금 4줄: ' + rows.length);
  const r2 = rows.find(tr => tr.textContent.includes('가짜O2')), r1 = rows.find(tr => tr.textContent.includes('가짜O1')), r3 = rows.find(tr => tr.textContent.includes('가짜O3'));
  ok(r2 && r2.classList.contains('fin-onl-row') && /온라인/.test(r2.textContent) && /엑셀/.test(r2.textContent), '엑셀로 넣은 온라인 헌금: 파란 바탕 줄 · 「온라인」 · 「엑셀」');
  ok(r1 && !r1.classList.contains('fin-onl-row') && /현금/.test(r1.textContent), '현금 줄은 그대로 · 「현금」');
  ok(r3 && /봉투/.test(r3.textContent), '봉투 스캔 줄은 「봉투」');
  ok(/온라인<\/span> 2건 · 60,000원/.test(w.document.getElementById('finPanel').innerHTML), '위에 현금 · 온라인 건수 · 합계');
  const chg = r2 && r2.querySelector('.fin-chg');
  ok(chg && /고침 · 최재정/.test(chg.textContent) && /15:02/.test(chg.textContent), '고친 전표 옆에 「고침 · 최재정 · 시각」: ' + (chg && chg.textContent));
  ok(!r1.querySelector('.fin-chg'), '안 고친 전표에는 없음');
  chg && chg.click(); await wait(6);
  let dlg = w.document.querySelector('.fin-log');
  ok(dlg && /금액 10,000원 → 20,000원/.test(dlg.textContent) && /온라인\(통장\)/.test(dlg.textContent) && /넣음/.test(dlg.textContent), '누르면 무엇을 고쳤는지: ' + (dlg && dlg.textContent.slice(0, 160)));
  ok(calls.some(c => c.a === 'editLog' && c.p.tbl === 'offerings' && JSON.stringify(c.p.ids) === '["2"]'), '그 전표 기록만 불러옴');
  dlg && dlg.querySelector('[data-x]').click(); await wait(2);
  ok(!w.document.querySelector('.fin-log'), '닫기');
  const dayBtn = w.document.querySelector('#finPanel [data-daylog]');
  ok(!!dayBtn, '「고친 · 지운 기록」 단추');
  dayBtn && dayBtn.click(); await wait(6);
  dlg = w.document.querySelector('.fin-log');
  ok(dlg && /지움/.test(dlg.textContent) && /가짜아홉/.test(dlg.textContent) && /O9/.test(dlg.textContent), '그날 지운 전표도 보임');
  ok(calls.some(c => c.a === 'editLog' && c.p.day === TODAY && c.p.tbl === 'offerings'), '그날 기록을 날짜로 불러옴');
  dlg && dlg.querySelector('[data-x]').click();

  // 농협 거래내역 헌금은 수정 창에서 수단을 바꿀 수 없음(늘 온라인)
  const r5 = [...w.document.querySelectorAll('#finPanel tbody tr')].find(tr => tr.textContent.includes('가짜O5'));
  ok(r5 && /은행 파일/.test(r5.textContent) && r5.classList.contains('fin-onl-row'), '농협 거래내역 헌금: 「온라인 · 은행 파일」');
  r5.querySelector('[data-edit]').click(); await wait(3);
  let em = w.document.getElementById('ed_method');
  ok(em && em.disabled && em.value === '통장' && /늘 온라인/.test(w.document.getElementById('ed_bank').textContent), '수정 창: 수단이 온라인으로 잠김');
  em.disabled = false; em.value = '현금';   // 잠금을 풀어 현금으로 바꿔 보아도
  w.document.getElementById('ed_save').click(); await wait(4);
  let up5 = calls.filter(c => c.a === 'updateVoucher').pop();
  ok(up5 && up5.p.id === 'O5' && up5.p.voucher.method === '통장', '저장하면 수단은 온라인(통장) 그대로');
  // 선택 수정으로 현금을 골라도 농협 헌금은 온라인 그대로, 다른 줄만 현금
  off.click(); await wait(12);
  const ck = id => [...w.document.querySelectorAll('#finPanel .rowck')].find(c => c.value === id);
  ck('O1').checked = true; ck('O5').checked = true;
  w.document.querySelector('#finPanel [data-bulkedit]').click(); await wait(3);
  let lastConfirm = '';
  w.confirm = m => { lastConfirm = String(m); return true; };
  const bm = w.document.getElementById('be_method'); bm.value = '현금'; bm.dispatchEvent(new w.Event('change'));
  const nUp = calls.filter(c => c.a === 'updateVoucher').length;
  w.document.getElementById('be_go').click(); await wait(8);
  const ups = calls.filter(c => c.a === 'updateVoucher').slice(nUp);
  ok(/농협 거래내역으로 넣은 1건은 수단을 온라인 그대로/.test(lastConfirm), '선택 수정 확인 창에 「농협 1건은 온라인 그대로」');
  ok(ups.length === 2 && ups.find(u => u.p.id === 'O5').p.voucher.method === '통장' && ups.find(u => u.p.id === 'O1').p.voucher.method === '현금', '선택 수정: O1 은 현금, 농협 O5 는 온라인 그대로');
  w.confirm = () => true;
  const ov = [...w.document.body.children].find(x => x.querySelector && x.querySelector('#be_go')); ov && ov.remove();

  // 헌금전표엑셀입력에 농협 거래내역 엑셀을 넣으면 → 모바일헌금 집금내역(늘 온라인)으로
  w.JSZip = JSZip; w.eval(src('finance-mobile.js'));
  async function xlsx(rows) {
    const ss = [], idx = t => { let i = ss.indexOf(t); if (i < 0) { ss.push(t); i = ss.length - 1; } return i; };
    const L = 'ABCDEFGH';
    const sheet = '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
      rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((c, ci) => '<c r="' + L[ci] + (ri + 1) + '" t="s"><v>' + idx(String(c)) + '</v></c>').join('') + '</row>').join('') + '</sheetData></worksheet>';
    const sst = '<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + ss.map(t => '<si><t>' + t + '</t></si>').join('') + '</sst>';
    const z = new JSZip(); z.file('xl/sharedStrings.xml', sst); z.file('xl/worksheets/sheet1.xml', sheet);
    return await z.generateAsync({ type: 'arraybuffer' });
  }
  async function putBulk(name, buf) {
    w.document.querySelector('[data-t="bulk"]').click(); await wait(6);
    const inp = w.document.getElementById('b_file');
    const f = new w.File([buf], name);
    const ab = buf instanceof ArrayBuffer ? buf : new TextEncoder().encode(buf).buffer;
    f.arrayBuffer = () => Promise.resolve(ab);   // Node 쪽 ArrayBuffer 로(JSZip 이 알아보게)
    Object.defineProperty(inp, 'files', { configurable: true, value: [f] });
    inp.dispatchEvent(new w.Event('change')); await wait(25);
  }
  await putBulk('농협거래내역.xlsx', await xlsx([['입출금거래내역조회'], ['거래일시', '출금금액', '입금금액', '잔액', '거래내용', '거래기록사항'], ['2026/12/13 10:21:33', '0', '50,000', '150,000', '폰카카오', '가짜갑십일조']]));
  let fp = w.document.getElementById('finPanel');
  ok(!!fp.querySelector('#mb_onl') && /모두 「온라인」/.test(fp.querySelector('#mb_onl').textContent), '농협 엑셀 → 모바일헌금 집금내역 화면으로 넘어감(「모두 온라인」 안내)');
  ok(/가짜갑십일조/.test(fp.querySelector('#mb_body').textContent), '넘어간 파일을 그 화면이 바로 읽음');
  let lastC = ''; w.confirm = m => { lastC = String(m); return true; };
  const nB = calls.filter(c => c.a === 'addVouchersBulk').length;
  fp.querySelector('#mb_go').click(); await wait(6);
  const addB = calls.filter(c => c.a === 'addVouchersBulk').slice(nB).pop();
  ok(/온라인 헌금 전표/.test(lastC), '확인 창: 「온라인 헌금 전표로 넣을까요?」');
  ok(addB && addB.p.vouchers.length === 1 && addB.p.vouchers[0].method === '통장' && addB.p.vouchers[0].source === 'bank' && addB.p.vouchers[0].account === '십일조', '넣을 때 수단 온라인(통장) · 출처 은행 파일');
  w.confirm = () => true;
  // .csv(웹 표 · 예전 .xls 와 같이 은행 파일 형식)도 그 화면으로
  await putBulk('거래내역.csv', '거래일자,입금액,기재내용\n2026-12-13,30000,가짜을감사\n');
  fp = w.document.getElementById('finPanel');
  ok(!!fp.querySelector('#mb_onl') && /가짜을감사/.test(fp.querySelector('#mb_body').textContent), '.csv 거래내역도 모바일헌금 화면으로');
  // 헌금자 리스트 엑셀은 그대로 헌금전표엑셀입력에서(수단을 고르게)
  await putBulk('헌금자리스트.xlsx', await xlsx([['헌금자 리스트'], ['십일조'], ['가짜병', '10,000']]));
  fp = w.document.getElementById('finPanel');
  ok(!fp.querySelector('#mb_onl') && /가짜병/.test(fp.querySelector('#b_text').value) && /헌금자 리스트 인식/.test(fp.querySelector('#b_msg').textContent), '헌금자 리스트는 그대로 엑셀입력 화면에서');

  // 일반전표입력
  const ex = w.document.querySelector('[data-t="expense"]');
  ex && ex.click(); await wait(12);
  const erow = [...w.document.querySelectorAll('#finPanel tbody tr')].find(tr => tr.textContent.includes('관리부'));
  ok(erow && /고침 · 김재정/.test(erow.textContent), '지출 전표 옆에도 「고침 · 김재정」');
  ok(!!w.document.querySelector('#finPanel [data-daylog]'), '지출에도 「고친 · 지운 기록」');
  // 수정 창: 지출 수단(계좌)이 그대로 남아야 고치지 않은 수단이 기록되지 않는다
  const eb = erow && erow.querySelector('[data-edit]');
  eb && eb.click(); await wait(4);
  const ms = w.document.getElementById('ed_method');
  ok(ms && ms.value === '계좌', '지출 수정 창: 수단 「계좌」 그대로(예전에는 현금으로 바뀌어 저장됨)');
  w.document.getElementById('ed_save').click(); await wait(4);
  const up = calls.filter(c => c.a === 'updateVoucher').pop();
  ok(up && up.p.voucher.method === '계좌', '그대로 저장하면 수단은 계좌');
}

// ── 2) 지출결의서 · 재정보고서 (finance-weekly.js) ──────────────────
const B = (code, name, b) => ({ '계정코드': code, '계정이름': name, '구분': '지출', '예산': b });
const budget = [B('2060000', '시설관리비(시설 유지보수비)', 7500000), B('2060200', '비품비', 3000000), B('2060500', '시설관리비', 2000000),
  B('2030000', '관리비', 0), B('2030100', '차량유지비', 3600000)];
const onlineRows = [
  { id: 8, status: 'approved', week_sunday: '2026-12-13', dept: '방송실', requester_name: '가짜갑', gwan: '시설관리비(시설 유지보수비)', hang: '비품비', item: 'HDMI', amount: 43000, receipts: [] },
  { id: 11, status: 'approved', week_sunday: '2026-12-13', dept: '관리부', requester_name: '가짜을', gwan: '시설관리비(시설 유지보수비)', hang: '시설관리비', item: '부품', amount: 20000, receipts: [] },
  { id: 12, status: 'approved', week_sunday: '2026-12-13', dept: '교육부', requester_name: '가짜병', gwan: '교육비', hang: '없는항목', item: '교재', amount: 7000, receipts: [] }];
const v0 = { rows: [{ k: 'kA', gwan: '관리비', hang: '차량유지비', text: '유류', amount: 300000, note: '' }, { k: 'kB', gwan: '관리비', hang: '차량유지비', text: '세차', amount: 15000, note: '' }], over: {}, order: [] };
const v1 = { rows: [{ k: 'kA', gwan: '관리비', hang: '차량유지비', text: '유류', amount: 350000, note: '' }], over: { 11: { gwan: '시설관리비(시설 유지보수비)', hang: '비품비', text: '부품', note: '관리부 가짜을', amount: 20000 } }, order: [] };
function weeklyWin(view, hist) {
  const w = win('<div id="panel"></div>');
  w.eval(src('finance-weekly.js'));
  const calls = [];
  const X = {
    view, M: { settings: { 'petition_2026-12-13': JSON.stringify(v1), recurring_claims: '[]' }, vouchers: [], budget, accounts: [] },
    fy: () => 2027, fyRange: () => ({ from: '2026-12-01', to: '2027-11-30' }), carryInfo: () => ({ value: 0, from: '2026-12-01' }), balanceBefore: () => 0,
    fmtD: d => String(d || '').slice(0, 10), today: () => '2026-12-13', won: n => (Number(n) || 0).toLocaleString('ko-KR'),
    esc: s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    call: (a, p) => {
      calls.push({ a, p });
      if (a === 'listPetitions') return Promise.resolve({ ok: true, rows: onlineRows });
      if (a === 'settingHistory') return Promise.resolve(hist);
      return Promise.resolve({ ok: true });
    },
    save: () => Promise.resolve({ ok: true }), load: () => Promise.resolve()
  };
  w.FinWeekly.setWeek('2026-12-13');
  let err = null;
  try { w.FinWeekly.render(w.document.getElementById('panel'), X); } catch (e) { err = e; }
  return { w, X, calls, err };
}
{
  const H = { ok: true, current: { value: JSON.stringify(v1), at: '2026-12-09T18:44:00+09:00' }, hist: [{ at: '2026-12-08T00:32:00+09:00', by: '김재정', old: JSON.stringify(v0) }] };
  const { w, calls, err } = weeklyWin('petition', H);
  await wait(14);
  ok(!err, '지출결의서 화면이 그려짐' + (err ? ': ' + err.message : ''));
  const d = w.document;
  // 결의서 화면에서도 재정보고서 쪽이 보인다
  const repPages = [...d.querySelectorAll('.wk-onlyof .wk-page.wk-land')].filter(p => !p.classList.contains('wk-ofpage'));
  ok(repPages.length === 2, '결의서 화면에 재정보고서 1~2쪽이 들어 있음: ' + repPages.length);
  ok(repPages.every(p => w.getComputedStyle(p).display !== 'none'), '재정보고서 쪽이 숨겨지지 않음(전에는 display:none)');
  ok(/주간 재정보고서 · 헌금 내역서/.test(d.querySelector('.wk-onlyof .wk-sec').textContent), '머리글: 주간 재정보고서 · 헌금 내역서');
  // 계정을 찾지 못한 결의서 줄은 종이에도
  const unm = repPages[1] && repPages[1].querySelector('.wk-unm');
  ok(unm && /없는항목 7,000원/.test(unm.textContent), '계정 없는 줄이 2쪽 종이에 적힘: ' + (unm && unm.textContent));
  const exCells = [...repPages[1].querySelectorAll('.wk-exf tr')].map(tr => tr.textContent);
  ok(exCells.includes('비품비63,000') && exCells.includes('시설관리비'), '2쪽: 비품비 63,000(43,000 + 고친 20,000) · 시설관리비 칸은 빈칸');
  // 줄마다 고친 기록
  ok(calls.some(c => c.a === 'settingHistory' && c.p.key === 'petition_2026-12-13'), '결의서 저장 이력을 불러옴');
  const c11 = d.querySelector('[data-chg="o:11"]'), cA = d.querySelector('[data-chg="kA"]');
  ok(c11 && /고침 12\.08 00:32 김재정 · 항 시설관리비 → 비품비/.test(c11.textContent), '온라인 청원 줄 아래: 「고침 12.08 00:32 김재정 · 항 시설관리비 → 비품비」: ' + (c11 && c11.textContent));
  ok(cA && /금액 300,000원 → 350,000원/.test(cA.textContent) && /김재정/.test(cA.textContent), '직접 줄 아래: 금액 바꾼 것');
  ok(!d.querySelector('[data-chg="o:8"]').textContent.trim(), '안 고친 줄은 비어 있음');
  const o0 = d.querySelector('tr[data-o="11"] .wk-chg0');
  ok(o0 && /청원 원래: 시설관리비\(시설 유지보수비\) · 시설관리비 · 부품 · 20,000원/.test(o0.textContent), '고친 청원 줄에 청원 원래 내용이 보임(전에는 마우스를 올려야)');
  ok(/줄 지움 — 차량유지비 · 세차 · 15,000원/.test(d.getElementById('wkPetRm').textContent), '지운 줄은 표 아래에');
  d.getElementById('wkHistBtn').click(); await wait(6);
  const dlg = [...d.querySelectorAll('.fin-card')].find(x => /지출결의서 — 고친 기록/.test(x.textContent));
  ok(dlg && /항 시설관리비 → 비품비/.test(dlg.textContent) && /줄 지움/.test(dlg.textContent) && /온라인 청원 · 비품비 · 부품/.test(dlg.textContent), '「고친 기록」 창에 모두');
}
{
  // SQL 실행 전(함수 없음): 기록 칸은 비고, 화면은 그대로
  const { w, err } = weeklyWin('petition', { ok: false, missing: true });
  await wait(14);
  ok(!err && !w.document.querySelector('[data-chg="o:11"]').textContent.trim(), 'SQL 전: 기록 칸만 비고 화면은 그대로');
  ok(/청원 원래/.test(w.document.querySelector('tr[data-o="11"]').textContent), 'SQL 전에도 청원 원래 내용은 보임');
}
{
  // 재정보고서 화면도 그대로 그려짐
  const { w, err } = weeklyWin('report', { ok: false });
  await wait(14);
  const pages = w.document.querySelectorAll('.wk-page.wk-land');
  ok(!err && pages.length === 4 && w.document.getElementById('wkPrint'), '재정보고서 화면: 가로 4쪽 · 인쇄 단추');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
