/* finance-mobile.js — 재정관리 ▸ 전표입력 ▸ 모바일헌금 집금내역 (2026-12-06)
   담임목사: "은행 계좌와 연동해서 모바일 헌금을 입력할 수 있나요? 은행은 농협입니다."
   → 은행 자동 연결은 유료 계약이 필요해, 농협 인터넷뱅킹 · 기업뱅킹에서 받은 「거래내역」 파일을 올려 헌금 전표로 넣는다.
     · 파일: .xlsx / .csv / 웹 표로 된 .xls (예전 이진 .xls 는 엑셀에서 .xlsx 로 다시 저장)
     · 열 찾기: 거래일 · 입금액 · 입금자(기재내용)를 머리 줄에서 찾고, 틀리면 고를 수 있다
     · 입금자 글에서 헌금 항목(십일조 · 감사 …)과 교적 이름을 찾는다. 못 찾으면 표에서 고친다
     · 이미 넣은 헌금(같은 날 · 같은 금액 · 같은 이름)은 「이미 있음」으로 빼 둔다
     · 넣을 때 수단은 「통장」, 적요에 「모바일 입금: 원래 글」
     · 2026-12-13 담임목사: "엑셀로 농협의 입금 내역을 넣는 것은 무조건 온라인으로 잡아야 합니다."
       → 이 화면으로 넣는 헌금은 늘 온라인(통장). DB 도 같은 규칙(20261213_1800_fin_bank_online).
       헌금전표엑셀입력에 농협 거래내역 파일을 넣어도 이 화면으로 넘어온다(render 의 셋째 인자).
*/
window.FinMobile = (function () {
  'use strict';
  var ALIAS = [['십일조', '십일조'], ['십일', '십일조'], ['감사', '감사헌금'], ['주일', '주일헌금'], ['생일', '생일감사'], ['심방', '심방감사'], ['선교', '선교헌금'], ['건축', '건축헌금'],
    ['일천', '일천번기도'], ['천번', '일천번기도'], ['차량', '차량헌금'], ['특별', '특별헌금'], ['첫열매', '첫열매'], ['맥추', '맥추절'], ['추수', '추수감사절'],
    ['성탄', '성탄절'], ['송구', '송구영신'], ['부활', '부활절'], ['명절', '명절 가정 감사'], ['유년', '유년부'], ['세례', '총회세례금']];
  var st = { rows: null, head: null, map: null, file: '' };

  function render(panel, C, file) {
    var esc = C.esc, won = C.won;
    var incAccs = (C.M.accounts || []).filter(function (a) { return String(a['구분']) === '수입'; }).map(function (a) { return a['계정명']; });
    var svcs = (C.M.services || []).map(function (s) { return s['예배명']; });
    panel.innerHTML =
      '<div class="fin-card"><h3 style="margin:0 0 6px">모바일헌금 집금내역 — 농협 거래내역 올리기</h3>' +
      '<p id="mb_onl" style="margin:0 0 8px;font-size:.9rem;color:#1F4E8C"><b>여기서 넣는 헌금은 모두 「온라인」으로 들어갑니다.</b> 농협 입금 내역은 현금으로 바꿀 수 없습니다.</p>' +
      '<p style="margin:0 0 10px;font-size:.88rem;color:#565552;line-height:1.7">농협 인터넷뱅킹 · 기업뱅킹에서 헌금 계좌의 <b>거래내역 조회 → 엑셀 저장</b>으로 받은 파일을 올리세요. 입금만 골라 입금자 이름 · 헌금 항목을 찾아 드립니다. 확인한 뒤 「넣기」를 누르면 헌금 전표(수단: 온라인)로 들어갑니다.<br>' +
      '<span style="color:#898885">성도님께 입금할 때 받는 분 통장 표시에 「이름+항목」(예: 홍길동십일조)으로 적어 달라고 안내하면 거의 저절로 맞춰집니다.</span></p>' +
      // 끌어다 놓기 (2026-12-06 담임목사: "드래그 앤 드롭으로 올릴 수 있도록")
      '<div id="mb_drop" style="border:2px dashed #D9D8D5;border-radius:2px;padding:22px 16px;text-align:center;background:#FDFCF9;transition:background .1s">' +
      '<div style="font-size:.95rem;margin-bottom:10px">농협 거래내역 파일을 <b>여기로 끌어다 놓거나</b></div>' +
      '<label class="btn btn-solid" style="cursor:pointer">📂 거래내역 파일 고르기<input type="file" id="mb_file" accept=".xlsx,.xls,.csv,.htm,.html" hidden></label>' +
      '<div style="font-size:.8rem;color:#A7A6A3;margin-top:8px">.xlsx · .xls(웹 표) · .csv</div></div>' +
      '<div style="margin-top:8px"><span class="fin-msg" id="mb_msg"></span></div></div>' +
      '<div id="mb_body"></div>';
    var msg = panel.querySelector('#mb_msg'), body = panel.querySelector('#mb_body');
    function take(f) {
      if (!f) return;
      msg.style.color = '#898885'; msg.textContent = '읽는 중…';
      readFile(f, C).then(function (rows) {
        st.file = f.name; st.head = findHeader(rows); st.map = guessMap(rows[st.head] || []); st.rows = rows;
        msg.textContent = f.name + ' — ' + Math.max(0, rows.length - st.head - 1) + '줄 읽음';
        draw();
      }).catch(function (er) { msg.style.color = '#A33A2A'; msg.textContent = er.message; });
    }
    panel.querySelector('#mb_file').onchange = function (e) { take(e.target.files && e.target.files[0]); e.target.value = ''; };
    var dz = panel.querySelector('#mb_drop');
    function on(v) { dz.style.background = v ? '#FBEDEA' : '#FDFCF9'; dz.style.borderColor = v ? '#C62828' : '#D9D8D5'; }
    ['dragenter', 'dragover'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; on(true); }); });
    dz.addEventListener('dragleave', function (e) { if (!dz.contains(e.relatedTarget)) on(false); });
    dz.addEventListener('drop', function (e) { e.preventDefault(); on(false); take(e.dataTransfer.files && e.dataTransfer.files[0]); });
    // 칸 밖에 떨어뜨려 브라우저가 파일을 열어 버리지 않게
    if (!window.__mbNoNav) { window.__mbNoNav = true; ['dragover', 'drop'].forEach(function (ev) { window.addEventListener(ev, function (e) { if (document.getElementById('mb_drop') && !(e.target.closest && e.target.closest('#mb_drop'))) e.preventDefault(); }); }); }
    if (file) { take(file); msg.textContent = '헌금전표엑셀입력에 넣은 농협 거래내역을 이 화면으로 옮겼습니다 — 읽는 중…'; }
    else if (st.rows) draw();

    function draw() {
      var rows = st.rows, hi = st.head, head = rows[hi] || [], m = st.map;
      function colSel(key, label) {
        return '<label style="font-size:.84rem;margin-right:12px">' + label + ' <select data-map="' + key + '"><option value="-1">(없음)</option>' +
          head.map(function (h, i) { return '<option value="' + i + '"' + (m[key] === i ? ' selected' : '') + '>' + esc(h || (i + 1) + '번째 열') + '</option>'; }).join('') + '</select></label>';
      }
      var items = buildItems(C, rows.slice(hi + 1), m, incAccs);
      if (st.defAcc == null) st.defAcc = incAccs.indexOf('감사헌금') >= 0 ? '감사헌금' : '';   // 이름만 있으면 기본 감사헌금
      var dateMode = st.dateMode || 'same', defAcc = st.defAcc || '', svc = st.svc != null ? st.svc : (svcs[0] || '');
      items.forEach(function (it) {
        it.vdate = dateMode === 'same' ? it.date : (dateMode === 'prev' ? sundayOf(it.date) : addDays(sundayOf(it.date), 7));
        if (!it.acc && defAcc) it.acc = defAcc;
        it.dup = isDup(C, it);
      });
      st.items = items;
      var ok = items.filter(function (it) { return !it.dup; }).length;
      body.innerHTML =
        '<div class="fin-card"><div style="display:flex;flex-wrap:wrap;gap:6px 0;align-items:center;margin-bottom:8px">' +
        colSel('date', '거래일') + colSel('amt', '입금액') + colSel('who', '입금자 · 기재내용') + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:.86rem;margin-bottom:10px">' +
        '<label>헌금 일자 <select id="mb_dm"><option value="same"' + (dateMode === 'same' ? ' selected' : '') + '>입금한 날 그대로</option><option value="prev"' + (dateMode === 'prev' ? ' selected' : '') + '>그 주 주일(주일~토요일)</option><option value="next"' + (dateMode === 'next' ? ' selected' : '') + '>다음 주일</option></select></label>' +
        '<label>예배 <select id="mb_svc"><option value="">(없음)</option>' + svcs.map(function (s) { return '<option' + (s === svc ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select></label>' +
        '<label>항목을 못 찾으면 <select id="mb_def"><option value="">(직접 고름)</option>' + incAccs.map(function (a) { return '<option' + (a === defAcc ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select></label></div>' +
        (items.length ? '' : '<p style="color:#C62828">입금 줄을 찾지 못했습니다. 위에서 거래일 · 입금액 · 입금자 열을 맞게 골라 주세요.</p>') +
        '<div style="overflow:auto"><table class="fin-table"><thead><tr><th style="width:30px;text-align:center"><input type="checkbox" id="mb_all" checked></th><th>헌금 일자</th><th>통장 글(원문)</th><th>이름</th><th>항목</th><th class="num">금액</th><th>확인</th></tr></thead><tbody>' +
        items.map(function (it, i) {
          var flag = it.dup ? '<span style="color:#898885">이미 있음</span>' : (!it.acc ? '<span style="color:#C62828">항목 고르기</span>' : (it.mem ? '<span style="color:#2E7D32">교적 ✓</span>' : (it.many ? '<span style="color:#C62828">동명이인</span>' : '<span style="color:#B26A00">교적 없음</span>')));
          return '<tr data-i="' + i + '"' + (it.dup ? ' style="opacity:.55"' : '') + '><td style="text-align:center"><input type="checkbox" class="mb-ck"' + (it.dup ? '' : ' checked') + '></td>' +
            '<td style="white-space:nowrap">' + esc(it.vdate) + (it.vdate !== it.date ? '<br><small style="color:#A7A6A3">입금 ' + esc(it.date) + '</small>' : '') + '</td>' +
            '<td style="max-width:220px;white-space:normal">' + esc(it.raw) + '</td>' +
            '<td><input data-f="name" value="' + esc(it.name) + '" style="width:110px;padding:4px 6px">' + (it.spouse ? '<br><small style="color:#565552">부부: ' + esc(it.spouse) + '</small>' : '') + '</td>' +
            '<td><select data-f="acc" style="padding:4px 6px"><option value="">(고르기)</option>' + incAccs.map(function (a) { return '<option' + (a === it.acc ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select></td>' +
            '<td class="num">' + won(it.amt) + '</td><td>' + flag + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div style="display:flex;gap:10px;align-items:center;justify-content:flex-end;margin-top:12px"><span class="fin-msg" id="mb_m2"></span><b id="mb_sum"></b><button class="btn btn-solid" id="mb_go">넣기</button></div></div>';
      Array.prototype.forEach.call(body.querySelectorAll('[data-map]'), function (s) { s.onchange = function () { st.map[s.getAttribute('data-map')] = Number(s.value); draw(); }; });
      body.querySelector('#mb_dm').onchange = function (e) { st.dateMode = e.target.value; draw(); };
      body.querySelector('#mb_svc').onchange = function (e) { st.svc = e.target.value; };
      body.querySelector('#mb_def').onchange = function (e) { st.defAcc = e.target.value; draw(); };
      body.querySelector('#mb_all').onchange = function (e) { Array.prototype.forEach.call(body.querySelectorAll('.mb-ck'), function (c) { c.checked = e.target.checked; }); sum(); };
      body.addEventListener('change', function (e) {
        var tr = e.target.closest && e.target.closest('tr[data-i]'); if (!tr) { return; }
        var it = st.items[Number(tr.getAttribute('data-i'))], f = e.target.getAttribute('data-f');
        if (f === 'name') { it.name = e.target.value.trim(); var hits = (C.M.members || []).filter(function (x) { return x.name === it.name; }); it.mem = hits.length === 1 ? hits[0] : null; it.many = hits.length > 1; }
        if (f === 'acc') it.acc = e.target.value;
        sum();
      });
      function picked() { return Array.prototype.filter.call(body.querySelectorAll('tr[data-i]'), function (tr) { return tr.querySelector('.mb-ck').checked; }).map(function (tr) { return st.items[Number(tr.getAttribute('data-i'))]; }); }
      function sum() { var p = picked(); body.querySelector('#mb_sum').textContent = p.length + '건 · ' + won(p.reduce(function (a, it) { return a + it.amt; }, 0)) + '원'; body.querySelector('#mb_go').disabled = !p.length; }
      sum();
      body.querySelector('#mb_go').onclick = function () {
        var p = picked(), m2 = body.querySelector('#mb_m2');
        var noAcc = p.filter(function (it) { return !it.acc; });
        if (noAcc.length) { alert('항목을 고르지 않은 줄이 ' + noAcc.length + '건 있습니다: ' + noAcc.slice(0, 5).map(function (it) { return it.raw; }).join(', ')); return; }
        if (!confirm(p.length + '건 · ' + won(p.reduce(function (a, it) { return a + it.amt; }, 0)) + '원을 온라인 헌금 전표로 넣을까요?')) return;
        var svcNow = body.querySelector('#mb_svc').value;
        var vs = p.map(function (it) {
          return { date: it.vdate, type: '수입', kind: '헌금', account: it.acc, service: svcNow, payer: (it.mem ? it.mem.name : (it.name || it.raw)) + (it.spouse ? ' (' + it.spouse + ')' : ''), memberKey: it.mem ? (it.mem.key || '') : '', amount: it.amt, method: '통장', memo: '모바일 입금: ' + it.raw, source: 'bank' };
        });
        var go = body.querySelector('#mb_go'); go.disabled = true; m2.style.color = '#898885'; m2.textContent = '넣는 중…';
        C.call('addVouchersBulk', { vouchers: vs }).then(function (r) {
          C.afterBulk();
          return C.reload().then(function () { draw(); msg.style.color = 'green'; msg.textContent = '✓ ' + (r.count || vs.length) + '건 · ' + won(vs.reduce(function (a, v) { return a + v.amount; }, 0)) + '원을 헌금 전표로 넣었습니다. 아래 줄은 이제 「이미 있음」입니다.'; });
        }).catch(function (er) { go.disabled = false; m2.style.color = '#A33A2A'; m2.textContent = '넣지 못했습니다: ' + er.message; });
      };
    }
  }

  // ── 파일 읽기 ──
  function readFile(f, C) {
    var name = f.name.toLowerCase();
    return f.arrayBuffer().then(function (buf) {
      var u8 = new Uint8Array(buf);
      if (u8[0] === 0x50 && u8[1] === 0x4B) return C.parseXlsx(buf);   // .xlsx(zip)
      if (u8[0] === 0xD0 && u8[1] === 0xCF) {   // 예전 엑셀(.xls) — 농협 「입출금거래내역」 저장 파일 (js/xls-reader.js)
        if (!window.XlsReader) throw new Error('예전 엑셀(.xls)을 읽는 부품을 불러오지 못했습니다. 새로고침해 주세요.');
        return window.XlsReader.read(buf);
      }
      var text = decode(u8);
      if (/<table/i.test(text)) return htmlRows(text);
      if (/\.csv$/.test(name) || text.indexOf(',') >= 0) return csvRows(text);
      throw new Error('읽을 수 없는 파일입니다. 거래내역을 엑셀(.xlsx)로 저장해 올려 주세요.');
    });
  }
  function decode(u8) {
    var t = new TextDecoder('utf-8', { fatal: false }).decode(u8);
    if ((t.match(/�/g) || []).length > 5) { try { t = new TextDecoder('euc-kr').decode(u8); } catch (e) { /* 그대로 */ } }
    return t;
  }
  function htmlRows(text) {
    var doc = new DOMParser().parseFromString(text, 'text/html');
    return Array.prototype.map.call(doc.querySelectorAll('tr'), function (tr) { return Array.prototype.map.call(tr.querySelectorAll('th,td'), function (td) { return td.textContent.replace(/\s+/g, ' ').trim(); }); });
  }
  function csvRows(text) {
    return text.split(/\r?\n/).map(function (line) {
      var out = [], cur = '', q = false;
      for (var i = 0; i < line.length; i++) { var ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur.trim()); cur = ''; } else cur += ch; }
      out.push(cur.trim()); return out;
    });
  }
  // ── 열 찾기 ──
  function findHeader(rows) {
    for (var i = 0; i < Math.min(rows.length, 25); i++) { var j = (rows[i] || []).join('|'); if (/입금|맡기신/.test(j) && /거래일|일자|일시|날짜/.test(j)) return i; }
    return 0;
  }
  function guessMap(head) {
    function find(re, not) { for (var i = 0; i < head.length; i++) { var h = String(head[i] || '').replace(/\s/g, ''); if (re.test(h) && !(not && not.test(h))) return i; } return -1; }
    return {
      date: find(/거래일|일자|일시|날짜/),
      amt: find(/입금(금)?액|맡기신|입금$/, /입금자|입금인/),
      // 농협: 「거래내용」은 이체 종류(예: 폰카카오), 「거래기록사항」이 입금자 + 항목 → 기록사항 · 기재내용을 먼저 고른다
      who: (function () { var i = find(/입금자|입금인|보낸분|의뢰인/); if (i < 0) i = find(/기록사항|기재내용/); if (i < 0) i = find(/적요|메모|거래내용|내용/, /거래후|잔액/); return i; })()
    };
  }
  // ── 입금 줄 → 헌금 후보 ──
  function buildItems(C, rows, m, incAccs) {
    var out = [];
    rows.forEach(function (r) {
      if (!r || m.amt < 0 || m.date < 0) return;
      var amt = Number(String(r[m.amt] || '').replace(/[^0-9.-]/g, '')) || 0;
      if (amt <= 0) return;
      var date = toDate(r[m.date]); if (!date) return;
      var raw = String(m.who >= 0 ? (r[m.who] || '') : '').trim();
      var it = { date: date, amt: Math.round(amt), raw: raw };
      var t = raw.replace(/\s+/g, '');
      // 항목: 계정 이름 그대로 > 줄임말
      var acc = '';
      incAccs.slice().sort(function (a, b) { return b.length - a.length; }).some(function (a) { if (t.indexOf(a.replace(/\s/g, '')) >= 0) { acc = a; return true; } return false; });
      if (!acc) ALIAS.some(function (p) { if (t.indexOf(p[0]) >= 0 && incAccs.indexOf(p[1]) >= 0) { acc = p[1]; return true; } return false; });
      it.acc = acc;
      // 이름: 교적 이름 가운데 글에 들어 있는 가장 긴 것
      var mem = (C.M.members || []).filter(function (x) { return x.name && x.name.length >= 2 && t.indexOf(x.name) >= 0; });
      var best = mem.reduce(function (a, x) { return x.name.length > a ? x.name.length : a; }, 0);
      mem = mem.filter(function (x) { return x.name.length === best; });
      var names = {}; mem.forEach(function (x) { names[x.name] = (names[x.name] || 0) + 1; });
      // 부부: 서로 다른 교적 이름이 둘 들어 있으면(겹치지 않게) 앞 분을 헌금자, 뒤 분을 배우자로
      var all = (C.M.members || []).filter(function (x) { return x.name && x.name.length >= 2 && t.indexOf(x.name) >= 0; });
      var uniq = {}; all.forEach(function (x) { if (!uniq[x.name]) uniq[x.name] = []; uniq[x.name].push(x); });
      var nm2 = Object.keys(uniq).filter(function (n) { return !Object.keys(uniq).some(function (o) { return o !== n && o.length > n.length && o.indexOf(n) >= 0; }); })
        .sort(function (a, b) { return t.indexOf(a) - t.indexOf(b); });
      if (nm2.length >= 2 && uniq[nm2[0]].length === 1 && uniq[nm2[1]].length === 1) {
        it.mem = uniq[nm2[0]][0]; it.name = it.mem.name; it.spouse = uniq[nm2[1]][0].name;
      }
      else if (mem.length === 1) { it.mem = mem[0]; it.name = mem[0].name; }
      else if (mem.length > 1) { it.name = mem[0].name; it.many = Object.keys(names).length === 1; if (!it.many) it.name = ''; }
      else { var rest = t; ALIAS.forEach(function (p) { rest = rest.split(p[0]).join(''); }); incAccs.forEach(function (a) { rest = rest.split(a.replace(/\s/g, '')).join(''); }); it.name = rest.replace(/헌금|[0-9]/g, '') || raw; }
      out.push(it);
    });
    return out;
  }
  function toDate(v) {
    var s = String(v || '').trim(); if (!s) return '';
    if (/^\d{5}(\.\d+)?$/.test(s)) { var d = new Date(Math.round((Number(s) - 25569) * 86400000)); return d.toISOString().slice(0, 10); }   // 엑셀 날짜 숫자
    var m = s.match(/(\d{4})[.\-\/년\s]*(\d{1,2})[.\-\/월\s]*(\d{1,2})/); if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    m = s.match(/^(\d{4})(\d{2})(\d{2})/); if (m) return m[1] + '-' + m[2] + '-' + m[3];
    return '';
  }
  function isDup(C, it) {
    var nm = it.mem ? it.mem.name : it.name;
    return (C.M.vouchers || []).some(function (x) {
      return String(x['종류']) === '헌금' && C.fmtD(x['일자']) === it.vdate && Number(x['금액']) === it.amt &&
        (String(x['적요'] || '').indexOf(it.raw) >= 0 && it.raw || String(x['헌금자'] || '').replace(/\s*\(.*\)$/, '').trim() === nm);
    });
  }
  function pad(n) { return ('0' + n).slice(-2); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(s, n) { var d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); }
  function sundayOf(s) { var d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() - d.getDay()); return ymd(d); }

  return { render: render, _t: { guessMap: guessMap, findHeader: findHeader, toDate: toDate, buildItems: buildItems, csvRows: csvRows } };
})();
