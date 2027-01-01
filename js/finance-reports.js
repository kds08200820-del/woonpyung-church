/* finance-reports.js — 재정관리 「준비 중」 화면 14개 (2026-12-07)
 *  2026-12-07 담임목사: "준비 중인 것들을 다 활성화 하세요"
 *  오직 재정 메뉴의 빈 자리를 채운다. 모두 이미 있는 전표 · 예산 · 설정만 읽어서 만든다(새 표 없음).
 *   기초코드등록 ▸ 계좌/외화 코드등록(bank)  · 예배코드관리(services)
 *   장부관리     ▸ 자금명세서(fund)          · 헌금자순위(rank)
 *   결산/보고서  ▸ 항목별명세서(items) · 본회계결산서 요약(summary) · 합계잔액시산표(trial) · 재무상태표(balance)
 *                  손익계산서(income) · 헌금수입주계표(weekly) · 회계연도별 헌금/성도 현황(years) · 월별 헌금 현황(monthly)
 *   설정         ▸ 결재선관리(approval) · 재정장부 브라우저인증관리(browser)
 *  저장이 필요한 것(계좌 · 외화 · 결재선 · 브라우저)은 app_settings 의 한 칸(JSON)에 둔다.
 *  예배코드는 services 표(재정 권한자만 고칠 수 있음). 지우지 않고 「숨기기」만 한다.
 */
