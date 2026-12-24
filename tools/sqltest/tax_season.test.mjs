// 기부금영수증 신청 안내 기간 · 주보 광고 · 홈페이지 공지(2026-12-24) 시험. 가짜 자료만.  node tools/sqltest/run-all.mjs tax_season
import fs from 'fs';
const rd = (f) => fs.readFileSync(process.argv[2] + '/js/' + f, 'utf8').replace(/\r\n/g, '\n'), s = rd('affairs.js');
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x)); } };
const w = {}; new Function('window', rd('tax-season.js'))(w); const T = w.WPCTaxSeason;
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const F = (B) => new Function('BULLETINS', 'addDays', 'WPCTaxSeason', cut('  function bulletinNewsFor(date){', '  // 수요기도회 상자') + cut('  function addTaxNews(', '  async function readBulletinSermons') + 'return d=>addTaxNews(bulletinNewsFor(d),d);')(B, add, T);
for (let y = 2026; y < 2046; y++) {   // 스무 해: 셋째 주일에 시작 · 주보 네 번
  let n = 0, first = ''; for (let d = y + '-11-01'; d < (y + 1) + '-03-01'; d = add(d, 1)) if (T.at(d) && new Date(d).getUTCDay() === 0) { n++; first = first || d; }
  ok(y + '년', n === 4 && first.slice(0, 8) === y + '-12-' && +first.slice(8) >= 15 && +first.slice(8) <= 21, [n, first]);
}
ok('2026: 12/20 ~ 1/16', T.at('2026-12-20').to === '2027-01-16' && !T.at('2026-12-19') && !T.at('2027-01-17') && T.at('2027-01-10').fy === 2026);
let r = F([])('2027-01-03'); ok('주보: 1월에도 지난해 연도', r.lines.length === 1 && /2026년/.test(r.lines[0]) && /기부금영수증 광고/.test(r.source), r);
ok('기간 밖 주보에는 없음', F([])('2027-01-17').lines.length === 0 && F([])('2026-12-13').lines.length === 0);
const N = [{ title: '기부금영수증 신청', detail: '사무실로' }, { title: '새가족 환영' }];
ok('직접 적은 주보에는 겹치지 않음', F([{ date: '2026-12-27', news: N }])('2026-12-27').lines.length === 2);
ok('기간이 끝나면 지난 주보에서 이월 안 함', F([{ date: '2027-01-10', news: N }])('2027-01-17').lines.join() === '새가족 환영');
ok('기간 안에서는 새 문구로 한 줄', F([{ date: '2026-12-27', news: N }])('2027-01-03').lines.filter((x) => /기부금/.test(x)).length === 1);
ok('공지: 기간 안에만', T.notice([], '2026-12-24').title.startsWith('2026년') && T.notice([], '2027-02-01') === null);
ok('관리자가 올해 직접 올렸으면 안 뜸, 작년 글이면 뜸', T.notice([{ title: '기부금 영수증 안내', created_at: '2026-12-21T00:00:00Z' }], '2026-12-24') === null && T.notice([{ title: '기부금 영수증 안내', created_at: '2025-12-21T00:00:00Z' }], '2026-12-24'));
console.log('통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
