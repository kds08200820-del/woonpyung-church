// 나의 봉사 — 반주곡 화면(2026-12-27): 다음 주일부터로 바꾼 곡이 먼저 보이고, 새 악보를 올리면 옛 악보에 붙지 않는다. 가짜 자료만(jsdom).
//   node tools/sqltest/run-all.mjs worship_music_ui
import { JSDOM } from 'jsdom';
import fs from 'fs';
import path from 'path';
const ROOT = process.argv[2], src = (f) => fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 500)); } };
const wait = () => new Promise((r) => setTimeout(r, 25));
const U = (n) => 'https://files.example.test/f/worshipaccomp/u/' + n + '.png';
const song = (o) => ({ label: '기도송', slot: 1, items: [], images: [U('old')], title: '옛 곡', memo: '', ...o });
async function page(later) {
  const dom = new JSDOM('<div id="svc"></div>', { runScripts: 'outside-only', url: 'https://x.test/dashboard.html' }), w = dom.window, sets = [];
  w.HTMLElement.prototype.scrollIntoView = function () { }; w.CCMS = [{ no: 4, title: '시험 찬양' }]; w.HYMNS = [{ no: 1, title: '시험 찬송' }];
  let n = 0; w.ChurchUpload = { isReady: () => true, upload: () => Promise.resolve({ url: U('new' + (++n)) }) };
  w.eval(src('my-service.js'));
  w.MyService.load(w.document.getElementById('svc'), (p, o) => {
    const b = JSON.parse(o.body);
    if (p === 'rpc/worship_music_board') return Promise.resolve({ admin: false, anthem: false, accomp: true, today: '2026-12-27', sunday: '2026-12-27', days: [], now: [song()], later });
    if (p === 'rpc/worship_music_set') { sets.push(b.p_input); return Promise.resolve('saved'); }
    return Promise.reject(new Error('404'));
  }, {});
  await wait();
  const $ = (s) => w.document.querySelector(s);
  return { $, sets, add: async (k) => { const i = $('.mf-file'); Object.defineProperty(i, 'files', { configurable: true, value: Array.from({ length: k }, (_, j) => new w.File(['x'], j + '.png', { type: 'image/png' })) }); i.onchange(); await wait(); } };
}
{ // 예약한 곡 없음 — 새 악보 두 장을 올리면 옛 악보는 빠진다
  const p = await page([]); ok('지금 곡만', /옛 곡/.test(p.$('#svAccomp').textContent) && !/새 곡/.test(p.$('#svAccomp').textContent));
  p.$('[data-ac]').click(); await p.add(2); p.$('.mf-title').value = '새 곡이름'; p.$('.mf-day').value = '2027-01-03'; p.$('.mf-save').click(); await wait();
  ok('새 악보만 저장', JSON.stringify(p.sets[0].images) === JSON.stringify([U('new1'), U('new2')]) && p.sets[0].day === '2027-01-03', p.sets);
}
{ // 옛 악보와 함께 쓰기
  const p = await page([]); p.$('[data-ac]').click(); await p.add(1); p.$('.mf-back').click(); await p.add(1); p.$('.mf-save').click(); await wait();
  ok('함께 쓰기를 누르면 옛 악보도', JSON.stringify(p.sets[0].images) === JSON.stringify([U('old'), U('new1'), U('new2')]), p.sets);
}
{ // 다음 주일부터 바꾼 곡이 있음
  const p = await page([song({ day: '2027-01-03', images: [U('next')], title: '바꾼 곡' })]), t = p.$('#svAccomp').textContent;
  ok('새 곡이 먼저, 지금 곡은 뒤에', /1월 3일부터 새 곡/.test(t) && t.indexOf('바꾼 곡') < t.indexOf('옛 곡') && t.indexOf('옛 곡') > 0, t);
  p.$('[data-ac]').click(); ok('바꾸기는 새 곡과 그 날짜로 열림', p.$('.mf-title').value === '바꾼 곡' && p.$('.mf-day').value === '2027-01-03');
  p.$('.mf-save').click(); await wait(); ok('그대로 저장하면 새 곡 유지', p.sets[0].images[0] === U('next') && p.sets[0].images.length === 1);
}
console.log(`pass ${pass} fail ${fail}`); process.exit(fail ? 1 : 0);
