// 주보 자동생성 — 식탁교제 광고(2026-12-24) 시험. js/affairs.js 의 함수를 그대로 떼어 돌린다. 가짜 자료만.
//   node tools/sqltest/run-all.mjs fellowship_news
import fs from 'fs';
const s = fs.readFileSync(process.argv[2] + '/js/affairs.js', 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x)); } };
const make = (BULLETINS) => new Function('BULLETINS', 'addDays', cut('  function bulletinNewsFor(date){', '  // 수요기도회 상자') + cut('  function fellowshipNews(date,days){', '  async function readBulletinSermons') + 'return { fellowshipNews, run: (d, days) => addFellowshipNews(bulletinNewsFor(d), d, days) };')(BULLETINS, (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10));
const F = make([]), D = [{ day: '2027-01-10' }], one = (d) => F.fellowshipNews(d, D).join('|');
ok('3주 전 없음', one('2026-12-20') === '', one('2026-12-20'));
ok('2주 전', one('2026-12-27') === '1월 2주(1월 10일) 식탁교제가 있습니다.', one('2026-12-27'));
ok('1주 전', one('2027-01-03') === '다음 주(1월 10일) 식탁교제가 있습니다.', one('2027-01-03'));
ok('당일', one('2027-01-10') === '오늘 예배 후 식탁교제가 있습니다.', one('2027-01-10'));
ok('지난 뒤 없음', one('2027-01-17') === '');
ok('성탄절 주보(16일 전) 없음 · 송구영신(10일 전) 있음', one('2026-12-25') === '' && /1월 2주/.test(one('2026-12-31')));
ok('두 날이 겹치면 가까운 날부터', F.fellowshipNews('2027-01-03', [{ day: '2027-01-17' }, { day: '2027-01-10' }]).join('|') === '다음 주(1월 10일) 식탁교제가 있습니다.|1월 3주(1월 17일) 식탁교제가 있습니다.');
ok('날짜 자료가 없어도 그대로', F.run('2026-12-27', undefined).lines.length === 0);
const G = make([{ date: '2026-12-27', news: [{ title: '새가족 환영', detail: '' }, { title: '다음 주는 전 성도 식탁 교제의 날입니다.', detail: '' }] }]);
let r = G.run('2027-01-03', D);
ok('지난 주보의 식탁교제 문구는 이월 안 함 · 새 광고 한 줄', r.lines.length === 2 && r.lines[0] === '새가족 환영' && /^다음 주\(1월 10일\)/.test(r.lines[1]) && /식탁교제 광고/.test(r.source), r);
r = G.run('2026-12-27', D);
ok('그 주보에 이미 적혀 있으면 겹치지 않음', r.lines.length === 2, r);
console.log('통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
