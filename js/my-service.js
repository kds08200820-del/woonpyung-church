/* my-service.js — 대시보드 「나의 봉사」 (2026-12-24 담임목사 지시)
 *  · 연간 봉사 일정 · 한 주 전 알림 · 봉사 교체 요청과 수락: rpc my_worship_duties · worship_choices · worship_exchange (supabase/20261224_0800)
 *  · 주일 식탁교제 봉사 신청: rpc fellowship_board · fellowship_apply (supabase/20261224_0830 · 종이 신청 대신 넣기 0930)
 *    한 달 전부터 대시보드 맨 위와 홈페이지 공지에 저절로 뜬다 · 담당 칸(날짜별 메뉴 · 달력으로 날짜 정하기 · 지난 기록): 20261226_2300
 *  · 성가곡 선정(can_anthem) · 반주곡 변경(반주자): rpc worship_music_board · worship_music_set (supabase/20261224_1100)
 *  · 성가대원(can_choir): 그 주 성가곡 악보 · 듣기 링크 · 이전 곡 — rpc worship_choir_board (supabase/20261224_1200)
 *  · 명단은 설정 → 연간 봉사위원 하나. 수락되면 서버가 그 명단을 고치고 주보가 그대로 따른다.
 *  · 함수가 없으면(SQL 실행 전) 조용히 숨긴다.
 */
