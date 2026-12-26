// 식탁교제 화면(2026-12-26) — 대시보드 공지 · 메뉴 고르기 · 담당 칸(날짜별 메뉴 · 달력 · 지난 기록) · 홈페이지 공지. 가짜 자료만(jsdom).
//   node tools/sqltest/run-all.mjs fellowship_month_ui
import { JSDOM } from 'jsdom';
import fs from 'fs';
import path from 'path';
const ROOT = process.argv[2], src = (f) => fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 500)); } };
const wait = () => new Promise((r) => setTimeout(r, 25));
const DISHES = [['배추김치', '김치·절임'], ['잡채', '밥·면'], ['떡국', '밥·면'], ['설거지', '주방 봉사']].map(([name, category]) => ({ name, category }));
const sg = (id, dish, category, name, mine) => ({ id, dish, category, name, mine: !!mine, memo: '', paper: false });
const DAYS = () => [{ day: '2027-01-10', note: '60인분', from: '2026-12-10', open: true, signups: [sg('a', '잡채', '밥·면', '시험가'), sg('b', '설거지', '주방 봉사', '시험나')] },
  { day: '2027-02-14', note: '', from: '2027-01-14', open: false, signups: [] }];
async function page(board, hash) {
  const dom = new JSDOM('<div id="top"></div><div id="svc"></div>', { runScripts: 'outside-only', url: 'https://x.test/dashboard.html' + (hash || '') }), w = dom.window, calls = [];
  w.confirm = () => true; w.HTMLElement.prototype.scrollIntoView = function () { w.scrolled = this.id || this.className; };
  w.eval(src('my-service.js')); let shown = 0;
  w.MyService.load(w.document.getElementById('svc'), (p, o) => {
    const n = p.slice(4), b = JSON.parse(o.body); calls.push([n, b]);
    if (n === 'fellowship_board') return Promise.resolve(JSON.parse(JSON.stringify(board)));
    if (n === 'fellowship_history') return Promise.resolve({ years: [2026, 2025], year: b.p_year || 2026, days: [{ day: (b.p_year || 2026) + '-03-08', note: '', closed: false, signups: [sg('z', '미역국', '국·찌개', '시험다')] }] });
    if (n === 'fellowship_apply') return board.fail ? Promise.reject(new Error('{"message":"안 됩니다"}')) : Promise.resolve('saved');
    return Promise.reject(new Error('404'));
  }, { notice: w.document.getElementById('top'), show: () => shown++ });
  await wait();
  return { w, d: w.document, calls, $: (s) => w.document.querySelector(s), $$: (s) => [...w.document.querySelectorAll(s)], shown: () => shown, applied: () => calls.filter((c) => c[0] === 'fellowship_apply').map((c) => c[1]) };
}
const B = (o) => ({ linked: true, admin: false, today: '2026-12-26', days: DAYS(), dishes: DISHES, mine: [{ dish: '떡국', category: '밥·면', last: '2026-01-01', times: 1 }], ...o });

