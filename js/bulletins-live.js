/* ============================================================
   게시된 주보(Supabase bulletins_public)를 BULLETINS 맨 앞에 더한다 (2026-10-10 목사님 지시)
   — 설교 매니저 '주보 넣기'나 주보 제작에서 게시하면, bulletins.js 를 손으로 고치지 않아도
     홈페이지(말씀·주보·홈 카드)·오늘의 예배·발표자 모드가 새 주보를 쓴다.
   · bulletins.js 바로 뒤에 불러온다. 정적 BULLETINS 에 없는 더 최근 날짜만 더한다(같은 날짜는 정적 것을 둔다 — 주보 편집실에서 올린 것(data.studio)만 정적 것을 대신한다).
   · 편집실 주보에 든 송구영신 · 성탄 감사예배(data.special)는 bulletins.js 의 SPECIAL_SERVICES 의 제목 · 본문 · 순서를 대신한다 (2026-12-26).
   · 받아 오면 window 에 'bulletins:live' 이벤트를 보낸다 — 페이지를 열 때 한 번 그린 곳은 이 이벤트로 다시 그린다.
   · 공개 뷰라 헌금 금액은 없다. 모양은 bulletins.js 의 주보 객체와 같다(+ live: true).
   ============================================================ */
(function () {
  if (typeof BULLETINS === 'undefined' || !Array.isArray(BULLETINS)) return;
  var url = window.SUPABASE_URL, key = window.SUPABASE_ANON_KEY;
  if (!url || !key || typeof fetch !== 'function') return;
  /* 정적 주보가 게시 주보보다 앞서 올라가 있어도(예: 10-25 를 손으로 넣고 10-11·10-18 은 게시본만 있을 때) 그 사이 날짜가 가려지지 않게,
     가장 최근 정적 주보가 아니라 그 바로 앞(둘째로 최근) 정적 주보 날짜부터 받는다 */
  var latest = BULLETINS.length > 1 ? BULLETINS[1].date : (BULLETINS.length ? BULLETINS[0].date : '2000-01-01');

  function conv(r) {
    var d = r.data || {}, dt = String(r.bdate || '').slice(0, 10), m = dt.split('-'), off = d.offering || {};
    var news = Array.isArray(d.news) && d.news.length ? d.news : String(d.notices || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean).map(function (s) {
      var i = s.indexOf(':');
      return i > 0 && i < 30 ? { title: s.slice(0, i).trim(), detail: s.slice(i + 1).trim() } : { title: s, detail: '' };
    });
    var b = {
      date: dt, dateLabel: m[0] + '. ' + m[1] + '. ' + m[2], month: m[0] + '-' + m[1], monthLabel: m[0] + '년 ' + Number(m[1]) + '월',
      week: d.week || '', title: r.title || '', scripture: r.scripture || '', preacher: r.preacher || '', quote: d.headline || (typeof BULLETIN_SUMMARIES !== 'undefined' && BULLETIN_SUMMARIES[dt] && BULLETIN_SUMMARIES[dt].quote) || '',   /* 핵심 구절이 비었으면 날짜별 요약에 적은 것 */
      order: (d.order || []).filter(function (o) { return o && !o.spacer && o.name; }).map(function (o) { return o.name + (o.detail ? ' · ' + o.detail : ''); }),
      wed: d.wed_line || [d.wed_series, d.wed_title, d.wed_dateline].filter(Boolean).join(' · '),
      wedSeries: d.wed_series || '', wedTitle: d.wed_title || '', wedLine: d.wed_dateline || '',   /* 나뉜 칸 그대로 — '처음 오셨나요'(welcome.html) 예배 안내가 제목 줄·본문 줄로 나눠 보여 준다 */
      dawn: d.dawn || '', qt: d.qt || '',
      news: news,
      schedule: d.studio ? d.service_schedule || null : null,   /* 예배 및 교육 안내 — js/service-times.js 가 읽는다. 편집실에서 올린 것만(한글 파일에서 읽은 옛 시간표는 모양이 들쭉날쭉하다) */
      offering: Object.keys(off).filter(function (k) { return off[k]; }).map(function (k) { return { cat: k, names: off[k] }; }),
      live: true
    };
    if (d.column_title || d.column_body) b.book = { title: d.column_title || '', author: '', publisher: '', text: d.column_body || '' };
    if (d.summary && ((d.summary.points || []).length || d.summary.apply)) b.summary = d.summary;
    else if (typeof BULLETIN_SUMMARIES !== 'undefined' && BULLETIN_SUMMARIES[dt]) b.summary = BULLETIN_SUMMARIES[dt];   /* 게시 주보에 요약이 비었으면 bulletins.js 의 날짜별 요약 */
    return b;
  }

  /* 그 주의 특별예배를 편집실에서 올린 제목 · 본문 · 순서로. 아직 적어 두지 않은 해면 같은 예배의 지난 칸(시각 등)을 본떠 한 칸 더한다 */
  function special(sp) {
    if (!sp || !sp.title || !sp.date || typeof SPECIAL_SERVICES === 'undefined') return false;
    var same = SPECIAL_SERVICES.filter(function (s) { return s.name === sp.name; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var s = same.filter(function (x) { return x.date === sp.date; })[0];
    if (!s) { if (!same[0]) return false; s = Object.assign({}, same[0], { date: sp.date, scripture: '' }); SPECIAL_SERVICES.push(s); }
    ['title', 'scripture', 'preacher'].forEach(function (k) { if (sp[k]) s[k] = sp[k]; });
    var L = (sp.order || []).filter(function (o) { return o && o.name; }).map(function (o) { return o.name + (o.detail ? ' · ' + String(o.detail).replace(/“([^”]*)”/g, '«$1»') : ''); });
    if (L.length) s.order = L;
    return true;
  }

  window.BULLETINS_LIVE = fetch(url.replace(/\/$/, '') + '/rest/v1/bulletins_public?select=bdate,title,scripture,preacher,data&bdate=gt.' + latest + '&order=bdate.desc&limit=8',
    { headers: { apikey: key, Authorization: 'Bearer ' + key } })
    .then(function (res) { return res.ok ? res.json() : []; })
    .then(function (rows) {
      rows = (rows || []).filter(function (r) { return r && r.bdate; });
      var sp = rows.filter(function (r) { return special(r.data && r.data.special); }).length;
      rows.forEach(function (r) {   /* 편집실에서 올린 주보는 같은 날짜의 정적 주보를 대신한다 */
        var i = -1, b; if (!(r.data && r.data.studio)) return;
        BULLETINS.forEach(function (x, n) { if (x.date === String(r.bdate).slice(0, 10)) i = n; });
        if (i < 0) return;
        b = conv(r); ['summary', 'quote', 'book', 'fixed', 'combined'].forEach(function (k) { if (!b[k] && BULLETINS[i][k] !== undefined) b[k] = BULLETINS[i][k]; });
        BULLETINS[i] = b; sp++;
      });
      var add = rows.map(conv)
        .filter(function (b) { return !BULLETINS.some(function (x) { return x.date === b.date; }); })
        .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      if (!add.length && !sp) return 0;
      BULLETINS.push.apply(BULLETINS, add);
      BULLETINS.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });   // 최신 → 과거
      try { window.dispatchEvent(new CustomEvent('bulletins:live', { detail: { added: add.length } })); } catch (e) { }
      return add.length;
    })
    .catch(function () { return 0; });
})();
