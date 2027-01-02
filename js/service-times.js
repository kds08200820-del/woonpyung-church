/* ============================================================
   예배 · 주일학교 시간과 장소 — 한 곳 (2027-01-02 목사님: "자료가 연동이 잘 되도록 수정하세요")
   · 기준은 편집실에서 반영한 이번 주 주보의 「예배 및 교육 안내」와 「새벽기도회」 칸이다(js/bulletins-live.js 가 b.schedule · b.dawn 으로 준다).
     주보에서 고쳐 반영하면 환영 화면(welcome.html) · 교회 소개(story.html) · 첫 화면의 다음 예배(home.html)가 따라온다
   · 주보를 못 읽었거나 모르는 모양이면 null 을 준다 — 화면은 html 에 적힌 글을 그대로 둔다
   · 쓰는 법: bulletins-live.js 뒤에 부르고 WPCTimes.ready(function (T) { … }). T = { school, dawnRest, classEnd }
   ============================================================ */
var WPCTimes = (function () {
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  /* 이번 주 주보 = 내일까지의 가장 최근 주보 (welcome.html · js/worship.js 와 같은 규칙) */
  function week(list, now) {
    var lim = ymd(new Date((now || new Date()).getTime() + 864e5));
    for (var i = 0; i < (list || []).length; i++) if (list[i] && list[i].date <= lim) return list[i];
    return null;
  }
  /* '오전 11시 교육관 2층' → { time: '오전 11:00', place: '교육관 2층' } */
  function split(s) {
    var m = String(s || '').trim().match(/^(오전|오후)\s*(\d{1,2})(?:\s*시(?:\s*(\d{1,2})\s*분)?|:(\d{2}))\s*(.*)$/);
    return m ? { time: m[1] + ' ' + (+m[2]) + ':' + ('0' + (m[3] || m[4] || 0)).slice(-2), place: m[5].replace(/^[·\s]+/, '').trim() } : null;
  }
  /* 한 줄이라도 모르는 모양이면 통째로 쓰지 않는다 — 반만 맞는 시간표를 보이지 않게 */
  function school(sc) {
    var rows = (sc && sc.sunday_school) || [], out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], t = split([r.time, r.place].filter(Boolean).join(' ')), name = String(r.session || '').trim();
      if (!t || !/부$/.test(name)) return null;
      out.push({ name: name, time: t.time, place: t.place });
    }
    return out.length ? out : null;
  }
  /* 시간표의 양육반이 모두 「종강」인가. 양육반이 없으면 null */
  function classEnd(sc) {
    var wk = (sc && sc.week_default) || {}, n = 0, end = 0;
    Object.keys(wk).forEach(function (d) { var L = wk[d] || []; for (var i = 0; i + 1 < L.length; i += 2) if (L[i] === '양육반') { n++; if (L[i + 1] === '종강') end++; } });
    return n ? n === end : null;
  }
  function from(list, now) {
    var b = week(list, now); if (!b || !b.schedule) return null;
    return { school: school(b.schedule), dawnRest: b.dawn ? /자율/.test(b.dawn) : null, classEnd: classEnd(b.schedule) };
  }
  function ready(f) {
    Promise.resolve(window.BULLETINS_LIVE).then(function () {
      var T = null; try { T = from(typeof BULLETINS !== 'undefined' ? BULLETINS : []); } catch (e) { }
      if (T) f(T);
    });
  }
  return { from: from, ready: ready };
})();
if (typeof module !== 'undefined') module.exports = WPCTimes;