{ // 성도
  const p = await page(B());
  ok('맨 위 공지는 한 달 안의 날만', p.$$('#top .form-card').length === 1 && /1월 10일 주일 식탁교제/.test(p.$('#top').textContent), p.$('#top').textContent);
  ok('한 달 전인 날은 고르는 칸에 없음', p.$$('.sv-day').length === 1); ok('성도에게 담당 칸 없음', !p.$('#svMgr'));
  ok('누가 무엇을 신청했는지 보임 · 남의 것 취소 없음', /잡채 · 시험가/.test(p.$('.sv-day').textContent) && !p.$('[data-cancel]'));
  p.$('[data-go]').click(); ok('공지의 단추가 고르는 자리로', p.w.scrolled === 'meal' && p.shown() === 1);
  ok('첫 종류는 내가 했던 메뉴', p.$('[data-c][aria-pressed=true]').dataset.c === '내가 했던 메뉴' && p.$$('[data-pick]').length === 1);
  p.$('[data-pick="떡국"]').click(); p.$('[data-c="밥·면"]').click();
  ok('종류를 바꾸면 그 종류만 · 고른 것은 남음', p.$$('[data-pick]').length === 2 && p.$('[data-pick="떡국"]').getAttribute('aria-pressed') === 'true' && /1분 신청/.test(p.$('[data-pick="잡채"]').textContent));
  p.$('.sv-own').value = ' 시험  반찬 '; p.$('.sv-own-add').click(); ok('직접 적기', p.$$('[data-drop]').length === 2 && p.$('.sv-apply').textContent === '2가지 신청하기');
  p.$('[data-drop="떡국"]').click(); ok('빼기', p.$('.sv-apply').textContent === '1가지 신청하기' && p.$('[data-pick="떡국"]').getAttribute('aria-pressed') === 'false');
  p.$('.sv-memo').value = '20인분'; p.$('.sv-apply').click(); p.$('.sv-apply').click(); await wait();
  const a = p.applied(); ok('신청은 연타해도 한 번 · 내용', a.length === 1 && a[0].p_action === 'signup' && a[0].p_input.day === '2027-01-10' && a[0].p_input.dishes[0].dish === '시험 반찬' && a[0].p_input.memo === '20인분', a);
  ok('신청 뒤 고른 것 비움', p.$('.sv-apply').disabled && /신청했습니다/.test(p.$('#svMsg').textContent));
}
{ // 신청한 성도 · 열 가지 제한
  const days = DAYS(); days[0].signups.push(sg('m', '떡국', '밥·면', '나', true)); const p = await page(B({ days }), '#meal');
  ok('공지에 신청한 메뉴', /떡국 신청함/.test(p.$('#top').textContent)); ok('주소의 #meal 로 바로', p.w.scrolled === 'meal');
  ok('신청한 메뉴는 다시 못 고름 · 내 것만 취소', p.$('[data-pick="떡국"]').disabled && p.$$('[data-cancel]').length === 1);
  for (let i = 0; i < 12; i++) { p.$('.sv-own').value = '가지' + i; p.$('.sv-own-add').click(); } ok('모두 열 가지까지', p.$$('[data-drop]').length === 9);
}
{ // 없을 때
  const p = await page(B({ days: [] })); ok('날이 없으면 공지도 없음', !p.$('#top').children.length && /신청받는 식탁교제가 없습니다/.test(p.$('#meal').textContent));
  const q = await page({ linked: false, admin: false }); ok('연결 안 된 분에게는 아무것도 없음', !q.$('#svc').children.length && !q.$('#top').children.length);
}
{ // 담당
  const p = await page(B({ admin: true }), '#meal-manage'); ok('새 신청 알림에서 담당 칸으로', p.w.scrolled === 'svMgr');
  ok('담당은 날짜별로 모두', p.$$('.sv-mday').length === 2 && /2분 · 2가지/.test(p.$('.sv-mday').textContent) && /아직 없는 종류: 김치·절임/.test(p.$('.sv-mday').textContent) && p.$$('#svMgr [data-cancel]').length === 2);
  const pf = p.$('.sv-pform'); pf.elements.person.value = '시험라'; pf.elements.dish.value = '떡, 전'; pf.dispatchEvent(new p.w.Event('submit', { cancelable: true })); await wait();
  ok('종이 신청', p.applied()[0].p_input.person === '시험라' && p.applied()[0].p_input.dishes.length === 2);
  p.$('[data-mt=days]').click(); ok('달력이 이번 달부터 · 주일만 누름', /2026년 12월/.test(p.$('.sv-cal').textContent) && p.$$('[data-sun]').map((x) => x.dataset.sun).join() === '2026-12-27', p.$$('[data-sun]').map((x) => x.dataset.sun));
  ok('첫 달에서는 앞으로 못 감', p.$('[data-nav="-1"]').style.visibility === 'hidden');
  const next = () => p.$('[data-nav="1"]').click(); next();
  ok('정해진 날은 표시만', !p.$('[data-sun="2027-01-10"]') && !!p.$('[aria-label="1월 10일 정해진 날"]')); ok('1월 달력 첫 줄(금요일 시작)', p.$$('[data-sun]').length === 4);
  p.$('[data-sun="2027-01-31"]').click(); p.$('#svNote').value = '80인분'; p.$('#svNote').dispatchEvent(new p.w.Event('input')); next(); next(); p.$('[data-sun="2027-03-14"]').click(); next(); p.$('[data-sun="2027-04-11"]').click();
  ok('달을 넘겨도 고른 날 · 안내가 남음', p.$('#svDayAdd').textContent === '3일 정하기' && p.$('#svNote').value === '80인분');
  p.$('[data-sun="2027-04-11"]').click(); p.$('#svDayAdd').click(); p.$('#svDayAdd').click(); await wait();
  const a = p.applied().slice(1); ok('여러 달을 한 번에 저장', a.length === 1 && a[0].p_action === 'days_add' && a[0].p_input.days.join() === '2027-01-31,2027-03-14' && a[0].p_input.note === '80인분', a);
  ok('공지 시작이 보임', /공지 중/.test(p.$('.sv-set').textContent) && /1월 14일부터 공지/.test(p.$$('.sv-set')[1].textContent));
  const f = p.$('.sv-set'); ok('안내를 고치기 전에는 저장 없음', f.querySelector('[type=submit]').hidden); f.elements.note.value = '70인분'; f.elements.note.oninput(); f.dispatchEvent(new p.w.Event('submit', { cancelable: true })); await wait();
  ok('안내 고치기', p.applied().at(-1).p_action === 'day_add' && p.applied().at(-1).p_input.note === '70인분');
  p.$('[data-close]').click(); await wait(); ok('날 내리기', p.applied().at(-1).p_action === 'day_close');
  p.$('[data-mt=past]').click(); await wait(); ok('지난 기록', /3월 8일 주일/.test(p.$('#svMgr').textContent) && /미역국 · 시험다/.test(p.$('#svMgr').textContent) && !p.$('#svMgr [data-cancel]'));
  p.$('[data-y="2025"]').click(); await wait(); ok('작년 고르기', p.$('[data-y="2025"]').getAttribute('aria-pressed') === 'true' && p.calls.at(-1)[1].p_year === 2025);
}
{ // 실패 · 이름에 태그
  const days = DAYS(); days[0].signups[0].name = '<img src=x onerror=1>'; const p = await page(B({ days, fail: true, admin: true })); ok('이름은 글자로만', !p.$('#svc img'));
  p.$('[data-pick]').click(); p.$('.sv-apply').click(); await wait(); ok('실패하면 고른 것이 남고 이유가 보임', p.$('#svMsg').textContent === '안 됩니다' && !p.$('.sv-apply').disabled && p.$$('[data-drop]').length === 1);
}
// 홈페이지 공지
async function home(meals, list) {
  const w = new JSDOM('<section><div id="homeNoticeBox"></div></section>', { runScripts: 'outside-only', url: 'https://x.test/' }).window;
  w.SUPABASE_URL = 'https://p.supabase.test'; w.SUPABASE_ANON_KEY = 'k';
  w.fetch = (u) => { const r = /fellowship_notice/.test(u) ? meals : list, bad = r === null; return Promise.resolve({ ok: !bad, status: bad ? 404 : 200, text: () => Promise.resolve(JSON.stringify(bad ? { message: 'x' } : r)) }); };
  w.eval(src('notices.js')); await wait(); return w.document.getElementById('homeNoticeBox');
}
const N = [1, 2, 3, 4].map((i) => ({ id: i, title: '공지' + i, body: '', created_at: '2026-12-0' + i })), M = [{ day: '2027-01-10', from: '2026-12-10' }];
let h = await home(M, N); ok('홈페이지 공지 맨 위 · 다른 공지 셋도 그대로', h.querySelectorAll('.nt-item').length === 4 && /1월 10일 식탁교제 신청/.test(h.querySelector('.nt-item').textContent) && h.querySelector('a.btn').getAttribute('href') === 'dashboard.html#meal', h.innerHTML);
h = await home(null, N); ok('SQL 전에는 예전 그대로', h.querySelectorAll('.nt-item').length === 3 && !/식탁/.test(h.textContent));
h = await home([], N); ok('기간이 아니면 없음', !/식탁/.test(h.textContent));
h = await home(M, [{ id: 9, title: '1월 10일 식탁교제 안내', body: '', created_at: '2026-12-20' }]); ok('직접 올린 공지가 있으면 겹치지 않음', h.querySelectorAll('.nt-item').length === 1);
console.log(`통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
