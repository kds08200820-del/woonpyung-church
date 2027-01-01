/* finance-sticker.js — 재정관리 ▸ 인쇄 ▸ 성도 QR 라벨인쇄(봉투 스티커) (2026-12-06)
   담임목사: "qr 과 이름을 한 장의 스티커에서 발급을 하려 합니다. 스티커는 a4 용지에 24장 있고, 개별 사이즈는 65*34 입니다.
             이름(배우자) / qr 코드가 이 스티커 한 장에 들어가는 것입니다."
   · 월정 헌금봉투(십일조 · 건축헌금 · 선교헌금 · 차량헌금 — 1년용)의 「이름 · QR 스티커 붙이는 곳」(67×36mm)에 붙인다.
   · 스티커 한 장: 왼쪽 「이름 (배우자)」, 오른쪽 QR. A4 라벨지 3줄 × 8칸 = 24장, 한 장 65×34mm.
   · QR 안에는 교적 열쇠(이름|생년월일)를 그대로 넣지 않는다 — 생년월일이 봉투에 드러나지 않도록
     SHA-256('wpc|' + 열쇠) 앞 12자리만 넣는다(「WPC1:본인.배우자」). 스캔할 때 교적 전체를 같은 방법으로 바꿔 맞춘다.
   · 봉투 스캔 입력(finance-envelope.js)이 그림에서 이 QR 을 읽어 이름 · 배우자를 글씨 대신 정확히 맞춘다(동명이인도).
   · 라벨지마다 여백이 조금씩 달라 위 · 왼쪽 여백과 칸 사이 간격을 고칠 수 있다(이 컴퓨터에 기억). 쓰다 남은 라벨지는 「시작 칸」으로.
   · 2026-12-07 담임목사: "2026년 십일조 한 사람들의 명단을 이곳(라벨지프린트 헌금봉투 십일조.hwpx)에 넣고 qr 코드 생성하세요.
     부부는 합산해서 만드세요. 한글 파일로 만들어야 합니다."
     → 「헌금으로 고르기」: 고른 해 · 계정(십일조 등)에 헌금 전표가 있는 사람을 모두 고른다(부부는 스티커 한 장).
     → 「한글 파일로 받기」: data/label-sticker-24.hwpx(교회 라벨지 양식, 3×8 표)의 칸마다 이름 · (배우자) · QR 그림을 넣어
       이 컴퓨터에서 바로 .hwpx 로 만든다. 교인 명단은 서버 밖으로 나가지 않는다. 글꼴은 맑은 고딕(어느 PC 에나 있음).
   · 2026-12-07 담임목사: "작년 헌금한 사람뿐 아니라 신규도 있고, 추가도 필요하고, 세대주와 세대원 관계가 잘못되어 있어 이름의 크기가 달라진 사람도 있습니다."
     → 찾기는 고른 사람 밖에서도 찾는다(추가). 「뽑을 스티커」 표에서 스티커마다 큰 이름 ⇄ 배우자 바꾸기, 배우자 고치기 · 지우기, 빼기.
     → 교적에 아직 없는 새 신자는 「직접 넣기」(이름 · 배우자) — QR 없이 이름만(교적에 올린 뒤 다시 뽑으면 QR 이 생김).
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
  // 2026-12-07 담임목사: "개인 또는 부부의 qr은 고유 데이터로 교적에서 관리" — 교적에 정해 둔 번호(m.qr)를 쓰고, 없을 때만 계산
  function codeOf(m) { return m.qr ? Promise.resolve(m.qr) : code(m.key); }
  function has(m) { return !!(m && (m.qr || m.key)); }
  function payload(m, sp) {
    if (!has(m)) return Promise.resolve(null);   // 교적에 없는 이름 — QR 없음
    return Promise.all([codeOf(m), has(sp) ? codeOf(sp) : Promise.resolve('')]).then(function (a) { return 'WPC1:' + a[0] + (a[1] ? '.' + a[1] : ''); });
  }
  function parse(t) {
    var m = /^WPC1:([0-9A-F]{12})(?:\.([0-9A-F]{12}))?$/.exec(String(t || '').trim().toUpperCase());
    return m ? { a: m[1], b: m[2] || '' } : null;
  }
  var idx = { src: null, map: null };
  function index(members) {
    if (idx.src === members && idx.map) return Promise.resolve(idx.map);
    var list = (members || []).filter(has);
    return Promise.all(list.map(function (m) { return code(m.key); })).then(function (cs) {
      var map = {}; cs.forEach(function (c, i) { map[c] = list[i]; });
      list.forEach(function (m) { if (m.qr) map[m.qr] = m; });   // 교적 번호가 우선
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
    var L = layout(), sel = {}, q = '', onlyHead = true, withSp = true, per = 3, start = 1, selOnly = false;
    var ov = {}, manual = [];   // ov[주인 열쇠] = { sp: 열쇠 | '' (배우자 없음) | 'name:이름', swap: 큰 이름 ⇄ 배우자 }
    var byKey = {}; all.forEach(function (m) { if (m.key) byKey[m.key] = m; });
    function findOne(nm) { nm = String(nm || '').replace(/\s/g, ''); var h = all.filter(function (m) { return m.name === nm; }); return h.length === 1 ? h[0] : null; }
    var accs = (C.M.accounts || []).filter(function (a) { return String(a['구분']) === '수입'; }).map(function (a) { return a['계정명']; });
    panel.innerHTML =
      '<div class="fin-card"><h3 style="margin:0 0 6px">성도 QR 라벨인쇄 — 봉투 스티커 이름(배우자) · QR</h3>' +
      '<p style="margin:0 0 10px;font-size:.88rem;color:#565552;line-height:1.7">월정 헌금봉투(십일조 · 건축헌금 · 선교헌금 · 차량헌금)의 「이름 · QR 스티커 붙이는 곳」에 붙일 스티커를 뽑습니다. ' +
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
      '<div style="display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-top:12px;padding:8px 10px;background:#F7F6F3;font-size:.88rem"><b>헌금으로 고르기</b>' +
      '<input type="number" id="sk_yr" value="' + new Date().getFullYear() + '" style="width:74px;padding:4px 6px">년 ' +
      '<select id="sk_acc" style="padding:4px 6px">' + accs.map(function (a) { return '<option' + (a === '십일조' ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select>' +
      '<button class="btn" id="sk_bygive">이 헌금을 드린 분 모두 고르기</button><span id="sk_givemsg" style="color:#565552"></span></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px"><label style="font-size:.88rem"><input type="checkbox" id="sk_selonly"> 고른 사람만 보기</label><button class="btn" id="sk_all">보이는 사람 모두 고르기</button><button class="btn" id="sk_none">고른 것 지우기</button>' +
      '<span id="sk_cnt" style="font-size:.88rem;color:#565552"></span><span style="margin-left:auto"></span><span class="fin-msg" id="sk_msg"></span><button class="btn btn-solid" id="sk_hwpx">한글 파일로 받기</button><button class="btn" id="sk_print">바로 인쇄</button></div></div>' +
      '<div class="fin-card"><div style="display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-bottom:8px"><b>뽑을 스티커</b>' +
      '<span style="font-size:.84rem;color:#565552">큰 글씨가 틀리면 ⇄ 로 바꾸고, 배우자가 틀리면 고치거나 지우세요(교적은 그대로 둡니다).</span>' +
      '<span style="margin-left:auto;font-size:.88rem"><b>직접 넣기</b> <input id="sk_mn" placeholder="이름" style="width:90px;padding:4px 6px"> <input id="sk_ms" placeholder="배우자(없으면 비움)" style="width:130px;padding:4px 6px"> <button class="btn" id="sk_madd">넣기</button></span></div>' +
      '<div id="sk_stk" style="max-height:380px;overflow:auto"></div></div>' +
      '<div class="fin-card"><b style="display:block;margin-bottom:6px">교적에서 고르기</b><div id="sk_list" style="max-height:440px;overflow:auto"></div></div>';
    var stkEl = panel.querySelector('#sk_stk'), listEl = panel.querySelector('#sk_list'), cnt = panel.querySelector('#sk_cnt'), msg = panel.querySelector('#sk_msg');
    function vis() {
      return all.filter(function (m) {
        if (!m.name) return false;
        if (q) return String(m.name).indexOf(q) >= 0;   // 찾을 때는 고른 사람 밖에서도(추가)
        if (selOnly) return !!sel[m.key];
        if (onlyHead && !q && !/^(신앙)?세대주$|^배우자$/.test(String(m.rel || ''))) return false;
        return true;
      });
    }
    // 고른 사람 → 스티커 목록(부부는 한 장 — 둘 다 골랐으면 먼저 나온 사람 것만)
    function spFor(m) {
      var o = ov[m.key];
      if (o && 'sp' in o) { if (!o.sp) return null; if (o.sp.indexOf('name:') === 0) return { name: o.sp.slice(5), key: '' }; return byKey[o.sp] || null; }
      return withSp ? spouseOf(all, m) : null;
    }
    function stickers() {
      var out = [], used = {}, claim = {};
      Object.keys(ov).forEach(function (k) { var o = ov[k]; if (sel[k] && o.sp && byKey[o.sp]) claim[o.sp] = k; });   // 고쳐서 배우자로 붙인 사람은 따로 뽑지 않는다
      all.forEach(function (m) {
        if (!sel[m.key] || used[m.key] || (claim[m.key] && claim[m.key] !== m.key)) return;
        var sp = spFor(m);
        if (sp && sp.key && claim[sp.key] && claim[sp.key] !== m.key) sp = null;
        used[m.key] = 1; if (sp && sp.key) used[sp.key] = 1;
        var sw = ov[m.key] && ov[m.key].swap && sp;
        out.push({ id: m.key, m: sw ? sp : m, sp: sw ? m : sp });
      });
      manual.forEach(function (x, i) { out.push({ id: 'man:' + i, manual: true, m: { name: x.name, key: '' }, sp: x.sp ? { name: x.sp, key: '' } : null }); });
      return out;
    }
    function drawStk() {
      var s = stickers();
      stkEl.innerHTML = !s.length ? '<div style="color:#898885;padding:8px">아직 고른 사람이 없습니다.</div>' :
        '<table class="fin-table" style="font-size:.88rem"><thead><tr><th style="width:40px">#</th><th>큰 글씨(이름)</th><th></th><th>작은 글씨(배우자)</th><th>QR</th><th></th></tr></thead><tbody>' +
        s.map(function (x, i) {
          return '<tr data-id="' + esc(x.id) + '"><td style="color:#898885">' + (i + 1) + '</td><td><b style="font-size:1.05rem">' + esc(x.m.name) + '</b></td>' +
            '<td>' + (x.manual ? '' : '<button class="btn" data-a="swap" title="큰 글씨와 배우자를 바꾸기" style="padding:2px 9px"' + (x.sp ? '' : ' disabled') + '>⇄</button>') + '</td>' +
            '<td>' + (x.manual ? esc(x.sp ? x.sp.name : '') : '<input data-a="sp" value="' + esc(x.sp ? x.sp.name : '') + '" placeholder="(없음)" style="width:110px;padding:3px 6px">' +
              (x.sp && !x.sp.key ? ' <small style="color:#B26A00">교적 없음</small>' : '')) + '</td>' +
            '<td>' + (x.m.key ? '<span style="color:#2E7D32">✓</span>' : '<small style="color:#B26A00">없음(이름만)</small>') + '</td>' +
            '<td><button class="btn" data-a="del" title="이 스티커 빼기" style="padding:2px 9px">×</button></td></tr>';
        }).join('') + '</tbody></table>';
      Array.prototype.forEach.call(stkEl.querySelectorAll('tr[data-id]'), function (tr) {
        var id = tr.getAttribute('data-id');
        var sw = tr.querySelector('[data-a="swap"]'); if (sw) sw.onclick = function () { ov[id] = ov[id] || {}; ov[id].swap = !ov[id].swap; draw(); };
        var sp = tr.querySelector('[data-a="sp"]'); if (sp) sp.onchange = function () {
          var v = sp.value.replace(/\s/g, ''), f = v ? findOne(v) : null;
          ov[id] = ov[id] || {}; ov[id].sp = !v ? '' : (f && f.key !== id ? f.key : 'name:' + v); draw();
        };
        tr.querySelector('[data-a="del"]').onclick = function () {
          if (id.indexOf('man:') === 0) manual.splice(Number(id.slice(4)), 1); else delete sel[id];
          draw();
        };
      });
    }
    function count() {
      var s = stickers(), n = s.length * per, sheets = Math.ceil((n + start - 1) / 24);
      cnt.textContent = '고름 ' + Object.keys(sel).length + '명' + (manual.length ? ' + 직접 ' + manual.length : '') + ' → 스티커 ' + s.length + '종 × ' + per + '장 = ' + n + '장' + (n ? ' (라벨지 ' + sheets + '장)' : '');
      drawStk();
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
    panel.querySelector('#sk_selonly').onchange = function (e) { selOnly = e.target.checked; draw(); };
    panel.querySelector('#sk_madd').onclick = function () {
      var n = panel.querySelector('#sk_mn').value.replace(/\s/g, ''), sp = panel.querySelector('#sk_ms').value.replace(/\s/g, '');
      if (!n) { panel.querySelector('#sk_mn').focus(); return; }
      var f = findOne(n);
      if (f) {   // 교적에 있는 이름이면 그 사람을 고른다(QR 생김)
        sel[f.key] = 1;
        if (sp) { var fs_ = findOne(sp); ov[f.key] = ov[f.key] || {}; ov[f.key].sp = fs_ && fs_.key !== f.key ? fs_.key : 'name:' + sp; }
      } else manual.push({ name: n, sp: sp });
      panel.querySelector('#sk_mn').value = ''; panel.querySelector('#sk_ms').value = '';
      msg.style.color = f ? 'green' : '#B26A00'; msg.textContent = f ? '✓ 교적의 ' + n + ' 님을 골랐습니다.' : n + ' 님은 교적에 없어 QR 없이 이름만 넣었습니다.';
      draw();
    };
    // 고른 해 · 계정에 헌금 전표가 있는 사람(매칭키 → 없으면 이름이 교적에 하나뿐일 때)
    panel.querySelector('#sk_bygive').onclick = function () {
      var yr = String(panel.querySelector('#sk_yr').value || '').trim(), acc = panel.querySelector('#sk_acc').value, gm = panel.querySelector('#sk_givemsg');
      var byKey = {}; all.forEach(function (m) { if (m.key) byKey[m.key] = m; });
      var got = {}, miss = {}, n = 0;
      (C.M.vouchers || []).forEach(function (v) {
        if (String(v['종류']) !== '헌금' || String(v['계정']) !== acc || String(C.fmtD(v['일자'])).slice(0, 4) !== yr) return;
        n++;
        var k = v['매칭키']; if (k && byKey[k]) { got[k] = 1; return; }
        var nm = String(v['헌금자'] || '').replace(/\s*\(.*\)\s*$/, '').trim(), h = all.filter(function (m) { return m.name === nm; });
        if (h.length === 1) got[h[0].key] = 1; else if (nm) miss[nm] = h.length > 1 ? '동명이인' : '교적 없음';
      });
      Object.keys(got).forEach(function (k) { sel[k] = 1; });
      per = 1; panel.querySelector('#sk_per').value = 1;
      selOnly = true; panel.querySelector('#sk_selonly').checked = true;
      var mk = Object.keys(miss);
      gm.innerHTML = n ? '전표 ' + n + '줄 → ' + Object.keys(got).length + '명을 골랐습니다(한 사람당 1장으로 맞춤).' +
        (mk.length ? ' <span style="color:#C62828">교적에서 찾지 못함 ' + mk.length + '명: ' + mk.map(function (x) { return esc(x) + '(' + miss[x] + ')'; }).join(', ') + ' — 찾기로 직접 고르세요.</span>' : '')
        : '<span style="color:#C62828">' + esc(yr) + '년 ' + esc(acc) + ' 전표가 없습니다.</span>';
      draw();
    };
    panel.querySelector('#sk_hwpx').onclick = function () {
      var s = stickers();
      if (!s.length) { msg.style.color = '#A33A2A'; msg.textContent = '스티커를 뽑을 사람을 골라 주세요.'; return; }
      msg.style.color = '#898885'; msg.textContent = '한글 파일 만드는 중…';
      buildHwpx(s, per, start).then(function (blob) {
        var yr = panel.querySelector('#sk_yr').value, acc = panel.querySelector('#sk_acc').value;
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = '라벨지프린트 헌금봉투 ' + (selOnly ? yr + ' ' + acc : '스티커') + '.hwpx';
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        msg.style.color = 'green'; msg.textContent = '✓ 한글 파일을 받았습니다(스티커 ' + s.length * per + '장 · 라벨지 ' + Math.ceil((s.length * per + start - 1) / 24) + '장).';
      }).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '한글 파일을 만들지 못했습니다: ' + e.message; });
    };
    panel.querySelector('#sk_all').onclick = function () { vis().slice(0, 400).forEach(function (m) { sel[m.key] = 1; }); draw(); };
    panel.querySelector('#sk_none').onclick = function () { if (!confirm('고른 사람 · 직접 넣은 이름 · 고친 것을 모두 지울까요?')) return; sel = {}; ov = {}; manual = []; draw(); };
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
          var svg = '';
          if (pays[j]) { var qr = qrcode(0, 'M'); qr.addData(pays[j], 'Alphanumeric'); qr.make(); svg = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
          for (k = 0; k < per; k++) cells.push({ name: s.m.name, sp: s.sp ? s.sp.name : '', svg: svg });
        });
        var pages = [];
        for (i = 0; i < cells.length; i += 24) pages.push(cells.slice(i, i + 24));
        function fs(n, big) { n = String(n || '').length; return big ? (n <= 4 ? 7 : 5.6) : (n <= 4 ? 4.6 : 3.8); }   // 네 글자까지 같은 크기
        function e(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
        var body = pages.map(function (pg) {
          return '<div class="pg">' + pg.map(function (c, n) {
            if (!c) return '';
            var col = n % COLS, row = Math.floor(n / COLS);
            return '<div class="lb" style="left:' + (L.left + col * (W + L.gx)) + 'mm;top:' + (L.top + row * (H + L.gy)) + 'mm">' +
              '<div class="tx"><div class="nm" style="font-size:' + fs(c.name, true) + 'mm">' + e(c.name) + '</div>' +
              (c.sp ? '<div class="sp" style="font-size:' + fs(c.sp) + 'mm">(' + e(c.sp) + ')</div>' : '') +
              '<div class="ch">운평장로교회</div></div>' + (c.svg ? '<div class="qr">' + c.svg + '</div>' : '') + '</div>';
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

  // ── 한글 파일(.hwpx) — 교회 라벨지 양식(3×8 표)의 칸마다 이름 · (배우자) · QR 그림 ──
  var TPL = 'data/label-sticker-24.hwpx?v=20261207';
  var NS = { hp: 'http://www.hancom.co.kr/hwpml/2011/paragraph', hc: 'http://www.hancom.co.kr/hwpml/2011/core', hh: 'http://www.hancom.co.kr/hwpml/2011/head', opf: 'http://www.idpf.org/2007/opf/' };
  var QS = 7370;   // QR 26mm (1mm = 283.46)
  function kids(el, ns, name) { return Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 1 && n.namespaceURI === ns && n.localName === name; }); }
  function firstNS(el, ns, name) { return el.getElementsByTagNameNS(ns, name)[0] || null; }
  function dropLineseg(p) { kids(p, NS.hp, 'linesegarray').forEach(function (x) { p.removeChild(x); }); }
  function qrPng(qrcode, text) {
    var qr = qrcode(0, 'M'); qr.addData(text, 'Alphanumeric'); qr.make();
    var n = qr.getModuleCount(), b = 8, cv = document.createElement('canvas'); cv.width = cv.height = (n + 2) * b;
    var c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#000';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (qr.isDark(y, x)) c.fillRect((x + 1) * b, (y + 1) * b, b, b);
    return cv.toDataURL('image/png').split(',')[1];
  }
  function buildHwpx(list, per, start) {
    if (!window.JSZip) return Promise.reject(new Error('압축 부품(JSZip)이 없습니다. 새로고침해 주세요.'));
    var zip, qrcode;
    return Promise.all([load(QRGEN, 'qrcode'), fetch(TPL).then(function (r) { if (!r.ok) throw new Error('라벨지 양식을 불러오지 못했습니다.'); return r.arrayBuffer(); })]).then(function (a) {
      qrcode = a[0]; return window.JSZip.loadAsync(a[1]);
    }).then(function (z) {
      zip = z;
      return Promise.all(['Contents/header.xml', 'Contents/section0.xml', 'Contents/content.hpf'].map(function (n) { return zip.file(n).async('string'); })
        .concat(list.map(function (s) { return payload(s.m, s.sp && s.sp.key ? s.sp : null); })));
    }).then(function (a) {
      var dp = new DOMParser(), hdr = dp.parseFromString(a[0], 'application/xml'), sec = dp.parseFromString(a[1], 'application/xml'), hpf = dp.parseFromString(a[2], 'application/xml');
      var pays = a.slice(3);
      // 글자 모양: 맑은 고딕(글자 모양 6번을 본떠) — 이름 20pt 굵게 · 배우자 13pt 굵게 · 교회 7.5pt
      var cps = firstNS(hdr, NS.hh, 'charProperties'), base = kids(cps, NS.hh, 'charPr').filter(function (c) { return c.getAttribute('id') === '6'; })[0];
      if (!base) throw new Error('라벨지 양식의 글자 모양을 찾지 못했습니다.');
      function addcp(h, bold) {
        var c = base.cloneNode(true), nid = String(kids(cps, NS.hh, 'charPr').length);
        c.setAttribute('id', nid); c.setAttribute('height', String(h));
        kids(c, NS.hh, 'bold').forEach(function (x) { c.removeChild(x); });
        if (bold) c.insertBefore(hdr.createElementNS(NS.hh, 'hh:bold'), kids(c, NS.hh, 'underline')[0] || null);
        cps.appendChild(c); cps.setAttribute('itemCnt', String(kids(cps, NS.hh, 'charPr').length)); return nid;
      }
      var CP_NAME = addcp(2000, true), CP_SP = addcp(1300, true), CP_CH = addcp(750, false);
      var root = sec.documentElement, ps = kids(root, NS.hp, 'p');
      if (ps.length < 2 || !firstNS(ps[0], NS.hp, 'tbl') || !firstNS(ps[1], NS.hp, 'tbl')) throw new Error('라벨지 양식의 짜임이 다릅니다(표 두 개).');
      var P0 = ps[0], PN = ps[1].cloneNode(true); root.removeChild(ps[1]);
      dropLineseg(P0); dropLineseg(PN);
      var proto = firstNS(P0, NS.hp, 'tbl').cloneNode(true), man = firstNS(hpf, NS.opf, 'manifest'), nImg = 0;
      function E(doc, ns, tag, at) { var e = doc.createElementNS(ns, tag); Object.keys(at || {}).forEach(function (k) { e.setAttribute(k, String(at[k])); }); return e; }
      function pic(iid) {
        var H = function (t, at) { return E(sec, NS.hp, 'hp:' + t, at); }, Cc = function (t, at) { return E(sec, NS.hc, 'hc:' + t, at); };
        var p = H('pic', { id: 1000000 + nImg, zOrder: 10 + nImg, numberingType: 'PICTURE', textWrap: 'IN_FRONT_OF_TEXT', textFlow: 'BOTH_SIDES', lock: 0, dropcapstyle: 'None', href: '', groupLevel: 0, instid: 2000000 + nImg, reverse: 0 });
        p.appendChild(H('offset', { x: 0, y: 0 })); p.appendChild(H('orgSz', { width: QS, height: QS })); p.appendChild(H('curSz', { width: QS, height: QS }));
        p.appendChild(H('flip', { horizontal: 0, vertical: 0 })); p.appendChild(H('rotationInfo', { angle: 0, centerX: QS / 2, centerY: QS / 2, rotateimage: 1 }));
        var ri = H('renderingInfo'); ['transMatrix', 'scaMatrix', 'rotMatrix'].forEach(function (m) { ri.appendChild(Cc(m, { e1: 1, e2: 0, e3: 0, e4: 0, e5: 1, e6: 0 })); }); p.appendChild(ri);
        p.appendChild(Cc('img', { binaryItemIDRef: iid, bright: 0, contrast: 0, effect: 'REAL_PIC', alpha: 0 }));
        var r = H('imgRect'); [[0, 0], [QS, 0], [QS, QS], [0, QS]].forEach(function (pt, i) { r.appendChild(Cc('pt' + i, { x: pt[0], y: pt[1] })); }); p.appendChild(r);
        p.appendChild(H('imgClip', { left: 0, right: QS, top: 0, bottom: QS })); p.appendChild(H('inMargin', { left: 0, right: 0, top: 0, bottom: 0 }));
        p.appendChild(H('imgDim', { dimwidth: QS, dimheight: QS })); p.appendChild(H('effects'));
        p.appendChild(H('sz', { width: QS, widthRelTo: 'ABSOLUTE', height: QS, heightRelTo: 'ABSOLUTE', protect: 0 }));
        p.appendChild(H('pos', { treatAsChar: 0, affectLSpacing: 0, flowWithText: 1, allowOverlap: 1, holdAnchorAndSO: 0, vertRelTo: 'PARA', horzRelTo: 'PARA', vertAlign: 'TOP', horzAlign: 'RIGHT', vertOffset: 0, horzOffset: 0 }));
        p.appendChild(H('outMargin', { left: 0, right: 0, top: 0, bottom: 0 }));
        return p;
      }
      function para(ref, cp, text, first) {
        var p = ref.cloneNode(false); p.setAttribute('paraPrIDRef', '14');   // 14 = 양쪽 맞춤(왼쪽부터)
        var r = E(sec, NS.hp, 'hp:run', { charPrIDRef: cp }); if (first) r.appendChild(first);
        var t = E(sec, NS.hp, 'hp:t'); t.textContent = text; r.appendChild(t); p.appendChild(r); return p;
      }
      var cells = [], i, k;
      for (i = 1; i < start; i++) cells.push(null);
      list.forEach(function (s, j) { for (k = 0; k < per; k++) cells.push({ name: s.m.name, sp: s.sp ? s.sp.name : '', pay: pays[j], j: j }); });
      var imgOf = {};
      for (var pi = 0; pi * 24 < cells.length; pi++) {
        var t = proto.cloneNode(true), tcs = t.getElementsByTagNameNS(NS.hp, 'tc');
        for (i = 0; i < tcs.length; i++) {
          var c = cells[pi * 24 + i]; if (!c) continue;
          if (c.pay && !imgOf[c.j]) {
            nImg++; imgOf[c.j] = 'image' + nImg;
            zip.file('BinData/' + imgOf[c.j] + '.png', qrPng(qrcode, c.pay), { base64: true });
            man.appendChild(E(hpf, NS.opf, 'opf:item', { id: imgOf[c.j], href: 'BinData/' + imgOf[c.j] + '.png', 'media-type': 'image/png', isEmbeded: 1 }));
          }
          var tc = tcs[i], sl = kids(tc, NS.hp, 'subList')[0], ref = kids(sl, NS.hp, 'p')[0];
          sl.setAttribute('vertAlign', 'CENTER');
          while (sl.firstChild) sl.removeChild(sl.firstChild);
          sl.appendChild(para(ref, CP_NAME, c.name, c.pay ? pic(imgOf[c.j]) : null));
          if (c.sp) sl.appendChild(para(ref, CP_SP, '(' + c.sp + ')'));
          sl.appendChild(para(ref, CP_CH, '운평장로교회'));
          var cm = kids(tc, NS.hp, 'cellMargin')[0]; if (cm) cm.setAttribute('left', '1000');
        }
        var host = pi === 0 ? P0 : PN.cloneNode(true), old = firstNS(host, NS.hp, 'tbl');
        old.parentNode.replaceChild(t, old);
        if (pi) root.appendChild(host);
      }
      var xs = new XMLSerializer(), decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>';
      function out(doc) { var x = xs.serializeToString(doc); return /^<\?xml/.test(x) ? x : decl + x; }
      zip.file('Contents/header.xml', out(hdr)); zip.file('Contents/section0.xml', out(sec)); zip.file('Contents/content.hpf', out(hpf));
      zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });
      return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/hwp+zip' });
    });
  }

  return { render: render, read: read, _t: { code: code, payload: payload, parse: parse, spouseOf: spouseOf, build: build, index: index, buildHwpx: buildHwpx } };
})();
