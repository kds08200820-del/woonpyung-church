/* my-service.js — 대시보드 「나의 봉사」 (2026-12-24 담임목사 지시)
 *  · 연간 봉사 일정 · 한 주 전 알림 · 봉사 교체 요청과 수락: rpc my_worship_duties · worship_choices · worship_exchange (supabase/20261224_0800)
 *  · 주일 식탁교제 봉사 신청: rpc fellowship_board · fellowship_apply (supabase/20261224_0830 · 종이 신청 대신 넣기 0930)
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

  function load(el, rpcFetch) {
    if (!el) return;
    function rpc(name, body) { return rpcFetch('rpc/' + name, { method: 'POST', body: JSON.stringify(body || {}) }); }
    var duty = null, meal = null, year = '', picks = {}, openDay = '', paperDay = '', music = null, musicOpen = {}, choir = null;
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
        draw();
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
            return '<div style="' + LINE + '"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><div style="flex:1;min-width:180px"><b>' + esc(x.label) + (x.slot > 1 ? ' ' + x.slot : '') + '</b> ' + (songsHTML(x) || '<span style="' + SUB + '">곡 없음</span>') +
              ((x.memo != null ? x.memo : x.detail) ? '<div style="' + SUB + '">' + esc(x.memo != null ? x.memo : x.detail) + '</div>' : '') + next.map(function (y) { return '<div style="' + SUB + '">' + md(y.day) + '부터 ' + songsHTML(y) + '</div>'; }).join('') +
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
      var F = { items: (o.cur && o.cur.items || []).slice(), images: (o.cur && o.cur.images || []).slice(), book: 'c', up: 0 };
      if (F.items[0]) F.book = F.items[0].b === 'h' ? 'h' : 'c';
      box.innerHTML = '<div style="' + BOX + '"><div class="mf-sel" style="font-size:.92rem;margin-bottom:8px"></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn mf-book" data-b="c" style="' + BTN + '">모두의 찬양 · CCM</button><button type="button" class="btn mf-book" data-b="h" style="' + BTN + '">찬송가</button>' +
        '<input type="search" class="mf-q" aria-label="곡 찾기" placeholder="번호나 제목" style="' + FIELD + 'flex:1;min-width:140px"></div>' +
        '<div class="mf-list" style="max-height:230px;overflow:auto;background:#fff;border:1px solid #EFEDEA;border-radius:3px;margin-top:8px"></div>' +
        '<div style="margin-top:12px;font-size:.86rem;font-weight:700">책에 없는 곡은 악보 올리기</div><label style="display:block;margin-top:6px;font-size:.84rem">악보 파일 (사진 · PDF, 여러 장)<input type="file" class="mf-file" multiple accept="image/*,application/pdf" style="display:block;margin-top:4px;font:inherit;font-size:.86rem;max-width:100%"></label>' +
        '<div class="mf-files" style="font-size:.86rem;margin-top:6px"></div><label class="mf-tl" style="display:block;margin-top:8px;font-size:.84rem">올린 악보의 곡명 (꼭 적어 주세요)<input type="text" class="mf-title" maxlength="80" value="' + esc(o.cur && o.cur.title || '') + '" style="' + FIELD + 'display:block;width:100%;margin-top:4px"></label>' +
        (o.listen ? '<label style="display:block;margin-top:10px;font-size:.84rem">듣기 링크 (선택, 유튜브 주소 등 — 성가대원이 눌러 듣습니다)<input type="url" class="mf-listen" maxlength="500" placeholder="https://" value="' + esc(o.cur && o.cur.listen || '') + '" style="' + FIELD + 'display:block;width:100%;margin-top:4px"></label>' : '') +
        (o.memo ? '<label style="display:block;margin-top:10px;font-size:.84rem">메모 (선택)<input type="text" class="mf-memo" maxlength="100" placeholder="예: 전주 4마디, 2절까지" value="' + esc(o.cur ? (o.cur.memo != null ? o.cur.memo : o.cur.detail || '') : '') + '" style="' + FIELD + 'display:block;width:100%;margin-top:4px"></label>' : '') +
        (o.days ? '<label style="display:block;margin-top:10px;font-size:.84rem">언제부터<select class="mf-day" style="' + FIELD + 'display:block;margin-top:4px">' + o.days.map(function (d) { return '<option value="' + d + '">' + md(d) + ' 주일부터</option>'; }).join('') + '</select></label>' : '') +
        '<div style="margin-top:12px"><button type="button" class="btn btn-solid mf-save" style="' + BTN + '">저장</button> <span class="mf-err" role="status" style="font-size:.84rem;color:#A33A2A"></span></div></div>';
      function $(s) { return box.querySelector(s); }
      function err(t) { $('.mf-err').textContent = t || ''; }
      function same(a, b) { return a.b === b.b && Number(a.n) === Number(b.n); }
      function paint() {
        $('.mf-sel').innerHTML = F.items.length ? '고른 곡: ' + F.items.map(function (x, i) { return '<b>' + esc(songLabel(x)) + '</b> <button type="button" class="btn btn-line" data-rm="' + i + '" aria-label="' + esc(songTitle(x)) + ' 빼기" style="padding:1px 8px;font-size:.8rem">빼기</button>'; }).join(' ') : '아래에서 곡을 눌러 고르세요.' + (o.max > 1 ? ' ' + o.max + '곡까지 고를 수 있습니다.' : '');
        $('.mf-files').innerHTML = F.images.map(function (u, i) { return '<span style="margin-right:12px"><a href="' + esc(u) + '" target="_blank" rel="noopener">악보 ' + (i + 1) + '</a> <button type="button" class="btn btn-line" data-rmf="' + i + '" aria-label="악보 ' + (i + 1) + ' 빼기" style="padding:1px 8px;font-size:.8rem">빼기</button></span>'; }).join('') + (F.up ? '올리는 중… (' + F.up + ')' : '');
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
            .then(function (r) { F.images.push(r.url); }, function (e) { err('「' + f.name + '」 올리기 실패: ' + errText(e)); }).then(function () { F.up--; if (box.contains(inp)) paint(); });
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
      each('[data-anclear]', function (b) { b.onclick = function () { if (confirm(md(b.dataset.anclear) + ' 성가곡을 비울까요? 이미 예배 순서에 들어간 곡은 그대로 남습니다.')) act(b, function () { return rpc('worship_music_set', { p_kind: 'anthem', p_input: { day: b.dataset.anclear, clear: true } }); }, '성가곡을 비웠습니다'); }; });
      each('[data-ac]', function (b) { b.onclick = function () { var x = music.now[+b.dataset.ac]; musicForm(formOf(b), { kind: 'accomp', label: x.label, slot: x.slot, cur: x, max: 4, memo: true, days: sundaysAhead }); }; });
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
    /* ── 주일 식탁교제 ── */
    function mealHTML() {
      var html = '<div style="border-top:1px solid #E3E2DF;margin-top:16px;padding-top:14px"><h4 style="margin:0 0 6px;font-size:.94rem">주일 식탁교제 봉사 신청</h4>';
      if (!meal.days.length) html += '<p style="' + SUB + 'margin:4px 0">예정된 식탁교제 날이 아직 없습니다.</p>';
      if (!openDay && meal.days.length) openDay = meal.days[0].day;
      html += meal.days.map(function (d) {
        var on = d.day === openDay, people = d.signups.map(function (s) { return s.name; }).filter(function (n, i, a) { return a.indexOf(n) === i; }).length;
        return '<details class="sv-day" data-day="' + d.day + '"' + (on ? ' open' : '') + ' style="' + LINE + '"><summary style="cursor:pointer"><b>' + md(d.day) + ' 주일</b> <span style="' + SUB + '">' +
          (d.note ? esc(d.note) + ' · ' : '') + (d.signups.length ? people + '분이 ' + d.signups.length + '가지 신청' : '아직 신청 없음') + '</span></summary>' + dayHTML(d) + '</details>';
      }).join('');
      if (meal.admin) html += '<details style="' + LINE + '"><summary style="cursor:pointer;font-size:.88rem;color:#5B5A57">담당자 · 식탁교제 날 정하기</summary>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-top:8px"><label style="font-size:.84rem">날짜(주일)<input type="date" id="svDay" min="' + meal.today + '" style="display:block;padding:7px;font:inherit"></label>' +
        '<label style="font-size:.84rem;flex:1;min-width:140px">안내(선택)<input type="text" id="svNote" maxlength="100" placeholder="예: 60인분" style="display:block;width:100%;box-sizing:border-box;padding:7px;font:inherit"></label>' +
        '<button type="button" class="btn btn-solid" id="svDayAdd" style="' + BTN + '">날짜 넣기</button></div>' +
        meal.days.map(function (d) { return '<div style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:.88rem"><span style="flex:1">' + md(d.day) + (d.note ? ' · ' + esc(d.note) : '') + '</span><button type="button" class="btn btn-line" data-close="' + d.day + '" style="' + BTN + '">날짜 내리기</button></div>'; }).join('') + '</details>';
      return html + '</div>';
    }
    function dayHTML(d) {
      var html = !meal.admin ? '' : '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px"><select class="sv-size" aria-label="용지 크기" style="padding:7px;font:inherit;font-size:.88rem"><option>A4</option><option>A3</option></select>' +
        '<button type="button" class="btn btn-line sv-pdf" style="' + BTN + '">게시용 신청서 PDF</button><span style="' + SUB + '">게시판에 붙여 손으로 적는 종이</span></div>', groups = [], mineNow = d.signups.filter(function (s) { return s.mine; }).map(function (s) { return s.dish; }), sel = picks[d.day] || (picks[d.day] = []);
      if (d.signups.length) {
        d.signups.forEach(function (s) { var g = groups.filter(function (x) { return x.c === s.category; })[0]; if (!g) groups.push(g = { c: s.category, r: [] }); g.r.push(s); });
        html += '<div style="background:#FBFAF8;border:1px solid #EFEDEA;border-radius:3px;padding:10px 14px;margin-top:10px"><div style="font-size:.86rem;font-weight:700;margin-bottom:4px">지금까지 신청한 메뉴</div>' + groups.map(function (g) {
          return '<div style="margin-top:6px"><span style="' + SUB + '">' + esc(g.c) + '</span>' + g.r.map(function (s) {
            return '<div style="display:flex;align-items:center;gap:8px;min-height:32px;font-size:.92rem"><span style="flex:1;min-width:0"><b>' + esc(s.dish) + '</b> · ' + esc(s.name) + (s.memo ? ' <span style="' + SUB + '">' + esc(s.memo) + '</span>' : '') + (s.paper && meal.admin ? ' <span style="' + SUB + '">(종이)</span>' : '') + '</span>' +
              (s.mine || meal.admin ? '<button type="button" class="btn btn-line" data-cancel="' + esc(s.id) + '" aria-label="' + esc(s.dish) + ' 신청 취소" style="' + BTN + 'padding:3px 10px;min-height:30px">취소</button>' : '') + '</div>';
          }).join('') + '</div>';
        }).join('') + '</div>';
      }
      if (meal.admin) html += '<details class="sv-paper"' + (paperDay === d.day ? ' open' : '') + ' style="margin-top:12px;border:1px solid #EFEDEA;border-radius:3px;padding:10px 14px"><summary style="cursor:pointer;font-size:.88rem">담당자 · 종이 신청 넣기</summary>' +
        '<form class="sv-pform" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><input name="person" maxlength="20" required autocomplete="off" aria-label="종이에 적은 분 이름" placeholder="이름" style="flex:1 1 90px;min-width:90px;padding:8px;font:inherit;font-size:.92rem">' +
        '<input name="dish" maxlength="120" required autocomplete="off" list="svDishes" aria-label="반찬" placeholder="반찬 (여러 가지는 쉼표로)" style="flex:3 1 180px;min-width:150px;padding:8px;font:inherit;font-size:.92rem">' +
        '<input name="memo" maxlength="100" autocomplete="off" aria-label="남길 말" placeholder="남길 말(선택)" style="flex:2 1 120px;min-width:110px;padding:8px;font:inherit;font-size:.92rem">' +
        '<button type="submit" class="btn btn-solid" style="' + BTN + '">넣기</button></form><p class="sv-pmsg" role="status" style="margin:8px 0 0;' + SUB + '">종이에 적힌 대로 한 분씩 넣어 주세요. 주방 봉사도 설거지처럼 적으면 됩니다.</p></details>';
      if (!meal.linked) return html;
      var taken = {}; d.signups.forEach(function (s) { taken[s.dish] = (taken[s.dish] || 0) + 1; });
      function chip(x, extra) {
        var mine = mineNow.indexOf(x.dish) >= 0, on = sel.some(function (p) { return p.dish === x.dish; });
        return '<button type="button" data-pick="' + esc(x.dish) + '" data-cat="' + esc(x.category) + '" aria-pressed="' + on + '"' + (mine ? ' disabled' : '') + ' style="margin:0 6px 6px 0;padding:7px 12px;min-height:36px;border-radius:3px;font:inherit;font-size:.88rem;cursor:pointer;border:1px solid ' + (on ? '#111111' : '#D9D8D5') + ';background:' + (on ? '#111111' : '#fff') + ';color:' + (on ? '#fff' : mine ? '#A7A6A3' : '#2B2A28') + '">' +
          esc(x.dish) + (mine ? ' (신청함)' : extra || (taken[x.dish] ? ' (' + taken[x.dish] + '분 신청)' : '')) + '</button>';
      }
      if (meal.mine.length) html += '<div style="margin-top:12px"><div style="font-size:.86rem;font-weight:700;margin-bottom:6px">내가 했던 반찬</div>' + meal.mine.slice(0, 12).map(function (x) { return chip(x); }).join('') + '</div>';
      var cats = []; meal.dishes.forEach(function (x) { if (cats.indexOf(x.category) < 0) cats.push(x.category); });
      html += '<div style="margin-top:12px"><div style="font-size:.86rem;font-weight:700;margin-bottom:6px">반찬 고르기</div>' + cats.map(function (c) {
        return '<div style="' + SUB + 'margin:4px 0">' + esc(c) + '</div><div>' + meal.dishes.filter(function (x) { return x.category === c; }).map(function (x) { return chip({ dish: x.name, category: c }); }).join('') + '</div>';
      }).join('') + '</div>' +
        '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><input type="text" class="sv-own" maxlength="30" aria-label="목록에 없는 반찬" placeholder="목록에 없는 반찬 적기" style="flex:1;min-width:150px;padding:8px;font:inherit;font-size:.92rem"><select class="sv-cat" aria-label="반찬 종류" style="padding:8px;font:inherit;font-size:.88rem"><option value="">종류</option>' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select><button type="button" class="btn btn-line sv-own-add" style="' + BTN + '">더하기</button></div>' +
        '<input type="text" class="sv-memo" maxlength="100" aria-label="남길 말" placeholder="남길 말(선택) 예: 30인분" style="width:100%;box-sizing:border-box;margin-top:8px;padding:8px;font:inherit;font-size:.92rem">' +
        '<div style="margin-top:10px;font-size:.9rem"><span class="sv-sel">' + selText(sel) + '</span></div>' +
        '<button type="button" class="btn btn-solid sv-apply" style="' + BTN + 'margin-top:8px"' + (sel.length ? '' : ' disabled') + '>신청하기</button>';
      return html;
    }
    function selText(sel) { return sel.length ? '고른 것: <b>' + sel.map(function (p) { return esc(p.dish); }).join(', ') + '</b>' : '해 오실 반찬을 눌러 고르세요.'; }
    function toggle(box, day, dish, cat, force) {
      var sel = picks[day], i = -1; sel.forEach(function (p, k) { if (p.dish === dish) i = k; });
      if (i >= 0) { if (!force) sel.splice(i, 1); } else sel.push({ dish: dish, category: cat });
      Array.prototype.forEach.call(box.querySelectorAll('[data-pick]'), function (b) {
        if (b.dataset.pick !== dish || b.disabled) return;
        var on = sel.some(function (p) { return p.dish === dish; });
        b.setAttribute('aria-pressed', on); b.style.background = on ? '#111111' : '#fff'; b.style.color = on ? '#fff' : '#2B2A28'; b.style.borderColor = on ? '#111111' : '#D9D8D5';
      });
      box.querySelector('.sv-sel').innerHTML = selText(sel); box.querySelector('.sv-apply').disabled = !sel.length;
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
      each('[data-cancel]', function (b) { b.onclick = function () { if (confirm('이 신청을 취소할까요?')) act(b, function () { return rpc('fellowship_apply', { p_action: 'cancel', p_input: { id: b.dataset.cancel } }); }, '신청을 취소했습니다'); }; });
      each('[data-close]', function (b) { b.onclick = function () { if (confirm(md(b.dataset.close) + ' 식탁교제를 목록에서 내릴까요? 신청 기록은 남습니다.')) act(b, function () { return rpc('fellowship_apply', { p_action: 'day_close', p_input: { day: b.dataset.close } }); }, '날짜를 내렸습니다'); }; });
      var add = el.querySelector('#svDayAdd');
      if (add) add.onclick = function () {
        var v = el.querySelector('#svDay').value;
        if (!v || at(v).getDay() !== 0) { say('주일 날짜를 골라 주세요', true); return; }
        openDay = v;
        act(add, function () { return rpc('fellowship_apply', { p_action: 'day_add', p_input: { day: v, note: el.querySelector('#svNote').value } }); }, md(v) + ' 식탁교제를 넣었습니다');
      };
      each('.sv-day', function (box) {
        var day = box.dataset.day, pb = box.querySelector('.sv-pdf');
        if (pb) pb.onclick = function () {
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
        var pf = box.querySelector('.sv-pform');
        if (pf) pf.onsubmit = function (e) {
          e.preventDefault();
          var who = pf.person.value.trim(), list = pf.dish.value.split(/[,，、]/).map(function (x) { return x.trim(); }).filter(Boolean), sb = pf.querySelector('button');
          function pmsg(t, bad) { var m = el.querySelector('.sv-day[data-day="' + day + '"] .sv-pmsg'); if (m) { m.textContent = t; m.style.color = bad ? '#A33A2A' : '#2B2A28'; } }
          if (!who || !list.length) { pmsg('이름과 반찬을 적어 주세요', true); return; }
          sb.disabled = true; paperDay = openDay = day;
          rpc('fellowship_apply', { p_action: 'signup', p_input: { day: day, person: who, memo: pf.memo.value, dishes: list.map(function (x) { return { dish: x }; }) } }).then(refresh).then(function () {
            pmsg(who + '님 ' + list.join(', ') + ' 넣었습니다. 다음 분을 적어 주세요.');
            var n = el.querySelector('.sv-day[data-day="' + day + '"] .sv-pform'); if (n) n.person.focus({ preventScroll: true });
          }).catch(function (x) { sb.disabled = false; pmsg(errText(x), true); });
        };
        if (!box.querySelector('.sv-apply')) return;
        each2(box, '[data-pick]', function (b) { b.onclick = function () { toggle(box, day, b.dataset.pick, b.dataset.cat); }; });
        var own = box.querySelector('.sv-own');
        function addOwn() { var v = own.value.trim().replace(/\s+/g, ' '); if (!v) { own.focus(); return; } toggle(box, day, v, box.querySelector('.sv-cat').value, true); own.value = ''; }
        box.querySelector('.sv-own-add').onclick = addOwn;
        own.onkeydown = function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addOwn(); } };
        box.querySelector('.sv-apply').onclick = function () {
          openDay = day;
          act(this, function () { return rpc('fellowship_apply', { p_action: 'signup', p_input: { day: day, dishes: picks[day], memo: box.querySelector('.sv-memo').value } }).then(function (v) { picks[day] = []; return v; }); }, md(day) + ' 식탁교제에 신청했습니다. 감사합니다');
        };
      });
    }
    function each2(box, sel, fn) { Array.prototype.forEach.call(box.querySelectorAll(sel), fn); }
    refresh();
  }
  window.MyService = { load: load, sheetPDF: sheetPDF };
})();
