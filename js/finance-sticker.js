/* finance-sticker.js — 재정관리 ▸ 전표입력 ▸ 봉투 스티커 (2026-12-06)
   담임목사: "qr 과 이름을 한 장의 스티커에서 발급을 하려 합니다. 스티커는 a4 용지에 24장 있고, 개별 사이즈는 65*34 입니다.
             이름(배우자) / qr 코드가 이 스티커 한 장에 들어가는 것입니다."
   · 월정 헌금봉투(십일조 · 건축헌금 · 선교헌금 — 1년용)의 「이름 · QR 스티커 붙이는 곳」(67×36mm)에 붙인다.
   · 스티커 한 장: 왼쪽 「이름 (배우자)」, 오른쪽 QR. A4 라벨지 3줄 × 8칸 = 24장, 한 장 65×34mm.
   · QR 안에는 교적 열쇠(이름|생년월일)를 그대로 넣지 않는다 — 생년월일이 봉투에 드러나지 않도록
     SHA-256('wpc|' + 열쇠) 앞 12자리만 넣는다(「WPC1:본인.배우자」). 스캔할 때 교적 전체를 같은 방법으로 바꿔 맞춘다.
   · 봉투 스캔 입력(finance-envelope.js)이 그림에서 이 QR 을 읽어 이름 · 배우자를 글씨 대신 정확히 맞춘다(동명이인도).
   · 라벨지마다 여백이 조금씩 달라 위 · 왼쪽 여백과 칸 사이 간격을 고칠 수 있다(이 컴퓨터에 기억). 쓰다 남은 라벨지는 「시작 칸」으로.
*/
window.FinSticker = (function () {
  'use strict';
  var QRGEN = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  var QRREAD = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
  var COLS = 3, ROWS = 8, W = 65, H = 34;
  var LS = 'finSticker.layout';
  var libs = {};
  function load(src, name) {
    if (window[name]) return Promise.resolve(window[name]);
    if (libs[src]) return libs[src];
    libs[src] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src;
      s.onload = function () { window[name] ? res(window[name]) : rej(new Error('QR 부품을 불러오지 못했습니다.')); };
      s.onerror = function () { libs[src] = null; rej(new Error('QR 부품을 불러오지 못했습니다(인터넷 연결 확인).')); };
      document.head.appendChild(s);
    });
    return libs[src];
  }

  // ── QR 안의 글자 ──
  function code(key) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode('wpc|' + key)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').slice(0, 12).toUpperCase();
    });
  }
  function payload(m, sp) {
    return Promise.all([code(m.key), sp && sp.key ? code(sp.key) : Promise.resolve('')]).then(function (a) { return 'WPC1:' + a[0] + (a[1] ? '.' + a[1] : ''); });
  }
  function parse(t) {
    var m = /^WPC1:([0-9A-F]{12})(?:\.([0-9A-F]{12}))?$/.exec(String(t || '').trim().toUpperCase());
    return m ? { a: m[1], b: m[2] || '' } : null;
  }
  var idx = { src: null, map: null };
  function index(members) {
    if (idx.src === members && idx.map) return Promise.resolve(idx.map);
    var list = (members || []).filter(function (m) { return m && m.key; });
    return Promise.all(list.map(function (m) { return code(m.key); })).then(function (cs) {
      var map = {}; cs.forEach(function (c, i) { map[c] = list[i]; });
      idx.src = members; idx.map = map; return map;
    });
  }
  // 그림(dataURL)에서 스티커 QR 을 찾아 → { mem, spouse } 또는 null
  function read(dataUrl, members) {
    return Promise.all([load(QRREAD, 'jsQR'), img(dataUrl)]).then(function (a) {
      var jsQR = a[0], im = a[1], hit = null;
      // 스티커는 봉투 위쪽 — 위 절반을 먼저, 못 찾으면 전체
      [[0, 0, 1, 0.5], [0, 0, 1, 1]].some(function (r) {
        var sw = Math.round(im.naturalWidth * r[2]), sh = Math.round(im.naturalHeight * r[3]);
        var k = Math.min(1, 1400 / sw), cv = document.createElement('canvas');
        cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
        var ctx = cv.getContext('2d'); ctx.drawImage(im, 0, 0, sw, sh, 0, 0, cv.width, cv.height);
        var q = jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
        if (q && parse(q.data)) { hit = parse(q.data); return true; }
        return false;
      });
      if (!hit) return null;
      return index(members).then(function (map) {
        var mem = map[hit.a] || null, sp = hit.b ? (map[hit.b] || null) : null;
        return mem ? { mem: mem, spouse: sp, spouseCoded: !!hit.b } : null;
      });
    }).catch(function () { return null; });   // QR 을 못 읽어도 글씨 읽기는 그대로
  }
  function img(src) {
    return new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { rej(new Error('그림')); }; i.src = src; });
  }

  // ── 배우자 찾기(전표입력과 같은 순서: 배우자 칸 → 배우자 열쇠 → 상대가 나를 배우자로 적음) ──
  function spouseOf(all, m) {
    if (!m) return null;
    var by = function (k) { return all.filter(function (x) { return x.key === k; })[0] || null; };
    if (m.spouseKey) { var s1 = by(m.spouseKey); if (s1) return s1; }
    if (m.spouse) { var nm = String(m.spouse).trim(), h = all.filter(function (x) { return x.name === nm && x.key !== m.key; }); if (h.length === 1) return h[0]; if (h.length > 1) { var hh = h.filter(function (x) { return x.head && x.head === m.head; }); if (hh.length === 1) return hh[0]; } return { name: nm, key: '' }; }
    var back = all.filter(function (x) { return x.key !== m.key && ((m.key && x.spouseKey === m.key) || (x.spouse && x.spouse === m.name)); });
    if (back.length === 1) return back[0];
    if (m.head) {   // 같은 세대의 세대주 ↔ 배우자
      var fam = all.filter(function (x) { return x.key !== m.key && x.head === m.head; });
      var heads = /^(신앙)?세대주$/, sp = /^배우자$/;
      var other = heads.test(m.rel || '') ? fam.filter(function (x) { return sp.test(x.rel || ''); }) : (sp.test(m.rel || '') ? fam.filter(function (x) { return heads.test(x.rel || ''); }) : []);
      if (other.length === 1) return other[0];
    }
    return null;
  }

  function layout() {
    var d = { top: 12.5, left: 7.5, gx: 0, gy: 0, border: false };
    try { var s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s) Object.keys(d).forEach(function (k) { if (s[k] != null) d[k] = s[k]; }); } catch (e) { /* 기본값 */ }
    return d;
  }

  // ── 화면 ──
  function render(panel, C) {
    var esc = C.esc, all = (C.M.members || []).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ko'); });
    var L = layout(), sel = {}, q = '', onlyHead = true, withSp = true, per = 3, start = 1;
    panel.innerHTML =
      '<div class="fin-card"><h3 style="margin:0 0 6px">봉투 스티커 — 이름(배우자) · QR</h3>' +
      '<p style="margin:0 0 10px;font-size:.88rem;color:#565552;line-height:1.7">월정 헌금봉투(십일조 · 건축헌금 · 선교헌금)의 「이름 · QR 스티커 붙이는 곳」에 붙일 스티커를 뽑습니다. ' +
      'A4 라벨지 24칸(한 칸 65×34mm)에 맞춰 인쇄합니다. 봉투 스캔 입력에서 이 QR 로 이름 · 배우자를 정확히 맞춥니다.<br>' +
      '<span style="color:#898885">QR 에는 생년월일 같은 교적 내용이 들어가지 않습니다(알아볼 수 없는 번호만).</span></p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;font-size:.88rem">' +
      '<label>찾기 <input id="sk_q" placeholder="이름" style="width:120px;padding:5px 7px"></label>' +
      '<label><input type="checkbox" id="sk_head" checked> 세대주 · 배우자만 보기</label>' +
      '<label><input type="checkbox" id="sk_sp" checked> 배우자 이름 함께(부부 한 장)</label>' +
      '<label>한 사람(부부)당 <input type="number" id="sk_per" min="1" max="24" value="3" style="width:56px;padding:5px 6px"> 장</label>' +
      '<label title="쓰다 남은 라벨지면 비어 있는 첫 칸 번호(왼쪽 위 1 → 오른쪽 아래 24)">시작 칸 <input type="number" id="sk_start" min="1" max="24" value="1" style="width:56px;padding:5px 6px"></label>' +
      '</div>' +
      '<details style="margin-top:10px;font-size:.86rem"><summary style="cursor:pointer;color:#565552">라벨지 여백 맞추기 (mm · 이 컴퓨터에 기억)</summary>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-top:8px">' +
      ['top:위 여백', 'left:왼쪽 여백', 'gx:칸 사이(가로)', 'gy:칸 사이(세로)'].map(function (p) { var k = p.split(':'); return '<label>' + k[1] + ' <input type="number" step="0.1" data-l="' + k[0] + '" value="' + L[k[0]] + '" style="width:64px;padding:4px 6px"></label>'; }).join('') +
      '<label><input type="checkbox" data-l="border"' + (L.border ? ' checked' : '') + '> 칸 테두리도 인쇄(빈 종이에 시험 인쇄할 때)</label>' +
      '<span style="color:#898885">기본: 위 12.5 · 왼쪽 7.5 · 간격 0 (65×34 × 3줄 8칸)</span></div></details>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:12px"><button class="btn" id="sk_all">보이는 사람 모두 고르기</button><button class="btn" id="sk_none">고른 것 지우기</button>' +
      '<span id="sk_cnt" style="font-size:.88rem;color:#565552"></span><span style="margin-left:auto"></span><span class="fin-msg" id="sk_msg"></span><button class="btn btn-solid" id="sk_print">스티커 인쇄</button></div></div>' +
      '<div class="fin-card"><div id="sk_list" style="max-height:440px;overflow:auto"></div></div>';
    var listEl = panel.querySelector('#sk_list'), cnt = panel.querySelector('#sk_cnt'), msg = panel.querySelector('#sk_msg');
    function vis() {
      return all.filter(function (m) {
        if (!m.name) return false;
        if (q && String(m.name).indexOf(q) < 0) return false;
        if (onlyHead && !q && !/^(신앙)?세대주$|^배우자$/.test(String(m.rel || ''))) return false;
        return true;
      });
    }
    // 고른 사람 → 스티커 목록(부부는 한 장 — 둘 다 골랐으면 먼저 나온 사람 것만)
    function stickers() {
      var out = [], used = {};
      all.forEach(function (m) {
        if (!sel[m.key] || used[m.key]) return;
        var sp = withSp ? spouseOf(all, m) : null;
        used[m.key] = 1; if (sp && sp.key) used[sp.key] = 1;
        out.push({ m: m, sp: sp });
      });
      return out;
    }
    function count() {
      var s = stickers(), n = s.length * per, sheets = Math.ceil((n + start - 1) / 24);
      cnt.textContent = '고름 ' + Object.keys(sel).length + '명 → 스티커 ' + s.length + '종 × ' + per + '장 = ' + n + '장' + (n ? ' (라벨지 ' + sheets + '장)' : '');
    }
    function draw() {
      var v = vis(), more = v.length > 400;
      listEl.innerHTML = '<table class="fin-table" style="font-size:.88rem"><thead><tr><th style="width:36px"></th><th>이름</th><th>배우자</th><th>관계</th><th>직분</th><th>구역 · 기관</th></tr></thead><tbody>' +
        v.slice(0, 400).map(function (m) {
          var sp = spouseOf(all, m);
          return '<tr><td><input type="checkbox" data-k="' + esc(m.key) + '"' + (sel[m.key] ? ' checked' : '') + '></td><td><b>' + esc(m.name) + '</b></td><td>' + esc(sp ? sp.name : '') + '</td><td>' + esc(m.rel || '') + '</td><td>' + esc(m.role || '') + '</td><td>' + esc(m.group || '') + '</td></tr>';
        }).join('') + '</tbody></table>' +
        (more ? '<div style="color:#898885;font-size:.84rem;padding:6px">' + v.length + '명 가운데 400명만 보입니다 — 이름으로 찾아 주세요.</div>' : '') +
        (!v.length ? '<div style="color:#898885;padding:10px">보이는 사람이 없습니다.</div>' : '');
      Array.prototype.forEach.call(listEl.querySelectorAll('[data-k]'), function (c) { c.onchange = function () { var k = c.getAttribute('data-k'); if (c.checked) sel[k] = 1; else delete sel[k]; count(); }; });
      count();
    }
    panel.querySelector('#sk_q').oninput = function (e) { q = e.target.value.trim(); draw(); };
    panel.querySelector('#sk_head').onchange = function (e) { onlyHead = e.target.checked; draw(); };
    panel.querySelector('#sk_sp').onchange = function (e) { withSp = e.target.checked; count(); };
    panel.querySelector('#sk_per').onchange = function (e) { per = Math.max(1, Math.min(24, Number(e.target.value) || 1)); e.target.value = per; count(); };
    panel.querySelector('#sk_start').onchange = function (e) { start = Math.max(1, Math.min(24, Number(e.target.value) || 1)); e.target.value = start; count(); };
    panel.querySelector('#sk_all').onclick = function () { vis().slice(0, 400).forEach(function (m) { sel[m.key] = 1; }); draw(); };
    panel.querySelector('#sk_none').onclick = function () { sel = {}; draw(); };
    Array.prototype.forEach.call(panel.querySelectorAll('[data-l]'), function (inp) {
      inp.onchange = function () { var k = inp.getAttribute('data-l'); L[k] = k === 'border' ? inp.checked : (Number(inp.value) || 0); try { localStorage.setItem(LS, JSON.stringify(L)); } catch (e) { /* 그대로 */ } };
    });
    panel.querySelector('#sk_print').onclick = function () {
      var s = stickers();
      if (!s.length) { msg.style.color = '#A33A2A'; msg.textContent = '스티커를 뽑을 사람을 골라 주세요.'; return; }
      var win = window.open('', '_blank');   // 누른 순간 열어야 막히지 않는다
      if (!win) { msg.style.color = '#A33A2A'; msg.textContent = '새 창이 막혔습니다. 팝업을 허용해 주세요.'; return; }
      win.document.write('<p style="font-family:sans-serif">스티커를 만드는 중…</p>');
      msg.style.color = '#898885'; msg.textContent = 'QR 만드는 중…';
      build(s, per, start, L).then(function (html) {
        win.document.open(); win.document.write(html); win.document.close();
        msg.style.color = 'green'; msg.textContent = '✓ 새 창에서 인쇄하세요(배율 100% · 여백 없음).';
      }).catch(function (e) { win.close(); msg.style.color = '#A33A2A'; msg.textContent = e.message; });
    };
    draw();
  }

  // 인쇄 창 HTML
  function build(list, per, start, L) {
    return load(QRGEN, 'qrcode').then(function (qrcode) {
      return Promise.all(list.map(function (s) { return payload(s.m, s.sp && s.sp.key ? s.sp : null); })).then(function (pays) {
        var cells = [], i, k;
        for (i = 1; i < start; i++) cells.push(null);
        list.forEach(function (s, j) {
          var qr = qrcode(0, 'M'); qr.addData(pays[j], 'Alphanumeric'); qr.make();
          var svg = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
          for (k = 0; k < per; k++) cells.push({ name: s.m.name, sp: s.sp ? s.sp.name : '', svg: svg });
        });
        var pages = [];
        for (i = 0; i < cells.length; i += 24) pages.push(cells.slice(i, i + 24));
        function fs(n, big) { n = String(n || '').length; return big ? (n <= 3 ? 7.4 : n === 4 ? 6 : 4.8) : (n <= 3 ? 4.6 : n === 4 ? 4 : 3.4); }
        function e(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
        var body = pages.map(function (pg) {
          return '<div class="pg">' + pg.map(function (c, n) {
            if (!c) return '';
            var col = n % COLS, row = Math.floor(n / COLS);
            return '<div class="lb" style="left:' + (L.left + col * (W + L.gx)) + 'mm;top:' + (L.top + row * (H + L.gy)) + 'mm">' +
              '<div class="tx"><div class="nm" style="font-size:' + fs(c.name, true) + 'mm">' + e(c.name) + '</div>' +
              (c.sp ? '<div class="sp" style="font-size:' + fs(c.sp) + 'mm">(' + e(c.sp) + ')</div>' : '') +
              '<div class="ch">운평장로교회</div></div><div class="qr">' + c.svg + '</div></div>';
          }).join('') + '</div>';
        }).join('');
        return '<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><title>봉투 스티커 (A4 24칸 · 65×34mm)</title><style>' +
          '@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}body{font-family:"Noto Sans KR","Malgun Gothic",sans-serif;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
          '.pg{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always;background:#fff}.pg:last-child{page-break-after:auto}' +
          '.lb{position:absolute;width:' + W + 'mm;height:' + H + 'mm;padding:3mm 3mm 3mm 4.5mm;display:flex;align-items:center;gap:2.5mm' + (L.border ? ';outline:.2mm dashed #999;outline-offset:-.1mm' : '') + '}' +
          '.tx{flex:1;min-width:0;line-height:1.2}.nm{font-weight:700;letter-spacing:.3mm;white-space:nowrap}.sp{font-weight:700;color:#333;margin-top:1mm;white-space:nowrap}.ch{font-size:2.2mm;color:#777;margin-top:2.2mm}' +
          '.qr{flex:none;width:26mm;height:26mm}.qr svg{width:100%;height:100%;display:block}' +
          '@media screen{body{background:#E9E8E5;padding:8mm}.pg{margin:0 auto 8mm;box-shadow:0 1mm 4mm rgba(0,0,0,.2)}.bar{font-size:14px;text-align:center;margin-bottom:8mm}}@media print{.bar{display:none}}' +
          '</style></head><body><div class="bar">라벨지 ' + pages.length + '장 · 스티커 ' + (cells.length - start + 1) + '장 — <button onclick="print()" style="font-size:14px;padding:4px 14px">인쇄</button> (배율 100% · 여백 없음으로 인쇄하세요)</div>' +
          body + '</body></html>';
      });
    });
  }

  return { render: render, read: read, _t: { code: code, payload: payload, parse: parse, spouseOf: spouseOf, build: build, index: index } };
})();
