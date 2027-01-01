// 기부금영수증 신청 → 발급 화면 시험(2027-01-01) — 가짜 자료만(jsdom). 이름 · 금액은 모두 지어낸 것.
//   보는 것(js/finance.js): 신청 전에 발급한 영수증은 새 신청을 「발급완료」로 만들지 않는다 · 단추로 실제 발급까지 이어진다
//            · 인쇄 창이 막히면 발급 기록을 남기지 않는다 · 신청 뒤 발급은 「발급완료」
import { JSDOM } from 'jsdom'; import fs from 'fs';
process.env.TZ = 'Asia/Seoul';
const ROOT = process.argv[2], tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
const w = new JSDOM('<!doctype html><body><div id="finRoot"></div></body>', { url: 'http://localhost/finance.html?tab=receipt', runScripts: 'dangerously', pretendToBeVisual: true }).window, d = w.document;
const errs = []; w.addEventListener('error', e => errs.push(e.message));
w.alert = () => { }; w.confirm = () => true; w.console.log = () => { }; w.FINANCE_API_URL = 'x';
const K = n => n + '|19700101';
const V = (id, n) => ({ '전표ID': id, '일자': '2026-03-01', '구분': '수입', '종류': '헌금', '계정': '십일조', '헌금자': n, '매칭키': K(n), '금액': 10000, '수단': '현금' });
const R = (id, n, at) => ({ id, no: '2026-000' + id, fy: 2026, key: K(n), name: n, includedKeys: [K(n)], method: 'pdf', status: 'issued', issuedAt: at, amount: 10000, cnt: 1, detail: 'sum' });
const Q = (id, n) => ({ id, at: '2027-01-01T12:40:00+00:00', name: n, birth: '19700101', fy: 2026, scope: 'self', key: K(n), linked: true, same: true, email: '' });
const receipts = [R(1, '가짜갑', '2026-07-01T03:30:00+00:00'), R(2, '가짜을', '2027-01-01T12:50:00+00:00')], order = [];
let popup = true, failAdd = false; const wins = [];
w.open = () => { order.push('open'); if (!popup) return null; const p = { html: '', closed: false, document: { write(h) { p.html = h; }, close() { } }, focus() { }, close() { p.closed = true; } }; wins.push(p); return p; };
w.WPF = { token: () => 't', call: (a, p) => {
  if (a === 'me') return Promise.resolve({ canFinance: true, isAdmin: true });
  if (a === 'masters') return Promise.resolve({ members: ['가짜갑', '가짜을', '가짜병'].map(n => ({ key: K(n), name: n })), accounts: [], services: [] });
  if (a === 'getSettings') return Promise.resolve({ settings: {}, at: {} });
  if (a === 'listVouchers') return Promise.resolve({ vouchers: [V('1', '가짜갑'), V('2', '가짜을'), V('3', '가짜병')] });
  if (a === 'listReceipts') return Promise.resolve({ receipts: receipts.slice() });
  if (a === 'listTaxRequests') return Promise.resolve({ requests: [Q(11, '가짜갑'), Q(12, '가짜을'), Q(13, '가짜병')] });
  if (a === 'addReceipt') { order.push('add'); if (failAdd) return Promise.reject(new Error('시험용 실패')); const r = Object.assign({}, p.receipt, { id: 9, no: '2026-0009', status: 'issued', issuedAt: '2027-01-01T13:00:00+00:00' }); receipts.push(r); return Promise.resolve({ receipt: r }); }
  return Promise.resolve({ ok: true });
} };
w.eval(fs.readFileSync(ROOT + '/js/finance.js', 'utf8')); await tick(400);
const row = n => [...d.querySelectorAll('#rcp_reqs tbody tr')].find(t => t.textContent.includes(n)), btn = n => row(n) && row(n).querySelector('[data-req]');
ok(d.querySelector('#rcp_reqs') && /발급할 신청 2건/.test(d.querySelector('#rcp_reqs').textContent), '발급할 신청 2건');
ok(btn('가짜갑') && !/발급완료/.test(row('가짜갑').textContent) && /신청 전 발급 2026-0001 \(2026-07-01\)/.test(row('가짜갑').textContent), '7월 발급이 있어도 새 신청에 「출력 · 메일」 단추');
ok(!btn('가짜을') && /발급완료 · 2026-0002/.test(row('가짜을').textContent), '신청 뒤 발급은 「발급완료」');
ok(btn('가짜병') && !/신청 전 발급/.test(row('가짜병').textContent), '발급한 적 없는 신청은 그대로');
btn('가짜갑').click(); await tick();
const msg = () => d.querySelector('#rc_msg').textContent;
ok(/2026-0001.*이미 발급/.test(msg()), '발급 창: 앞서 발급한 영수증을 알림');
ok(order.length === 0, '창을 열기만 해서는 발급하지 않음');
popup = false; d.querySelector('#rc_pdf').click(); await tick();
ok(order.join() === 'open' && /발급하지 않았습니다/.test(msg()) && !d.querySelector('#rc_pdf').disabled, '인쇄 창이 막히면 기록하지 않고 다시 누를 수 있음');
popup = true; failAdd = true; d.querySelector('#rc_pdf').click(); await tick();
ok(wins[0].closed && /발급 실패/.test(msg()), '기록이 실패하면 빈 창을 닫고 알림');
failAdd = false; order.length = 0; d.querySelector('#rc_print').click(); await tick(150);
ok(order.join() === 'open,add' && /2026-0009/.test(wins[1].html) && /가짜갑/.test(wins[1].html), '출력: 창을 먼저 열고, 기록한 뒤 영수증을 씀');
ok(!d.querySelector('#rc_msg') && /발급완료 · 2026-0009/.test(row('가짜갑').textContent) && /발급할 신청 1건/.test(d.querySelector('#rcp_reqs').textContent), '발급한 뒤에만 「발급완료」');
ok(!errs.length, '화면 오류 없음 ' + errs.join());
console.log('통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