(function () {
  'use strict';
  var KIND = { offering: '헌금위원', guide: '안내위원', parking: '주차·사찰', prayer: '대표기도' };
  var STATE = { pending: '답을 기다리는 중', accept: '교체됨', decline: '거절됨', cancel: '취소함', expired: '기한 지남', invalid: '명단이 바뀌어 무효' };
  var LINE = 'padding:10px 0;border-top:1px solid #F4F3F0;', SUB = 'font-size:.82rem;color:#6F6E6B;', BTN = 'padding:6px 12px;font-size:.84rem;min-height:36px;';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function at(d) { return new Date(d + 'T00:00:00'); }
  function md(d) { return Number(d.slice(5, 7)) + '월 ' + Number(d.slice(8, 10)) + '일'; }
  function monthly(k) { return k === 'offering' || k === 'guide'; }
  function sundays(d) {
    var out = [], y = +d.slice(0, 4), m = +d.slice(5, 7);
    for (var i = 1; i <= new Date(y, m, 0).getDate(); i++) if (new Date(y, m - 1, i).getDay() === 0) out.push(i);
    return out;
  }
  function when(k, d) { return monthly(k) ? Number(d.slice(5, 7)) + '월 한 달' : md(d); }
  function days(a, b) { return Math.round((at(b) - at(a)) / 864e5); }
  function errText(e) { var m = String((e && e.message) || e); try { m = JSON.parse(m).message || m; } catch (x) { } return m; }

  /* ── 게시용 신청서 PDF (2026-12-24 담임목사) — 앱을 쓰지 않는 분이 종이에 적도록 게시판에 붙인다.
   *  이미 신청한 분은 인쇄하고 나머지는 빈칸. 흑백 인쇄 기준으로 넓은 바탕색을 쓰지 않는다. A4 · A3 세로. */
  var KITCHEN = '주방 봉사', ROWS = 14, SPARE = 6;
  function pdfLib() {
    if (window.PDFLib) return Promise.resolve();
    return new Promise(function (ok, no) {
      var t = document.createElement('script'); t.src = 'pdf-lib.min.js'; t.onload = ok;
      t.onerror = function () { no(new Error('PDF 모듈을 열 수 없습니다. 새로고침 후 다시 눌러 주세요.')); };
      document.head.appendChild(t);
    });
  }
  function sheetCanvas(d, dishes, rows, no, page, pages) {
    var cv = document.createElement('canvas'); cv.width = 2970; cv.height = 4200;
    var g = cv.getContext('2d'); g.scale(2, 2);
    var L = 80, W = 1325, INK = '#111111', SOFT = '#555555';
    function txt(t, x, y, w, n, bold, align, c) {
      g.fillStyle = c || INK; g.textAlign = align || 'left'; g.textBaseline = 'middle';
      g.font = (bold ? '700 ' : '400 ') + n + 'px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif'; g.fillText(t, x, y, w);
    }
    function line(x1, y1, x2, y2, w) { g.strokeStyle = INK; g.lineWidth = w || 1.5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1485, 2100);
    txt('주일 식탁교제 봉사 신청', L, 112, 900, 58, true);
    txt('운평장로교회', L + W, 112, 380, 28, true, 'right');
    txt(d.day.slice(0, 4) + '년 ' + md(d.day) + ' 주일' + (d.note ? '  ·  ' + d.note : ''), L, 188, W, 40, true);
    txt('해 오실 반찬과 이름을 적어 주세요. 이미 적힌 것과 겹치지 않으면 더 좋습니다.', L, 244, W - 120, 26, false, 'left', SOFT);
    if (pages > 1) txt(page + ' / ' + pages, L + W, 244, 110, 26, false, 'right', SOFT);
    /* 반찬 표 */
    var T = 284, H = 58, R = 80, cols = [80, 545, 300, 400], heads = ['', '반찬', '이름', '남길 말 (예: 20인분)'], x = L, bottom = T + H + ROWS * R;
    heads.forEach(function (h, i) { txt(h, x + cols[i] / 2, T + H / 2, cols[i] - 12, 28, true, 'center'); x += cols[i]; });
    for (var i = 0; i < ROWS; i++) {
      var y = T + H + i * R + R / 2, r = rows[i];
      txt(String(no + i + 1), L + 40, y, 70, 26, false, 'center', SOFT);
      if (r) { txt(r.dish, L + 100, y, 505, 34, true); txt(r.name, L + 775, y, 280, 34, false, 'center'); txt(r.memo || '', L + 945, y, 360, 28); }
      line(L, T + H + i * R, L + W, T + H + i * R, i ? 1.2 : 3);
    }
    x = L; cols.forEach(function (c) { line(x, T, x, bottom, 1.5); x += c; });
    line(L + W, T, L + W, bottom); line(L, T, L + W, T, 3); line(L, bottom, L + W, bottom, 3);
    /* 주방 봉사 — 칸마다 이름을 적는다 */
    var jobs = dishes.filter(function (f) { return f.category === KITCHEN; }).map(function (f) { return f.name; }), JO = ['밥 짓기', '상차림', '배식', '설거지', '뒷정리'];
    jobs.sort(function (a, b) { return (JO.indexOf(a) + 99) % 99 - (JO.indexOf(b) + 99) % 99; }); jobs = jobs.slice(0, 6);
    var K = bottom + 74, KH = 176;
    if (jobs.length) {
      txt('주방 봉사 하실 분', L, bottom + 42, 500, 30, true);
      var kw = W / jobs.length;
      jobs.forEach(function (j, i) {
        var kx = L + i * kw, who = d.signups.filter(function (s) { return s.category === KITCHEN && s.dish === j; }).map(function (s) { return s.name; });
        txt(j, kx + kw / 2, K + 25, kw - 12, 27, true, 'center');
        for (var n = 0; n < who.length; n += 2) txt(who.slice(n, n + 2).join('  '), kx + kw / 2, K + 72 + n / 2 * Math.min(34, 104 / Math.ceil(who.length / 2)), kw - 14, 26, false, 'center');
        line(kx, K, kx, K + KH);
      });
      line(L + W, K, L + W, K + KH); line(L, K, L + W, K, 3); line(L, K + 50, L + W, K + 50, 1.2); line(L, K + KH, L + W, K + KH, 3);
    }
    /* 반찬 예시 */
    var E = K + KH + 40, cats = [];
    dishes.forEach(function (f) { if (f.category !== KITCHEN && f.category !== '기타' && cats.indexOf(f.category) < 0) cats.push(f.category); });
    txt('이런 반찬은 어떠세요', L, E, 500, 26, true);
    cats.slice(0, 8).forEach(function (c, i) {
      var y = E + 38 + i * 29;
      txt(c, L, y, 170, 22, true);
      txt(dishes.filter(function (f) { return f.category === c; }).slice(0, 9).map(function (f) { return f.name; }).join(', '), L + 185, y, W - 185, 22, false, 'left', SOFT);
    });
    return cv;
  }
  function sheetPDF(d, dishes, size) {
    return pdfLib().then(function () { return window.PDFLib.PDFDocument.create(); }).then(function (pdf) {
      var food = d.signups.filter(function (s) { return s.category !== KITCHEN || !dishes.some(function (f) { return f.name === s.dish && f.category === KITCHEN; }); });
      var pages = Math.max(1, Math.ceil((food.length + SPARE) / ROWS)), mm = 72 / 25.4, wh = size === 'A3' ? [297, 420] : [210, 297];
      var job = Promise.resolve();
      for (var p = 0; p < pages; p++) (function (p) {
        job = job.then(function () { return pdf.embedPng(sheetCanvas(d, dishes, food.slice(p * ROWS, (p + 1) * ROWS), p * ROWS, p + 1, pages).toDataURL('image/png')); })
          .then(function (im) { pdf.addPage([wh[0] * mm, wh[1] * mm]).drawImage(im, { x: 0, y: 0, width: wh[0] * mm, height: wh[1] * mm }); });
      })(p);
      return job.then(function () { return pdf.save(); });
    });
  }

  /* 곡 목록(모두의 찬양 · 새찬송가) — 성가곡 · 반주곡 담당에게만 필요해서 그때 불러온다 */
  function songBooks() {
    return Promise.all([['CCMS', 'modu/ccm-data.js?v=20260928ccm2'], ['HYMNS', 'js/hymn-data.js?v=20260927meta']].map(function (x) {
      return window[x[0]] ? null : new Promise(function (ok) { var t = document.createElement('script'); t.src = x[1]; t.onload = t.onerror = ok; document.head.appendChild(t); });
    }));
  }

  function load(el, rpcFetch, opts) {
    if (!el) return;
    function rpc(name, body) { return rpcFetch('rpc/' + name, { method: 'POST', body: JSON.stringify(body || {}) }); }
    var duty = null, meal = null, year = '', picks = {}, openDay = '', paperDay = '', cat = {}, mgr = { tab: 'menu', open: '', month: '', sel: [], note: '', hist: null, err: '' }, landed = false, music = null, musicOpen = {}, choir = null;
    function refresh() {
      return Promise.all([
        rpc('my_worship_duties').catch(function () { return null; }),
        rpc('fellowship_board').catch(function () { return null; }),
        rpc('worship_music_board').catch(function () { return null; }).then(function (m) { return m && (m.anthem || m.accomp) ? songBooks().then(function () { return m; }) : null; }),
        rpc('worship_choir_board').catch(function () { return null; }).then(function (c) { return c && c.choir ? songBooks().then(function () { return c; }) : null; })
      ]).then(function (r) {
        music = r[2]; choir = r[3];
        duty = r[0] && r[0].linked ? r[0] : null;
        meal = r[1] && (r[1].linked || r[1].admin) ? r[1] : null;
        draw(); topNotice();
        if (!landed) { landed = true; if (/^#meal/.test(location.hash)) goMeal(location.hash === '#meal-manage'); }
      });
    }
    function act(btn, run, done) {
      if (btn) btn.disabled = true;
      return run().then(function (v) { return refresh().then(function () { say(typeof done === 'function' ? done(v) : done); }); })
        .catch(function (e) { if (btn) btn.disabled = false; say(errText(e), true); });
    }
    function say(t, bad) { var m = el.querySelector('#svMsg'); if (m) { m.textContent = t || ''; m.style.color = bad ? '#A33A2A' : '#2B2A28'; if (t) m.scrollIntoView({ block: 'nearest' }); } }

    /* ── 봉사 일정과 교체 ── */
    function noticeHTML() {
      if (!duty.items.length) return '';
      return '<div style="background:#FBFAF8;border:1px solid #EFEDEA;border-radius:3px;padding:10px 14px;margin-bottom:10px">' + duty.items.map(function (x) {
        var n = days(duty.today, x.date);
        return '<div style="line-height:1.8"><b>' + md(x.date) + ' 주일 · ' + esc(KIND[x.kind]) + '</b> <span style="' + SUB + '">' + (n ? n + '일 남음' : '오늘') + '</span></div>';
      }).join('') + '</div>';
    }
    function reqHTML(r) {
      var get = r.sent ? r.who : r.other_name, open = r.state === 'pending';
      var line = r.sent ? esc(r.other_name) + '님께 보낸 요청' : esc(r.who) + '님이 보낸 요청';
      var mine = r.sent ? r.a : r.b, theirs = r.sent ? r.b : r.a;
      return '<div style="' + LINE + '"><b>' + line + '</b> <span style="' + SUB + '">' + esc(STATE[r.state] || r.state) + '</span>' +
        '<div style="font-size:.9rem;line-height:1.7">' + esc(KIND[r.kind]) + ' · ' + esc(get) + ' ' + when(r.kind, mine) + ' ↔ ' + esc(r.sent ? r.other_name : r.who) + ' ' + when(r.kind, theirs) + '</div>' +
        '<div style="' + SUB + '">사유: ' + esc(r.reason) + (open ? ' · ' + md(r.deadline) + '까지 답해야 합니다' : '') + '</div>' +
        (open ? '<div style="display:flex;gap:8px;margin-top:8px">' + (r.sent
          ? '<button type="button" class="btn btn-line" data-ex="cancel" data-id="' + esc(r.id) + '" style="' + BTN + '">요청 취소</button>'
          : '<button type="button" class="btn btn-solid" data-ex="accept" data-id="' + esc(r.id) + '" style="' + BTN + '">수락</button><button type="button" class="btn btn-line" data-ex="decline" data-id="' + esc(r.id) + '" style="' + BTN + '">거절</button>') + '</div>' : '') + '</div>';
    }
    function dutyHTML() {
      var t = duty.today, open = duty.requests.filter(function (r) { return r.state === 'pending'; }), old = duty.requests.filter(function (r) { return r.state !== 'pending'; });
      open.sort(function (a, b) { return a.sent - b.sent; });
      var html = noticeHTML();
      if (open.length) html += '<h4 style="margin:12px 0 6px;font-size:.94rem">봉사 교체 요청</h4>' + open.map(reqHTML).join('');
      var years = duty.annual.map(function (x) { return x.date.slice(0, 4); }).filter(function (y, i, a) { return a.indexOf(y) === i; });
      if (years.length) {
        if (years.indexOf(year) < 0) {
          var next = duty.annual.filter(function (x) { return x.deadline >= t; })[0] || duty.annual.filter(function (x) { return (monthly(x.kind) ? x.date.slice(0, 7) >= t.slice(0, 7) : x.date >= t); })[0];
          year = next ? next.date.slice(0, 4) : years[years.length - 1];
        }
        html += '<div style="display:flex;align-items:center;gap:8px;margin:14px 0 6px"><h4 style="margin:0;font-size:.94rem;flex:1">연간 봉사 일정</h4>' + years.map(function (y) {
          return '<button type="button" class="btn ' + (y === year ? 'btn-solid' : 'btn-line') + '" data-year="' + y + '" aria-pressed="' + (y === year) + '" style="' + BTN + '">' + y + '년</button>';
        }).join('') + '</div>';
        html += duty.annual.filter(function (x) { return x.date.slice(0, 4) === year; }).map(function (x) {
          var past = monthly(x.kind) ? x.date.slice(0, 7) < t.slice(0, 7) : x.date < t;
          var busy = open.some(function (r) { return r.kind === x.kind && (r.sent ? r.a : r.b) === x.date; });
          var soon = x.kind !== 'parking' || days(t, x.date) <= 14, can = !past && !busy && x.deadline >= t && soon;
          var note = past ? '지난 봉사' : busy ? '교체 요청 중' : x.deadline < t ? '교체 마감됨' : !soon ? '교체는 2주 전부터' : '교체는 ' + md(x.deadline) + '까지';
          return '<div style="' + LINE + (past ? 'opacity:.55;' : '') + '"><div style="display:flex;align-items:center;gap:10px"><div style="flex:1;min-width:0"><b>' + when(x.kind, x.date) + '</b> ' + esc(KIND[x.kind]) +
            '<div style="' + SUB + '">' + (monthly(x.kind) ? sundays(x.date).join('·') + '일 주일 · ' : '') + note + '</div></div>' +
            (can ? '<button type="button" class="btn btn-line" data-swap="' + x.kind + '|' + x.date + '" style="' + BTN + 'flex:none">교체 요청</button>' : '') + '</div><div class="sv-form"></div></div>';
        }).join('');
      } else if (!open.length) html += '<p style="' + SUB + 'margin:4px 0">아직 맡으신 예배 봉사가 없습니다.</p>';
      if (old.length) html += '<details style="' + LINE + '"><summary style="cursor:pointer;font-size:.88rem;color:#5B5A57">지난 교체 요청 ' + old.length + '건</summary>' + old.map(reqHTML).join('') + '</details>';
      return html;
    }
    function swapForm(btn) {
      var p = btn.dataset.swap.split('|'), box = btn.closest('div[style]').parentNode.querySelector('.sv-form');
      if (box.innerHTML) { box.innerHTML = ''; return; }
      box.innerHTML = '<p style="' + SUB + '">바꿀 수 있는 분을 찾는 중…</p>';
      rpc('worship_choices', { p_kind: p[0], p_date: p[1] }).then(function (list) {
        if (!list || !list.length) { box.innerHTML = '<p style="' + SUB + '">지금 바꿀 수 있는 분이 없습니다. 교회로 말씀해 주세요.</p>'; return; }
        box.innerHTML = '<div style="background:#FBFAF8;border:1px solid #EFEDEA;border-radius:3px;padding:12px 14px;margin-top:8px">' +
          '<label style="display:block;font-size:.86rem;margin-bottom:10px">누구와 바꿀까요<select class="sv-who" style="display:block;width:100%;margin-top:4px;padding:9px;font:inherit;font-size:.95rem">' +
          list.map(function (x, i) { return '<option value="' + i + '">' + esc(x.name) + ' · ' + when(p[0], x.date) + '</option>'; }).join('') + '</select></label>' +
          '<label style="display:block;font-size:.86rem">사유<textarea class="sv-why" rows="2" maxlength="300" style="display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px;font:inherit;font-size:.95rem"></textarea></label>' +
          '<p style="' + SUB + 'margin:8px 0">' + (monthly(p[0]) ? '한 달 전체를 서로 바꿉니다. ' : '') + '상대방이 수락하면 명단과 주보에 반영됩니다. 사유는 상대방에게만 보입니다.</p>' +
          '<button type="button" class="btn btn-solid sv-send" style="' + BTN + '">요청 보내기</button> <span class="sv-err" style="font-size:.84rem;color:#A33A2A"></span></div>';
        box.querySelector('.sv-send').onclick = function () {
          var x = list[+box.querySelector('.sv-who').value], why = box.querySelector('.sv-why').value.trim();
          if (!why) { box.querySelector('.sv-err').textContent = '사유를 적어 주세요'; box.querySelector('.sv-why').focus(); return; }
          act(this, function () { return rpc('worship_exchange', { p_action: 'send', p_input: { kind: p[0], date: p[1], targetDate: x.date, slot: x.slot, name: x.name, reason: why } }); }, x.name + '님께 요청을 보냈습니다');
        };
      }).catch(function (e) { box.innerHTML = '<p style="font-size:.84rem;color:#A33A2A">' + esc(errText(e)) + '</p>'; });
    }

    /* ── 성가곡 선정 · 반주곡 변경 (2026-12-24 담임목사) — rpc worship_music_board · worship_music_set (supabase/20261224_1100) ── */
    var FIELD = 'padding:8px;font:inherit;font-size:.92rem;box-sizing:border-box;', BOX = 'background:#FBFAF8;border:1px solid #EFEDEA;border-radius:3px;padding:12px 14px;margin-top:8px';
    function songList(b) { return (b === 'h' ? window.HYMNS : window.CCMS) || []; }
    function songOf(x) { return songList(x.b).filter(function (s) { return s.no === Number(x.n); })[0]; }
    function songTitle(x) { var s = songOf(x); return s ? s.title : ''; }
    function songLabel(x) { return (x.b === 'h' ? '찬송가 ' + x.n + '장 ' : '모두의 찬양 ' + x.n + '번 ') + songTitle(x); }
    function sheetLink(x) { return 'modu/index.html#' + (x.b === 'h' ? 'hymn' : 'ccm') + '=' + x.n; }
    function songsHTML(s) {
      var out = (s.items || []).map(function (x) { return '<a href="' + sheetLink(x) + '" target="_blank" rel="noopener" style="color:inherit">' + esc(songLabel(x)) + '</a>'; }), im = s.images || [];
      if (im.length) out.push((s.title ? esc(s.title) + ' ' : '') + im.map(function (u, i) { return /^https:\/\//.test(u) ? '<a href="' + esc(u) + '" target="_blank" rel="noopener" style="color:inherit">악보 ' + (im.length > 1 ? i + 1 : '보기') + '</a>' : ''; }).join(' '));
      return out.join(' · ');
    }
    function musicWrap(id, title, body) {
      return '<div style="border-top:1px solid #E3E2DF;margin-top:16px;padding-top:14px">' + (music.admin
        ? '<details id="' + id + '"' + (musicOpen[id] ? ' open' : '') + '><summary style="cursor:pointer;font-size:.94rem;font-weight:700">' + title + '</summary>' + body + '</details>'
        : '<div id="' + id + '"><h4 style="margin:0 0 6px;font-size:.94rem">' + title + '</h4>' + body + '</div>') + '</div>';
    }
    function musicHTML() {
      var html = '';
      if (music.anthem) {
        var row = function (d) {
          var note = d.song ? (d.applied ? '예배 순서에 들어갔습니다' : d.saved ? '목사님이 설교 준비를 다시 열어 저장하면 들어갑니다' : '설교를 준비할 때 들어갑니다') : d.order ? '지금 예배 순서에 적힌 곡 ' + esc(d.order) : '아직 정하지 않았습니다';
          return '<div style="' + LINE + '"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><div style="flex:1;min-width:180px"><b>' + md(d.day) + '</b> ' + (d.song ? songsHTML(d.song) : '') +
            '<div style="' + SUB + '">' + note + '</div></div>' + (d.song ? '<button type="button" class="btn btn-line" data-anclear="' + d.day + '" style="' + BTN + '">비우기</button>' : '') +
            '<button type="button" class="btn btn-line" data-an="' + d.day + '" style="' + BTN + '">' + (d.song ? '바꾸기' : '곡 정하기') + '</button></div><div class="sv-mform"></div></div>';
        };
        html += musicWrap('svAnthem', '성가곡 선정', music.days.slice(0, 5).map(row).join('') + (music.days.length > 5 ? '<details style="' + LINE + '"><summary style="cursor:pointer;font-size:.88rem;color:#5B5A57">그 뒤 주일</summary>' + music.days.slice(5).map(row).join('') + '</details>' : ''));
      }
      if (music.accomp) {
        var free = ['기도송', '헌금송', '폐회송'].filter(function (l) { return !music.now.some(function (x) { return x.label === l; }); });
        html += musicWrap('svAccomp', '반주곡', '<p style="' + SUB + 'margin:0 0 6px">' + md(music.sunday) + ' 주일에 쓰는 곡입니다. 바꾸면 고른 주일부터 계속 쓰이고, 오늘의 예배 반주자 화면에 나옵니다.</p>' +
          (music.now.length ? '' : '<p style="' + SUB + 'margin:4px 0">저장된 반주곡이 아직 없습니다.</p>') +
          music.now.map(function (x, i) {
            var next = music.later.filter(function (y) { return y.label === x.label && y.slot === x.slot; });
            var memo = x.memo != null ? x.memo : x.detail, now = songsHTML(x) || '<span style="' + SUB + '">곡 없음</span>';
            /* 다음 주일부터로 바꾼 곡이 있으면 새 곡을 먼저 — 옛 곡이 앞에 남아 바뀌지 않은 것으로 보였다(2026-12-27) */
            return '<div style="' + LINE + '"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><div style="flex:1;min-width:180px"><b>' + esc(x.label) + (x.slot > 1 ? ' ' + x.slot : '') + '</b> ' + (next.length
              ? next.map(function (y) { return '<div><b>' + md(y.day) + '부터 새 곡</b> ' + songsHTML(y) + (y.memo ? ' <span style="' + SUB + '">' + esc(y.memo) + '</span>' : '') + '</div>'; }).join('') + '<div style="' + SUB + '">그 전까지는 지금 곡 ' + now + (memo ? ' · ' + esc(memo) : '') + '</div>'
              : now + (memo ? '<div style="' + SUB + '">' + esc(memo) + '</div>' : '')) +
              '</div><button type="button" class="btn btn-line" data-ac="' + i + '" style="' + BTN + '">바꾸기</button></div><div class="sv-mform"></div></div>';
          }).join('') +
          music.later.filter(function (y) { return !music.now.some(function (x) { return x.label === y.label && x.slot === y.slot; }); }).map(function (y) { return '<div style="' + LINE + '"><b>' + esc(y.label) + '</b> ' + songsHTML(y) + '<div style="' + SUB + '">' + md(y.day) + '부터</div></div>'; }).join('') +
          (free.length ? '<div style="' + LINE + 'display:flex;gap:8px;flex-wrap:wrap">' + free.map(function (l) { return '<button type="button" class="btn btn-line" data-acnew="' + l + '" style="' + BTN + '">' + l + ' 더하기</button>'; }).join('') + '</div><div class="sv-mform" id="svAcNew"></div>' : ''));
      }
      return html;
    }
    /* 곡 고르기 — 모두의 찬양(CCM) · 새찬송가에서 찾기 + 악보 올리기(곡명 필수). o: {kind, day, days?, label?, slot?, cur, max, memo?} */
    function musicForm(box, o) {
      if (box.innerHTML) { box.innerHTML = ''; return; }
      var F = { items: (o.cur && o.cur.items || []).slice(), images: (o.cur && o.cur.images || []).slice(), old: (o.cur && o.cur.images || []).slice(), out: [], book: 'c', up: 0 };
      if (F.items[0]) F.book = F.items[0].b === 'h' ? 'h' : 'c';
      box.innerHTML = '<div style="' + BOX + '"><div class="mf-sel" style="font-size:.92rem;margin-bottom:8px"></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn mf-book" data-b="c" style="' + BTN + '">모두의 찬양 · CCM</button><button type="button" class="btn mf-book" data-b="h" style="' + BTN + '">찬송가</button>' +
        '<input type="search" class="mf-q" aria-label="곡 찾기" placeholder="번호나 제목" style="' + FIELD + 'flex:1;min-width:140px"></div>' +
        '<div class="mf-list" style="max-height:230px;overflow:auto;background:#fff;border:1px solid #EFEDEA;border-radius:3px;margin-top:8px"></div>' +
        '<div style="margin-top:12px;font-size:.86rem;font-weight:700">책에 없는 곡은 악보 올리기</div><label style="display:block;margin-top:6px;font-size:.84rem">악보 파일 (사진 · PDF, 여러 장)<input type="file" class="mf-file" multiple accept="image/*,application/pdf" style="display:block;margin-top:4px;font:inherit;font-size:.86rem;max-width:100%"></label>' +
        '<div class="mf-files" style="font-size:.86rem;margin-top:6px"></div><label class="mf-tl" style="display:block;margin-top:8px;font-size:.84rem">올린 악보의 곡명 (꼭 적어 주세요)<input type="text" class="mf-title" maxlength="80" value="' + esc(o.cur && o.cur.title || '') + '" style="' + FIELD + 'display:block;width:100%;margin-top:4px"></label>' +
        (o.listen ? '<label style="display:block;margin-top:10px;font-size:.84rem">듣기 링크 (선택, 유튜브 주소 등 — 성가대원이 눌러 듣습니다)<input type="url" class="mf-listen" maxlength="500" placeholder="https://" value="' + esc(o.cur && o.cur.listen || '') + '" style="' + FIELD + 'display:block;width:100%;margin-top:4px"></label>' : '') +
        (o.memo ? '<label style="display:block;margin-top:10px;font-size:.84rem">메모 (선택)<input type="text" class="mf-memo" maxlength="100" placeholder="예: 전주 4마디, 2절까지" value="' + esc(o.cur ? (o.cur.memo != null ? o.cur.memo : o.cur.detail || '') : '') + '" style="' + FIELD + 'display:block;width:100%;margin-top:4px"></label>' : '') +
        (o.days ? '<label style="display:block;margin-top:10px;font-size:.84rem">언제부터<select class="mf-day" style="' + FIELD + 'display:block;margin-top:4px">' + o.days.map(function (d) { return '<option value="' + d + '"' + (d === o.from ? ' selected' : '') + '>' + md(d) + ' 주일부터</option>'; }).join('') + '</select></label>' : '') +
        '<div style="margin-top:12px"><button type="button" class="btn btn-solid mf-save" style="' + BTN + '">저장</button> <span class="mf-err" role="status" style="font-size:.84rem;color:#A33A2A"></span></div></div>';
      function $(s) { return box.querySelector(s); }
      function err(t) { $('.mf-err').textContent = t || ''; }
      function same(a, b) { return a.b === b.b && Number(a.n) === Number(b.n); }
      function paint() {
        $('.mf-sel').innerHTML = F.items.length ? '고른 곡: ' + F.items.map(function (x, i) { return '<b>' + esc(songLabel(x)) + '</b> <button type="button" class="btn btn-line" data-rm="' + i + '" aria-label="' + esc(songTitle(x)) + ' 빼기" style="padding:1px 8px;font-size:.8rem">빼기</button>'; }).join(' ') : '아래에서 곡을 눌러 고르세요.' + (o.max > 1 ? ' ' + o.max + '곡까지 고를 수 있습니다.' : '');
        $('.mf-files').innerHTML = F.images.map(function (u, i) { return '<span style="margin-right:12px"><a href="' + esc(u) + '" target="_blank" rel="noopener">악보 ' + (i + 1) + '</a> <button type="button" class="btn btn-line" data-rmf="' + i + '" aria-label="악보 ' + (i + 1) + ' 빼기" style="padding:1px 8px;font-size:.8rem">빼기</button></span>'; }).join('') + (F.up ? '올리는 중… (' + F.up + ')' : '') +
          (F.out.length ? '<div style="' + SUB + 'margin-top:4px">먼저 있던 악보 ' + F.out.length + '장은 새 악보로 바꿨습니다. <button type="button" class="btn btn-line mf-back" style="padding:1px 8px;font-size:.8rem">함께 쓰기</button></div>' : '');
        if ($('.mf-back')) $('.mf-back').onclick = function () { F.images = F.out.concat(F.images); F.out = []; F.old = []; paint(); };
        $('.mf-tl').hidden = !F.images.length && !F.up; $('.mf-tl').style.display = $('.mf-tl').hidden ? 'none' : 'block';
        each2(box, '[data-rm]', function (b) { b.onclick = function () { F.items.splice(+b.dataset.rm, 1); paint(); list(); }; });
        each2(box, '[data-rmf]', function (b) { b.onclick = function () { F.images.splice(+b.dataset.rmf, 1); paint(); }; });
      }
      function list() {
        each2(box, '.mf-book', function (b) { var on = b.dataset.b === F.book; b.className = 'btn mf-book ' + (on ? 'btn-solid' : 'btn-line'); b.setAttribute('aria-pressed', on); });
        var norm = function (t) { return String(t || '').replace(/\s+/g, '').toLowerCase(); }, q = norm($('.mf-q').value);
        var rows = songList(F.book).filter(function (s) { return !q || (/^\d+$/.test(q) ? String(s.no).indexOf(q) === 0 : norm(s.title).indexOf(q) >= 0 || (s.alt || []).some(function (a) { return norm(a).indexOf(q) >= 0; })); });
        $('.mf-list').innerHTML = rows.slice(0, 60).map(function (s) {
          var x = { b: F.book, n: s.no }, on = F.items.some(function (y) { return same(x, y); });
          return '<div style="display:flex;align-items:center;border-bottom:1px solid #F4F3F0' + (on ? ';background:#F4F3F0' : '') + '"><button type="button" data-song="' + s.no + '" aria-pressed="' + on + '" style="flex:1;min-width:0;text-align:left;border:0;background:none;font:inherit;font-size:.92rem;padding:9px 10px;cursor:pointer;color:#2B2A28">' + s.no + '  ' + esc(s.title) + (s.key ? ' <span style="' + SUB + '">' + esc(s.key) + '</span>' : '') + '</button><a href="' + sheetLink(x) + '" target="_blank" rel="noopener" style="padding:9px 10px;font-size:.82rem;color:#5B5A57">악보</a></div>';
        }).join('') + (rows.length > 60 ? '<p style="' + SUB + 'margin:8px 10px">' + rows.length + '곡 가운데 60곡입니다. 제목을 적으면 좁혀집니다.</p>' : rows.length ? '' : '<p style="' + SUB + 'margin:10px">찾는 곡이 없습니다. 아래에서 악보를 올려 주세요.</p>');
        each2(box, '[data-song]', function (b) {
          b.onclick = function () {
            var x = { b: F.book, n: +b.dataset.song }, i = -1; F.items.forEach(function (y, k) { if (same(x, y)) i = k; });
            err(''); if (i >= 0) F.items.splice(i, 1); else if (o.max === 1) F.items = [x]; else if (F.items.length >= o.max) { err(o.max + '곡까지 고를 수 있습니다. 먼저 하나를 빼 주세요.'); return; } else F.items.push(x);
            var top = $('.mf-list').scrollTop; paint(); list(); $('.mf-list').scrollTop = top;
          };
        });
      }
      each2(box, '.mf-book', function (b) { b.onclick = function () { F.book = b.dataset.b; list(); }; });
      $('.mf-q').oninput = list;
      $('.mf-file').onchange = function () {
        var inp = this, fs = Array.prototype.slice.call(inp.files || []).filter(function (f) { return /^(image\/(png|jpe?g|webp|gif)|application\/pdf)$/.test(f.type) || /\.(png|jpe?g|webp|gif|pdf)$/i.test(f.name); });
        inp.value = ''; err('');
        if (!fs.length) { err('사진(jpg · png)이나 PDF 파일을 골라 주세요.'); return; }
        if (!(window.ChurchUpload && ChurchUpload.isReady())) { err('지금은 파일을 올릴 수 없습니다.'); return; }
        F.up += fs.length; paint();
        fs.reduce(function (p, f) {
          return p.then(function () { return ChurchUpload.upload(f, { folder: o.kind === 'accomp' ? 'worship/accomp' : 'worship/songs', compress: false }); })
            .then(function (r) {
              /* 새 악보를 올리면 불러온 옛 악보는 뺀다 — 옛 악보 뒤에 붙어 함께 저장되었다(2026-12-27) */
              if (F.old.length) { F.out = F.images.filter(function (u) { return F.old.indexOf(u) >= 0; }); F.images = F.images.filter(function (u) { return F.old.indexOf(u) < 0; }); F.old = []; }
              F.images.push(r.url);
            }, function (e) { err('「' + f.name + '」 올리기 실패: ' + errText(e)); }).then(function () { F.up--; if (box.contains(inp)) paint(); });
        }, Promise.resolve());
      };
      $('.mf-save').onclick = function () {
        var btn = this, title = $('.mf-title').value.trim().replace(/\s+/g, ' ');
        if (F.up) { err('악보를 올리는 중입니다. 잠시 뒤 다시 눌러 주세요.'); return; }
        if (!F.items.length && !F.images.length) { err('곡을 고르거나 악보를 올려 주세요.'); return; }
        if (F.images.length && !title) { err('올린 악보의 곡명을 적어 주세요.'); $('.mf-title').focus(); return; }
        var names = F.items.map(function (x) { return '«' + songTitle(x) + '»'; }); if (F.images.length) names.push('«' + title + '»');
        var listen = o.listen ? $('.mf-listen').value.trim() : '';
        if (listen && !/^https?:\/\/\S+$/.test(listen)) { err('듣기 링크는 https:// 로 시작하는 주소를 넣어 주세요.'); $('.mf-listen').focus(); return; }
        var day = o.days ? $('.mf-day').value : o.day;
        btn.disabled = true; err('');
        rpc('worship_music_set', { p_kind: o.kind, p_input: { day: day, label: o.label, slot: o.slot, items: F.items, images: F.images, title: title, names: names.join(', '), memo: o.memo ? $('.mf-memo').value : '', listen: listen } })
          .then(refresh).then(function () { say(o.kind === 'accomp' ? o.label + ' 곡을 ' + md(day) + ' 주일부터 바꿨습니다' : md(day) + ' 성가곡을 정했습니다: ' + names.join(', ')); })
          .catch(function (e) { btn.disabled = false; err(errText(e)); });
      };
      paint(); list();
    }
    function musicWire() {
      ['svAnthem', 'svAccomp'].forEach(function (id) { var d = el.querySelector('#' + id); if (d && d.tagName === 'DETAILS') d.ontoggle = function () { musicOpen[id] = d.open; }; });
      function formOf(b) { return b.parentNode.parentNode.querySelector('.sv-mform'); }
      var sundaysAhead = []; for (var i = 0; i < 12; i++) { var d = at(music.sunday || music.today); d.setDate(d.getDate() + i * 7); sundaysAhead.push(d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2)); }
      each('[data-an]', function (b) { b.onclick = function () { var d = music.days.filter(function (x) { return x.day === b.dataset.an; })[0]; musicForm(formOf(b), { kind: 'anthem', day: d.day, cur: d.song, max: 2, listen: true }); }; });
      each('[data-anclear]', function (b) { b.onclick = function () { if (confirm(md(b.dataset.anclear) + ' 성가곡을 비울까요?')) act(b, function () { return rpc('worship_music_set', { p_kind: 'anthem', p_input: { day: b.dataset.anclear, clear: true } }); }, '성가곡을 비웠습니다'); }; });
      each('[data-ac]', function (b) { b.onclick = function () { var x = music.now[+b.dataset.ac], y = music.later.filter(function (z) { return z.label === x.label && z.slot === x.slot; })[0]; musicForm(formOf(b), { kind: 'accomp', label: x.label, slot: x.slot, cur: y || x, from: y && y.day, max: 4, memo: true, days: sundaysAhead }); }; });
      each('[data-acnew]', function (b) { b.onclick = function () { var box = el.querySelector('#svAcNew'); box.innerHTML = ''; musicForm(box, { kind: 'accomp', label: b.dataset.acnew, slot: 1, max: 4, memo: true, days: sundaysAhead }); box.firstChild.insertAdjacentHTML('afterbegin', '<div style="font-weight:700;margin-bottom:8px">' + b.dataset.acnew + '</div>'); }; });
    }

    /* ── 성가대 (2026-12-24 담임목사) — 그 주 악보 · 듣기 · 이전 곡 ── */
    function choirItems(s) {   /* 예전 순서의 곡 기록(j · w 번호, hno)도 지금 번호로 */
      var old = function (b, n) { var h = (window.CCMS || []).filter(function (c) { return c[b] === Number(n); })[0]; return h ? { b: 'c', n: h.no } : null; };
      var a = (s.items && s.items.length ? s.items : s.jnos || []).map(function (x) {
        return typeof x !== 'object' ? old('j', x) : x.b === 'j' || x.b === 'w' ? old(x.b, x.n) : { b: x.b === 'h' ? 'h' : 'c', n: Number(x.n || x.no) };
      }).filter(function (x) { return x && x.n; });
      return a.length || !s.hno ? a : [{ b: 'h', n: Number(s.hno) }];
    }
    function choirFiles(s) { return (s.images || []).concat(s.url ? [s.url] : []).filter(function (u, i, a) { return /^https:\/\//.test(u) && a.indexOf(u) === i; }); }
    function choirTitle(s) {
      var t = choirItems(s).map(songLabel); if (choirFiles(s).length && (s.title || !t.length)) t.push(s.title || s.detail || '올린 악보');
      return t.join(' · ') || s.detail;
    }
    function choirRow(s, big) {
      var has = choirItems(s).length || choirFiles(s).length;
      return '<div style="' + LINE + '"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><div style="flex:1;min-width:180px">' + (big ? '<div style="' + SUB + '">' + big + '</div>' : '') +
        '<b>' + (s.day < choir.sunday ? s.day.slice(0, 4) + '년 ' : '') + md(s.day) + '</b> ' + esc(choirTitle(s)) + (has ? '' : '<div style="' + SUB + '">저장된 악보가 없습니다</div>') + '</div>' +
        (/^https?:\/\//.test(s.listen || '') ? '<a class="btn btn-line" href="' + esc(s.listen) + '" target="_blank" rel="noopener" style="' + BTN + '">듣기</a>' : '') +
        (has ? '<button type="button" class="btn btn-line" data-chs="' + s.day + '" aria-expanded="false" style="' + BTN + '">악보 보기</button>' : '') + '</div><div class="sv-sheet"></div></div>';
    }
    function choirHTML() {
      var now = choir.songs.filter(function (s) { return s.day === choir.sunday; })[0], next = choir.songs.filter(function (s) { return s.day > choir.sunday; }), past = choir.songs.filter(function (s) { return s.day < choir.sunday; }).reverse();
      var body = (now ? choirRow(now, '이번 주일') : '<div style="' + LINE + '"><div style="' + SUB + '">이번 주일</div><b>' + md(choir.sunday) + '</b> 성가곡이 아직 정해지지 않았습니다</div>') +
        next.map(function (s) { return choirRow(s, '다음 곡'); }).join('') +
        (past.length ? '<details id="svChoirPast"' + (musicOpen.svChoirPast ? ' open' : '') + ' style="' + LINE + '"><summary style="cursor:pointer;font-size:.92rem">이전 곡 ' + past.length + '곡</summary><input type="search" id="svChoirQ" aria-label="이전 곡 찾기" placeholder="곡 이름으로 찾기" style="' + FIELD + 'width:100%;margin:10px 0 6px"><div id="svChoirList">' + past.map(function (s) { return choirRow(s); }).join('') + '</div></details>' : '');
      return '<div style="border-top:1px solid #E3E2DF;margin-top:16px;padding-top:14px">' + (choir.admin
        ? '<details id="svChoir"' + (musicOpen.svChoir ? ' open' : '') + '><summary style="cursor:pointer;font-size:.94rem;font-weight:700">성가대</summary>' + body + '</details>'
        : '<div id="svChoir"><h4 style="margin:0 0 6px;font-size:.94rem">성가대</h4>' + body + '</div>') + '</div>';
    }
    function choirWire() {
      ['svChoir', 'svChoirPast'].forEach(function (id) { var d = el.querySelector('#' + id); if (d && d.tagName === 'DETAILS') d.ontoggle = function () { musicOpen[id] = d.open; }; });
      each('[data-chs]', function (b) {
        b.onclick = function () {
          var box = b.parentNode.parentNode.querySelector('.sv-sheet'), s = choir.songs.filter(function (x) { return x.day === b.dataset.chs; })[0], open = !box.innerHTML;
          b.textContent = open ? '악보 닫기' : '악보 보기'; b.setAttribute('aria-expanded', open);
          if (!open) { box.innerHTML = ''; return; }
          var one = function (src, name) { return '<figure style="margin:10px 0 0"><figcaption style="' + SUB + '">' + esc(name) + ' <a href="' + esc(src) + '" target="_blank" rel="noopener">크게 보기</a></figcaption>' + '<img src="' + esc(src) + '" alt="' + esc(name) + ' 악보" style="display:block;width:100%;height:auto;margin-top:4px;border:1px solid #EFEDEA;background:#fff"></figure>'; };
          box.innerHTML = choirItems(s).map(function (x) { return one('modu/data/' + (x.b === 'h' ? 'hymn' : 'ccm') + '/' + ('00' + x.n).slice(-3) + '.webp', songLabel(x)); }).join('') +
            choirFiles(s).map(function (u, i, a) { var n = (s.title || s.detail || '올린 악보') + (a.length > 1 ? ' ' + (i + 1) : ''); return /\.pdf([?#]|$)/i.test(u) ? '<p style="margin:10px 0 0"><a class="btn btn-line" href="' + esc(u) + '" target="_blank" rel="noopener" style="' + BTN + '">' + esc(n) + ' PDF 열기</a></p>' : one(u, n); }).join('');
        };
      });
      var q = el.querySelector('#svChoirQ'); if (q) q.oninput = function () {
        var t = q.value.replace(/\s+/g, '').toLowerCase();
        Array.prototype.forEach.call(el.querySelector('#svChoirList').children, function (r) { r.hidden = !!t && r.textContent.replace(/\s+/g, '').toLowerCase().indexOf(t) < 0; r.style.display = r.hidden ? 'none' : ''; });
      };
    }
    /* ── 주일 식탁교제 ── 성도: 메뉴 고르기 · 담당: 날짜별 메뉴 · 날짜 정하기 · 지난 기록 */
    var FIELD = 'padding:9px;font:inherit;font-size:16px;box-sizing:border-box;border:1px solid #D9D8D5;border-radius:3px;', TAP = 'min-height:44px;border-radius:3px;font:inherit;font-size:.92rem;cursor:pointer;', MINE = '내가 했던 메뉴';
    function ymd(y, m, d) { return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2); }
    function ko(d) { return (d.slice(0, 4) === meal.today.slice(0, 4) || (d > meal.today && days(meal.today, d) < 300) ? '' : d.slice(0, 4) + '년 ') + md(d); }
    function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
    function cats() { return uniq(meal.dishes.map(function (x) { return x.category; })); }
    function count(list) { return list.length ? uniq(list.map(function (s) { return s.name; })).length + '분 · ' + list.length + '가지' : '아직 신청 없음'; }
    function dayOf(d) { return meal.days.filter(function (x) { return x.day === d; })[0]; }
    function mineOn(d) { return d.signups.filter(function (s) { return s.mine; }); }
    function openDays() { return meal.linked ? meal.days.filter(function (d) { return d.open !== false || mineOn(d).length; }) : []; }
    function menuList(list, may) {
      if (!list.length) return '';
      return '<div style="background:#FBFAF8;border:1px solid #EFEDEA;border-radius:3px;padding:10px 14px;margin-top:10px">' + uniq(list.map(function (s) { return s.category; })).map(function (c, i) {
        var rows = list.filter(function (s) { return s.category === c; });
        return '<div style="' + (i ? 'margin-top:10px' : '') + '"><span style="' + SUB + '">' + esc(c) + ' ' + rows.length + '</span>' + rows.map(function (s) {
          return '<div style="display:flex;align-items:center;gap:8px;min-height:34px;font-size:.92rem"><span style="flex:1;min-width:0;overflow-wrap:anywhere"><b>' + esc(s.dish) + '</b> · ' + esc(s.name) + (s.memo ? ' <span style="' + SUB + '">' + esc(s.memo) + '</span>' : '') + (s.paper && may === 'all' ? ' <span style="' + SUB + '">(종이)</span>' : '') + '</span>' +
            (may && (may === 'all' || s.mine) ? '<button type="button" class="btn btn-line" data-cancel="' + esc(s.id) + '" aria-label="' + esc(s.name) + ' ' + esc(s.dish) + ' 신청 취소" style="' + BTN + 'min-height:40px">취소</button>' : '') + '</div>';
        }).join('') + '</div>';
      }).join('') + '</div>';
    }
    function mealHTML() {
      var html = '', list = openDays();
      if (meal.linked) {
        if (!list.some(function (d) { return d.day === openDay; })) openDay = list.length ? list[0].day : '';
        html = '<div id="meal" style="border-top:1px solid #E3E2DF;margin-top:16px;padding-top:14px;scroll-margin-top:90px"><h4 style="margin:0 0 6px;font-size:.94rem">주일 식탁교제 봉사 신청</h4>' +
          (list.length ? '' : '<p style="' + SUB + 'margin:4px 0">지금 신청받는 식탁교제가 없습니다.</p>') + list.map(function (d) {
            return '<details class="sv-day" data-day="' + d.day + '"' + (d.day === openDay ? ' open' : '') + ' style="' + LINE + '"><summary style="cursor:pointer;padding:4px 0"><b>' + ko(d.day) + ' 주일</b> <span style="' + SUB + '">' +
              (d.note ? esc(d.note) + ' · ' : '') + count(d.signups) + '</span></summary>' + (d.open === false ? '' : pickHTML(d)) + (d.signups.length ? '<div style="font-size:.9rem;font-weight:700;margin-top:18px">지금까지 신청한 메뉴</div>' : '') + menuList(d.signups, 'mine') + '</details>';
          }).join('') + '</div>';
      }
      return html + (meal.admin ? '<div id="svMgr" style="border-top:1px solid #E3E2DF;margin-top:16px;padding-top:14px;scroll-margin-top:90px"></div>' : '');
    }
    /* 메뉴 고르기 — 한 번에 한 종류만 보여 휴대폰에서 길게 내리지 않는다 */
    function pickHTML(d) {
      var tabs = (meal.mine.length ? [MINE] : []).concat(cats());
      if (tabs.indexOf(cat[d.day]) < 0) cat[d.day] = tabs[0];
      return '<div style="margin-top:14px"><div style="font-size:.9rem;font-weight:700;margin-bottom:8px">해 오실 메뉴 고르기</div>' +
        '<div class="sv-cats" role="group" aria-label="메뉴 종류" style="display:flex;flex-wrap:wrap;gap:6px">' + tabs.map(function (c) { return '<button type="button" data-c="' + esc(c) + '" style="' + TAP + 'min-height:40px;font-size:.84rem;padding:4px 10px"></button>'; }).join('') + '</div>' +
        '<div class="sv-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:8px;margin-top:10px"></div>' +
        '<div style="display:flex;gap:8px;margin-top:10px"><input type="text" class="sv-own" maxlength="30" aria-label="목록에 없는 메뉴" placeholder="목록에 없는 메뉴" style="' + FIELD + 'flex:1;min-width:0"><button type="button" class="btn btn-line sv-own-add" style="' + BTN + 'min-height:44px">더하기</button></div>' +
        '<div class="sv-sel" aria-live="polite" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px"></div>' +
        '<input type="text" class="sv-memo" maxlength="100" aria-label="남길 말" placeholder="남길 말(선택) 예: 30인분" style="' + FIELD + 'width:100%;margin-top:10px">' +
        '<button type="button" class="btn btn-solid sv-apply" style="' + BTN + 'width:100%;min-height:48px;margin-top:10px;font-size:.96rem"></button></div>';
    }
    function pickWire(box, d) {
      var day = d.day, sel = picks[day] || (picks[day] = []), mine = mineOn(d).map(function (s) { return s.dish; }), taken = {}, own = box.querySelector('.sv-own'), go = box.querySelector('.sv-apply');
      d.signups.forEach(function (s) { taken[s.dish] = (taken[s.dish] || 0) + 1; });
      function has(n) { return sel.some(function (p) { return p.dish === n; }); }
      function drop(n) { for (var i = sel.length; i--;) if (sel[i].dish === n) sel.splice(i, 1); }
      function put(n, c) { if (sel.length + mine.length >= 10) { say('한 분이 하루 10가지까지 신청할 수 있습니다', true); return; } if (!has(n) && mine.indexOf(n) < 0) sel.push({ dish: n, category: c }); }
      function paint(focus) {
        var c = cat[day];
        each2(box, '[data-c]', function (b) {
          var on = b.dataset.c === c, n = b.dataset.c === MINE ? 0 : sel.filter(function (p) { return p.category === b.dataset.c; }).length;
          b.textContent = b.dataset.c + (n ? ' ' + n : ''); b.setAttribute('aria-pressed', on);
          b.style.background = on ? '#EFEDEA' : '#fff'; b.style.border = '1px solid ' + (on ? '#8A8A86' : '#E3E2DF'); b.style.color = '#2B2A28'; b.style.fontWeight = on || n ? '700' : '400';
        });
        var list = c === MINE ? meal.mine.slice(0, 12).map(function (x) { return { name: x.dish, category: x.category }; }) : meal.dishes.filter(function (x) { return x.category === c; });
        box.querySelector('.sv-grid').innerHTML = list.map(function (x) {
          var done = mine.indexOf(x.name) >= 0, on = has(x.name), sub = done ? '신청함' : taken[x.name] ? taken[x.name] + '분 신청' : '';
          return '<button type="button" data-pick="' + esc(x.name) + '" data-cat="' + esc(x.category) + '" aria-pressed="' + on + '"' + (done ? ' disabled' : '') + ' style="' + TAP + 'padding:6px 8px;overflow-wrap:anywhere;border:1px solid ' + (on ? '#111111' : '#D9D8D5') + ';background:' + (on ? '#111111' : done ? '#F5F4F1' : '#fff') + ';color:' + (on ? '#fff' : done ? '#6F6E6B' : '#2B2A28') + '">' +
            esc(x.name) + (sub ? '<span style="display:block;font-size:.76rem;opacity:.8">' + sub + '</span>' : '') + '</button>';
        }).join('');
        box.querySelector('.sv-sel').innerHTML = sel.map(function (p) { return '<button type="button" data-drop="' + esc(p.dish) + '" aria-label="' + esc(p.dish) + ' 빼기" style="' + TAP + 'min-height:40px;padding:4px 12px;border:1px solid #111111;background:#fff;color:#2B2A28">' + esc(p.dish) + ' &times;</button>'; }).join('');
        go.disabled = !sel.length; go.style.opacity = sel.length ? '' : '.45'; go.textContent = sel.length ? sel.length + '가지 신청하기' : '메뉴를 골라 주세요';
        each2(box, '[data-pick]', function (b) {
          b.onclick = function () { say(''); if (has(b.dataset.pick)) drop(b.dataset.pick); else put(b.dataset.pick, b.dataset.cat); paint(b.dataset.pick); };
          if (focus === b.dataset.pick) b.focus({ preventScroll: true });
        });
        each2(box, '[data-drop]', function (b) { b.onclick = function () { drop(b.dataset.drop); paint(); }; });
      }
      each2(box, '[data-c]', function (b) { b.onclick = function () { cat[day] = b.dataset.c; paint(); }; });
      function addOwn() {
        var v = own.value.trim().replace(/\s+/g, ' '); if (!v) { own.focus(); return; }
        var known = meal.dishes.filter(function (x) { return x.name === v; })[0]; say(''); put(v, known ? known.category : cat[day] === MINE ? '' : cat[day]); own.value = ''; paint();
      }
      box.querySelector('.sv-own-add').onclick = addOwn;
      own.onkeydown = function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addOwn(); } };
      go.onclick = function () {
        openDay = day;
        act(go, function () { return rpc('fellowship_apply', { p_action: 'signup', p_input: { day: day, dishes: sel, memo: box.querySelector('.sv-memo').value } }).then(function (v) { picks[day] = []; return v; }); }, md(day) + ' 식탁교제에 신청했습니다. 감사합니다');
      };
      paint();
    }

    /* 담당 칸 */
    function mgrDraw(focus) {
      var box = el.querySelector('#svMgr'); if (!box) return;
      box.innerHTML = '<h4 style="margin:0 0 8px;font-size:.94rem">식탁교제 담당</h4><div role="group" aria-label="식탁교제 담당" style="display:flex;gap:6px">' + [['menu', '날짜별 메뉴'], ['days', '날짜 정하기'], ['past', '지난 기록']].map(function (t) {
        var on = mgr.tab === t[0];
        return '<button type="button" data-mt="' + t[0] + '" aria-pressed="' + on + '" style="' + TAP + 'flex:1;padding:6px 4px;border:1px solid ' + (on ? '#111111' : '#D9D8D5') + ';background:' + (on ? '#111111' : '#fff') + ';color:' + (on ? '#fff' : '#2B2A28') + '">' + t[1] + '</button>';
      }).join('') + '</div><div style="margin-top:6px">' + { menu: menuHTML, days: daysHTML, past: pastHTML }[mgr.tab]() + '</div>';
      each2(box, '[data-mt]', function (b) { b.onclick = function () { mgr.tab = b.dataset.mt; if (mgr.tab === 'past') pastLoad(); mgrDraw('[data-mt="' + mgr.tab + '"]'); }; });
      ({ menu: menuWire, days: daysWire, past: pastWire })[mgr.tab](box);
      var f = focus && box.querySelector(focus); if (f) f.focus({ preventScroll: true });
    }
    function menuHTML() {
      if (!meal.days.length) return '<p style="' + SUB + 'margin:10px 0">정해진 식탁교제가 없습니다.</p>';
      if (!dayOf(mgr.open)) mgr.open = meal.days[0].day;
      return meal.days.map(function (d) {
        var none = cats().filter(function (c) { return c !== '기타' && !d.signups.some(function (s) { return s.category === c; }); });
        return '<details class="sv-mday" data-day="' + d.day + '"' + (d.day === mgr.open ? ' open' : '') + ' style="' + LINE + '"><summary style="cursor:pointer;padding:4px 0"><b>' + ko(d.day) + ' 주일</b> <span style="' + SUB + '">' + count(d.signups) + '</span></summary>' +
          menuList(d.signups, 'all') + (d.signups.length && none.length ? '<p style="' + SUB + 'margin:8px 0 0">아직 없는 종류: ' + esc(none.join(', ')) + '</p>' : '') +
          '<details class="sv-paper"' + (paperDay === d.day ? ' open' : '') + ' style="margin-top:12px;border:1px solid #EFEDEA;border-radius:3px;padding:10px 14px"><summary style="cursor:pointer;font-size:.88rem">종이 신청 넣기</summary>' +
          '<form class="sv-pform" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><input name="person" maxlength="20" required autocomplete="off" aria-label="종이에 적은 분 이름" placeholder="이름" style="' + FIELD + 'flex:1 1 90px;min-width:90px">' +
          '<input name="dish" maxlength="120" required autocomplete="off" list="svDishes" aria-label="메뉴" placeholder="메뉴 (여러 가지는 쉼표로)" style="' + FIELD + 'flex:3 1 180px;min-width:150px">' +
          '<input name="memo" maxlength="100" autocomplete="off" aria-label="남길 말" placeholder="남길 말(선택)" style="' + FIELD + 'flex:2 1 120px;min-width:110px">' +
          '<button type="submit" class="btn btn-solid" style="' + BTN + 'min-height:44px">넣기</button></form><p class="sv-pmsg" role="status" style="margin:8px 0 0;' + SUB + '"></p></details>' +
          '<div style="display:flex;align-items:center;gap:8px;margin-top:10px"><select class="sv-size" aria-label="용지 크기" style="' + FIELD + '"><option>A4</option><option>A3</option></select><button type="button" class="btn btn-line sv-pdf" style="' + BTN + 'min-height:44px">게시용 신청서 PDF</button></div></details>';
      }).join('');
    }
    function menuWire(root) {
      each2(root, '.sv-mday', function (box) {
        var day = box.dataset.day, pb = box.querySelector('.sv-pdf'), pf = box.querySelector('.sv-pform');
        pb.onclick = function () {
          var size = box.querySelector('.sv-size').value; pb.disabled = true;
          /* 누르는 순간의 신청까지 들어가도록 새로 받아서 만든다 */
          rpc('fellowship_board').then(function (b) {
            var d = b.days.filter(function (x) { return x.day === day; })[0]; if (!d) throw new Error('내려진 날짜입니다. 새로고침해 주세요.');
            return sheetPDF(d, b.dishes, size);
          }).then(function (bytes) {
            var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
            a.download = '식탁교제_신청서_' + day + '_' + size + '.pdf'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
            say('신청서 PDF를 내려받았습니다');
          }).catch(function (e) { say(errText(e), true); }).then(function () { pb.disabled = false; });
        };
        pf.onsubmit = function (e) {
          e.preventDefault();
          var who = pf.elements.person.value.trim(), list = pf.elements.dish.value.split(/[,，、]/).map(function (x) { return x.trim(); }).filter(Boolean), sb = pf.querySelector('button');
          if (sb.disabled) return;
          function pmsg(t, bad) { var m = el.querySelector('.sv-mday[data-day="' + day + '"] .sv-pmsg'); if (m) { m.textContent = t; m.style.color = bad ? '#A33A2A' : '#2B2A28'; } }
          if (!who || !list.length) { pmsg('이름과 메뉴를 적어 주세요', true); return; }
          sb.disabled = true; paperDay = mgr.open = day;
          rpc('fellowship_apply', { p_action: 'signup', p_input: { day: day, person: who, memo: pf.elements.memo.value, dishes: list.map(function (x) { return { dish: x }; }) } }).then(refresh).then(function () {
            pmsg(who + '님 ' + list.join(', ') + ' 넣었습니다.');
            var n = el.querySelector('.sv-mday[data-day="' + day + '"] .sv-pform'); if (n) n.elements.person.focus({ preventScroll: true });
          }).catch(function (x) { sb.disabled = false; pmsg(errText(x), true); });
        };
        box.ontoggle = function (e) { if (e.target === box && box.open) mgr.open = day; };
      });
      cancelWire(root);
    }
    /* 날짜 정하기 — 달력에서 주일을 눌러 여러 달을 한 번에. 고른 날은 달을 넘겨도 남는다 */
    function monthAdd(m, n) { var d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); return ymd(d.getFullYear(), d.getMonth() + 1, 1).slice(0, 7); }
    function calHTML(m) {
      var y = +m.slice(0, 4), mo = +m.slice(5, 7), out = '', i, first = new Date(y, mo - 1, 1).getDay(), last = new Date(y, mo, 0).getDate();
      for (i = 0; i < first; i++) out += '<span></span>';
      for (i = 1; i <= last; i++) {
        var d = ymd(y, mo, i), set = dayOf(d), on = mgr.sel.indexOf(d) >= 0, box = 'display:flex;align-items:center;justify-content:center;height:44px;font-size:.92rem;';
        if ((first + i - 1) % 7 || d < meal.today) { out += '<span style="' + box + 'color:' + (set ? '#2B2A28' : '#B9B8B4') + '">' + i + '</span>'; continue; }
        out += set ? '<span role="img" aria-label="' + md(d) + ' 정해진 날" style="' + box + 'background:#111111;color:#fff;border-radius:3px;font-weight:700">' + i + '</span>'
          : '<button type="button" data-sun="' + d + '" aria-pressed="' + on + '" aria-label="' + md(d) + ' 주일" style="' + box + 'width:100%;padding:0;font-family:inherit;cursor:pointer;border-radius:3px;font-weight:700;color:#A33A2A;background:' + (on ? '#F6E7E3' : '#fff') + ';border:' + (on ? '2px solid #A33A2A' : '1px solid #D9D8D5') + '">' + i + '</button>';
      }
      return '<div class="sv-cal"><div style="text-align:center;font-weight:700;font-size:.92rem;line-height:44px;margin-bottom:4px">' + y + '년 ' + mo + '월</div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px">' +
        '일월화수목금토'.split('').map(function (w, i) { return '<span style="text-align:center;font-size:.76rem;color:' + (i ? '#6F6E6B' : '#A33A2A') + '">' + w + '</span>'; }).join('') + out + '</div></div>';
    }
    function daysHTML() {
      var now = meal.today.slice(0, 7), n = el.clientWidth >= 560 ? 2 : 1, nav = 'width:44px;' + TAP + 'border:1px solid #D9D8D5;background:#fff;color:#2B2A28;font-size:1.1rem;', cals = '';
      if (!mgr.month || mgr.month < now) mgr.month = now;
      for (var i = 0; i < n; i++) cals += calHTML(monthAdd(mgr.month, i));
      mgr.sel = mgr.sel.filter(function (d) { return !dayOf(d) && d >= meal.today; }).sort();
      return '<div style="display:flex;justify-content:space-between;margin:8px 0 -44px"><button type="button" data-nav="-1" aria-label="앞 달" style="' + nav + (mgr.month === now ? 'visibility:hidden' : '') + '">&lsaquo;</button><button type="button" data-nav="1" aria-label="다음 달" style="' + nav + '">&rsaquo;</button></div>' +
        '<div style="display:grid;grid-template-columns:repeat(' + n + ',minmax(0,1fr));gap:18px">' + cals + '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><input type="text" id="svNote" maxlength="100" aria-label="안내(선택)" placeholder="안내(선택) 예: 60인분" value="' + esc(mgr.note) + '" style="' + FIELD + 'flex:1 1 150px;min-width:0"><button type="button" class="btn btn-solid" id="svDayAdd" style="' + BTN + 'min-height:44px;flex:1 1 150px' + (mgr.sel.length ? '' : ';opacity:.45') + '"' + (mgr.sel.length ? '' : ' disabled') + '>' + (mgr.sel.length ? mgr.sel.length + '일 정하기' : '주일을 눌러 고르세요') + '</button></div>' +
        (mgr.sel.length ? '<p style="margin:8px 0 0;font-size:.88rem">고른 날: ' + mgr.sel.map(ko).join(', ') + '</p>' : '') +
        (meal.days.length ? '<div style="margin-top:14px;font-size:.88rem;font-weight:700">정해진 날</div>' : '') + meal.days.map(function (d) {
          return '<form class="sv-set" data-day="' + d.day + '" style="' + LINE + 'display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="flex:1 1 ' + (n > 1 ? '130px' : '60%') + ';font-size:.92rem"><b>' + ko(d.day) + '</b><span style="display:block;' + SUB + '">' + (d.open ? '공지 중' : d.from ? ko(d.from) + '부터 공지' : '') + '</span></span>' +
            '<input name="note" maxlength="100" aria-label="' + md(d.day) + ' 안내" placeholder="안내" value="' + esc(d.note) + '" style="' + FIELD + 'flex:2 1 ' + (n > 1 ? '110px' : '60%') + ';min-width:0' + (n > 1 ? '' : ';order:1') + '"><button type="submit" class="btn btn-solid" hidden style="' + BTN + 'min-height:44px' + (n > 1 ? '' : ';order:2') + '">저장</button><button type="button" class="btn btn-line" data-close="' + d.day + '" style="' + BTN + 'min-height:44px">내리기</button></form>';
        }).join('');
    }
    function daysWire(box) {
      each2(box, '[data-nav]', function (b) { b.onclick = function () { mgr.month = monthAdd(mgr.month, +b.dataset.nav); mgrDraw('[data-nav="' + b.dataset.nav + '"]'); }; });
      each2(box, '[data-sun]', function (b) { b.onclick = function () { var d = b.dataset.sun, i = mgr.sel.indexOf(d); if (i < 0) mgr.sel.push(d); else mgr.sel.splice(i, 1); mgrDraw('[data-sun="' + d + '"]'); }; });
      box.querySelector('#svNote').oninput = function () { mgr.note = this.value; };
      box.querySelector('#svDayAdd').onclick = function () {
        var list = mgr.sel.slice(), note = mgr.note;
        act(this, function () { return rpc('fellowship_apply', { p_action: 'days_add', p_input: { days: list, note: note } }).then(function (v) { mgr.sel = []; mgr.note = ''; return v; }); }, list.map(ko).join(', ') + ' 식탁교제를 정했습니다');
      };
      each2(box, '.sv-set', function (f) {
        var d = dayOf(f.dataset.day), save = f.querySelector('[type=submit]');
        save.style.display = 'none';
        f.elements.note.oninput = function () { save.hidden = f.elements.note.value.trim() === d.note; save.style.display = save.hidden ? 'none' : ''; };
        f.onsubmit = function (e) {
          e.preventDefault(); if (save.hidden || save.disabled) return;
          act(save, function () { return rpc('fellowship_apply', { p_action: 'day_add', p_input: { day: d.day, note: f.elements.note.value } }); }, md(d.day) + ' 안내를 고쳤습니다');
        };
        f.querySelector('[data-close]').onclick = function () {
          if (!confirm(md(d.day) + ' 식탁교제를 내릴까요?' + (d.signups.length ? ' 신청 ' + d.signups.length + '가지가 있습니다.' : '') + ' 공지도 내려가고, 신청 기록은 남습니다.')) return;
          act(this, function () { return rpc('fellowship_apply', { p_action: 'day_close', p_input: { day: d.day } }); }, md(d.day) + ' 식탁교제를 내렸습니다');
        };
      });
    }
    /* 지난 기록 — 해마다 */
    function pastLoad(y) {
      mgr.err = '';
      rpc('fellowship_history', { p_year: y || null }).then(function (h) { mgr.hist = h; }, function (e) { mgr.err = errText(e); }).then(function () { if (mgr.tab === 'past') mgrDraw(y ? '[data-y="' + y + '"]' : ''); });
    }
    function pastHTML() {
      var h = mgr.hist, p = '<p style="' + SUB + 'margin:10px 0">';
      if (mgr.err) return p + esc(mgr.err) + '</p>';
      if (!h) return p + '불러오는 중…</p>';
      if (!h.days.length) return p + '지난 식탁교제 기록이 아직 없습니다.</p>';
      return '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">' + h.years.map(function (y) { var on = y === h.year; return '<button type="button" data-y="' + y + '" aria-pressed="' + on + '" style="' + TAP + 'min-height:40px;padding:4px 12px;background:' + (on ? '#EFEDEA' : '#fff') + ';color:#2B2A28;border:1px solid ' + (on ? '#8A8A86' : '#E3E2DF') + ';font-weight:' + (on ? 700 : 400) + '">' + y + '년</button>'; }).join('') + '</div>' +
        h.days.map(function (d) {
          return '<details style="' + LINE + '"><summary style="cursor:pointer;padding:4px 0"><b>' + md(d.day) + ' 주일</b> <span style="' + SUB + '">' + (d.note ? esc(d.note) + ' · ' : '') + (d.signups.length ? count(d.signups) : '신청 기록 없음') + (d.closed ? ' · 내린 날' : '') + '</span></summary>' + menuList(d.signups) + '</details>';
        }).join('');
    }
    function pastWire(box) { each2(box, '[data-y]', function (b) { b.onclick = function () { pastLoad(+b.dataset.y); }; }); }

    function cancelWire(root) {
      each2(root, '[data-cancel]', function (b) { b.onclick = function () { if (confirm('이 신청을 취소할까요?')) act(b, function () { return rpc('fellowship_apply', { p_action: 'cancel', p_input: { id: b.dataset.cancel } }); }, '신청을 취소했습니다'); }; });
    }
    function mealWire() {
      each('.sv-day', function (box) {
        var d = dayOf(box.dataset.day);
        cancelWire(box); if (box.querySelector('.sv-apply')) pickWire(box, d);
        box.ontoggle = function () { if (box.open) openDay = d.day; };
      });
      if (meal.admin && mgr.tab === 'past') pastLoad();
      mgrDraw();
    }
    /* 대시보드 맨 위 공지 — 한 달 전부터 그날까지 */
    function topNotice() {
      var box = opts && opts.notice; if (!box) return;
      box.innerHTML = !meal ? '' : openDays().filter(function (d) { return d.open; }).map(function (d) {
        var my = uniq(mineOn(d).map(function (s) { return s.dish; }));
        return '<div class="form-card" style="margin-bottom:22px;padding:14px 18px;display:flex;align-items:center;gap:12px;flex-wrap:wrap"><span style="flex:1 1 170px;min-width:0;word-break:keep-all"><b>' + ko(d.day) + ' 주일 식탁교제</b>' + (my.length ? '<span style="display:block;' + SUB + '">' + esc(my.join(', ')) + ' 신청함</span>' : '') + '</span>' +
          '<button type="button" class="btn ' + (my.length ? 'btn-line' : 'btn-solid') + '" data-go="' + d.day + '" style="' + BTN + 'min-height:44px">' + (my.length ? '신청 보기' : '메뉴 고르기') + '</button></div>';
      }).join('');
      each2(box, '[data-go]', function (b) { b.onclick = function () { openDay = b.dataset.go; each('.sv-day', function (x) { x.open = x.dataset.day === openDay; }); goMeal(); }; });
    }
    function goMeal(manage) {
      var t = (manage && el.querySelector('#svMgr')) || el.querySelector('#meal') || el.querySelector('#svMgr'); if (!t) return;
      if (opts && opts.show) opts.show();
      t.scrollIntoView({ block: 'start' });
    }

    function each(sel, fn) { Array.prototype.forEach.call(el.querySelectorAll(sel), fn); }
    function draw() {
      if (!duty && !meal && !music && !choir) { el.innerHTML = ''; return; }
      el.innerHTML = '<div class="form-card" style="margin-bottom:22px;padding:16px 18px;"><h3 style="margin:0 0 10px;font-size:1rem;color:var(--accent,#111111);">나의 봉사</h3>' +
        '<p id="svMsg" role="status" style="margin:0 0 6px;font-size:.88rem"></p>' + (duty ? dutyHTML() : '') + (choir ? choirHTML() : '') + (music ? musicHTML() : '') + (meal ? mealHTML() + '<datalist id="svDishes">' + meal.dishes.map(function (x) { return '<option value="' + esc(x.name) + '">'; }).join('') + '</datalist>' : '') + '</div>';
      if (choir) choirWire();
      if (music) musicWire();
      each('[data-year]', function (b) { b.onclick = function () { year = b.dataset.year; draw(); }; });
      each('[data-swap]', function (b) { b.onclick = function () { swapForm(b); }; });
      each('[data-ex]', function (b) {
        b.onclick = function () {
          var a = b.dataset.ex;
          if (a === 'accept' && !confirm('수락하면 두 분의 봉사가 바로 바뀝니다. 수락할까요?')) return;
          act(b, function () { return rpc('worship_exchange', { p_action: a, p_input: { id: b.dataset.id } }); },
            function (v) { return { accept: '교체되었습니다. 명단과 주보에 반영됩니다', decline: '거절했습니다', cancel: '요청을 취소했습니다', invalid: '그 사이 명단이 바뀌어 교체할 수 없습니다' }[v] || ''; });
        };
      });
      if (meal) mealWire();
    }
    function each2(box, sel, fn) { Array.prototype.forEach.call(box.querySelectorAll(sel), fn); }
    refresh();
  }
  window.MyService = { load: load, sheetPDF: sheetPDF };
})();
