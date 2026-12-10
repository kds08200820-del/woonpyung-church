/* finance-flow.js — 재정관리 ▸ 홈 「이번 주 헌금 정리」 (2026-12-09)
   담임목사: "홈 화면에 이번 주 헌금 정리 박스 … QR이 있는 봉투, 온라인 재정청원이 합쳐져 사람 손이 최대한 안 가도록"
   한 주(주일~토요일)의 일을 다섯 단계로 묶는다. 새 입력 화면을 만들지 않고, 이미 있는 화면을 차례로 연다.
     ① 은행 거래내역 파일(모바일헌금 집금내역)  ② 헌금봉투 스캔  ③ 현금 · 그 밖의 헌금 직접 입력
     ④ 지출(정기 지출 · 할부 · 온라인 청원 → 지출 자동 입력 · 지출결의서)  ⑤ 인쇄(헌금 내역서 · 지출결의서)
   · 홈 박스: 단계마다 지금까지 들어간 건수를 보여 주고, 「차례로 진행」을 누르면 덜 된 단계부터 연다.
   · 진행 줄: 차례로 진행하는 동안 각 화면 위에 단계 · 「다음 단계」가 붙는다.
   · 헌금 내역서: 그 주 헌금을 항목별로 저절로 나누고(이름 가나다순), 감사 문구(적요)를 붙인다.
       합계는 찍지 않는다 — 센 금액을 자판으로 적으면 그 숫자가 찍히고, 화면에서만 장부 합계와 맞는지 알려 준다.
   finance.js 가 window.FinFlow.homeBox / bar / renderSheet 를 부른다.
*/
window.FinFlow = (function () {
  'use strict';
  var st = { on: false, sun: null, opt: null };
  var STEPS = [
    { k: 'bank', tab: 'mobile', t: '은행 거래내역 올리기', d: '농협 거래내역 엑셀 파일을 올리면 온라인 헌금이 들어갑니다' },
    { k: 'scan', tab: 'envscan', t: '헌금봉투 스캔', d: '봉투를 스캔하면 QR · 손글씨를 읽어 넣습니다' },
    { k: 'hand', tab: 'offering', t: '현금 · 그 밖의 헌금 직접 입력', d: '봉투 없이 드린 헌금을 자판으로 넣습니다' },
    { k: 'exp', tab: 'wk_pet', t: '지출 — 정기 지출 · 온라인 청원', d: '지출결의서의 정기 지출 · 할부 · 청원을 전표로 넣습니다' },
    { k: 'print', tab: 'offsheet', t: '인쇄 — 헌금 내역서 · 지출결의서', d: '' }
  ];
  function pad2(n) { return ('0' + n).slice(-2); }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dt(s) { return new Date(s + 'T00:00:00'); }
  function addDays(s, n) { var d = dt(s); d.setDate(d.getDate() + n); return ymd(d); }
  function sundayOf(s) { var d = dt(s); d.setDate(d.getDate() - d.getDay()); return ymd(d); }
  function md(s) { var d = dt(s); return (d.getMonth() + 1) + '.' + d.getDate(); }
  function weekName(sun) { var d = dt(sun); return (d.getMonth() + 1) + '월 ' + (Math.floor((d.getDate() - 1) / 7) + 1) + '주'; }
  function sun(C) { if (!st.sun) st.sun = sundayOf(C.today()); return st.sun; }
  function srcOf(v) { var m = String(v['적요'] || ''); return /^모바일 입금/.test(m) ? 'bank' : (/^봉투 스캔/.test(m) ? 'scan' : 'hand'); }
  function weekOff(C, s) {
    var to = addDays(s, 6);
    return (C.M.vouchers || []).filter(function (x) { var d = C.fmtD(x['일자']); return String(x['종류']) === '헌금' && d >= s && d <= to; });
  }
  function tally(list) {
    var o = { bank: { n: 0, a: 0 }, scan: { n: 0, a: 0 }, hand: { n: 0, a: 0 } };
    list.forEach(function (v) { var k = srcOf(v); o[k].n++; o[k].a += Number(v['금액']) || 0; });
    return o;
  }
  // 적요에서 감사 문구만 — 기계가 붙인 앞머리(모바일 입금 · 봉투 스캔)는 뺀다
  function phrase(v) {
    var m = String(v['적요'] || '').trim();
    if (/^모바일 입금/.test(m)) return '';
    if (/^봉투 스캔/.test(m)) { m = m.replace(/^봉투 스캔(\([^)]*\))*/, '').replace(/^\s*:\s*/, ''); }
    return m.trim();
  }

  // ───────── 홈 박스 ─────────
  function homeBox(box, C) {
    if (!box) return;
    var esc = C.esc, won = C.won, s = sun(C), list = weekOff(C, s), T = tally(list);
    function stat(o) { return o.n ? '<b>' + o.n + '</b>건 · ' + won(o.a) + '원' : '<span style="color:#A7A6A3">아직 없음</span>'; }
    function row(i, done, status, btns) {
      var S = STEPS[i];
      return '<tr><td style="width:34px;text-align:center"><span style="display:inline-block;width:24px;height:24px;line-height:24px;border-radius:50%;font-weight:700;font-size:.82rem;' +
        (done ? 'background:#111;color:#fff">✓' : 'border:1px solid #C5C4C1;color:#565552">' + (i + 1)) + '</span></td>' +
        '<td><b>' + S.t + '</b>' + (S.d ? '<br><small style="color:#898885">' + S.d + '</small>' : '') + '</td>' +
        '<td style="white-space:nowrap" data-stat="' + S.k + '">' + status + '</td><td style="text-align:right;white-space:nowrap">' + btns + '</td></tr>';
    }
    function btn(label, act, solid) { return '<button type="button" class="btn ' + (solid ? 'btn-solid' : 'btn-line') + '" data-fl="' + act + '" style="padding:5px 12px;font-size:.86rem;margin-left:4px">' + label + '</button>'; }
    var isThis = s === sundayOf(C.today());
    box.innerHTML = '<div class="fin-card" style="border-left:4px solid #111">' +
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">' +
      '<b style="font-size:1.05rem">📋 ' + (isThis ? '이번 주' : weekName(s)) + ' 헌금 정리</b>' +
      '<button type="button" class="btn btn-line" data-fl="prev" style="padding:2px 9px" title="앞 주">◀</button>' +
      '<span>' + dt(s).getFullYear() + '년 ' + weekName(s) + ' <small style="color:#898885">(' + md(s) + ' 주일 ~ ' + md(addDays(s, 6)) + ')</small></span>' +
      '<button type="button" class="btn btn-line" data-fl="next" style="padding:2px 9px" title="다음 주">▶</button>' +
      (isThis ? '' : '<button type="button" class="btn btn-line" data-fl="this" style="padding:2px 9px">이번 주</button>') +
      '<button type="button" class="btn btn-solid" data-fl="run" style="margin-left:auto;padding:7px 16px">▶ 차례로 진행</button></div>' +
      '<div style="overflow:auto"><table class="fin-table" style="font-size:.9rem"><tbody>' +
      row(0, T.bank.n > 0, stat(T.bank), btn('파일 올리기', 'go:0')) +
      row(1, T.scan.n > 0, stat(T.scan), btn('봉투 스캔', 'go:1')) +
      row(2, T.hand.n > 0, stat(T.hand), btn('직접 입력', 'go:2')) +
      row(3, false, '<span style="color:#A7A6A3">확인 중…</span>', btn('지출 자동 입력', 'auto') + btn('지출결의서', 'go:3')) +
      row(4, false, list.length ? '헌금 <b>' + list.length + '</b>건' : '<span style="color:#A7A6A3">헌금 없음</span>', btn('헌금 내역서', 'go:4') + btn('지출결의서 인쇄', 'go:3')) +
      '</tbody></table></div>' +
      '<p style="margin:8px 0 0;font-size:.82rem;color:#898885">「차례로 진행」을 누르면 덜 된 단계부터 화면이 열리고, 화면 위의 「다음 단계」로 넘어갑니다. 은행 파일 · 봉투 스캔은 이미 넣은 것을 다시 올려도 두 번 들어가지 않습니다.</p></div>';
    function redraw() { homeBox(box, C); }
    box.onclick = function (e) {
      var b = e.target.closest && e.target.closest('[data-fl]'); if (!b) return;
      var a = b.getAttribute('data-fl');
      if (a === 'prev') { st.sun = addDays(s, -7); redraw(); }
      else if (a === 'next') { st.sun = addDays(s, 7); redraw(); }
      else if (a === 'this') { st.sun = sundayOf(C.today()); redraw(); }
      else if (a === 'run') {
        st.on = true;
        var first = T.bank.n ? (T.scan.n ? (T.hand.n ? 3 : 2) : 1) : 0;
        C.openTab(STEPS[first].tab);
      }
      else if (a === 'auto') C.autoExpense(s, function () { C.rerender(); });
      else if (/^go:/.test(a)) { st.on = true; C.openTab(STEPS[Number(a.slice(3))].tab); }
    };
    // 지출: 넣을 것이 남았는지(지출결의서의 정기 지출 · 할부 · 청원)
    if (C.planWeek) C.planWeek(s).then(function (P) {
      var cell = box.querySelector('[data-stat="exp"]'); if (!cell || sun(C) !== s) return;
      var todo = P.add.length + P.adopt.length + P.upd.length + P.del.length, have = P.same.length + P.other.length;
      cell.innerHTML = todo ? '넣을 지출 <b style="color:#C62828">' + todo + '</b>건' : (have ? '모두 들어감 (' + have + '건)' : '<span style="color:#A7A6A3">지출 없음</span>');
      if (!todo && have) { var dot = cell.parentNode.querySelector('span'); if (dot) { dot.style.cssText += ';background:#111;color:#fff;border:0'; dot.textContent = '✓'; } }
    }).catch(function () { var cell = box.querySelector('[data-stat="exp"]'); if (cell) cell.innerHTML = '<span style="color:#A7A6A3">확인하지 못함</span>'; });
  }

  // ───────── 진행 줄(각 화면 위) ─────────
  function bar(el, C, tab) {
    if (!el) return;
    var i = -1; STEPS.forEach(function (S, n) { if (S.tab === tab) i = n; });
    if (!st.on || i < 0) { el.innerHTML = ''; return; }
    var s = sun(C);
    if (tab === 'wk_pet' && C.setWeek && st.weekSet !== s) { st.weekSet = s; C.setWeek(s); }   // 지출결의서 · 일괄 출력도 정리하는 그 주로(한 번만 — 그 뒤에 주를 바꾸면 그대로 둔다)
    el.innerHTML = '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:#111;color:#fff;padding:8px 12px;margin-bottom:12px;font-size:.88rem">' +
      '<b style="margin-right:6px">📋 ' + weekName(s) + ' 헌금 정리 <small style="font-weight:400;opacity:.7">' + md(s) + ' 주일</small></b>' +
      STEPS.map(function (S, n) {
        return '<button type="button" data-fs="' + n + '" style="font:inherit;font-size:.82rem;cursor:pointer;padding:3px 10px;border:1px solid ' + (n === i ? '#fff' : '#666') + ';background:' + (n === i ? '#fff' : 'transparent') + ';color:' + (n === i ? '#111' : '#ccc') + '">' +
          (n + 1) + ' ' + S.t.split(' — ')[0].split(' · ')[0] + '</button>';
      }).join('') +
      '<span style="margin-left:auto;display:flex;gap:6px">' +
      (i === 3 ? '<button type="button" data-fs="auto" style="font:inherit;cursor:pointer;padding:4px 12px;border:0;background:#C62828;color:#fff;font-weight:700">지출 자동 입력</button>' : '') +
      (i < STEPS.length - 1 ? '<button type="button" data-fs="' + (i + 1) + '" style="font:inherit;cursor:pointer;padding:4px 14px;border:0;background:#fff;color:#111;font-weight:700">다음 단계 →</button>' : '') +
      '<button type="button" data-fs="end" style="font:inherit;cursor:pointer;padding:4px 12px;border:1px solid #888;background:transparent;color:#fff">' + (i === STEPS.length - 1 ? '정리 마침' : '그만') + '</button></span></div>';
    el.onclick = function (e) {
      var b = e.target.closest && e.target.closest('[data-fs]'); if (!b) return;
      var a = b.getAttribute('data-fs');
      if (a === 'end') { st.on = false; C.openTab('home'); }
      else if (a === 'auto') C.autoExpense(s, function () { C.rerender(); });
      else C.openTab(STEPS[Number(a)].tab);
    };
    // 직접 입력 화면의 일자를 그 주일로 맞춘다(주중에 정리해도 그 주 헌금으로 들어가게)
    //   봉투 스캔의 헌금 일자도 같다(그 주 밖의 날짜면 그 주일로).
    var did = { offering: 'o_date', envscan: 'ev_date' }[tab];
    if (did) {
      var tries = 0;
      (function fix() {
        var d = document.getElementById(did);
        if (d) { if (!(d.value >= s && d.value <= addDays(s, 6))) { d.value = s; try { d.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { } } return; }
        if (++tries < 30) setTimeout(fix, 100);
      })();
    }
  }

  // ───────── 헌금 내역서 ─────────
  function loadOpt() {
    if (st.opt) return st.opt;
    var o = {}; try { o = JSON.parse(localStorage.getItem('fin_offsheet_opt') || '{}') || {}; } catch (e) { o = {}; }
    st.opt = { amt: o.amt !== false, phrase: o.phrase !== false, method: o.method !== false, sum: !!o.sum };
    return st.opt;
  }
  function saveOpt() { try { localStorage.setItem('fin_offsheet_opt', JSON.stringify(st.opt)); } catch (e) { } }
  function typed(s) { try { return JSON.parse(localStorage.getItem('fin_offsheet_sum_' + s) || '{}') || {}; } catch (e) { return {}; } }
  function saveTyped(s, o) { try { localStorage.setItem('fin_offsheet_sum_' + s, JSON.stringify(o)); } catch (e) { } }
  function num(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }

  function groups(C, list) {
    var ord = {}; (C.M.accounts || []).forEach(function (a, i) { if (String(a['구분']) === '수입') ord[a['계정명']] = i; });
    var by = {}, keys = [];
    list.forEach(function (v) { var a = v['계정'] || '기타'; if (!by[a]) { by[a] = []; keys.push(a); } by[a].push(v); });
    keys.sort(function (a, b) { return (ord[a] == null ? 9999 : ord[a]) - (ord[b] == null ? 9999 : ord[b]) || a.localeCompare(b, 'ko'); });
    return keys.map(function (a) {
      var rows = by[a].slice().sort(function (x, y) { return String(x['헌금자'] || '').localeCompare(String(y['헌금자'] || ''), 'ko') || (Number(y['금액']) || 0) - (Number(x['금액']) || 0); });
      return { acc: a, rows: rows, sum: rows.reduce(function (t, v) { return t + (Number(v['금액']) || 0); }, 0) };
    });
  }
  // 화면 · 인쇄가 같은 표를 쓴다(print=true 면 입력 칸 대신 적은 숫자)
  function sheetHTML(C, G, o, ty, print) {
    var esc = C.esc, won = C.won, cols = 2 + (o.amt ? 1 : 0) + (o.method ? 1 : 0) + (o.phrase ? 1 : 0);
    function sumCell(key, real) {
      var v = ty[key] ? num(ty[key]) : 0;
      if (print) return '<b>' + (o.sum ? won(real) : (v ? won(v) : '')) + '</b>';
      if (o.sum) return '<b>' + won(real) + '</b>';
      return '<input type="text" inputmode="numeric" data-sum="' + esc(key) + '" value="' + (v ? won(v) : '') + '" placeholder="센 금액" style="width:120px;text-align:right;padding:3px 6px;font:inherit">' +
        '<small data-chk="' + esc(key) + '" style="margin-left:6px"></small>';
    }
    var html = G.map(function (g) {
      return '<div class="fin-card"><b>' + esc(g.acc) + ' <span style="font-weight:400;color:#898885">' + g.rows.length + '건</span></b>' +
        '<table class="fin-table"><thead><tr><th style="width:36px">번호</th><th>이름</th>' + (o.amt ? '<th class="num" style="width:110px">금액</th>' : '') + (o.method ? '<th style="width:56px">구분</th>' : '') + (o.phrase ? '<th>감사 문구</th>' : '') + '</tr></thead><tbody>' +
        g.rows.map(function (v, i) {
          return '<tr><td style="text-align:center">' + (i + 1) + '</td><td>' + esc(v['헌금자'] || '무명') + '</td>' + (o.amt ? '<td class="num">' + won(v['금액']) + '</td>' : '') +
            (o.method ? '<td>' + (/통장|온라인|계좌|이체/.test(String(v['수단'] || '')) ? '<b>온라인</b>' : '현금') + '</td>' : '') + (o.phrase ? '<td>' + esc(phrase(v)) + '</td>' : '') + '</tr>';
        }).join('') +
        '</tbody><tfoot><tr><td colspan="' + (cols - 1) + '" style="text-align:right">' + esc(g.acc) + ' 합계</td><td class="num" style="min-width:130px">' + sumCell(g.acc, g.sum) + '</td></tr></tfoot></table></div>';
    }).join('');
    var total = G.reduce(function (t, g) { return t + g.sum; }, 0);
    html += '<div class="fin-card"><table class="fin-table"><tfoot><tr><td style="text-align:right">헌금 총합계</td><td class="num" style="width:260px">' + sumCell('__total', total) + '</td></tr></tfoot></table></div>';
    return html;
  }
  function renderSheet(panel, C) {
    var esc = C.esc, won = C.won, o = loadOpt(), s = sun(C);
    function ck(k, label) { return '<label style="display:inline-flex;gap:5px;align-items:center;margin-right:14px;font-size:.88rem"><input type="checkbox" data-o="' + k + '"' + (o[k] ? ' checked' : '') + '> ' + label + '</label>'; }
    panel.innerHTML = '<div class="fin-card"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
      '<b style="font-size:1.05rem">헌금 내역서</b>' +
      '<button class="btn btn-line" data-w="-7" style="padding:2px 9px">◀</button>' +
      '<label>주일 <input type="date" id="os_date" value="' + esc(s) + '" style="padding:4px 6px"></label>' +
      '<button class="btn btn-line" data-w="7" style="padding:2px 9px">▶</button>' +
      '<span style="color:#898885;font-size:.86rem">' + weekName(s) + ' (' + md(s) + ' ~ ' + md(addDays(s, 6)) + ')</span>' +
      '<button class="btn btn-solid" id="os_print" style="margin-left:auto">🖨 헌금 내역서 인쇄</button>' +
      '<button class="btn btn-line" id="os_pet">지출결의서 인쇄로 →</button></div>' +
      '<div style="margin-top:10px;padding-top:10px;border-top:1px solid #F1F0ED"><b style="font-size:.85rem;color:#898885;margin-right:10px">찍을 것</b>' +
      ck('amt', '금액') + ck('phrase', '감사 문구') + ck('method', '현금 · 온라인 구분') + ck('sum', '합계를 장부 숫자로 찍기') + '</div>' +
      '<p class="help" style="margin:8px 0 0;line-height:1.7">그 주 헌금을 항목별로 저절로 나누고 이름 순으로 적습니다. <b>합계는 찍지 않습니다</b> — 돈을 센 뒤 합계 칸에 자판으로 적으면 그 숫자가 인쇄됩니다. 적은 금액이 장부와 맞는지는 이 화면에서만 알려 줍니다(인쇄에는 안 나옴).</p></div>' +
      '<div id="os_out"></div>';
    var out = panel.querySelector('#os_out');
    function pick(d) { st.sun = sundayOf(d); renderSheet(panel, C); }
    panel.querySelector('#os_date').onchange = function (e) { if (e.target.value) pick(e.target.value); };
    Array.prototype.forEach.call(panel.querySelectorAll('[data-w]'), function (b) { b.onclick = function () { pick(addDays(s, Number(b.getAttribute('data-w')))); }; });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-o]'), function (c) { c.onchange = function () { o[c.getAttribute('data-o')] = c.checked; saveOpt(); draw(); }; });
    panel.querySelector('#os_pet').onclick = function () { C.openTab('wk_pet'); };
    var G = [], ty = typed(s);
    function check(key) {
      var el = out.querySelector('[data-chk="' + key.replace(/"/g, '\\"') + '"]'); if (!el) return;
      var real = key === '__total' ? G.reduce(function (t, g) { return t + g.sum; }, 0) : (G.filter(function (g) { return g.acc === key; })[0] || { sum: 0 }).sum;
      var v = num(ty[key]);
      if (!v) { el.textContent = ''; return; }
      if (v === real) { el.textContent = '✓ 장부와 같음'; el.style.color = '#1B7F3B'; }
      else { el.textContent = (v > real ? '장부보다 ' + won(v - real) + '원 많음' : '장부보다 ' + won(real - v) + '원 적음'); el.style.color = '#C62828'; }
    }
    function draw() {
      var list = weekOff(C, s);
      if (!list.length) { out.innerHTML = '<div class="fin-card">' + esc(s) + ' 주일 ~ ' + esc(addDays(s, 6)) + ' 에 들어간 헌금이 없습니다.</div>'; G = []; return; }
      G = groups(C, list);
      out.innerHTML = sheetHTML(C, G, o, ty, false);
      Array.prototype.forEach.call(out.querySelectorAll('[data-sum]'), function (inp) {
        var key = inp.getAttribute('data-sum'); check(key);
        inp.oninput = function () { var v = num(inp.value); inp.value = v ? won(v) : ''; if (v) ty[key] = v; else delete ty[key]; saveTyped(s, ty); check(key); };
        // Enter 로 다음 합계 칸으로
        inp.onkeydown = function (e) { if (e.key !== 'Enter') return; e.preventDefault(); var all = out.querySelectorAll('[data-sum]'), i = Array.prototype.indexOf.call(all, inp); if (all[i + 1]) all[i + 1].focus(); };
      });
    }
    panel.querySelector('#os_print').onclick = function () {
      if (!G.length) { alert('이 주에 들어간 헌금이 없습니다.'); return; }
      C.printDoc('헌금 내역서', sheetHTML(C, G, o, ty, true), dt(s).getFullYear() + '년 ' + weekName(s) + ' (' + s + ' 주일 ~ ' + addDays(s, 6) + ')');
    };
    C.loading(out);
    C.ensureVouchers().then(draw).catch(function (e) { out.innerHTML = C.msgCard('불러오지 못했습니다', e.message); });
  }

  return { homeBox: homeBox, bar: bar, renderSheet: renderSheet, state: st, _phrase: phrase, _src: srcOf };
})();