(function () {
  var C;   // finance.js 가 넘겨 주는 도구(repCtx)

  // ── 공통 ──
  function N(v) { return Number(v) || 0; }
  function isIn(v) { return String(v['구분']) === '수입'; }
  function d10(v) { return C.fmtD(v['일자']); }
  function between(list, from, to) { return list.filter(function (v) { var d = d10(v); return d >= from && d <= to; }); }
  function addDays(ds, n) { var d = new Date(ds + 'T00:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + C.pad2(d.getMonth() + 1) + '-' + C.pad2(d.getDate()); }
  function pct(a, b) { return b ? (a / b * 100).toFixed(1) + '%' : '-'; }
  function json(k, def) { try { var v = JSON.parse((C.M.settings || {})[k] || ''); return v == null ? def : v; } catch (e) { return def; } }
  function $(p, s) { return p.querySelector(s); }
  function $$(p, s) { return Array.prototype.slice.call(p.querySelectorAll(s)); }
  function card(inner, style) { return '<div class="fin-card"' + (style ? ' style="' + style + '"' : '') + '>' + inner + '</div>'; }
  function help(t) { return '<p class="help" style="margin:6px 0 0">' + t + '</p>'; }
  function th(cols) { return '<thead><tr>' + cols.map(function (c) { return '<th' + (c.n ? ' class="num"' : '') + '>' + C.esc(c.t || c) + '</th>'; }).join('') + '</tr></thead>'; }
  var TOT = ' style="font-weight:700;background:#FDFCF9"';
  var SUB = ' style="font-weight:700;background:#F7F6F3"';

  // 계정 → { code, hang(항 이름), name }. 계정과목에 없는 이름은 (미분류)
  function accOf(type, name) {
    var a = C.M.accounts || [];
    for (var i = 0; i < a.length; i++) if (String(a[i]['구분']) === type && a[i]['계정명'] === name) return { code: String(a[i]['계정코드'] || ''), hang: a[i]['상위'] || '(미분류)', name: name };
    return { code: 'zzz', hang: '(미분류)', name: name || '(계정 없음)' };
  }
  // 전표들을 항 → 목으로 묶는다(계정코드 차례). [{hang, code, sum, count, items:[{name, code, sum, count, list}]}]
  function byHang(list, type) {
    var H = {}, out = [];
    list.forEach(function (v) {
      var a = accOf(type, v['계정']), h = H[a.hang];
      if (!h) { h = H[a.hang] = { hang: a.hang, code: a.code, sum: 0, count: 0, M: {} }; out.push(h); }
      if (a.code < h.code) h.code = a.code;
      var m = h.M[a.name]; if (!m) { m = h.M[a.name] = { name: a.name, code: a.code, sum: 0, count: 0, list: [] }; }
      m.sum += N(v['금액']); m.count++; m.list.push(v); h.sum += N(v['금액']); h.count++;
    });
    out.forEach(function (h) { h.items = Object.keys(h.M).map(function (k) { return h.M[k]; }).sort(function (a, b) { return a.code.localeCompare(b.code); }); });
    return out.sort(function (a, b) { return a.code.localeCompare(b.code); });
  }
  // 예산(그 회기): 목 코드 → 금액, 항(앞 3자리) → 합계
  function budgetOf(type) {
    var mok = {}, hang = {}, pre = type === '수입' ? '1' : '2';
    (C.M.budget || []).forEach(function (b) {
      var code = String(b['계정코드'] || ''); if (code.charAt(0) !== pre || code.slice(-4) === '0000') return;
      var amt = N(b['예산']); mok[b['계정이름']] = (mok[b['계정이름']] || 0) + amt;
      var p = code.slice(0, 3) + '0000', nm = '';
      (C.M.budget || []).forEach(function (x) { if (String(x['계정코드']) === p) nm = x['계정이름']; });
      if (nm) hang[nm] = (hang[nm] || 0) + amt;
    });
    return { mok: mok, hang: hang, has: Object.keys(mok).length > 0 };
  }
  // 기간 고르기(기본: 고른 회계 기수)
  function periodBar(id, extra) {
    var r = C.fyRange(C.M.fy);
    return '<div class="fin-card"><div class="fin-grid" style="align-items:end">' +
      '<div class="form-field"><label>시작일</label><input type="date" id="' + id + '_from" value="' + r.from + '"></div>' +
      '<div class="form-field"><label>종료일</label><input type="date" id="' + id + '_to" value="' + r.to + '"></div>' + (extra || '') +
      '<div class="form-field"><button class="btn btn-solid" id="' + id + '_go">조회</button></div></div></div><div id="' + id + '_out"></div>';
  }
  function dateBar(id, label) {
    var r = C.fyRange(C.M.fy), t = C.today(), d = t < r.to && t >= r.from ? t : r.to;
    return '<div class="fin-card"><div class="fin-grid" style="align-items:end">' +
      '<div class="form-field"><label>' + (label || '기준일') + '</label><input type="date" id="' + id + '_at" value="' + d + '"></div>' +
      '<div class="form-field"><button class="btn btn-solid" id="' + id + '_go">조회</button></div></div></div><div id="' + id + '_out"></div>';
  }
  function wire(panel, id, fn) { $(panel, '#' + id + '_go').onclick = fn; fn(); }
  function offerings(list) { return list.filter(function (v) { return isIn(v) && String(v['종류'] || '헌금') === '헌금'; }); }
  function fail(el) { return function (e) { el.innerHTML = C.msgCard('조회 실패', e && e.message || String(e)); }; }
  function ready(el, need) {
    C.loading(el);
    var p = [C.ensureVouchers(), C.ensureSettings()]; if (need === 'budget') p.push(C.ensureBudget());
    return Promise.all(p);
  }

  // ====================================================================
  //  결산/보고서
  // ====================================================================

  // 항목별명세서 — 계정(목)마다 전표를 날짜 차례로, 소계 · 항 합계 · 총계
  function items(panel) {
    var accOpts = '<option value="">전체 계정</option>' + (C.M.accounts || []).slice().sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); })
      .map(function (a) { return '<option value="' + C.esc(a['구분'] + '|' + a['계정명']) + '">' + C.esc(a['구분'] + ' · ' + (a['상위'] ? a['상위'] + '-' : '') + a['계정명']) + '</option>'; }).join('');
    panel.innerHTML = periodBar('it',
      '<div class="form-field"><label>구분</label><select id="it_type"><option value="">수입 · 지출</option><option>수입</option><option>지출</option></select></div>' +
      '<div class="form-field"><label>계정</label><select id="it_acc">' + accOpts + '</select></div>' +
      '<div class="form-field" style="align-self:end"><label style="display:flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" id="it_day" checked> 헌금은 날짜별 합계로</label></div>');
    var out = $(panel, '#it_out');
    wire(panel, 'it', function () {
      ready(out).then(function () {
        var f = $(panel, '#it_from').value, t = $(panel, '#it_to').value, ty = $(panel, '#it_type').value, acc = $(panel, '#it_acc').value, byDay = $(panel, '#it_day').checked;
        var list = between(C.M.vouchers, f, t);
        if (acc) { var a = acc.split('|'); list = list.filter(function (v) { return v['구분'] === a[0] && v['계정'] === a[1]; }); }
        else if (ty) list = list.filter(function (v) { return v['구분'] === ty; });
        var html = '', grand = {};
        ['수입', '지출'].forEach(function (type) {
          var L = list.filter(function (v) { return v['구분'] === type; }); if (!L.length) return;
          var tot = 0, rows = '';
          byHang(L, type).forEach(function (h) {
            rows += '<tr' + SUB + '><td colspan="4">■ ' + C.esc(h.hang) + '</td><td class="num">' + C.won(h.sum) + '</td></tr>';
            h.items.forEach(function (m) {
              rows += '<tr><td colspan="5" style="padding-top:10px"><b>' + C.esc(m.name) + '</b> <span style="color:#898885">(' + m.count + '건)</span></td></tr>';
              var L2 = m.list.slice().sort(function (a, b) { return d10(a).localeCompare(d10(b)); });
              if (byDay && type === '수입') {
                var D = {}, ord = []; L2.forEach(function (v) { var d = d10(v); if (!D[d]) { D[d] = { c: 0, s: 0 }; ord.push(d); } D[d].c++; D[d].s += N(v['금액']); });
                ord.forEach(function (d) { rows += '<tr><td>' + d + '</td><td>' + D[d].c + '명/건 합계</td><td></td><td></td><td class="num">' + C.won(D[d].s) + '</td></tr>'; });
              } else L2.forEach(function (v) { rows += '<tr><td>' + C.esc(d10(v)) + '</td><td>' + C.esc(v['헌금자'] || '') + '</td><td>' + C.esc(v['적요'] || '') + '</td><td>' + C.esc(v['수단'] || '') + '</td><td class="num">' + C.won(v['금액']) + '</td></tr>'; });
              rows += '<tr><td colspan="4" style="text-align:right;color:#565552">소계</td><td class="num"><b>' + C.won(m.sum) + '</b></td></tr>';
            });
            tot += h.sum;
          });
          grand[type] = tot;
          html += card('<div style="display:flex;justify-content:space-between"><b>' + type + ' 항목별 명세</b><b>' + C.won(tot) + '원</b></div><div style="overflow:auto;margin-top:8px"><table class="fin-table">' +
            th(['일자', type === '수입' ? '헌금자' : '지급처', '적요', '수단', { t: '금액', n: 1 }]) + '<tbody>' + rows + '</tbody><tfoot><tr' + TOT + '><td colspan="4">' + type + ' 합계</td><td class="num">' + C.won(tot) + '</td></tr></tfoot></table></div>');
        });
        if (!html) html = C.msgCard('내역 없음', '고른 기간 · 계정에 전표가 없습니다.');
        C.withPrint(out, '항목별명세서', html, f + ' ~ ' + t);
      }).catch(fail(out));
    });
  }

  // 수입 · 지출 항별 예산 대비 결산 표
  function hangTable(type, list, bud, opt) {
    var H = byHang(list, type), seen = {}, rows = '', tb = 0, ta = 0;
    H.forEach(function (h) { seen[h.hang] = 1; });
    Object.keys(bud.hang).forEach(function (k) { if (!seen[k]) H.push({ hang: k, sum: 0, count: 0, items: [], code: 'zz' }); });
    H.forEach(function (h) {
      var b = bud.hang[h.hang] || 0; tb += b; ta += h.sum;
      rows += '<tr' + (opt && opt.detail ? SUB : '') + '><td>' + C.esc(h.hang) + '</td><td class="num">' + (bud.has ? C.won(b) : '') + '</td><td class="num"><b>' + C.won(h.sum) + '</b></td><td class="num">' + (bud.has ? C.won(h.sum - b) : '') + '</td><td class="num">' + (bud.has ? pct(h.sum, b) : '') + '</td></tr>';
      if (opt && opt.detail) h.items.forEach(function (m) { var mb = bud.mok[m.name] || 0; rows += '<tr><td style="padding-left:22px">' + C.esc(m.name) + '</td><td class="num">' + (bud.has ? C.won(mb) : '') + '</td><td class="num">' + C.won(m.sum) + '</td><td class="num">' + (bud.has ? C.won(m.sum - mb) : '') + '</td><td class="num">' + (bud.has ? pct(m.sum, mb) : '') + '</td></tr>'; });
    });
    return { sum: ta, html: '<table class="fin-table">' + th(['항', { t: '예산', n: 1 }, { t: '결산', n: 1 }, { t: '증감', n: 1 }, { t: type === '수입' ? '달성률' : '집행률', n: 1 }]) + '<tbody>' + (rows || '<tr><td colspan="5" class="help">내역 없음</td></tr>') +
      '</tbody><tfoot><tr' + TOT + '><td>' + type + ' 합계</td><td class="num">' + (bud.has ? C.won(tb) : '') + '</td><td class="num">' + C.won(ta) + '</td><td class="num">' + (bud.has ? C.won(ta - tb) : '') + '</td><td class="num">' + (bud.has ? pct(ta, tb) : '') + '</td></tr></tfoot></table>' };
  }

  // 본회계결산서 요약 — 한 장: 이월 · 수입 · 지출 · 차기이월 + 항별 예산 대비
  function summary(panel) {
    ready(panel, 'budget').then(function () {
      var r = C.fyRange(C.M.fy), L = between(C.M.vouchers, r.from, r.to), carry = C.carryover(C.M.fy);
      var I = hangTable('수입', L.filter(isIn), budgetOf('수입')), E = hangTable('지출', L.filter(function (v) { return !isIn(v); }), budgetOf('지출'));
      var html = C.carryNote() +
        card('<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;text-align:center">' +
          [['전기 이월금', carry], ['당기 수입', I.sum], ['당기 지출', E.sum], ['차기 이월금', carry + I.sum - E.sum]].map(function (x, i) {
            return '<div style="padding:10px;border:1px solid #EEEDEA"><div style="font-size:.8rem;color:#898885">' + x[0] + '</div><div style="font-size:1.15rem;font-weight:700;' + (i === 3 ? 'color:#C62828' : '') + '">' + C.won(x[1]) + '</div></div>';
          }).join('') + '</div>' + help('차기 이월금 = 전기 이월금 + 당기 수입 − 당기 지출'))+
        card('<b>수입 (항별)</b><div style="overflow:auto;margin-top:8px">' + I.html + '</div>') +
        card('<b>지출 (항별)</b><div style="overflow:auto;margin-top:8px">' + E.html + '</div>') +
        (C.M.budgetSnap ? '' : help('예산은 지금 예산작성 화면의 금액입니다(이 회기를 결산하면 그때 예산으로 고정됩니다).'));
      C.withPrint(panel, '본회계결산서 요약', html, C.kisuText(C.M.fy));
    }).catch(fail(panel));
  }

  // 합계잔액시산표 — 차변(현금 · 지출) / 대변(순자산 · 수입)
  function trial(panel) {
    panel.innerHTML = dateBar('tb', '기준일(이 날까지)');
    var out = $(panel, '#tb_out');
    wire(panel, 'tb', function () {
      ready(out).then(function () {
        var at = $(panel, '#tb_at').value, fy = C.fyOfDate(at), from = C.fyRange(fy).from;
        var L = between(C.M.vouchers, from, at), carry = C.carryover(fy);
        var inc = L.filter(isIn), exp = L.filter(function (v) { return !isIn(v); });
        var ti = inc.reduce(function (s, v) { return s + N(v['금액']); }, 0), te = exp.reduce(function (s, v) { return s + N(v['금액']); }, 0);
        var cash = carry + ti - te, rows = '', D = 0, Dt = 0, Cr = 0, Crt = 0;
        function row(drB, drT, name, crT, crB, st) {
          D += drB; Dt += drT; Cr += crT; Crt += crB;
          rows += '<tr' + (st || '') + '><td class="num">' + (drB ? C.won(drB) : '') + '</td><td class="num">' + (drT ? C.won(drT) : '') + '</td><td style="text-align:center">' + name + '</td><td class="num">' + (crT ? C.won(crT) : '') + '</td><td class="num">' + (crB ? C.won(crB) : '') + '</td></tr>';
        }
        function hdr(t) { rows += '<tr' + SUB + '><td></td><td></td><td style="text-align:center">〈 ' + t + ' 〉</td><td></td><td></td></tr>'; }
        hdr('자산'); row(Math.max(cash, 0), carry + ti, '현금및예금', te, Math.max(-cash, 0));
        hdr('순자산'); row(0, 0, '전기 이월(기본순자산)', carry, carry);
        hdr('수입');
        byHang(inc, '수입').forEach(function (h) { h.items.forEach(function (m) { row(0, 0, C.esc(h.hang + ' · ' + m.name), m.sum, m.sum); }); });
        hdr('지출');
        byHang(exp, '지출').forEach(function (h) { h.items.forEach(function (m) { row(m.sum, m.sum, C.esc(h.hang + ' · ' + m.name), 0, 0); }); });
        var ok = Dt === Cr && D === Crt;
        var html = card('<div style="overflow:auto"><table class="fin-table"><thead><tr><th class="num">차변 잔액</th><th class="num">차변 합계</th><th style="text-align:center">계정과목</th><th class="num">대변 합계</th><th class="num">대변 잔액</th></tr></thead><tbody>' + rows +
          '</tbody><tfoot><tr' + TOT + '><td class="num">' + C.won(D) + '</td><td class="num">' + C.won(Dt) + '</td><td style="text-align:center">합 계</td><td class="num">' + C.won(Cr) + '</td><td class="num">' + C.won(Crt) + '</td></tr></tfoot></table></div>' +
          help((ok ? '<span style="color:#2E7D32">차변과 대변이 맞습니다.</span> ' : '<span style="color:#C62828">차변과 대변이 맞지 않습니다 — 전표를 확인하십시오.</span> ') +
            '교회 장부는 한쪽 기입(수입 · 지출)이라, 수입은 대변 · 지출은 차변 · 그 차액은 현금및예금(차변)으로 놓아 맞춥니다. 기간: ' + from + ' ~ ' + at));
        C.withPrint(out, '합계잔액시산표', html, at + ' 현재');
      }).catch(fail(out));
    });
  }

  // 재무상태표 — 기준일 현재 · 전기말과 나란히
  function balance(panel) {
    panel.innerHTML = dateBar('bs', '기준일');
    var out = $(panel, '#bs_out');
    wire(panel, 'bs', function () {
      ready(out).then(function () {
        var at = $(panel, '#bs_at').value, fy = C.fyOfDate(at), carry = C.carryover(fy);
        var now = C.balanceBefore(addDays(at, 1)), net = now - carry;
        var prevEnd = C.fyRange(fy - 1).to;
        function line(name, a, b, st) { return '<tr' + (st || '') + '><td>' + name + '</td><td class="num">' + C.won(a) + '</td><td class="num">' + C.won(b) + '</td></tr>'; }
        var head = '<thead><tr><th>과목</th><th class="num">당기 (' + at + ')</th><th class="num">전기말 (' + prevEnd + ')</th></tr></thead>';
        var accs = json('fin_bank_codes', {}).banks || [];
        var html = card('<b>자산</b><div style="overflow:auto;margin-top:8px"><table class="fin-table">' + head + '<tbody>' +
            line('Ⅰ. 유동자산', now, carry, SUB) + line('&nbsp;&nbsp;현금및예금', now, carry) +
            '</tbody><tfoot>' + line('자산 총계', now, carry, TOT) + '</tfoot></table></div>' +
            (accs.length ? help('현금및예금 통장: ' + accs.map(function (a) { return C.esc((a.bank || '') + ' ' + (a.name || '')); }).join(' · ') + ' (통장별 잔액은 장부에 따로 적지 않아 합계로만 보입니다)') : '')) +
          card('<b>부채 및 순자산</b><div style="overflow:auto;margin-top:8px"><table class="fin-table">' + head + '<tbody>' +
            line('Ⅰ. 부채', 0, 0, SUB) + line('&nbsp;&nbsp;(장부에 적힌 부채 없음)', 0, 0) +
            line('Ⅱ. 순자산', now, carry, SUB) + line('&nbsp;&nbsp;기본순자산(전기 이월)', carry, C.carryover(fy - 1)) + line('&nbsp;&nbsp;당기 운영차액', net, carry - C.carryover(fy - 1)) +
            '</tbody><tfoot>' + line('부채 및 순자산 총계', now, carry, TOT) + '</tfoot></table></div>' +
            help('당기 운영차액 = 회계연도 시작부터 기준일까지 수입 − 지출. 차입금 · 건물 같은 고정자산은 이 장부에 적지 않습니다.'));
        C.withPrint(out, '재무상태표', html, at + ' 현재');
      }).catch(fail(out));
    });
  }

  // 손익계산서(운영계산서) — 항 · 목별, 전년 같은 기간과 나란히
  function income(panel) {
    panel.innerHTML = periodBar('is');
    var out = $(panel, '#is_out');
    wire(panel, 'is', function () {
      ready(out).then(function () {
        var f = $(panel, '#is_from').value, t = $(panel, '#is_to').value;
        function back(ds) { var y = Number(ds.slice(0, 4)) - 1, md = ds.slice(5); if (md === '02-29') md = '02-28'; return y + '-' + md; }
        var L = between(C.M.vouchers, f, t), P = between(C.M.vouchers, back(f), back(t));
        function block(type) {
          var cur = byHang(L.filter(function (v) { return v['구분'] === type; }), type), prev = {}, rows = '', s = 0, ps = 0;
          P.filter(function (v) { return v['구분'] === type; }).forEach(function (v) { var a = accOf(type, v['계정']); prev[a.name] = (prev[a.name] || 0) + N(v['금액']); prev['항:' + a.hang] = (prev['항:' + a.hang] || 0) + N(v['금액']); });
          cur.forEach(function (h) {
            rows += '<tr' + SUB + '><td>' + C.esc(h.hang) + '</td><td class="num">' + C.won(h.sum) + '</td><td class="num">' + C.won(prev['항:' + h.hang] || 0) + '</td><td class="num">' + C.won(h.sum - (prev['항:' + h.hang] || 0)) + '</td></tr>';
            h.items.forEach(function (m) { rows += '<tr><td style="padding-left:22px">' + C.esc(m.name) + '</td><td class="num">' + C.won(m.sum) + '</td><td class="num">' + C.won(prev[m.name] || 0) + '</td><td class="num">' + C.won(m.sum - (prev[m.name] || 0)) + '</td></tr>'; });
            s += h.sum;
          });
          P.forEach(function (v) { if (v['구분'] === type) ps += N(v['금액']); });
          return { s: s, ps: ps, html: '<table class="fin-table">' + th(['과목', { t: '당기', n: 1 }, { t: '전년 같은 기간', n: 1 }, { t: '증감', n: 1 }]) + '<tbody>' + (rows || '<tr><td colspan="4" class="help">내역 없음</td></tr>') +
            '</tbody><tfoot><tr' + TOT + '><td>' + type + ' 합계</td><td class="num">' + C.won(s) + '</td><td class="num">' + C.won(ps) + '</td><td class="num">' + C.won(s - ps) + '</td></tr></tfoot></table>' };
        }
        var I = block('수입'), E = block('지출');
        var html = card('<b>Ⅰ. 수입</b><div style="overflow:auto;margin-top:8px">' + I.html + '</div>') + card('<b>Ⅱ. 지출</b><div style="overflow:auto;margin-top:8px">' + E.html + '</div>') +
          card('<table class="fin-table"><tbody><tr' + TOT + '><td>Ⅲ. 당기 운영차액 (수입 − 지출)</td><td class="num">' + C.won(I.s - E.s) + '</td><td class="num">' + C.won(I.ps - E.ps) + '</td><td class="num">' + C.won(I.s - E.s - (I.ps - E.ps)) + '</td></tr></tbody></table>' +
            help('교회는 이익을 내는 곳이 아니라 이 표를 「운영계산서」라고도 부릅니다. 전년 같은 기간: ' + back(f) + ' ~ ' + back(t)));
        C.withPrint(out, '손익계산서', html, f + ' ~ ' + t);
      }).catch(fail(out));
    });
  }

  // 헌금 계정 열(쓰인 것만, 계정코드 차례)
  function offCols(L) {
    var seen = {}; L.forEach(function (v) { seen[v['계정'] || '(계정 없음)'] = 1; });
    return Object.keys(seen).sort(function (a, b) { return accOf('수입', a).code.localeCompare(accOf('수입', b).code); });
  }
  function matrix(rowsDef, L, cols, keyOf, extra) {
    var T = {}, colT = {}, all = 0;
    L.forEach(function (v) { var k = keyOf(v), c = v['계정'] || '(계정 없음)', a = N(v['금액']); if (!T[k]) T[k] = {}; T[k][c] = (T[k][c] || 0) + a; colT[c] = (colT[c] || 0) + a; all += a; });
    var body = rowsDef.map(function (r) {
      var o = T[r.k] || {}, s = 0; cols.forEach(function (c) { s += o[c] || 0; });
      return '<tr><td>' + r.label + '</td>' + cols.map(function (c) { return '<td class="num">' + (o[c] ? C.won(o[c]) : '') + '</td>'; }).join('') + '<td class="num"><b>' + (s ? C.won(s) : '') + '</b></td>' + (extra ? '<td class="num">' + extra(r.k) + '</td>' : '') + '</tr>';
    }).join('');
    return '<table class="fin-table"><thead><tr><th>' + (rowsDef.head || '') + '</th>' + cols.map(function (c) { return '<th class="num">' + C.esc(c) + '</th>'; }).join('') + '<th class="num">합계</th>' + (extra ? '<th class="num">' + extra.head + '</th>' : '') + '</tr></thead><tbody>' + body +
      '</tbody><tfoot><tr' + TOT + '><td>합계</td>' + cols.map(function (c) { return '<td class="num">' + C.won(colT[c] || 0) + '</td>'; }).join('') + '<td class="num">' + C.won(all) + '</td>' + (extra ? '<td class="num">' + (extra.total || '') + '</td>' : '') + '</tr></tfoot></table>';
  }
  function giverKey(v) { return v['매칭키'] || ('이름:' + (v['헌금자'] || '무명')); }

  // 헌금수입주계표 — 주(일 ~ 토)마다 헌금 계정별
  function weekly(panel) {
    ready(panel).then(function () {
      var r = C.fyRange(C.M.fy), L = offerings(between(C.M.vouchers, r.from, r.to));
      if (!L.length) { panel.innerHTML = C.msgCard('내역 없음', C.kisuText(C.M.fy) + '에 헌금 전표가 없습니다.'); return; }
      var w0 = C.weekRange(r.from).from, rows = [], k = 0;
      for (var s = w0; s <= r.to; s = addDays(s, 7)) { k++; rows.push({ k: s, label: k + '주 <span style="color:#898885;font-size:.8rem">' + s.slice(5) + '~' + addDays(s, 6).slice(5) + '</span>' }); }
      rows.head = '주';
      var cols = offCols(L), G = {};
      L.forEach(function (v) { var w = C.weekRange(d10(v)).from; (G[w] = G[w] || {})[giverKey(v)] = 1; });
      var ex = function (w) { var n = Object.keys(G[w] || {}).length; return n ? n : ''; }; ex.head = '헌금자 수';
      var html = card('<div style="overflow:auto">' + matrix(rows, L, cols, function (v) { return C.weekRange(d10(v)).from; }, ex) + '</div>' + help('주는 일요일 ~ 토요일. 헌금자 수 = 그 주에 헌금한 사람(교적 연결이 없으면 이름으로 셈).'));
      C.withPrint(panel, '헌금수입주계표', html, C.kisuText(C.M.fy));
    }).catch(fail(panel));
  }

  // 월별 헌금 현황 — 달마다 헌금 계정별 + 헌금자 수 + 막대
  function monthly(panel) {
    ready(panel).then(function () {
      var r = C.fyRange(C.M.fy), L = offerings(between(C.M.vouchers, r.from, r.to));
      if (!L.length) { panel.innerHTML = C.msgCard('내역 없음', C.kisuText(C.M.fy) + '에 헌금 전표가 없습니다.'); return; }
      var rows = [], y = Number(r.from.slice(0, 4)), m = Number(r.from.slice(5, 7));
      for (var i = 0; i < 12; i++) { var ym = y + '-' + C.pad2(m); rows.push({ k: ym, label: y + '년 ' + m + '월' }); m++; if (m > 12) { m = 1; y++; } }
      rows.head = '월';
      var cols = offCols(L), G = {}, S = {}, mx = 0, giversAll = {};
      L.forEach(function (v) { var ym = d10(v).slice(0, 7); (G[ym] = G[ym] || {})[giverKey(v)] = 1; giversAll[giverKey(v)] = 1; S[ym] = (S[ym] || 0) + N(v['금액']); });
      Object.keys(S).forEach(function (k) { if (S[k] > mx) mx = S[k]; });
      var ex = function (ym) { var n = Object.keys(G[ym] || {}).length; return n ? n : ''; }; ex.head = '헌금자 수'; ex.total = Object.keys(giversAll).length + '(연간)';
      var bars = rows.map(function (rw) { var v = S[rw.k] || 0; return '<div style="display:flex;align-items:center;gap:8px;font-size:.82rem;margin:3px 0"><span style="width:86px">' + rw.label + '</span><span style="flex:1;background:#F4F4F2;height:14px"><span style="display:block;height:14px;background:#C62828;width:' + (mx ? (v / mx * 100).toFixed(1) : 0) + '%"></span></span><span style="width:110px;text-align:right">' + C.won(v) + '</span></div>'; }).join('');
      var html = card('<div style="overflow:auto">' + matrix(rows, L, cols, function (v) { return d10(v).slice(0, 7); }, ex) + '</div>') + card('<b>달마다 헌금 합계</b><div style="margin-top:8px">' + bars + '</div>');
      C.withPrint(panel, '월별 헌금 현황', html, C.kisuText(C.M.fy));
    }).catch(fail(panel));
  }

  // 회계연도별 헌금/성도 현황 — 자료가 있는 모든 회기
  function years(panel) {
    ready(panel).then(function () {
      var L = offerings(C.M.vouchers), Y = {};
      L.forEach(function (v) { var d = d10(v); if (d.length !== 10) return; var f = C.fyOfDate(d), o = Y[f] = Y[f] || { sum: 0, g: {}, mem: {}, acc: {}, n: 0 }; var a = N(v['금액']); o.sum += a; o.n++; o.g[giverKey(v)] = 1; if (v['매칭키']) o.mem[v['매칭키']] = 1; o.acc[v['계정'] || '(계정 없음)'] = (o.acc[v['계정'] || '(계정 없음)'] || 0) + a; });
      var fys = Object.keys(Y).map(Number).sort();
      if (!fys.length) { panel.innerHTML = C.msgCard('내역 없음', '헌금 전표가 없습니다.'); return; }
      var accT = {}; fys.forEach(function (f) { Object.keys(Y[f].acc).forEach(function (a) { accT[a] = (accT[a] || 0) + Y[f].acc[a]; }); });
      var top = Object.keys(accT).sort(function (a, b) { return accT[b] - accT[a]; }).slice(0, 6);
      var rows = '', prev = null;
      fys.forEach(function (f) {
        var o = Y[f], g = Object.keys(o.g).length, etc = o.sum; top.forEach(function (a) { etc -= o.acc[a] || 0; });
        rows += '<tr><td><b>' + f + '년도</b> <span style="color:#898885;font-size:.78rem">' + (f - C.KISU0) + '기</span></td><td class="num"><b>' + C.won(o.sum) + '</b></td><td class="num">' + (f >= C.fyOfDate(C.today()) ? '<span style="color:#898885">진행 중</span>' : prev ? pct(o.sum - prev.sum, prev.sum).replace(/^(?!-)/, '+') : '') + '</td><td class="num">' + g + '</td><td class="num">' + Object.keys(o.mem).length + '</td><td class="num">' + C.won(g ? Math.round(o.sum / g) : 0) + '</td>' +
          top.map(function (a) { return '<td class="num">' + C.won(o.acc[a] || 0) + '</td>'; }).join('') + '<td class="num">' + C.won(etc) + '</td></tr>';
        prev = o;
      });
      var mem = C.M.members || [], cur = Y[C.M.fy], gave = cur ? Object.keys(cur.mem).length : 0;
      var html = card('<div style="overflow:auto"><table class="fin-table"><thead><tr><th>회계연도</th><th class="num">헌금 합계</th><th class="num">전년 대비</th><th class="num">헌금자</th><th class="num">교적 연결</th><th class="num">1인 평균</th>' +
          top.map(function (a) { return '<th class="num">' + C.esc(a) + '</th>'; }).join('') + '<th class="num">기타</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          help('헌금자 = 그 해 헌금한 사람(교적 연결이 없으면 이름으로 셈). 교적 연결 = 그 가운데 교적과 이어진 사람.')) +
        card('<b>성도 현황 (지금 교적)</b><div style="display:flex;gap:26px;flex-wrap:wrap;margin-top:10px"><div>교적 등록 <b>' + mem.length + '</b>명</div><div>' + C.M.fy + '년도 헌금 참여(교적 연결) <b>' + gave + '</b>명</div><div>참여율 <b>' + pct(gave, mem.length) + '</b></div></div>' +
          help('교적은 지난 해 모습을 따로 보관하지 않아 지금 인원으로만 보입니다.'));
      C.withPrint(panel, '회계연도별 헌금 성도 현황', html);
    }).catch(fail(panel));
  }

  // ====================================================================
  //  장부관리
  // ====================================================================

  // 수단(현금 · 온라인 …) → 계좌 이름(계좌/외화 코드등록에서 이은 것)
  function methodLabel(m) {
    m = m || '(수단 없음)';
    var b = (json('fin_bank_codes', {}).banks || []).filter(function (x) { return (x.methods || '').split(/[,\s]+/).indexOf(m) >= 0; })[0];
    return b ? ((b.bank || '') + ' ' + (b.name || '') + ' (' + b.methods + ')').trim() : m;
  }
  // 자금명세서 — 기초 잔액 · 수입 · 지출 · 기말 잔액, 달마다 · 수단마다
  function fund(panel) {
    panel.innerHTML = periodBar('fd');
    var out = $(panel, '#fd_out');
    wire(panel, 'fd', function () {
      ready(out).then(function () {
        var f = $(panel, '#fd_from').value, t = $(panel, '#fd_to').value, open = C.balanceBefore(f), L = between(C.M.vouchers, f, t);
        var Mo = {}, ord = [], Me = {};
        L.forEach(function (v) {
          var ym = d10(v).slice(0, 7), a = N(v['금액']), k = methodLabel(v['수단']);
          if (!Mo[ym]) { Mo[ym] = { i: 0, e: 0 }; ord.push(ym); } if (isIn(v)) Mo[ym].i += a; else Mo[ym].e += a;
          if (!Me[k]) Me[k] = { i: 0, e: 0 }; if (isIn(v)) Me[k].i += a; else Me[k].e += a;
        });
        ord.sort();
        var bal = open, ti = 0, te = 0, mrows = ord.map(function (ym) { var o = Mo[ym], b0 = bal; bal += o.i - o.e; ti += o.i; te += o.e; return '<tr><td>' + ym + '</td><td class="num">' + C.won(b0) + '</td><td class="num">' + C.won(o.i) + '</td><td class="num">' + C.won(o.e) + '</td><td class="num"><b>' + C.won(bal) + '</b></td></tr>'; }).join('');
        var erows = Object.keys(Me).sort().map(function (k) { return '<tr><td>' + C.esc(k) + '</td><td class="num">' + C.won(Me[k].i) + '</td><td class="num">' + C.won(Me[k].e) + '</td><td class="num">' + C.won(Me[k].i - Me[k].e) + '</td></tr>'; }).join('');
        var html = card('<div style="display:flex;gap:22px;flex-wrap:wrap"><div>기초 잔액 <b>' + C.won(open) + '</b></div><div>수입 <b>' + C.won(ti) + '</b></div><div>지출 <b style="color:#A33A2A">' + C.won(te) + '</b></div><div style="margin-left:auto">기말 잔액 <b style="color:#C62828">' + C.won(open + ti - te) + '</b></div></div>') +
          card('<b>달마다 자금 흐름</b><div style="overflow:auto;margin-top:8px"><table class="fin-table">' + th(['월', { t: '기초 잔액', n: 1 }, { t: '수입', n: 1 }, { t: '지출', n: 1 }, { t: '기말 잔액', n: 1 }]) + '<tbody>' + (mrows || '<tr><td colspan="5" class="help">내역 없음</td></tr>') + '</tbody></table></div>') +
          card('<b>수단(계좌)별</b><div style="overflow:auto;margin-top:8px"><table class="fin-table">' + th(['수단', { t: '들어옴', n: 1 }, { t: '나감', n: 1 }, { t: '차액', n: 1 }]) + '<tbody>' + (erows || '<tr><td colspan="4" class="help">내역 없음</td></tr>') + '</tbody></table></div>' +
            help('수단을 통장과 이으려면 기초코드등록 ▸ 계좌/외화 코드등록에서 통장마다 「이 통장으로 들어오는 수단」을 적으십시오.'));
        C.withPrint(out, '자금명세서', html, f + ' ~ ' + t);
      }).catch(fail(out));
    });
  }

  // 헌금자순위 — 기간 · 계정 · 부부 합산 · 몇 명까지
  function rank(panel) {
    var offAcc = (C.M.accounts || []).filter(function (a) { return String(a['구분']) === '수입'; });
    panel.innerHTML = periodBar('rk',
      '<div class="form-field"><label>헌금 계정</label><select id="rk_acc"><option value="">전체 헌금</option>' + offAcc.map(function (a) { return '<option>' + C.esc(a['계정명']) + '</option>'; }).join('') + '</select></div>' +
      '<div class="form-field"><label>보기</label><select id="rk_top"><option value="30">30위까지</option><option value="50">50위까지</option><option value="100">100위까지</option><option value="0">모두</option></select></div>' +
      '<div class="form-field" style="align-self:end"><label style="display:flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" id="rk_cp" checked> 부부 합산</label></div>');
    var out = $(panel, '#rk_out');
    wire(panel, 'rk', function () {
      ready(out).then(function () {
        var f = $(panel, '#rk_from').value, t = $(panel, '#rk_to').value, acc = $(panel, '#rk_acc').value, top = Number($(panel, '#rk_top').value), cp = $(panel, '#rk_cp').checked;
        var L = offerings(between(C.M.vouchers, f, t)).filter(function (v) { return !acc || v['계정'] === acc; });
        var mem = {}; (C.M.members || []).forEach(function (m) { mem[m.key] = m; });
        function spouseKey(k) {
          var m = mem[k]; if (!m) return '';
          if (m.spouseKey && mem[m.spouseKey]) return m.spouseKey;
          var o = (C.M.members || []).filter(function (x) { return x.key !== k && (x.spouseKey === k || (m.head && x.head === m.head && ((m.rel === '세대주' && x.rel === '배우자') || (m.rel === '배우자' && x.rel === '세대주')))); });
          return o.length === 1 ? o[0].key : '';
        }
        var R = {};
        L.forEach(function (v) {
          var k = v['매칭키'], key = k || ('이름:' + (v['헌금자'] || '무명')), label = v['헌금자'] || '무명';
          if (cp && k) { var s = spouseKey(k); if (s) { var pair = [k, s].sort(); key = pair.join('+'); var a = mem[pair[0]], b = mem[pair[1]]; label = (a && a.rel === '배우자' && b) ? b.name + ' (' + a.name + ')' : (a ? a.name : '') + (b ? ' (' + b.name + ')' : ''); } }
          var o = R[key] = R[key] || { label: label, n: 0, s: 0, linked: !!k }; o.n++; o.s += N(v['금액']);
        });
        var rows = Object.keys(R).map(function (k) { return R[k]; }).sort(function (a, b) { return b.s - a.s; }), tot = rows.reduce(function (s, r) { return s + r.s; }, 0);
        var shown = top ? rows.slice(0, top) : rows, rk = 0, last = null;
        var html = card('<div style="display:flex;justify-content:space-between"><b>' + C.esc(acc || '전체 헌금') + ' 헌금자 순위 · ' + rows.length + (cp ? '가정/명' : '명') + '</b><b>' + C.won(tot) + '원</b></div><div style="overflow:auto;margin-top:8px"><table class="fin-table">' +
          th(['순위', '헌금자', '교적', { t: '건수', n: 1 }, { t: '금액', n: 1 }, { t: '비율', n: 1 }]) + '<tbody>' +
          shown.map(function (r, i) { if (r.s !== last) rk = i + 1; last = r.s; return '<tr><td>' + rk + '</td><td><b>' + C.esc(r.label) + '</b></td><td>' + (r.linked ? '<span class="fin-pill in">교인</span>' : '<span style="color:#A7A6A3">미등록</span>') + '</td><td class="num">' + r.n + '</td><td class="num"><b>' + C.won(r.s) + '</b></td><td class="num">' + pct(r.s, tot) + '</td></tr>'; }).join('') +
          '</tbody></table></div>' + help('같은 금액은 같은 순위. 개인 헌금 정보이니 재정부 안에서만 보십시오.'));
        C.withPrint(out, '헌금자순위', html, f + ' ~ ' + t + (acc ? ' · ' + acc : ''));
      }).catch(fail(out));
    });
  }

  // ====================================================================
  //  기초코드등록
  // ====================================================================
  // 줄을 더하고 빼며 고치는 표(설정 한 칸에 JSON 으로 저장)
  function editTable(box, cols, rows, onSave) {
    function draw() {
      box.innerHTML = '<div style="overflow:auto"><table class="fin-table"><thead><tr>' + cols.map(function (c) { return '<th>' + C.esc(c.t) + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
        rows.map(function (r, i) { return '<tr>' + cols.map(function (c) { return '<td><input data-i="' + i + '" data-k="' + c.k + '" value="' + C.esc(r[c.k] == null ? '' : r[c.k]) + '" placeholder="' + C.esc(c.ph || '') + '" style="width:' + (c.w || 120) + 'px;padding:5px 7px;border:1px solid #BDBDBD;border-radius:2px;font:inherit"></td>'; }).join('') +
          '<td><button class="btn btn-line" data-del="' + i + '" style="padding:3px 9px">빼기</button></td></tr>'; }).join('') +
        (rows.length ? '' : '<tr><td colspan="' + (cols.length + 1) + '" class="help">아직 없습니다. 「줄 더하기」를 누르십시오.</td></tr>') +
        '</tbody></table></div><div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-line" data-add>＋ 줄 더하기</button><button class="btn btn-solid" data-save>저장</button><span class="fin-msg" data-msg></span></div>';
      $$(box, 'input[data-i]').forEach(function (inp) { inp.oninput = function () { rows[inp.dataset.i][inp.dataset.k] = inp.value; }; });
      $$(box, '[data-del]').forEach(function (b) { b.onclick = function () { rows.splice(Number(b.dataset.del), 1); draw(); }; });
      $(box, '[data-add]').onclick = function () { var o = {}; cols.forEach(function (c) { o[c.k] = c.def || ''; }); rows.push(o); draw(); };
      $(box, '[data-save]').onclick = function () {
        var msg = $(box, '[data-msg]'); msg.textContent = '저장 중…';
        onSave(rows.filter(function (r) { return cols.some(function (c) { return String(r[c.k] || '').trim(); }); })).then(function () { msg.textContent = '저장했습니다.'; msg.style.color = '#2E7D32'; }, function (e) { msg.textContent = '저장하지 못했습니다: ' + e.message; msg.style.color = '#C62828'; });
      };
    }
    draw();
  }
  function bank(panel) {
    C.loading(panel);
    C.ensureSettings().then(function () {
      var o = json('fin_bank_codes', {}), banks = (o.banks || []).slice(), fx = (o.fx || [{ code: 'KRW', name: '원', rate: '1' }]).slice();
      panel.innerHTML = card('<h3 style="margin:0 0 6px">계좌 코드</h3>' + help('교회 통장을 적어 둡니다. 「들어오는 수단」에 전표의 수단(현금 · 온라인 · 계좌이체 …)을 쉼표로 적으면 자금명세서에서 그 통장 이름으로 묶여 보입니다.') + '<div id="bk_t" style="margin-top:10px"></div>') +
        card('<h3 style="margin:0 0 6px">외화 코드</h3>' + help('외화로 받거나 쓴 돈이 있을 때 쓰는 통화와 환율(1단위 = 몇 원). 장부 금액은 원으로 적습니다.') + '<div id="fx_t" style="margin-top:10px"></div>');
      function save() { return C.saveSetting('fin_bank_codes', JSON.stringify({ banks: banks, fx: fx })); }
      editTable($(panel, '#bk_t'), [{ k: 'code', t: '코드', w: 60, ph: '01' }, { k: 'name', t: '통장 이름', w: 130, ph: '일반회계' }, { k: 'bank', t: '은행', w: 90, ph: '농협' }, { k: 'number', t: '계좌번호', w: 150 }, { k: 'holder', t: '예금주', w: 110 }, { k: 'methods', t: '들어오는 수단', w: 150, ph: '온라인, 계좌이체' }, { k: 'memo', t: '용도', w: 140 }], banks, function (r) { banks.length = 0; Array.prototype.push.apply(banks, r); return save(); });
      editTable($(panel, '#fx_t'), [{ k: 'code', t: '통화 코드', w: 80, ph: 'USD' }, { k: 'name', t: '이름', w: 100, ph: '미국 달러' }, { k: 'rate', t: '환율(원)', w: 100, ph: '1380' }], fx, function (r) { fx.length = 0; Array.prototype.push.apply(fx, r); return save(); });
    }).catch(fail(panel));
  }
  function services(panel) {
    C.loading(panel);
    C.call('listServices').then(function (r) {
      var rows = (r.services || []).map(function (s) { return { id: s.id, name: s.name || '', sort: s.sort == null ? '' : s.sort, active: s.active !== false }; });
      function draw() {
        panel.innerHTML = card('<h3 style="margin:0 0 6px">예배 코드</h3>' + help('헌금전표를 넣을 때 고르는 예배 목록입니다. 쓰지 않는 예배는 「숨기기」 — 지난 전표의 예배 이름은 그대로 남습니다.') +
          '<div style="overflow:auto;margin-top:10px"><table class="fin-table"><thead><tr><th>차례</th><th>예배 이름</th><th>보이기</th><th></th></tr></thead><tbody>' +
          rows.map(function (s, i) { return '<tr style="' + (s.active ? '' : 'color:#A7A6A3') + '"><td><input data-i="' + i + '" data-k="sort" value="' + C.esc(s.sort) + '" style="width:60px;padding:5px"></td><td><input data-i="' + i + '" data-k="name" value="' + C.esc(s.name) + '" style="width:220px;padding:5px"></td><td>' + (s.active ? '보임' : '숨김') + '</td><td style="white-space:nowrap"><button class="btn btn-line" data-save="' + i + '" style="padding:3px 9px">저장</button> <button class="btn btn-line" data-tog="' + i + '" style="padding:3px 9px">' + (s.active ? '숨기기' : '다시 보이기') + '</button></td></tr>'; }).join('') +
          '</tbody></table></div><div style="display:flex;gap:8px;margin-top:12px;align-items:center"><input id="sv_new" placeholder="새 예배 이름 (예: 금요 기도회)" style="width:260px;padding:6px"><button class="btn btn-solid" id="sv_add">더하기</button><span class="fin-msg" id="sv_msg"></span></div>');
        $$(panel, 'input[data-i]').forEach(function (inp) { inp.oninput = function () { rows[inp.dataset.i][inp.dataset.k] = inp.value; }; });
        function done(p) { var m = $(panel, '#sv_msg'); m.textContent = '저장 중…'; p.then(function () { C.reloadMasters(); services(panel); }, function (e) { m.textContent = '저장하지 못했습니다: ' + e.message; m.style.color = '#C62828'; }); }
        $$(panel, '[data-save]').forEach(function (b) { b.onclick = function () { var s = rows[b.dataset.save]; if (!s.name.trim()) { alert('예배 이름을 적으십시오.'); return; } done(C.call('updateService', { id: s.id, fields: { name: s.name.trim(), sort: Number(s.sort) || 0 } })); }; });
        $$(panel, '[data-tog]').forEach(function (b) { b.onclick = function () { var s = rows[b.dataset.tog]; done(C.call('updateService', { id: s.id, fields: { active: !s.active } })); }; });
        $(panel, '#sv_add').onclick = function () {
          var n = $(panel, '#sv_new').value.trim(); if (!n) return;
          if (rows.some(function (s) { return s.name === n; })) { alert('같은 이름의 예배가 있습니다.'); return; }
          var mx = rows.reduce(function (m, s) { return Math.max(m, Number(s.sort) || 0); }, 0);
          done(C.call('addService', { name: n, sort: mx + 1 }));
        };
      }
      draw();
    }).catch(fail(panel));
  }

  // ====================================================================
  //  설정
  // ====================================================================
  var AP_DEF = { pet: ['재정부장', '당회장'], rep: ['작성자', '재정부장', '당회장'], seal: '당회장' };
  function approvalLine(M) {
    var o = {}; try { o = JSON.parse((M.settings || {}).fin_approval || '{}') || {}; } catch (e) { o = {}; }
    return { pet: (o.pet && o.pet.length) ? o.pet : AP_DEF.pet, rep: (o.rep && o.rep.length) ? o.rep : AP_DEF.rep, seal: o.seal || AP_DEF.seal };
  }
  function approval(panel) {
    C.loading(panel);
    C.ensureSettings().then(function () {
      var a = approvalLine(C.M);
      function box(list) { return '<table style="border-collapse:collapse;font-size:.85rem"><tr><td rowspan="2" style="border:1px solid #999;padding:4px 6px;text-align:center">결<br>재</td>' + list.map(function (x) { return '<td style="border:1px solid #999;padding:4px 10px;text-align:center;min-width:64px">' + C.esc(x) + '</td>'; }).join('') + '</tr><tr>' + list.map(function (x) { return '<td style="border:1px solid #999;height:46px;text-align:center;color:#C62828;font-size:.72rem">' + (x === a.seal ? '도장' : '') + '</td>'; }).join('') + '</tr></table>'; }
      panel.innerHTML = card('<h3 style="margin:0 0 6px">결재선</h3>' + help('결재 칸에 들어갈 직분을 왼쪽부터 쉼표로 적습니다. 「도장 찍을 칸」에는 설정 ▸ 「당회장 도장」 그림이 찍힙니다.') +
        '<div class="fin-grid" style="margin-top:10px"><div class="form-field"><label>지출결의서 결재란</label><input id="ap_pet" value="' + C.esc(a.pet.join(', ')) + '"></div>' +
        '<div class="form-field"><label>재정보고서 확인란</label><input id="ap_rep" value="' + C.esc(a.rep.join(', ')) + '"></div>' +
        '<div class="form-field"><label>도장 찍을 칸</label><input id="ap_seal" value="' + C.esc(a.seal) + '"></div></div>' +
        '<div style="display:flex;gap:30px;flex-wrap:wrap;margin:12px 0"><div><div class="help">지출결의서</div>' + box(a.pet) + '</div><div><div class="help">재정보고서</div>' + box(a.rep) + '</div></div>' +
        '<div style="display:flex;gap:8px;align-items:center"><button class="btn btn-solid" id="ap_save">저장</button><button class="btn btn-line" id="ap_def">처음대로</button><span class="fin-msg" id="ap_msg"></span></div>');
      function list(id) { return $(panel, id).value.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 6); }
      function save(v) { var m = $(panel, '#ap_msg'); m.textContent = '저장 중…'; C.saveSetting('fin_approval', JSON.stringify(v)).then(function () { approval(panel); }, function (e) { m.textContent = '저장하지 못했습니다: ' + e.message; }); }
      $(panel, '#ap_save').onclick = function () { var p = list('#ap_pet'), r = list('#ap_rep'); if (!p.length || !r.length) { alert('결재 칸을 하나 이상 적으십시오.'); return; } save({ pet: p, rep: r, seal: $(panel, '#ap_seal').value.trim() }); };
      $(panel, '#ap_def').onclick = function () { save(AP_DEF); };
    }).catch(fail(panel));
  }

  // 재정장부 브라우저 인증 — 등록한 브라우저에서만 재정장부를 연다(관리자는 언제나 열림 — 잠겨서 아무도 못 여는 일을 막음)
  function browserId() {
    var k = 'finBrowserId', v = ''; try { v = localStorage.getItem(k) || ''; } catch (e) { v = ''; }
    if (!v) { v = 'B' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); try { localStorage.setItem(k, v); } catch (e) { /* 저장 못 함 */ } }
    return v;
  }
  function browserGuess() { var u = navigator.userAgent; var os = /Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Mac/.test(u) ? 'Mac' : '기타'; var br = /Edg\//.test(u) ? 'Edge' : /Whale/.test(u) ? '웨일' : /Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : /Firefox/.test(u) ? 'Firefox' : '브라우저'; return os + ' · ' + br; }
  function browsers(M) { var o = {}; try { o = JSON.parse((M.settings || {}).fin_browsers || '{}') || {}; } catch (e) { o = {}; } return { on: !!o.on, list: o.list || [], wait: o.wait || [] }; }
  // finance.js 가 처음 열 때 묻는다: 이 브라우저로 재정장부를 열어도 되나?
  function browserAllowed(M, me) {
    var b = browsers(M); if (!b.on || !b.list.length || (me && me.isAdmin)) return true;
    var id = browserId(); return b.list.some(function (x) { return x.id === id; });
  }
  function browserGate(root, ctx) {
    C = ctx; var b = browsers(C.M), id = browserId(), waiting = b.wait.some(function (x) { return x.id === id; });
    root.innerHTML = C.msgCard('등록되지 않은 브라우저입니다', '재정장부는 등록한 컴퓨터 · 휴대폰의 브라우저에서만 열립니다. 아래 「등록 요청」을 누른 뒤, 등록된 브라우저에서 설정 ▸ 재정장부 브라우저인증관리로 승인해 주십시오.') +
      '<div style="text-align:center;margin-top:-6px"><input id="bg_nm" value="' + C.esc(browserGuess()) + '" style="padding:6px;width:220px"> <button class="btn btn-solid" id="bg_req">' + (waiting ? '요청을 보냈습니다 (다시 보내기)' : '등록 요청') + '</button><p class="help">이 브라우저 번호: ' + C.esc(id) + '</p></div>';
    root.querySelector('#bg_req').onclick = function () {
      var o = browsers(C.M); o.wait = o.wait.filter(function (x) { return x.id !== id; }); o.wait.push({ id: id, name: root.querySelector('#bg_nm').value.trim() || browserGuess(), at: C.today(), by: (C.me && (C.me.name || C.me.email)) || '' });
      C.saveSetting('fin_browsers', JSON.stringify(o)).then(function () { alert('등록 요청을 보냈습니다. 등록된 브라우저에서 승인하면 열립니다.'); browserGate(root, C); }, function (e) { alert('보내지 못했습니다: ' + e.message); });
    };
  }
  function browser(panel) {
    C.loading(panel);
    C.M._s = false;   // 다른 브라우저가 보낸 요청을 보려고 설정을 새로 읽는다
    C.ensureSettings().then(function () {
      var b = browsers(C.M), id = browserId(), mine = b.list.some(function (x) { return x.id === id; });
      function row(x, kind) {
        return '<tr><td>' + C.esc(x.name || '') + (x.id === id ? ' <span class="fin-pill in">지금 이 브라우저</span>' : '') + '</td><td style="color:#898885;font-size:.8rem">' + C.esc(x.id) + '</td><td>' + C.esc(x.at || '') + '</td><td>' + C.esc(x.by || '') + '</td><td style="white-space:nowrap">' +
          (kind === 'wait' ? '<button class="btn btn-solid" data-ok="' + C.esc(x.id) + '" style="padding:3px 9px">승인</button> <button class="btn btn-line" data-no="' + C.esc(x.id) + '" style="padding:3px 9px">거절</button>' : '<button class="btn btn-line" data-rm="' + C.esc(x.id) + '" style="padding:3px 9px">등록 해제</button>') + '</td></tr>';
      }
      var head = th(['이름', '브라우저 번호', '날짜', '요청한 분', '']);
      panel.innerHTML = card('<h3 style="margin:0 0 6px">재정장부 브라우저 인증</h3>' +
          help('켜 두면 등록한 브라우저에서만 재정장부가 열립니다(다른 컴퓨터에서 재정 권한 계정으로 들어와도 「등록 요청」 화면만 보임). 관리자 계정은 잠기는 일을 막으려고 언제나 열립니다. 서버가 아니라 이 화면이 막는 장치이니, 비밀번호 관리와 함께 쓰십시오.') +
          '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px"><label style="display:flex;gap:6px;align-items:center;font-weight:700"><input type="checkbox" id="bw_on"' + (b.on ? ' checked' : '') + '> 등록한 브라우저에서만 열기</label>' +
          (mine ? '' : '<button class="btn btn-line" id="bw_me">이 브라우저 등록</button>') + '<span class="fin-msg" id="bw_msg"></span></div>') +
        card('<b>등록 요청 ' + b.wait.length + '건</b><div style="overflow:auto;margin-top:8px"><table class="fin-table">' + head + '<tbody>' + (b.wait.map(function (x) { return row(x, 'wait'); }).join('') || '<tr><td colspan="5" class="help">없습니다.</td></tr>') + '</tbody></table></div>') +
        card('<b>등록된 브라우저 ' + b.list.length + '개</b><div style="overflow:auto;margin-top:8px"><table class="fin-table">' + head + '<tbody>' + (b.list.map(function (x) { return row(x, 'list'); }).join('') || '<tr><td colspan="5" class="help">없습니다. 먼저 「이 브라우저 등록」을 누르십시오.</td></tr>') + '</tbody></table></div>');
      function save(o) { var m = $(panel, '#bw_msg'); m.textContent = '저장 중…'; return C.saveSetting('fin_browsers', JSON.stringify(o)).then(function () { browser(panel); }, function (e) { m.textContent = '저장하지 못했습니다: ' + e.message; m.style.color = '#C62828'; }); }
      var me = (C.me && (C.me.name || C.me.email)) || '';
      $(panel, '#bw_on').onchange = function () {
        var on = this.checked;
        if (on && !mine) { this.checked = false; alert('먼저 이 브라우저를 등록하십시오. 그래야 켠 뒤에도 여기서 열 수 있습니다.'); return; }
        b.on = on; save(b);
      };
      if (!mine) $(panel, '#bw_me').onclick = function () { b.list.push({ id: id, name: browserGuess(), at: C.today(), by: me }); b.wait = b.wait.filter(function (x) { return x.id !== id; }); save(b); };
      $$(panel, '[data-ok]').forEach(function (x) { x.onclick = function () { var w = b.wait.filter(function (y) { return y.id === x.dataset.ok; })[0]; b.wait = b.wait.filter(function (y) { return y.id !== x.dataset.ok; }); if (w) b.list.push({ id: w.id, name: w.name, at: C.today(), by: w.by }); save(b); }; });
      $$(panel, '[data-no]').forEach(function (x) { x.onclick = function () { b.wait = b.wait.filter(function (y) { return y.id !== x.dataset.no; }); save(b); }; });
      $$(panel, '[data-rm]').forEach(function (x) { x.onclick = function () {
        if (x.dataset.rm === id && b.on && !(C.me && C.me.isAdmin)) { if (!confirm('지금 이 브라우저를 해제하면 다음부터 여기서 재정장부가 열리지 않습니다. 해제할까요?')) return; }
        b.list = b.list.filter(function (y) { return y.id !== x.dataset.rm; }); if (!b.list.length) b.on = false; save(b);
      }; });
    }).catch(fail(panel));
  }

  // ====================================================================
  //  헌금봉투 인쇄 (2026-12-07 담임목사: "봉투 시안 다운이 안 됩니다. 봉투를 홈페이지에서 생성할 수 있도록")
  //   data/envelopes/*.html(봉투 시안)을 불러와 고른 항목 · 연도 · 장수로 바꿔 인쇄(→ PDF 로 저장)한다.
  // ====================================================================
  var ENVS = [
    // 2026-12-07 담임목사: "월정 헌금이라고 해서 매월 한번 하지 않습니다. 매주 십일조를 할 수 있습니다." → 월정 봉투가 달마다 1~5주 칸(따로 있던 매주 봉투는 합침)
    // 2026-12-07 담임목사: "220x105 사이즈로 변경 · 글씨를 더 키워 · 이름과 헌금 항목 글씨 크기가 같게" — 일곱 봉투 모두 105×220mm.
    { k: 'monthly', t: '월정 헌금봉투', d: '1년용 · 달마다 1~5주 칸 · 105×220mm', items: true, year: true },
    { k: 'common', t: '감사헌금 봉투', d: '감사 · 생일감사 · 감사의 내용 칸 · 105×220mm' },
    // "총회세례의무금 헌금 봉투도 하나 만들어주세요. 1년에 한 번 합니다. 금액을 설정할 수 있도록"
    { k: 'baptism', t: '세례교인 의무금', d: '한 사람 · 1년에 한 번 · 헌금액(보통 10,000원) · 105×220mm', fee: true },
    // "특별헌금 봉투도 만들 수 있도록 해주세요. 특별헌금 목적과 목표 금액 등을 설정할 수 있도록"
    { k: 'special', t: '특별헌금 봉투', d: '목적 · 목표 금액 · 기간 설정 · 105×220mm', sp: true },
    // "회비 봉투, 일천번예물 봉투도 만들어주세요" · "회비는 기관을 변경 할 수 있도록. 일천번은 이름 제목 기간 말씀을 설정 할 수 있도록"
    // 「절기헌금은 분류해서 따로 제작. 공용 헌금에서 제거」(2026-12-07 담임목사)
    { k: 'season', t: '절기헌금 봉투', d: '절기 고르기(또는 빈칸) · 감사의 내용 칸 · 105×220mm', se: true },
    // 회비 봉투는 기관 단추를 눌러 명단 · 빈 봉투를 고르는 칸이 따로 있다(envbulk, 2027-01-01)
    { k: 'ilcheon', t: '일천번기도 봉헌', d: '이름 · 기도제목 · 기간 · 말씀 설정 · 한 장 100번 · 105×220mm', ic: true },
    // 「주일학교 헌금봉투를 만들어주세요. 학생들 명단이 들어가야 하고, 금액을 적을 수 있어야 합니다」(2026-12-07 담임목사)
    { k: 'sschool', t: '주일학교 헌금봉투', d: '교적의 학생 명단 · 금액 · 합계 · 105×220mm', ss: true }
  ];
  // 세례교인 1인 금액 · 특별헌금 목적/목표/기간은 서버 설정(fin_env_opts)에 두어 모든 기기가 같은 값을 쓴다.
  // 세례교인 의무금은 보통 1인 10,000원(2026-12-07 담임목사) — 저장한 값이 없으면 10,000원.
  function envOpts() { var o = json('fin_env_opts', {}); o.sp = o.sp || {}; o.ic = o.ic || {}; if (o.fee == null) o.fee = '10000'; return o; }
  // 「프린트 할 때 거꾸로 나옵니다. 뒤집어서 할 수 있도록」(2026-12-07 담임목사)
  //   봉투를 넣는 방향이 프린터마다 달라 컴퓨터마다 저장한다(localStorage). 켜면 봉투를 180° 돌려 인쇄한다.
  function envFlip() { try { return localStorage.getItem('finEnvFlip') === '1'; } catch (e) { return false; } }
  // 「봉투 글씨 컬러를 정할 수 있도록 — 블루, 검정」(2026-12-07 담임목사). 컴퓨터마다 저장한다.
  //   파랑: 글씨 · 선 · 로고를 파랑으로. QR 과 네 귀퉁이 표시(■●)는 스캔이 잘 되게 검정 그대로.
  var ENV_BLUE = '#0B3D91';
  function envBlue() { try { return localStorage.getItem('finEnvColor') === 'blue'; } catch (e) { return false; } }
  function colorHtml(h) {
    if (!envBlue()) return h;
    return h.replace(/finance-logo-bw\.png/g, 'finance-logo-blue.png').replace('</head>', '<style>.sheet,.sheet *:not(.mk),.sheet *::before,.sheet *::after{color:' + ENV_BLUE + '!important;border-color:' + ENV_BLUE + '!important}</style></head>');
  }
  // 「글씨가 전체로 위로 올라가야 합니다 · 10mm 정도 위로」(2026-12-09 담임목사) — 봉투에 찍힌 내용이 아래로 내려와
  //   아래 끝 표시가 잘렸다. 인쇄할 때만 봉투 안의 내용 전체를 위로 올린다. 프린터마다 달라 컴퓨터마다 저장(기본 10mm, 0 이면 원래 자리).
  function envUp() { try { var v = localStorage.getItem('finEnvUp'); if (v == null || v === '') return 10; v = Number(v); return isFinite(v) ? Math.max(-30, Math.min(30, v)) : 10; } catch (e) { return 10; } }
  function flipHtml(h) {
    h = colorHtml(h);
    var css = '', up = envUp();
    if (up) css += '.sheet>*{translate:0 ' + (-up) + 'mm}';
    if (envFlip()) css += '.sheet{transform:rotate(180deg)}';
    return css ? h.replace('</head>', '<style>@media print{' + css + '}</style></head>') : h;
  }
  function flipBox(id) {
    return '<label style="display:inline-flex;gap:5px;align-items:center;border:1px solid #D9D8D5;padding:5px 10px"><b>글씨 색</b> <select id="' + id + 'c" style="padding:2px 6px"><option value="black">검정</option><option value="blue"' + (envBlue() ? ' selected' : '') + '>파랑</option></select></label>' +
      '<label style="display:inline-flex;gap:5px;align-items:center;border:1px solid #D9D8D5;padding:5px 10px;cursor:pointer"><input type="checkbox" id="' + id + '"' + (envFlip() ? ' checked' : '') + '> <b>거꾸로 인쇄(180°)</b> <small style="color:#898885">봉투가 거꾸로 나오면 체크 · 이 컴퓨터에 저장</small></label>' +
      '<label style="display:inline-flex;gap:5px;align-items:center;border:1px solid #D9D8D5;padding:5px 10px"><b>위로 올리기</b> <input type="number" id="' + id + 'u" value="' + envUp() + '" min="-30" max="30" step="1" style="width:52px;padding:2px 4px"> mm <small style="color:#898885">인쇄 위치 · 이 컴퓨터에 저장</small></label>';
  }
  function flipSync(id) {   // 다른 칸에서 바꾼 인쇄 설정을 맞춘다
    var el = document.getElementById(id), c = document.getElementById(id + 'c'), u = document.getElementById(id + 'u');
    if (el) el.checked = envFlip(); if (c) c.value = envBlue() ? 'blue' : 'black'; if (u) u.value = envUp();
  }
  function flipWire(el, onColor) {
    if (!el) return;
    el.onchange = function () { try { localStorage.setItem('finEnvFlip', el.checked ? '1' : '0'); } catch (e) { /* 저장 못 함 */ } };
    var c = el.ownerDocument.getElementById(el.id + 'c');
    var u = el.ownerDocument.getElementById(el.id + 'u');
    if (u) u.onchange = function () { try { localStorage.setItem('finEnvUp', String(Number(u.value) || 0)); } catch (e) { /* 저장 못 함 */ } };
    if (c) c.onchange = function () { try { localStorage.setItem('finEnvColor', c.value); } catch (e) { /* 저장 못 함 */ } if (onColor) onColor(); };
  }
  function won(v) { var n = String(v || '').replace(/[^\d]/g, ''); return n ? Number(n).toLocaleString('ko-KR') : ''; }
  var ENV_ITEMS = ['십일조', '건축헌금', '선교헌금', '차량헌금'];
  var SEASONS = ['부활절 감사헌금', '맥추절 감사헌금', '추수감사주일 감사 헌금', '성탄절 감사헌금', '신년감사헌금', '송구영신 감사 헌금', '명절 가정예배 헌금'];
  // 「절기헌금은 절기 이름만 써 주세요」(2026-12-07 담임목사) — 화면 · 봉투에는 절기 이름만, 저장 값(신청 기록)은 그대로
  var SEASON_SHORT = { '부활절 감사헌금': '부활절', '맥추절 감사헌금': '맥추절', '추수감사주일 감사 헌금': '추수감사주일', '성탄절 감사헌금': '성탄절', '신년감사헌금': '신년', '송구영신 감사 헌금': '송구영신', '명절 가정예배 헌금': '명절 가정예배' };
  function seName(x) { return SEASON_SHORT[x] || x; }
  // 절기를 고르면 봉투 제목 · 절기명 줄에 그 절기 이름을 넣는다(2026-12-09 — 감사헌금과 같은 짜임). 안 고르면 빈 줄(손으로 적기).
  function seasonOnly(s, item) {
    if (!item) return;
    var nm = seName(item);
    var b = s.querySelector('.band'); if (b) { b.textContent = nm; if (nm.length > 7) b.style.cssText += ';font-size:6.8mm;letter-spacing:.6mm'; }
    var sn = s.querySelector('.sn'); if (sn) sn.textContent = nm;
    var td = s.querySelector('tbody td.nm'); if (td) td.textContent = '감사헌금';
  }
  // 교적의 주일학생(주일학교 칸이 학생이거나 유초등 · 중등 · 고등부 그룹). 교사 · 부장 · 서기와 소천은 뺀다.
  var SS_MAX = 18;   // 봉투 한 장의 이름 줄
  function ssStudents(members) {
    var out = { '유초등부': [], '중고등부': [] };
    (members || []).forEach(function (m) {
      var role = String(m.ss || '').trim(), g = String(m.group || '') + ' ' + String(m.belong || '');
      if (m.type === '소천' || role === '교사' || role === '부장' || role === '서기') return;
      var mid = role === '중학생' || role === '고등학생' || /중등부|고등부/.test(g);
      if (!mid && role !== '어린이' && !/유초등부/.test(g)) return;
      out[mid ? '중고등부' : '유초등부'].push(String(m.name || '').trim());
    });
    Object.keys(out).forEach(function (k) { out[k] = out[k].filter(Boolean).sort(function (a, b) { return a.localeCompare(b, 'ko'); }); });
    return out;
  }
  // 고른 부서대로 봉투 장을 만든다 — 이름이 18명을 넘으면 다음 장으로
  function ssSheets(base, roll, pick) {
    var st = roll, groups;
    if (pick === 'blank') groups = [['', []]];
    else if (pick === 'all') groups = [['주일학교 전체', st['유초등부'].concat(st['중고등부'])]];
    else groups = Object.keys(st).filter(function (k) { return (pick === 'each' || pick === k) && st[k].length; }).map(function (k) { return [k, st[k]]; });
    var out = [];
    groups.forEach(function (g) {
      for (var i = 0; i === 0 || i < g[1].length; i += SS_MAX) {
        var s = base.cloneNode(true), part = g[1].slice(i, i + SS_MAX);
        var d = s.querySelector('.ss-dept'); if (d) d.textContent = g[0];
        Array.prototype.forEach.call(s.querySelectorAll('td.sn'), function (td, j) { td.textContent = part[j] || ''; });
        out.push(s);
      }
    });
    return out;
  }
  // 「명단을 수정 할 수 있어야 합니다」(2026-12-07 담임목사) — 처음은 교적에서, 고쳐 저장하면 그 명단(app_settings fin_env_ssroll, 재정 권한만 읽음)
  var SS_DEPTS = ['유초등부', '중고등부'];
  function ssParse(t) { return String(t || '').split(/[\n,]/).map(function (x) { return x.replace(/\s+/g, '').slice(0, 8); }).filter(Boolean); }
  function ssRoll() {
    var sv = json('fin_env_ssroll', null), from = ssStudents(C.M.members), out = {};
    SS_DEPTS.forEach(function (k) { out[k] = sv && Array.isArray(sv[k]) ? sv[k].slice() : from[k]; });
    return out;
  }
  function envprint(panel) {
    var st = { k: 'monthly', items: ENV_ITEMS.slice(), year: String(C.M.fy % 100), n: 1, n1: '', n2: '', season: '', dept: 'each', roll: ssRoll() };
    function two() { return st.k === 'common' || st.k === 'monthly' || st.k === 'special' || st.k === 'season'; }
    // 「배우자 칸 선택 할 수 있도록 · 빈 봉투를 인쇄해도 배우자 칸이 없게」(2026-12-09 담임목사) — 끄면 이름이 없어도 배우자 칸을 뺀다. 컴퓨터마다 저장.
    function spRow() { try { return localStorage.getItem('finEnvSpRow') !== '0'; } catch (e) { return true; } }
    try { var sv = JSON.parse(localStorage.getItem('finEnvPrint') || 'null'); if (sv) { st.k = (sv.k === 'weekly' ? 'monthly' : sv.k === 'common-small' ? 'common' : sv.k) || st.k; if (!ENVS.some(function (x) { return x.k === st.k; })) st.k = 'monthly'; st.items = sv.items || st.items; st.n = sv.n || 1; } } catch (e) { /* 처음 */ }
    function E() { return ENVS.filter(function (x) { return x.k === st.k; })[0]; }
    var eo = envOpts();
    // 「헌금봉투 인쇄랑 연말봉투 일괄 제작이 중복 … 하나로 · 개별도 일괄로도 · 일괄은 칸 색깔을 진한 검정이나 빨간색으로」(2027-01-01 담임목사)
    //   흰 칸 = 개별, 검정 칸 = 일괄(고르면 빨강). 일괄 화면은 아래 envbulk 를 그대로 부른다.
    var EB_MAIN = ['tithe', 'build', 'mission', 'car'], bulk = null, bk = '';
    var cellCss = 'padding:10px 12px;cursor:pointer;display:flex;gap:8px;align-items:flex-start;';
    var grid = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-top:6px">';
    function bulkCell(k, t, d) {
      return '<label data-bcell="' + k + '" style="' + cellCss + 'border:1px solid #111;background:#111;color:#fff"><input type="radio" name="ep_k" value="b:' + k + '"><span><b>' + t + '</b><br><small data-bn="' + k + '" style="color:#D9D8D5">' + d + '</small></span></label>';
    }
    panel.innerHTML = card('<h3 style="margin:0 0 6px">헌금봉투 인쇄</h3>' + help('흰 칸은 한 종류씩 뽑는 <b>개별 인쇄</b>, 검은 칸은 저장된 명단대로 여러 분을 한꺼번에 뽑는 <b>일괄 인쇄</b>입니다. 회비 봉투는 검은 칸에서 기관을 눌러 고릅니다. 인쇄할 때 용지는 봉투 크기, 여백은 「없음」, 배율 100%로 하십시오.') +
      '<div style="margin-top:14px"><b>개별 인쇄</b></div>' + grid + ENVS.map(function (x) {
        return '<label style="' + cellCss + 'border:1px solid #D9D8D5"><input type="radio" name="ep_k" value="' + x.k + '"' + (x.k === st.k ? ' checked' : '') + '><span><b>' + x.t + '</b><br><small style="color:#898885">' + x.d + '</small></span></label>';
      }).join('') + '</div>' +
      '<div style="margin-top:16px"><b>일괄 인쇄</b></div>' + grid + EB_MAIN.map(function (k) {
        var x = EB_KINDS.filter(function (y) { return y.k === k; })[0]; return bulkCell(k, x.t + ' 일괄', '');
      }).join('') + bulkCell('hoebi', '회비 봉투', '기관을 눌러 명단 · 빈 봉투 인쇄') + '</div>') +
      '<div id="ep_one">' + card(help('봉투를 고르고 「인쇄 / PDF로 저장」을 누르십시오. 인쇄 창에서 프린터 대신 「PDF로 저장」을 고르면 파일로 받습니다(인쇄소에 넘길 때). 인쇄할 때 용지는 봉투 크기, 여백은 「없음」, 배율 100%로 하십시오.') +
      '<div id="ep_opt" style="display:flex;gap:18px;flex-wrap:wrap;align-items:center;margin-top:12px"></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:14px"><button class="btn btn-solid" id="ep_print">🖨 인쇄 / PDF로 저장</button><a class="btn btn-line" id="ep_pdf" download>⬇ 견본 PDF 받기</a>' + flipBox('ep_flip') + '<span class="fin-msg" id="ep_msg"></span></div>') +
      card('<b>미리 보기</b> <small style="color:#898885">(실제 크기의 절반쯤)</small><div id="ep_prev" style="margin-top:10px;overflow:auto"></div>') + '</div><div id="ep_bulk" style="display:none"></div>';
    function opts() {
      var e = E();
      var who = '<span style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;width:100%"><label><b>이름</b> <input id="ep_n1" list="ep_names" value="' + C.esc(st.n1) + '" maxlength="8" placeholder="비우면 빈 봉투" style="width:130px;padding:4px 6px"></label>' +
        (two() ? '<label style="display:inline-flex;gap:4px;align-items:center;cursor:pointer"><input type="checkbox" id="ep_sprow"' + (spRow() ? ' checked' : '') + ' style="width:auto"> <b>배우자 칸</b></label>' +
          '<label><input id="ep_n2" list="ep_names" value="' + C.esc(st.n2) + '" maxlength="8" placeholder="없으면 비움"' + (spRow() ? '' : ' disabled') + ' style="width:130px;padding:4px 6px"></label>' : '') +
        '<datalist id="ep_names">' + (C.M.members || []).map(function (m) { return '<option value="' + C.esc(m.name) + '">'; }).join('') + '</datalist>' +
        '<small style="color:#898885">여러 분을 한 번에 뽑으려면 위의 검은 칸(일괄 인쇄)</small></span>';
      if (e.se) who += '<label><b>절기</b> <select id="ep_se" style="padding:4px 6px"><option value="">빈칸(절기명 손으로 적기)</option>' + SEASONS.map(function (x) { return '<option value="' + x + '"' + (x === st.season ? ' selected' : '') + '>' + seName(x) + '</option>'; }).join('') + '</select></label>';
      if (e.ss) {
        var list = st.roll;
        who = '<label><b>명단</b> <select id="ep_dept" style="padding:4px 6px">' + [['each', '부서마다 따로'], ['유초등부', '유초등부만 (' + list['유초등부'].length + '명)'], ['중고등부', '중고등부만 (' + list['중고등부'].length + '명)'], ['all', '전체 한 명단'], ['blank', '빈 명단(손으로 쓰기)']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === st.dept ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
          '<div style="width:100%;display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start">' + SS_DEPTS.map(function (k) {
            return '<label style="display:block"><b>' + k + '</b> <small style="color:#898885">한 줄에 한 명</small><br><textarea data-roll="' + k + '" rows="10" style="width:170px;padding:5px 7px;font:inherit">' + C.esc(st.roll[k].join('\n')) + '</textarea></label>';
          }).join('') +
          '<span style="display:flex;flex-direction:column;gap:6px;max-width:300px"><button class="btn btn-solid" id="ep_rsave">명단 저장</button><button class="btn btn-line" id="ep_rload">교적에서 다시 가져오기</button>' +
          '<small style="color:#898885;line-height:1.6">이름을 고치거나 더하고 빼면 미리 보기에 바로 보입니다. 저장하면 다음에도, 다른 컴퓨터에서도 이 명단으로 인쇄합니다. 교적은 바뀌지 않습니다. 한 장에 18명.</small><small id="ep_rnote" style="color:#B26A00;line-height:1.6"></small></span></div>';
      }
      $(panel, '#ep_opt').innerHTML = who + (e.items ? '<span><b>항목</b> ' + ENV_ITEMS.map(function (it) { return '<label style="margin-right:10px"><input type="checkbox" data-it="' + it + '"' + (st.items.indexOf(it) >= 0 ? ' checked' : '') + '> ' + it + '</label>'; }).join('') + '</span>' +
        '' : '') + (e.year ? '<label><b>연도</b> <input id="ep_y" value="' + C.esc(st.year) + '" maxlength="2" inputmode="numeric" style="width:46px;padding:4px 6px;text-align:center"> 년 <small style="color:#898885">(비우면 빈칸으로 인쇄)</small></label>' : '') +
        (e.fee ? '<label><b>헌금액</b> <input id="ep_fee" value="' + C.esc(won(eo.fee)) + '" inputmode="numeric" placeholder="예: 10,000" style="width:110px;padding:4px 6px;text-align:right"> 원</label>' : '') +
        (e.sp ? '<label><b>목적</b> <input id="ep_spt" value="' + C.esc(eo.sp.t || '') + '" maxlength="20" placeholder="예: 성전 리모델링" style="width:180px;padding:4px 6px"></label>' +
          '<label><b>목표 금액</b> <input id="ep_spg" value="' + C.esc(won(eo.sp.goal)) + '" inputmode="numeric" placeholder="비우면 빈칸" style="width:130px;padding:4px 6px;text-align:right"> 원</label>' +
          '<label><b>기간</b> <input id="ep_spp" value="' + C.esc(eo.sp.per || '') + '" maxlength="24" placeholder="예: 2027.3 ~ 2027.12" style="width:160px;padding:4px 6px"></label>' : '') +
        (e.ic ? '<div style="display:grid;grid-template-columns:auto 1fr;gap:6px 8px;align-items:start;width:100%;max-width:620px">' +
          '<b>기도제목</b><textarea id="ep_ict" rows="3" maxlength="120" placeholder="한 줄에 하나씩 (비우면 빈칸)" style="padding:4px 6px;font:inherit">' + C.esc(eo.ic.t || '') + '</textarea>' +
          '<b>기간</b><input id="ep_icp" value="' + C.esc(eo.ic.per || '') + '" maxlength="30" placeholder="예: 2027년 1월 ~ 2029년 12월" style="padding:4px 6px">' +
          '<b>말씀</b><textarea id="ep_icv" rows="2" maxlength="120" placeholder="예: 시편 119:9 말씀 (비우면 빈칸)" style="padding:4px 6px;font:inherit">' + C.esc(eo.ic.v || '') + '</textarea></div>' : '') +
        ((e.fee || e.sp || e.ic) ? '<button class="btn btn-line" id="ep_save" style="padding:4px 10px">설정 저장</button>' : '') +
        '<label><b>장수</b> ' + (e.items ? '항목마다 ' : '') + '<input id="ep_n" type="number" min="1" max="300" value="' + st.n + '" style="width:70px;padding:4px 6px"> 장</label>';
      $$(panel, '[data-it]').forEach(function (c) { c.onchange = function () { st.items = $$(panel, '[data-it]').filter(function (x) { return x.checked; }).map(function (x) { return x.dataset.it; }); preview(); }; });
      var a1 = $(panel, '#ep_n1'); if (a1) a1.onchange = function () {
        st.n1 = ebName(a1.value);
        // 「배우자 이름이 자동으로 들어가는 것을 방지」(2026-12-09 담임목사) — 이름을 골라도 배우자 칸은 건드리지 않는다.
        //   배우자는 직접 적을 때만 들어간다(비우면 개인용 봉투).
        preview();
      };
      var a2 = $(panel, '#ep_n2'); if (a2) a2.onchange = function () { st.n2 = ebName(a2.value); preview(); };
      var sr = $(panel, '#ep_sprow'); if (sr) sr.onchange = function () {
        try { localStorage.setItem('finEnvSpRow', sr.checked ? '1' : '0'); } catch (e) { /* 저장 못 함 */ }
        if (a2) a2.disabled = !sr.checked;
        preview();
      };
      var se = $(panel, '#ep_se'); if (se) se.onchange = function () { st.season = se.value; preview(); };
      var dp = $(panel, '#ep_dept'); if (dp) dp.onchange = function () { st.dept = dp.value; preview(); };
      function rnote() {   // 교적에는 있는데 명단에 없는 학생(새로 온 아이를 놓치지 않게)
        var n = $(panel, '#ep_rnote'); if (!n) return;
        var have = {}; SS_DEPTS.forEach(function (k) { st.roll[k].forEach(function (x) { have[x] = 1; }); });
        var from = ssStudents(C.M.members), miss = from['유초등부'].concat(from['중고등부']).filter(function (x) { return !have[x]; });
        n.textContent = miss.length ? '교적에는 있는데 명단에 없는 학생: ' + miss.join(', ') : '';
      }
      $$(panel, '[data-roll]').forEach(function (t) { t.oninput = function () {
        var k = t.getAttribute('data-roll'); st.roll[k] = ssParse(t.value);
        var o = $(panel, '#ep_dept option[value="' + k + '"]'); if (o) o.textContent = k + '만 (' + st.roll[k].length + '명)';
        rnote(); preview();
      }; });
      var rs = $(panel, '#ep_rsave'); if (rs) rs.onclick = function () {
        var m = $(panel, '#ep_msg'); m.textContent = '저장 중…'; m.style.color = '';
        C.saveSetting('fin_env_ssroll', JSON.stringify(st.roll)).then(function () { m.textContent = '명단을 저장했습니다.'; m.style.color = 'green'; }, function (er) { m.textContent = '저장하지 못했습니다: ' + er.message; m.style.color = '#C62828'; });
      };
      var rl = $(panel, '#ep_rload'); if (rl) rl.onclick = function () {
        if (!confirm('화면의 명단을 교적의 학생으로 바꿀까요? (저장해야 남습니다)')) return;
        st.roll = ssStudents(C.M.members); opts(); preview();
      };
      rnote();
      var y = $(panel, '#ep_y'); if (y) y.oninput = function () { st.year = y.value.replace(/\D/g, '').slice(0, 2); preview(); };
      [['#ep_fee', function (v) { eo.fee = v.replace(/[^\d]/g, ''); }], ['#ep_spt', function (v) { eo.sp.t = v.trim(); }], ['#ep_spg', function (v) { eo.sp.goal = v.replace(/[^\d]/g, ''); }], ['#ep_spp', function (v) { eo.sp.per = v.trim(); }], ['#ep_ict', function (v) { eo.ic.t = v.replace(/\s+$/, ''); }], ['#ep_icp', function (v) { eo.ic.per = v.trim(); }], ['#ep_icv', function (v) { eo.ic.v = v.trim(); }]].forEach(function (a) {
        var i = $(panel, a[0]); if (i) i.oninput = function () { a[1](i.value); preview(); };
      });
      var sb = $(panel, '#ep_save'); if (sb) sb.onclick = function () {
        var m = $(panel, '#ep_msg'); m.textContent = '저장 중…'; m.style.color = '';
        C.saveSetting('fin_env_opts', JSON.stringify(eo)).then(function () { m.textContent = '저장했습니다. 다른 컴퓨터에서도 같은 값으로 인쇄됩니다.'; }, function (er) { m.textContent = '저장하지 못했습니다: ' + er.message; m.style.color = '#C62828'; });
      };
      $(panel, '#ep_n').oninput = function () { st.n = Math.max(1, Math.min(300, Number(this.value) || 1)); };
      $(panel, '#ep_pdf').href = 'data/envelopes/' + e.k + '.pdf';
      $(panel, '#ep_pdf').setAttribute('download', '헌금봉투_' + e.t.replace(/\s+/g, '') + '_견본.pdf');
    }
    var cache = {};
    function build(n) {
      var e = E();
      var p = cache[e.k] ? Promise.resolve(cache[e.k]) : fetch('data/envelopes/' + e.k + '.html', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('봉투 시안을 불러오지 못했습니다(' + r.status + ')'); return r.text(); }).then(function (t) { cache[e.k] = t; return t; });
      return p.then(function (t) {
        var doc = new DOMParser().parseFromString(t, 'text/html'), body = doc.body;
        var sheets = Array.prototype.slice.call(doc.querySelectorAll('.sheet'));
        if (e.items) {
          sheets = sheets.filter(function (s) { var it = s.querySelector('.title .it'); return it && st.items.indexOf(it.textContent.trim()) >= 0; });
        }
        if (e.year) sheets.forEach(function (s) { var b = s.querySelectorAll('.title .boxes i, .boxes.yr i'); if (b.length === 2) { b[0].textContent = st.year.charAt(0) || ''; b[1].textContent = st.year.charAt(1) || ''; Array.prototype.forEach.call(b, function (i) { i.classList.add('fill'); }); } });
        function put(sel, v) { sheets.forEach(function (s) { var x = s.querySelector(sel); if (x && v) x.textContent = v; }); }
        if (e.se) sheets.forEach(function (s) { seasonOnly(s, st.season); });
        if (e.fee) put('.fee .v', won(eo.fee));
        if (e.ic) { put('.ic-t', eo.ic.t); put('.ic-per', eo.ic.per); put('.ic-v', eo.ic.v); sheets.forEach(icFit); }
        if (e.sp) {
          put('.sp-t', eo.sp.t); put('.sp-goal', won(eo.sp.goal)); put('.sp-per', eo.sp.per);
          if (!eo.sp.per) sheets.forEach(function (s) { var w = s.querySelector('.sp-perw'); if (w) w.style.display = 'none'; });
          if (eo.sp.t && eo.sp.t.length > 10) sheets.forEach(function (s) { var t = s.querySelector('.spt'); if (t) t.style.fontSize = '6.6mm'; });
        }
        function done() {
          Array.prototype.forEach.call(doc.querySelectorAll('.sheet'), function (s) { s.parentNode.removeChild(s); });
          sheets.forEach(function (s) { for (var i = 0; i < n; i++) body.appendChild(s.cloneNode(true)); });
          return { html: '<!DOCTYPE html>\n' + doc.documentElement.outerHTML, count: sheets.length * n };
        }
        var noSp = two() && !spRow();
        if (noSp) sheets.forEach(function (s) {
          Array.prototype.forEach.call(s.querySelectorAll('.row'), function (row) { var l = row.querySelector('.lab'); if (l && l.textContent.trim() === '배우자') row.parentNode.removeChild(row); });
          var sb = s.querySelector('.stk'); if (sb) sb.innerHTML = sb.innerHTML.replace('이름(배우자)', '이름');
        });
        if (e.ss) { sheets = sheets.length ? ssSheets(sheets[0], st.roll, st.dept) : []; if (!sheets.length) throw new Error('교적에 해당하는 학생이 없습니다.'); return done(); }
        if (!st.n1) return done();
        var n2 = two() && !noSp ? st.n2 : '';
        var r = { env: e.k, kind: n2 ? 'couple' : 'single', name1: st.n1, name2: n2 };
        // QR 은 공용 · 월정만. 이름이 교적에 하나뿐일 때 넣는다(QR 부품을 못 읽으면 이름만)
        var code = erQrEnv(r) ? Promise.all([qrLib(), erPayload(r)]).catch(function () { return [null, null]; }) : Promise.resolve([null, null]);
        return code.then(function (c) {
          sheets.forEach(function (s) { erNames(doc, s, e.k, r.name1, r.name2, c[0], c[1]); });
          return done();
        });
      });
    }
    function preview() {
      var box = $(panel, '#ep_prev');
      if (E().items && !st.items.length) { box.innerHTML = '<p class="help">항목을 하나 이상 고르십시오.</p>'; return; }
      build(1).then(function (r) {
        box.innerHTML = '<iframe id="ep_if" style="border:0;width:' + (E().items ? Math.min(3, st.items.length) * 440 + 40 : E().ss ? Math.max(1, Math.min(3, r.count)) * 440 + 40 : 480) + 'px;height:920px;zoom:.62;-moz-transform:scale(.62);-moz-transform-origin:0 0;display:block"></iframe>';
        var f = $(panel, '#ep_if'); f.srcdoc = colorHtml(r.html).replace('</head>', '<style>@media screen{body{display:flex;gap:6mm;align-items:flex-start;padding:4mm!important}.sheet{margin:0!important;flex:none}}</style></head>');
      }).catch(function (er) { box.innerHTML = '<p style="color:#C62828">' + C.esc(er.message) + '</p>'; });
    }
    // 저장된 명단의 줄 수를 검은 칸에 보인다
    function counts(store, year) {
      EB_MAIN.forEach(function (k) { var n = (store[year + '|' + ebGrp(k)] || []).length; $(panel, '[data-bn="' + k + '"]').textContent = n ? year + '년 명단 ' + n + '줄' : year + '년 명단 없음'; });
    }
    function paint() {
      $$(panel, '[data-bcell]').forEach(function (c) { var on = c.getAttribute('data-bcell') === bk; c.style.background = c.style.borderColor = on ? '#A33A2A' : '#111'; });
      $(panel, '#ep_one').style.display = bk ? 'none' : ''; $(panel, '#ep_bulk').style.display = bk ? '' : 'none';
    }
    $$(panel, 'input[name=ep_k]').forEach(function (r) { r.onchange = function () {
      bk = r.value.indexOf('b:') === 0 ? r.value.slice(2) : '';
      paint();
      if (bk) { bulk.go(bk === 'hoebi' ? '' : bk); return; }   // 고치다 만 명단은 그대로 들고 있다
      st.k = r.value; flipSync('ep_flip'); opts(); preview();
    }; });
    $(panel, '#ep_print').onclick = function () {
      var msg = $(panel, '#ep_msg');
      if (E().items && !st.items.length) { msg.textContent = '항목을 하나 이상 고르십시오.'; return; }
      try { localStorage.setItem('finEnvPrint', JSON.stringify({ k: st.k, items: st.items, n: st.n })); } catch (e) { /* 저장 못 함 */ }
      msg.textContent = '인쇄 준비 중…'; msg.style.color = '';
      build(st.n).then(function (r) {
        var old = document.getElementById('ep_printframe'); if (old) old.remove();
        var f = document.createElement('iframe'); f.id = 'ep_printframe';
        f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
        document.body.appendChild(f);
        f.onload = function () {
          var w = f.contentWindow, go = function () { msg.textContent = '봉투 ' + r.count + '장 — 인쇄 창이 열렸습니다.'; w.focus(); w.print(); };
          var fonts = w.document.fonts && w.document.fonts.ready ? w.document.fonts.ready : Promise.resolve();
          Promise.race([fonts, new Promise(function (ok) { setTimeout(ok, 2500); })]).then(function () { setTimeout(go, 300); });
        };
        f.srcdoc = flipHtml(r.html);
      }).catch(function (er) { msg.textContent = er.message; msg.style.color = '#C62828'; });
    };
    flipWire($(panel, '#ep_flip'), preview);
    bulk = envbulk($(panel, '#ep_bulk'), counts);
    paint(); opts(); preview();
  }


  // ====================================================================
  //  봉투 신청 (2026-12-07 담임목사)
  //   "개인이 자신의 이름이 들어간 공용 헌금봉투 인쇄를 신청… 개인의 이름과 qr 코드가 관리자에서 생성되어 인쇄되고
  //    기록에 남겨 다음에 신청하면 바로 뽑을 수 있도록" · "인쇄는 매월 25일 마감. 익월 둘째 주 배포" · 회비 봉투도(권사회 · 남전도회 · 여전도회 · 구제선교위원회)
  //   성도가 교회행정 ▸ 감사헌금 봉투 신청 · 대시보드에서 올린 것(js/env-request.js, supabase/20261207_1000 · 1100)을 마감 달별로 보고,
  //   고른 신청을 이름(한 칸에 한 글자) · QR(교적 연결, 봉투 스티커와 같은 QR) 을 넣어 장수만큼 인쇄한다. 지난 신청도 「다시 뽑기」로 바로.
  // ====================================================================
  var ER_ST = { open: ['인쇄 기다림', '#B26A00'], printed: ['인쇄됨', '#1565C0'], done: ['나눠 줌', '#2E7D32'], rejected: ['반려', '#898885'] };
  var QRLIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  function qrLib() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = QRLIB; s.onload = function () { window.qrcode ? ok(window.qrcode) : no(new Error('QR 부품')); }; s.onerror = function () { no(new Error('QR 부품을 불러오지 못했습니다(인터넷 연결 확인).')); }; document.head.appendChild(s); });
  }
  function erBatchText(b) { var p = String(b || '').split('-'), m = Number(p[1]); if (!m) return b || ''; return p[0] + '년 ' + m + '월 25일 마감 → ' + (m === 12 ? 1 : m + 1) + '월 둘째 주'; }
  function erUseYear(b) { var p = String(b || '').split('-'), y = Number(p[0]), m = Number(p[1]); return m === 12 ? y + 1 : y; }   // 나눠 주는 해
  // 신청 → 교적 사람(QR 용). 교적 열쇠가 같고 이름이 맞으면 그 사람, 아니면 이름이 하나뿐일 때만.
  function erPeople(r) {
    var all = C.M.members || [], nm = function (x) { return String(x || '').replace(/\s/g, ''); };
    function one(name, key) {
      var h = all.filter(function (m) { return key && m.key === key && nm(m.name) === name; });
      if (h.length) return h[0];
      h = all.filter(function (m) { return nm(m.name) === name; });
      return h.length === 1 ? h[0] : null;
    }
    var a = one(r.name1, r.member_key), b = null;
    if (r.kind === 'couple' && r.name2) {
      var sp = a && window.FinSticker && window.FinSticker._t.spouseOf(all, a);
      b = sp && sp.key && nm(sp.name) === r.name2 ? sp : one(r.name2, '');
    }
    return { a: a, b: b };
  }
  function erPayload(r) {
    var p = r._people || erPeople(r);
    if (!p.a || !window.FinSticker) return Promise.resolve(null);
    return window.FinSticker._t.payload(p.a, r.kind === 'couple' ? p.b : null);
  }
  function erFill(box, name) {
    if (!box) return;
    var chars = Array.from(String(name || '')), cells = box.querySelectorAll('i');
    for (var i = cells.length; i < chars.length; i++) box.appendChild(box.ownerDocument.createElement('i'));
    cells = box.querySelectorAll('i');
    Array.prototype.forEach.call(cells, function (c, i) { c.textContent = chars[i] || ''; c.classList.add('fill'); });   // 글씨 크기는 봉투 시안의 CSS(= 헌금 항목 크기)
  }
  // 「공용 헌금 등 모든 헌금 봉투에 개인 맞춤형 제작이 가능하도록」(2026-12-07 담임목사) — 여섯 봉투 모두 신청 내용을 채워 인쇄
  //   QR 은 공용 · 월정에만(세례교인 · 특별헌금은 「QR 코드 넣는 곳을 빼 주세요」)
  var ER_ENVS = [['season', '절기헌금'], ['common', '감사헌금 봉투'], ['monthly', '월정 헌금봉투'], ['baptism', '세례교인 의무금'], ['special', '특별헌금'], ['hoebi', '회비 봉투'], ['ilcheon', '일천번기도']];
  function erQrEnv(r) { return !r.env || r.env === 'common' || r.env === 'monthly' || r.env === 'season'; }
  function erLabel(r) {
    var o = r.opts || {}, who = r.kind === 'couple' ? '부부' : '개인';
    if (r.env === 'season') return (seName(o.item) || '절기헌금') + ' · ' + who;
    if (r.env === 'hoebi') return (r.org || '') + ' 회비';
    if (r.env === 'monthly') return '월정 ' + (o.item || '') + ' · ' + who;
    if (r.env === 'baptism') return '세례교인 의무금' + (o.jik ? ' · ' + o.jik : '');
    if (r.env === 'special') return '특별헌금 · ' + who;
    if (r.env === 'ilcheon') return '일천번기도';
    return '감사헌금 · ' + who;
  }
  var erTpl = {};
  function erTemplate(env) {
    var f = env === 'sschool' || ER_ENVS.some(function (x) { return x[0] === env; }) ? env : 'common';
    if (erTpl[f]) return Promise.resolve(erTpl[f]);
    return fetch('data/envelopes/' + f + '.html', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('봉투 시안을 불러오지 못했습니다(' + r.status + ')'); return r.text(); }).then(function (t) { erTpl[f] = t; return t; });
  }
  function erQrDiv(doc, qr, code, mm) {
    var q = qr(0, 'M'); q.addData(code); q.make();
    var d = doc.createElement('div'); d.className = 'qrp';
    d.style.cssText = 'width:' + mm + 'mm;height:' + mm + 'mm;flex:none';
    d.innerHTML = q.createSvgTag({ cellSize: 2, margin: 0, scalable: true });
    var sv = d.querySelector('svg'); if (sv) { sv.setAttribute('width', '100%'); sv.setAttribute('height', '100%'); }
    return d;
  }
  function erYear(s, batch) {
    var y = String(erUseYear(batch) % 100), yb = s.querySelectorAll('.title .boxes i, .boxes.yr i');
    if (yb.length === 2) { yb[0].textContent = y.charAt(0); yb[1].textContent = y.charAt(1); Array.prototype.forEach.call(yb, function (i) { i.classList.add('fill'); }); }
  }
  // 일천번 기도제목 · 말씀이 길면 글씨를 조금 줄여 한 장에 담는다
  function icFit(s) { Array.prototype.forEach.call(s.querySelectorAll('.ic-t, .ic-v'), function (x) { if (x.textContent.length > 55) x.style.fontSize = '3.6mm'; }); }
  function erText(s, sel, v) { var x = s.querySelector(sel); if (x && v) x.textContent = v; }
  // 봉투 한 장에 이름(공용 · 월정은 QR 도) 넣기 — 「모든 봉투는 개인의 이름이 생성될 수 있어야 합니다」(2026-12-07 담임목사)
  //   신청 · 일괄 제작 · 「헌금봉투 인쇄」가 모두 이 함수를 쓴다.
  // 「이름을 기록하는데 배우자가 기록되지 않으면 봉투에 배우자 란이 없어야」(2026-12-07 담임목사). 빈 봉투에는 그대로 둔다.
  function erDropRow(box) { var row = box && box.closest('.row'); if (row) row.parentNode.removeChild(row); }
  function erNames(doc, s, env, n1, n2, qr, code) {
    if (!n1) return;
    if (env === 'hoebi') { erText(s, '.hb-name', n1); }   // 회비 봉투는 이름에 네모칸이 없다(2027-01-01 담임목사)
    else if (env === 'baptism') { erFill(s.querySelector('.nb'), n1); }
    else if (env === 'special') { var nb = s.querySelectorAll('.row .nb'); erFill(nb[0], n1); if (n2) erFill(nb[1], n2); else erDropRow(nb[1]); }
    else if (env === 'ilcheon') { erText(s, '.ic-name', n1); }
    else if (env === 'monthly') {
      var stk = s.querySelector('.stk');
      if (stk) {
        stk.innerHTML = '';
        stk.style.cssText += ';flex-direction:row;gap:5mm;border-style:solid;border-width:.3mm;color:#111';
        var nm = doc.createElement('div'); nm.className = 'stk-nm';
        [n1, n2].forEach(function (n) { if (!n) return; var l = doc.createElement('div'); l.textContent = n; nm.appendChild(l); });
        stk.appendChild(nm);
        if (code) stk.appendChild(erQrDiv(doc, qr, code, 28));
      }
    } else {
      var rows = s.querySelectorAll('.who .rows .row .boxes');
      erFill(rows[0], n1); if (n2) erFill(rows[1], n2); else erDropRow(rows[1]);
      if (code) {
        var d = erQrDiv(doc, qr, code, 24); d.style.cssText += ';align-self:center;margin-left:auto;margin-right:1mm';
        var who = s.querySelector('.who'); if (who) who.appendChild(d);
      }
    }
  }
  // 회비 봉투의 연도: 보통은 넣지 않고, 「연도 넣기」를 고른 때만 네모칸 없이 글자로(2027-01-01 담임목사 "연도도 네모칸 빼고", 넣을지는 선택). 컴퓨터마다 저장
  function hbYearOn() { try { return localStorage.getItem('finEnvHbYear') === '1'; } catch (e) { return false; } }
  function hbYear(s, y) { if (hbYearOn() && y) erText(s, '.hb-yr', y + '년'); }
  function hbYearBox(id) { return '<label style="display:inline-flex;align-items:center;gap:5px;border:1px solid #ddd;padding:5px 10px"><input type="checkbox" id="' + id + '" style="width:auto"' + (hbYearOn() ? ' checked' : '') + '><b>연도 넣기</b></label>'; }
  function hbYearWire(el, after) { if (el) el.onchange = function () { try { localStorage.setItem('finEnvHbYear', el.checked ? '1' : '0'); } catch (e) { /* 저장 못 함 */ } if (after) after(); }; }
  function hbFit(s, org) { var b = (org || '').length > 4 && s.querySelector('.band'); if (b) b.style.cssText += ';font-size:7mm;letter-spacing:1mm'; }   // 긴 기관 이름(구제선교위원회)도 한 줄에
  // 신청 한 건 → 채운 봉투 한 장(DOM)
  function erSheet(doc, sheets, r, env, qr, code) {
    var o = r.opts || {}, eo = envOpts(), base = sheets[0];
    if (env === 'monthly' && o.item) {
      base = sheets.filter(function (x) { var it = x.querySelector('.title .it'); return it && it.textContent.trim() === o.item; })[0];
      if (!base) throw new Error('「' + o.item + '」 봉투 시안이 아직 새로 받아지지 않았습니다. 화면을 새로고침한 뒤 다시 인쇄해 주세요.');   // 다른 항목 봉투에 이름이 찍혀 나가지 않게
    }
    var s = base.cloneNode(true);
    erNames(doc, s, env, r.name1, r.kind === 'couple' ? r.name2 : '', qr, code);
    if (env === 'season') {
      seasonOnly(s, o.item);
    } else if (env === 'hoebi') {
      if (r.org === '') { var ho = s.querySelector('.hb-org'); if (ho) ho.parentNode.removeChild(ho); } else erText(s, '.hb-org', r.org);
      hbFit(s, r.org);
      hbYear(s, erUseYear(r.batch));
    } else if (env === 'monthly') {
      erYear(s, r.batch);
    } else if (env === 'baptism') {
      var ln = s.querySelector('.jik .ln'); if (ln && o.jik) { ln.textContent = o.jik; ln.classList.add('fill'); }
      erText(s, '.fee .v', won(eo.fee));
    } else if (env === 'special') {
      erText(s, '.sp-t', eo.sp.t); erText(s, '.sp-goal', won(eo.sp.goal)); erText(s, '.sp-per', eo.sp.per);
      if (!eo.sp.per) { var w = s.querySelector('.sp-perw'); if (w) w.style.display = 'none'; }
      if (eo.sp.t && eo.sp.t.length > 10) { var t = s.querySelector('.spt'); if (t) t.style.fontSize = '6.6mm'; }
    } else if (env === 'ilcheon') {
      erText(s, '.ic-t', o.t); erText(s, '.ic-per', o.per); erText(s, '.ic-v', o.v); icFit(s);
    }
    return s;
  }
  // 같은 봉투 신청들 → 인쇄할 한 문서(html). 봉투마다 글꼴 · 칸 모양이 달라 종류별로 따로 인쇄한다.
  function erBuild(reqs, env) {
    return Promise.all([erTemplate(env), reqs.some(function (r) { return r.name1 && erQrEnv(r); }) ? qrLib() : null]).then(function (a) {
      var qr = a[1], doc = new DOMParser().parseFromString(a[0], 'text/html');
      var sheets = Array.prototype.slice.call(doc.querySelectorAll('.sheet'));
      sheets.forEach(function (x) { x.parentNode.removeChild(x); });
      var n = 0;
      return reqs.reduce(function (p, r) {
        return p.then(function () { return erQrEnv(r) ? erPayload(r) : null; }).then(function (code) {
          var s = erSheet(doc, sheets, r, env, qr, code), k = r.qty || 1;
          for (var i = 0; i < k; i++) { doc.body.appendChild(s.cloneNode(true)); n++; }
        });
      }, Promise.resolve()).then(function () {
        var css = doc.createElement('style'); css.textContent = '.sheet{page-break-after:always}.sheet:last-child{page-break-after:auto}'; doc.head.appendChild(css);
        return { html: '<!DOCTYPE html>\n' + doc.documentElement.outerHTML, count: n };
      });
    });
  }
  function erPrint(html, done) {
    var old = document.getElementById('er_printframe'); if (old) old.remove();
    var f = document.createElement('iframe'); f.id = 'er_printframe';
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    document.body.appendChild(f);
    f.onload = function () {
      var w = f.contentWindow, fonts = w.document.fonts && w.document.fonts.ready ? w.document.fonts.ready : Promise.resolve();
      Promise.race([fonts, new Promise(function (ok) { setTimeout(ok, 2500); })]).then(function () { setTimeout(function () { w.focus(); w.print(); if (done) setTimeout(done, 400); }, 300); });
    };
    f.srcdoc = flipHtml(html);
  }
  function envreq(panel) {
    var st = { all: false, batch: '', sel: {} };
    function load() {
      C.loading(panel);
      C.call('listEnvReqs', {}).then(function (r) { draw(r.rows || []); }).catch(function (e) {
        panel.innerHTML = C.msgCard('불러오지 못했습니다', /fin_env_reqs|schema cache|404/.test(e.message) ? '봉투 신청 표가 아직 없습니다(SQL 20261207_1000 실행 전).' : C.esc(e.message));
      });
    }
    function draw(all) {
      var batches = []; all.forEach(function (x) { if (batches.indexOf(x.batch) < 0) batches.push(x.batch); }); batches.sort().reverse();
      var rows = all.filter(function (x) { return (st.all || x.status === 'open') && (!st.batch || x.batch === st.batch); });
      var nOpen = all.filter(function (x) { return x.status === 'open'; }).length;
      var people = {}; rows.forEach(function (x) { people[x.id] = erQrEnv(x) ? erPeople(x) : null; });
      panel.innerHTML = card('<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px"><h3 style="margin:0">감사헌금 봉투 신청</h3>' +
        '<span style="color:#898885;font-size:.88rem">인쇄 기다림 <b style="color:#C62828">' + nOpen + '</b>건</span>' +
        '<select id="er_b" style="margin-left:auto;padding:4px 6px"><option value="">모든 마감 달</option>' + batches.map(function (b) { return '<option value="' + C.esc(b) + '"' + (b === st.batch ? ' selected' : '') + '>' + C.esc(erBatchText(b)) + '</option>'; }).join('') + '</select>' +
        '<label style="font-size:.85rem"><input type="checkbox" id="er_all"' + (st.all ? ' checked' : '') + ' style="width:auto"> 지난 신청(기록)도 보기</label></div>' +
        help('성도님이 교회행정 ▸ 감사헌금 봉투 신청 · 대시보드에서 올린 것입니다. <b>매월 25일 마감 · 다음 달 둘째 주 배포.</b> 고른 신청을 「인쇄」하면 이름 · 신청 내용이 들어가 장수만큼 나옵니다(감사헌금 · 월정 봉투에는 교적과 연결된 QR 도). 세례교인 금액 · 특별헌금 목적은 「헌금봉투 인쇄」에서 저장한 값을 씁니다. 프린터는 다목적 트레이 · 봉투(사용자 정의 105×220mm) · 여백 없음 · 배율 100%. 지난 신청은 「다시 뽑기」로 바로 뽑습니다.') +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0 6px"><button class="btn btn-solid" id="er_print">🖨 고른 신청 인쇄</button>' + flipBox('er_flip') + '<span class="fin-msg" id="er_msg"></span></div>' +
        (rows.length ? '<div style="overflow:auto"><table class="fin-table"><thead><tr><th><input type="checkbox" id="er_ck" style="width:auto"></th><th>신청일</th><th>마감</th><th>신청자</th><th>봉투</th><th>이름</th><th class="num">장수</th><th>QR</th><th>상태 · 답</th><th></th></tr></thead><tbody>' +
          rows.map(function (x) {
            var s = ER_ST[x.status] || [x.status, '#555'], p = people[x.id];
            var qr = !erQrEnv(x) ? '<small style="color:#898885">—</small>' : (p && p.a ? '<span style="color:#2E7D32">✓</span>' + (x.kind === 'couple' && !(p.b && p.b.key) ? '<small style="color:#B26A00"> 배우자 없음</small>' : '') : '<small style="color:#C62828">교적에 없음(이름만)</small>');
            return '<tr><td><input type="checkbox" data-sel="' + x.id + '"' + (st.sel[x.id] ? ' checked' : '') + ' style="width:auto"></td>' +
              '<td style="white-space:nowrap">' + C.esc(String(x.created_at).slice(0, 10)) + '</td><td style="white-space:nowrap">' + C.esc(String(x.batch).replace('-', '.')) + '</td>' +
              '<td>' + C.esc(x.requester_name || '') + '</td><td>' + C.esc(erLabel(x)) + '</td>' +
              '<td>' + C.esc(x.name1 + (x.name2 ? ' · ' + x.name2 : '')) + '</td><td class="num">' + x.qty + '</td><td>' + qr + '</td>' +
              '<td style="white-space:normal;max-width:200px"><b style="color:' + s[1] + '">' + s[0] + '</b>' + (x.memo ? '<br><small>신청: ' + C.esc(x.memo) + '</small>' : '') + (x.reply ? '<br><small>답: ' + C.esc(x.reply) + '</small>' : '') + '</td>' +
              '<td style="white-space:nowrap"><button class="btn btn-line" style="padding:3px 9px;font-size:.78rem" data-pr="' + x.id + '">' + (x.status === 'open' ? '인쇄' : '다시 뽑기') + '</button> ' +
              (x.status === 'printed' ? '<button class="btn btn-solid" style="padding:3px 9px;font-size:.78rem" data-st="done" data-id="' + x.id + '">나눠 줌</button> ' : '') +
              (x.status === 'open' ? '<button class="btn btn-line" style="padding:3px 9px;font-size:.78rem" data-st="rejected" data-id="' + x.id + '">반려</button>' : '<button class="btn btn-line" style="padding:3px 9px;font-size:.78rem" data-st="open" data-id="' + x.id + '">다시 열기</button>') + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<p style="margin:10px 0 0">' + (st.all ? '신청이 없습니다.' : '인쇄 기다리는 신청이 없습니다.') + '</p>'));
      flipWire($(panel, '#er_flip'));
      $(panel, '#er_all').onchange = function (e) { st.all = e.target.checked; draw(all); };
      $(panel, '#er_b').onchange = function (e) { st.batch = e.target.value; draw(all); };
      var ck = $(panel, '#er_ck'); if (ck) ck.onchange = function () { rows.forEach(function (x) { st.sel[x.id] = ck.checked; }); draw(all); };
      $$(panel, '[data-sel]').forEach(function (c) { c.onchange = function () { st.sel[c.dataset.sel] = c.checked; }; });
      function go(list) {
        var msg = $(panel, '#er_msg');
        if (!list.length) { msg.textContent = '인쇄할 신청을 고르십시오.'; msg.style.color = '#C62828'; return; }
        msg.style.color = ''; msg.textContent = '봉투 만드는 중…';
        var groups = ER_ENVS.map(function (g) { return { env: g[0], name: g[1], list: list.filter(function (x) { return (x.env || 'common') === g[0]; }) }; }).filter(function (g) { return g.list.length; });
        function after() {
          var open = list.filter(function (x) { return x.status === 'open'; });
          if (!open.length || !confirm('인쇄가 끝났으면 ' + open.length + '건을 「인쇄됨」으로 표시할까요?\n(성도님 화면에 「인쇄됨」으로 보입니다)')) return;
          Promise.all(open.map(function (x) { return C.call('handleEnvReq', { id: x.id, status: 'printed', reply: '' }); })).then(function () { st.sel = {}; load(); }, function (e) { alert('표시하지 못했습니다: ' + e.message); });
        }
        (function next(i) {
          if (i >= groups.length) { after(); return; }
          var g = groups[i];
          if (i > 0 && !confirm('이어서 「' + g.name + '」를 인쇄합니다. 프린터에 그 봉투를 넣고 「확인」을 누르세요.')) { after(); return; }
          erBuild(g.list, g.env).then(function (r) {
            msg.textContent = g.name + ' ' + r.count + '장 — 인쇄 창이 열렸습니다.';
            erPrint(r.html, function () { next(i + 1); });
          }).catch(function (e) { msg.textContent = e.message; msg.style.color = '#C62828'; });
        })(0);
      }
      $(panel, '#er_print').onclick = function () { go(all.filter(function (x) { return st.sel[x.id]; })); };
      $$(panel, '[data-pr]').forEach(function (b) { b.onclick = function () { go(all.filter(function (x) { return String(x.id) === b.dataset.pr; })); }; });
      $$(panel, '[data-st]').forEach(function (b) {
        b.onclick = function () {
          var stt = b.dataset.st, def = stt === 'done' ? '' : (stt === 'rejected' ? '' : '');
          var reply = stt === 'open' ? '' : prompt(stt === 'rejected' ? '반려하는 까닭을 적어 주세요(성도님 화면에 보입니다).' : '성도님께 남길 말(없으면 비워 두세요).', def);
          if (reply == null) return;
          C.call('handleEnvReq', { id: b.dataset.id, status: stt, reply: reply }).then(load, function (e) { alert('바꾸지 못했습니다: ' + e.message); });
        };
      });
    }
    load();
  }

  // ====================================================================
  //  봉투 일괄 인쇄(「헌금봉투 인쇄」의 검은 칸, 예전 「연말 봉투 일괄 제작」) (2026-12-07 담임목사)
  //   "연말이 되면 봉투를 일괄 제작 할 수 있도록. 십일조, 건축, 선교, 권사회, 여전도회, 구제선교위원회 등은 각자 개인 명의로 된 봉투를
  //    일괄 프린트. 교적을 토대로 봉투를 제작하고, 선택을 통해 수정 삭제 할 수 있도록"
  //   교적에서 명단을 만들고 → 고치고 · 빼고 · 더한 뒤 「명단 저장」(app_settings fin_env_bulk, 재정 권한만 읽음) → 이름 · QR 넣어 한 번에 인쇄.
  function ebIn(re) { return function (m) { return re.test((m.belong || '') + ' ' + (m.group || '')); }; }
  var EB_KINDS = [
    { k: 'tithe', t: '십일조', env: 'monthly', item: '십일조', pair: true },
    { k: 'build', t: '건축헌금', env: 'monthly', item: '건축헌금', pair: true },
    { k: 'mission', t: '선교헌금', env: 'monthly', item: '선교헌금', each: true },
    { k: 'car', t: '차량헌금', env: 'monthly', item: '차량헌금', each: true },
    // 회비: 「권사회 · 여전도회 · 구제선교회 클릭을 하면 그 명단이 나오든지 … 빈 봉투 인쇄라든지 선택」(2027-01-01 담임목사)
    { k: 'h1', t: '권사회', env: 'hoebi', org: '권사회', pick: function (m) { return /권사/.test(m.role || '') && !/남/.test(m.sex || ''); } },
    { k: 'h3', t: '여전도회', env: 'hoebi', org: '여전도회', pick: ebIn(/여전도/) },
    { k: 'h2', t: '남전도회', env: 'hoebi', org: '남전도회', pick: ebIn(/남전도/) },
    { k: 'h4', t: '구제선교위원회', env: 'hoebi', org: '구제선교위원회', pick: ebIn(/구제/) },
    { k: 'h5', t: '안수집사회', env: 'hoebi', org: '안수집사회', pick: function (m) { return /안수집사/.test(m.role || ''); } },
    { k: 'h6', t: '청년회', env: 'hoebi', org: '청년회', pick: ebIn(/청년/) },
    { k: 'h7', t: '성가대', env: 'hoebi', org: '성가대', pick: ebIn(/성가대|찬양대/) },
    { k: 'h0', t: '다른 기관 · 이름 없음', env: 'hoebi', org: '', blank: true }   // 비우면 제목이 「회비」만
  ];
  function ebGone(m) { return /이명|별세|소천|사망|제적|타교/.test(m.status || ''); }
  function ebName(x) { return String(x || '').replace(/\s/g, ''); }
  // 교적 → 명단. 부부 봉투는 세대주 · 배우자를 한 줄로(스티커와 같은 짝 찾기), 개인 봉투는 조건에 맞는 사람마다 한 줄.
  function ebFromRegistry(kind) {
    var all = (C.M.members || []).filter(function (m) { return m && m.name && !ebGone(m); });
    var q = kind.qty || 1, out = [], seen = {};
    // 선교헌금 · 차량헌금은 개인 봉투(2027-01-01 담임목사) — 부부 명단을 만든 뒤 한 분씩 나눈다
    if (kind.each) {
      ebFromRegistry({ pair: true }).forEach(function (r) {
        out.push({ id: r.id, n1: r.n1, n2: '', q: q });
        if (r.n2) out.push({ id: r.id2 || '', n1: r.n2, n2: '', q: q });
      });
      return out;
    }
    var sorted = all.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ko'); });
    if (!kind.pair) return sorted.filter(kind.pick).map(function (m) { return { id: m.id || '', n1: ebName(m.name), n2: '', q: q }; });
    var heads = sorted.filter(function (m) { return /^(신앙)?세대주$/.test(m.rel || ''); });
    var rest = sorted.filter(function (m) { return heads.indexOf(m) < 0 && (/^배우자$/.test(m.rel || '') || !m.head || m.head === m.name); });
    heads.concat(rest).forEach(function (m) {
      var key = m.id || m.key || m.name; if (seen[key]) return;
      var sp = window.FinSticker && window.FinSticker._t.spouseOf(all, m);
      seen[key] = 1; if (sp) seen[sp.id || sp.key || sp.name] = 1;
      out.push({ id: m.id || '', id2: sp && sp.id || '', n1: ebName(m.name), n2: sp ? ebName(sp.name) : '', q: q });
    });
    return out.sort(function (a, b) { return a.n1.localeCompare(b.n1, 'ko'); });
  }
  // 명단 한 줄 → 인쇄 신청 모양. 교적 번호로 사람을 정확히 맞춰 QR 을 넣는다(동명이인도).
  function ebReq(kind, row, year) {
    var all = C.M.members || [];
    function byName(n) { var h = all.filter(function (m) { return ebName(m.name) === n; }); return h.length === 1 ? h[0] : null; }
    var a = row.id ? all.filter(function (m) { return String(m.id) === String(row.id) && ebName(m.name) === row.n1; })[0] : null;
    a = a || byName(row.n1);
    var b = null;
    if (kind.pair && row.n2) { var sp = a && window.FinSticker && window.FinSticker._t.spouseOf(all, a); b = sp && sp.key && ebName(sp.name) === row.n2 ? sp : byName(row.n2); }
    return { env: kind.env, org: kind.org == null ? null : kind.org, opts: kind.item ? { item: kind.item } : {}, kind: kind.pair && row.n2 ? 'couple' : 'single',
      name1: row.n1, name2: row.n2 || null, qty: row.q || 1, batch: year + '-01', _people: { a: a, b: b } };
  }
  function ebGrp(k) { return k === 'build' ? 'tithe' : k === 'car' ? 'mission' : k; }   // 십일조 · 건축헌금은 부부 명단 하나, 선교 · 차량헌금은 개인 명단 하나(2027-01-01 담임목사)
  // 「헌금봉투 인쇄」의 검은 칸 화면. onDraw(명단, 연도): 칸에 줄 수를 다시 적게 한다. 돌려주는 go(봉투)로 봉투를 바꾼다('' = 회비, 보던 기관).
  function envbulk(panel, onDraw) {
    var now = new Date(), all = (C.M.members || []);
    var st = { k: 'tithe', year: now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear(), sel: {}, find: '', dirty: false, blank: 10, org: 'h1', hx: '' };
    var store = json('fin_env_bulk', {});
    function K() { return EB_KINDS.filter(function (x) { return x.k === st.k; })[0]; }
    var grp = ebGrp;
    function key() { return st.year + '|' + grp(st.k); }
    function list() { return store[key()] || []; }
    function set(rows) { store[key()] = rows; st.dirty = true; }
    function draw(note) {
      // 체크 · 고치기 때 화면을 다시 그려도 보던 자리 · 고르던 칸을 그대로 둔다(2026-12-07 담임목사: "체크를 하면 화면이 위로 올라갑니다")
      var box = $(panel, '#eb_list'), top = box && box.dataset.key === key() ? box.scrollTop : 0, wx = window.scrollX, wy = window.scrollY;
      var act = document.activeElement, sel = '';
      if (act && panel.contains(act)) sel = act.dataset.sel != null ? '[data-sel="' + act.dataset.sel + '"]' : act.dataset.f ? '[data-f="' + act.dataset.f + '"][data-i="' + act.dataset.i + '"]' : act.id === 'eb_ck' ? '#eb_ck' : '';
      var kind = K(), rows = list(), has = !!store[key()], hb = kind.env === 'hoebi';
      var sheets = rows.reduce(function (s, r) { return s + (r.q || 1); }, 0);
      var selN = rows.filter(function (r, i) { return st.sel[i]; }).length;
      var makeBtn = hb && rows.length ? '' : '<button class="btn btn-line" id="eb_make" style="padding:5px 12px">' + (has && !hb ? '교적에서 다시 만들기' : '교적에서 명단 만들기') + '</button>';
      var yearBox = '<label><b>연도</b> <input id="eb_y" type="number" min="2026" max="2099" value="' + st.year + '" style="width:80px;padding:4px 6px"></label>';
      panel.innerHTML = (hb ?
        card('<h3 style="margin:0 0 6px">회비 봉투</h3>' + help('발행 기관을 누른 뒤 이름 없는 빈 봉투나 명단을 골라 인쇄하십시오.') +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' + EB_KINDS.filter(function (x) { return x.env === 'hoebi'; }).map(function (x) {
            var n = (store[st.year + '|' + x.k] || []).length, on = x.k === st.k;
            return '<button type="button" data-org="' + x.k + '" aria-pressed="' + on + '" style="font:inherit;font-weight:700;cursor:pointer;padding:10px 16px;border:1px solid ' + (on ? '#A33A2A;background:#A33A2A;color:#fff' : '#111;background:#fff;color:#111') + '">' + C.esc(x.t) + (n ? ' (' + n + '명)' : '') + '</button>';
          }).join('') + '</div><div style="margin-top:10px">' + yearBox + '</div>') +
        card('<b>빈 봉투 인쇄</b><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:8px">' +
          (kind.blank ? '<label>기관 <input id="eb_hx" value="' + C.esc(st.hx) + '" maxlength="10" placeholder="비우면 「회비」만" style="width:150px;padding:6px 8px"></label>' : '') +
          '<label>수량 <input id="eb_bn" type="number" min="1" max="300" value="' + st.blank + '" style="width:80px;padding:6px 8px;font-size:1.05rem"> 장</label>' + hbYearBox('eb_hy') +
          '<button class="btn btn-solid" id="eb_blank">🖨 빈 봉투 인쇄</button><span class="fin-msg" id="eb_bmsg"></span></div>' +
          (kind.blank ? '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px">' + flipBox('eb_flip') + '</div>' : '') +
          help('이름 칸을 비운 봉투가 수량만큼 나옵니다. 받은 분이 직접 적습니다.')) :
        card('<h3 style="margin:0 0 6px">일괄 인쇄: ' + C.esc(kind.t) + '</h3>' +
          help('명단대로 이름과 QR 을 넣어 인쇄합니다. 이름 · 장수를 고치고 필요 없는 줄은 체크해서 빼십시오. 「명단 저장」을 하면 다음에 그대로 불러옵니다.') +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px">' + yearBox + makeBtn + '</div>' +
          help(kind.each ? '<b>선교헌금 · 차량헌금은 같은 개인 명단</b>을 씁니다. 부부도 한 분씩 한 줄이고, 한 곳에서 고치면 둘 다에 적용됩니다.' : '<b>십일조 · 건축헌금은 같은 부부 명단</b>을 씁니다. 한 곳에서 고치면 둘 다에 적용됩니다. 선교헌금 · 차량헌금은 개인 명단이 따로 있습니다.'))) +
        (kind.blank ? '' :
        card((hb ? '<div style="margin-bottom:8px"><b>' + C.esc(kind.t) + ' 명단으로 일괄 인쇄</b></div>' : '') + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' + (hb ? makeBtn : '') +
          '<input id="eb_find" list="eb_names" placeholder="교적에서 이름 찾아 추가" value="' + C.esc(st.find) + '" style="width:190px;padding:5px 8px"><datalist id="eb_names">' +
          all.map(function (m) { return '<option value="' + C.esc(m.name) + '">' + C.esc((m.role || '') + (m.head ? ' · ' + m.head + ' 가정' : '')) + '</option>'; }).join('') + '</datalist>' +
          '<button class="btn btn-line" id="eb_add" style="padding:5px 12px">+ 추가</button>' +
          '<button class="btn btn-line" id="eb_del" style="padding:5px 12px;color:#A33A2A">고른 줄 빼기' + (selN ? ' (' + selN + ')' : '') + '</button>' +
          '<button class="btn btn-line" id="eb_save" style="padding:5px 12px">💾 명단 저장' + (st.dirty ? ' *' : '') + '</button>' +
          '<span style="margin-left:auto;color:#898885;font-size:.88rem">' + rows.length + '줄 · 봉투 <b style="color:#111">' + sheets + '</b>장</span></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0 4px"><button class="btn btn-solid" id="eb_print">🖨 ' + (selN ? '고른 ' + selN + '줄 인쇄' : '전체 인쇄') + '</button>' + flipBox('eb_flip') + '<span class="fin-msg" id="eb_msg">' + C.esc(note || '') + '</span></div>' +
          (rows.length ? '<div id="eb_list" data-key="' + key() + '" style="overflow:auto;max-height:560px"><table class="fin-table"><thead><tr><th><input type="checkbox" id="eb_ck" style="width:auto"' + (selN === rows.length ? ' checked' : '') + '></th><th>번호</th><th>이름</th>' + (kind.pair ? '<th>배우자</th>' : '') + '<th>장수</th><th>교적 · QR</th></tr></thead><tbody>' +
            rows.map(function (r, i) {
              var p = ebReq(kind, r, st.year)._people;
              var mark = !p.a ? '<small style="color:#C62828">교적에 없음(이름만)</small>' : '<span style="color:#2E7D32">✓</span>' + (kind.pair && r.n2 && !p.b ? '<small style="color:#B26A00"> 배우자 교적 없음</small>' : '');
              return '<tr><td><input type="checkbox" data-sel="' + i + '"' + (st.sel[i] ? ' checked' : '') + ' style="width:auto"></td><td>' + (i + 1) + '</td>' +
                '<td><input data-f="n1" data-i="' + i + '" value="' + C.esc(r.n1) + '" maxlength="8" style="width:100px;padding:3px 6px"></td>' +
                (kind.pair ? '<td><input data-f="n2" data-i="' + i + '" value="' + C.esc(r.n2 || '') + '" maxlength="8" style="width:100px;padding:3px 6px"></td>' : '') +
                '<td><input data-f="q" data-i="' + i + '" type="number" min="1" max="200" value="' + (r.q || 1) + '" style="width:66px;padding:3px 6px"></td><td>' + mark + '</td></tr>';
            }).join('') + '</tbody></table></div>' :
            '<p style="margin:10px 0 0;color:#898885">' + (has ? '교적에서 맞는 분을 찾지 못했습니다. 위에서 이름을 찾아 추가하십시오(회비 명단은 교적의 직책 · 소속그룹을 보고 만듭니다).' : '아직 명단이 없습니다. 「교적에서 명단 만들기」를 누르십시오.') + '</p>')));
      wire();
      onDraw(store, st.year);
      var nb = $(panel, '#eb_list'); if (nb) nb.scrollTop = top;
      var f = sel && $(panel, sel); if (f) f.focus({ preventScroll: true });
      window.scrollTo(wx, wy);
    }
    function msg(t, bad) { var m = $(panel, '#eb_msg'); if (m) { m.textContent = t; m.style.color = bad ? '#C62828' : ''; } }
    function wire() {
      var kind = K();
      flipWire($(panel, '#eb_flip')); hbYearWire($(panel, '#eb_hy'));
      $(panel, '#eb_y').onchange = function (e) { st.year = Number(e.target.value) || st.year; st.sel = {}; draw(); };
      $$(panel, '[data-org]').forEach(function (b) { b.onclick = function () { go(b.getAttribute('data-org')); }; });
      var hx = $(panel, '#eb_hx'); if (hx) hx.oninput = function () { st.hx = hx.value.trim(); };
      if (!kind.blank) wireList(kind);
      if (kind.env === 'hoebi') wireBlank(kind);
    }
    function wireList(kind) {
      var mk = $(panel, '#eb_make'); if (mk) mk.onclick = function () {
        if (list().length && !confirm('지금 명단' + (grp(st.k) === 'tithe' ? '(십일조 · 건축 공통)' : grp(st.k) === 'mission' ? '(선교 · 차량 공통)' : '') + '을 교적 내용으로 새로 바꿀까요? 고치거나 더한 줄은 없어집니다.')) return;
        set(ebFromRegistry(kind)); st.sel = {}; draw('교적에서 ' + list().length + '줄을 만들었습니다. 확인한 뒤 「명단 저장」을 누르십시오.');
      };
      $(panel, '#eb_find').oninput = function (e) { st.find = e.target.value; };
      $(panel, '#eb_add').onclick = function () {
        var n = ebName(st.find); if (!n) { msg('추가할 이름을 적으십시오.', true); return; }
        var h = all.filter(function (m) { return ebName(m.name) === n; }), m = h[0];
        if (h.length > 1 && !confirm('「' + n + '」 이름이 교적에 ' + h.length + '명 있습니다. 첫 번째 분(' + (m.head ? m.head + ' 가정' : m.role || '') + ')을 넣을까요?')) return;
        var sp = kind.pair && m && window.FinSticker && window.FinSticker._t.spouseOf(all, m);
        set(list().concat([{ id: m && m.id || '', n1: n, n2: sp ? ebName(sp.name) : '', q: kind.qty || 1 }])); st.find = ''; draw(n + ' 님을 더했습니다.');
      };
      $(panel, '#eb_del').onclick = function () {
        var n = list().filter(function (r, i) { return st.sel[i]; }).length;
        if (!n) { msg('뺄 줄을 체크하십시오.', true); return; }
        if (!confirm(n + '줄을 명단에서 뺄까요? (교적은 그대로입니다)')) return;
        set(list().filter(function (r, i) { return !st.sel[i]; })); st.sel = {}; draw(n + '줄을 뺐습니다. 「명단 저장」을 눌러야 남습니다.');
      };
      $(panel, '#eb_save').onclick = function () {
        msg('저장 중…');
        C.saveSetting('fin_env_bulk', JSON.stringify(store)).then(function () { st.dirty = false; draw('저장했습니다.'); }, function (e) { msg('저장하지 못했습니다: ' + e.message, true); });
      };
      var ck = $(panel, '#eb_ck'); if (ck) ck.onchange = function () { list().forEach(function (r, i) { st.sel[i] = ck.checked; }); draw(); };
      $$(panel, '[data-sel]').forEach(function (c) { c.onchange = function () { st.sel[c.dataset.sel] = c.checked; draw(); }; });
      $$(panel, '[data-f]').forEach(function (x) {
        x.onchange = function () {
          var r = list()[x.dataset.i], f = x.dataset.f;
          if (f === 'q') r.q = Math.max(1, Math.min(200, Number(x.value) || 1)); else r[f] = ebName(x.value);
          st.dirty = true; draw();
        };
      });
      $(panel, '#eb_print').onclick = function () {
        var rows = list(), picked = rows.filter(function (r, i) { return st.sel[i]; });
        var go = (picked.length ? picked : rows).filter(function (r) { return r.n1; });
        if (!go.length) { msg('인쇄할 줄이 없습니다.', true); return; }
        var n = go.reduce(function (s, r) { return s + (r.q || 1); }, 0);
        if (n > 20 && !confirm('봉투 ' + n + '장을 인쇄합니다. 다목적 트레이에 봉투를 넣었습니까?')) return;
        msg('봉투 ' + n + '장 만드는 중…');
        erBuild(go.map(function (r) { return ebReq(kind, r, st.year); }), kind.env).then(function (r) {
          msg('봉투 ' + r.count + '장 — 인쇄 창이 열렸습니다.'); erPrint(r.html);
        }).catch(function (e) { msg(e.message, true); });
      };
    }
    function wireBlank(kind) {
      $(panel, '#eb_bn').oninput = function (e) { st.blank = Math.max(1, Math.min(300, Math.floor(Number(e.target.value)) || 1)); };
      $(panel, '#eb_blank').onclick = function () {
        var n = st.blank, m = $(panel, '#eb_bmsg');
        function say(t, bad) { m.textContent = t; m.style.color = bad ? '#C62828' : ''; }
        say('봉투 ' + n + '장 만드는 중…');
        erBuild([{ env: kind.env, org: kind.blank ? st.hx : kind.org, opts: {}, kind: 'single', name1: '', name2: null, qty: n, batch: st.year + '-01', _people: { a: null, b: null } }], kind.env).then(function (r) {
          say('봉투 ' + r.count + '장 — 인쇄 창이 열렸습니다.');
          erPrint(r.html);
        }).catch(function (e) { say(e.message, true); });
      };
    }
    draw();
    // 봉투 바꾸기. 저장 안 한 고침은 store 에 그대로 있다
    function go(k) {
      k = k || st.org;
      if (grp(k) !== grp(st.k)) st.sel = {};
      st.k = k; if (K().env === 'hoebi') st.org = k;
      draw();
    }
    return { go: go };
  }

  var SCREENS = { envreq: envreq, envprint: envprint, items: items, summary: summary, trial: trial, balance: balance, income: income, weekly: weekly, years: years, monthly: monthly, fund: fund, rank: rank, bank: bank, services: services, approval: approval, browser: browser };
  window.FinReports = {
    render: function (kind, panel, ctx) { C = ctx; (SCREENS[kind] || function (p) { p.innerHTML = C.msgCard('화면 없음', kind); })(panel); },
    approvalLine: approvalLine,
    browserAllowed: browserAllowed,
    browserGate: browserGate
  };
})();
