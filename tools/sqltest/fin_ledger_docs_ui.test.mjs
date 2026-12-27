// 장부 원본 PDF 보관함 화면 시험(js/finance-ledger-docs.js · finance.js 메뉴) — 가짜 자료만(jsdom).
//   node tools/sqltest/run-all.mjs fin_ledger_docs
import { JSDOM } from 'jsdom'; import fs from 'fs';
process.env.TZ = 'Asia/Seoul';
const ROOT = process.argv[2];
const src = f => fs.readFileSync(ROOT + '/js/' + f, 'utf8');
const wait = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 15)); };
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
async function open(o) {
  const dom = new JSDOM('<!doctype html><body><div id="finRoot"></div></body>', { url: 'http://localhost/finance.html?tab=ledgerdocs', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, S = { rows: o.rows || [], calls: [], ups: [], removed: [], alerts: [], opened: [] };
  w.console.log = () => { }; w.alert = m => S.alerts.push(String(m)); w.confirm = () => true;
  w.open = () => { const x = { location: { href: '' }, close() { x.closed = true; } }; S.opened.push(x); return x; };
  w.R2_UPLOAD_URL = 'https://files.test'; w.FINANCE_API_URL = 'x';
  // 오늘을 2026-12-29(화)로
  w.eval(`(function(){var R=Date;function D(){return arguments.length?new (Function.prototype.bind.apply(R,[null].concat([].slice.call(arguments)))):new R('2026-12-29T10:00:00+09:00');}D.prototype=R.prototype;D.now=function(){return +new D();};D.parse=R.parse;D.UTC=R.UTC;window.Date=D;})()`);
  w.ChurchUpload = {
    isReady: () => true,
    upload: async (f, p) => { S.ups.push({ name: f.name, type: f.type, folder: p.folder }); p.onProgress(1); return { key: 'financereceipt/u/' + S.ups.length + '.pdf' }; },
    remove: async k => { S.removed.push(k); return true; },
    signUrls: async us => Object.fromEntries(us.map(u => [u, o.noSign ? u : u.replace('/f/', '/p/') + '?e=1&s=2']))
  };
  w.WPF = { token: () => 't', call: async (a, p) => {
    S.calls.push({ a, p });
    if (a === 'me') return { canFinance: true, isAdmin: true };
    if (a === 'masters') return { members: [], accounts: [], services: [] };
    if (a === 'getSettings') return { ok: true, settings: {}, at: {} };
    if (a === 'listVouchers') return { ok: true, vouchers: [] };
    if (a === 'budget') return { ok: true, budget: [] };
    if (a === 'listLedgerDocs') return o.missing ? { ok: true, rows: [], missing: true } : { ok: true, rows: S.rows.slice() };
    if (a === 'addLedgerDoc') { if (o.addFail) throw new Error('적기 실패'); const row = { id: S.rows.length + 1, uploaded_name: '김가짜', uploaded_at: '2026-12-29T01:00:00Z', hidden: false, ...p.row }; S.rows.push(row); return { ok: true, row }; }
    if (a === 'updateLedgerDoc') { Object.assign(S.rows.find(x => x.id == p.id), p.row, { updated_name: '김가짜' }); return { ok: true }; }
    return { ok: true };
  } };
  w.eval(src('finance-ledger-docs.js')); w.eval(src('finance.js')); await wait(14);
  S.w = w; S.$ = x => w.document.querySelector(x); S.$$ = x => [...w.document.querySelectorAll(x)];
  S.file = (name, body = '%PDF-1.4 가짜') => new w.File([body], name);
  S.drop = async (el, files) => { const e = new w.Event('drop', { bubbles: true, cancelable: true }); e.dataTransfer = { files }; el.dispatchEvent(e); await wait(); return e; };
  S.wk = s => S.$(`[data-week="${s}"]`);
  return S;
}
{
  const S = await open({});
  ok(S.$$('.oj-menu [data-t]').some(b => b.textContent === '장부 원본'), '장부관리 메뉴에 「장부 원본」');
  ok(S.$('#ld_week').selectedOptions[0].textContent === '2026년 12월 4주 (12.27 주일 ~ 1.2)', '처음에는 이번 주 — 홈과 같은 주 이름: ' + S.$('#ld_week').selectedOptions[0].textContent);
  ok(S.$$('[data-week]').length === 4 && S.$$('[data-week]')[3].dataset.week === '2026-12-06', '회계 기수(12월 1일부터)의 주만, 새 주가 위로');
  const e = await S.drop(S.$('#ld_drop'), [S.file('가짜장부.PDF'), S.file('사진.jpg'), S.file('이름만.pdf', '<html>')]);
  ok(e.defaultPrevented && S.ups.length === 1 && S.ups[0].folder === 'financereceipt' && S.ups[0].type === 'application/pdf', 'PDF 만 지키는 폴더로 올림');
  ok(S.rows.length === 1 && S.rows[0].week_sunday === '2026-12-27', '고른 주에 적힘');
  ok(S.$$('.ld-note.bad').length === 2, 'PDF 가 아닌 둘은 이유를 알려 줌');
  await S.drop(S.wk('2026-12-13'), [S.file('둘째.pdf')]);
  ok(S.rows[1].week_sunday === '2026-12-13' && /둘째\.pdf/.test(S.wk('2026-12-13').textContent), '주 줄에 놓으면 그 주로');
  await S.drop(S.wk('2026-12-13'), [S.file('둘째.pdf')]);
  ok(S.rows.length === 2 && /이미 이 주에/.test(S.$('#finPanel').textContent), '같은 파일은 두 번 올리지 않음');
  S.$('.ld-nm').click(); await wait(2);
  ok(/^https:\/\/files\.test\/p\/financereceipt\//.test(S.opened[0].location.href), '누르면 서명 주소로 새 창에서 열림');
  S.$('[data-move="2"]').click(); const sel = S.wk('2026-12-13').querySelector('select'); sel.value = '2026-12-20'; sel.dispatchEvent(new S.w.Event('change')); await wait();
  ok(S.rows[1].week_sunday === '2026-12-20' && /둘째/.test(S.wk('2026-12-20').textContent), '주 바꾸기');
  S.$('[data-hide="2"]').click(); await wait();
  ok(S.rows[1].hidden && !/둘째/.test(S.wk('2026-12-20').textContent), '빼기');
  S.$('#ld_hid').click(); await wait(2); S.$('[data-back="2"]').click(); await wait();
  ok(!S.rows[1].hidden && /둘째/.test(S.wk('2026-12-20').textContent), '되돌리기');
}
{
  const S = await open({ addFail: true });
  await S.drop(S.$('#ld_drop'), [S.file('실패.pdf')]);
  ok(S.removed.length === 1 && /올리지 못했습니다/.test(S.$('.ld-note.bad').textContent), '적지 못하면 올린 파일을 거두고 알려 줌');
}
{
  const S = await open({ noSign: true, rows: [{ id: 1, week_sunday: '2026-12-27', file_name: '<b>x</b>.pdf', file_key: 'financereceipt/u/1.pdf', file_size: 5, uploaded_at: '2026-12-27T01:00:00Z' }] });
  ok(!S.$('.ld-nm b'), '파일 이름의 꺾쇠는 글자로');
  S.$('.ld-nm').click(); await wait(2);
  ok(S.opened[0].closed && S.alerts.length === 1, '권한이 없으면 열지 않고 알려 줌');
}
{
  const S = await open({ missing: true });
  ok(/준비 중/.test(S.$('#finPanel').textContent), 'SQL 실행 전: 「준비 중」');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
