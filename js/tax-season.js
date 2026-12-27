/* tax-season.js — 기부금영수증 신청 안내 기간 (2026-12-24 담임목사: "매년 12월 3주가 되면 한 달 간 주보 광고와 홈페이지 공지, 자동으로")
 *  기간 = 12월 셋째 주일부터 네 주(주보 네 번). 해마다 저절로 계산되어 따로 켤 것이 없다.
 *  쓰는 곳: js/notices.js(홈페이지 공지) · js/affairs.js(주보 자동생성의 한 주의 소식)
 *  WPCTaxSeason.at('2026-12-20') → { fy:2026, from:'2026-12-20', to:'2027-01-16' } 또는 null
 */
window.WPCTaxSeason = (function () {
  'use strict';
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }
  function of(y) {
    var first = new Date(Date.UTC(y, 11, 1)).getUTCDay(), from = Date.UTC(y, 11, 1 + (7 - first) % 7 + 14);
    return { fy: y, from: iso(from), to: iso(from + 27 * 864e5) };
  }
  function at(date) {
    var y = Number(String(date).slice(0, 4)), s = [of(y), of(y - 1)].filter(function (x) { return date >= x.from && date <= x.to; })[0];
    return s || null;
  }
  function today() { return iso(Date.now() + 9 * 36e5); }   /* 한국 날짜 */
  function news(date) {   /* 주보 한 줄 */
    var s = at(date);
    return s ? '기부금영수증 신청　' + s.fy + '년 연말정산에 쓰실 분은 홈페이지 대시보드 「헌금」 칸에서 신청해 주세요.' : '';
  }
  function notice(list, date) {   /* 홈페이지 공지 — 관리자가 같은 안내를 직접 올렸으면 겹쳐 띄우지 않는다 */
    var s = at(date || today());
    if (!s || (list || []).some(function (n) { return /기부금\s*영수증/.test(n.title || '') && String(n.created_at || '').slice(0, 10) >= s.from; })) return null;
    return { id: 'tax-season', auto: true, pinned: true, author_name: '운평장로교회', created_at: s.from, title: s.fy + '년 기부금영수증 신청 안내',
      body: '연말정산에 쓰실 ' + s.fy + '년 기부금영수증을 신청받습니다.\n로그인한 뒤 대시보드 「헌금」 칸에서 「기부금영수증 신청하기」를 눌러 주세요.\n나의 헌금만 받을지, 배우자와 가족 합산으로 받을지 고르실 수 있습니다.',
      link: 'dashboard.html#tax', linkText: '신청하러 가기' };
  }
  return { at: at, news: news, notice: notice };
})();
