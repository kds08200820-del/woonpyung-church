/* finance.js — 재정관리(오직 스타일): 전표입력·장부관리·결산보고서·예산
 * 콘솔: [finance.js] v20260701di
 */
console.log('[finance.js] v20270101rcp1 (회계 기수 공유·자동 이월·마감·주간 재정보고)');

(function () {
  var root = document.getElementById('finRoot');
  if (!root) return;

  var M = { members: [], accounts: [], services: [], budget: [], vouchers: [], loaded: false };
  var won = function (n) { return (Number(n) || 0).toLocaleString('ko-KR'); };
  var parseNum = function (s) { return Number(String(s == null ? '' : s).replace(/[^\d-]/g, '')) || 0; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var pad2 = function (n) { return ('0' + n).slice(-2); };
  var fmtD = function (d) { return String(d == null ? '' : d).slice(0, 10); }; // 'YYYY-MM-DDT..Z' → 'YYYY-MM-DD'
  var today = function () { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };

  // ── 회계연도 ──
  // 시작 월은 서버 설정(app_settings.fy_start_month)에 둔다 — 모든 기기가 같은 회계 기수를 쓴다.
  // 예전에는 브라우저마다 따로 저장해서 기기에 따라 회계연도 범위와 이월금이 달라졌다.
  // 설정이 아직 없으면 12월(오직 재정의 회계 기수: 12/1 ~ 익년 11/30).
  function fyStartMonth() { var v = Number((M.settings || {}).fy_start_month); return (v >= 1 && v <= 12) ? v : 12; }
  function lastDay(y, m) { return new Date(y, m, 0).getDate(); }
  // 회계연도 명명: 시작월이 8월 이상(하반기)이면 '종료 연도'로 부른다.
  //  예) 시작월 12월 → 2025-12 ~ 2026-11 회계연도는 "2026년도".
  function fyRange(year) {
    var sm = fyStartMonth();
    var startYear = (sm >= 8) ? year - 1 : year;          // 하반기 시작이면 라벨연도-1에서 시작
    var from = startYear + '-' + pad2(sm) + '-01';
    var endY = (sm === 1) ? year : startYear + 1, endM = (sm === 1) ? 12 : sm - 1;
    return { from: from, to: endY + '-' + pad2(endM) + '-' + pad2(lastDay(endY, endM)) };
  }
  function curFY() {
    var d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1, sm = fyStartMonth();
    if (sm === 1) return y;
    if (sm >= 8) return (m >= sm) ? y + 1 : y;             // 하반기 시작 → 종료연도로 명명
    return (m >= sm) ? y : y - 1;
  }
  // 날짜가 속한 회계연도
  function fyOfDate(ds) {
    var y = Number(String(ds).slice(0, 4)), m = Number(String(ds).slice(5, 7)), sm = fyStartMonth();
    if (sm === 1) return y;
    if (sm >= 8) return (m >= sm) ? y + 1 : y;
    return (m >= sm) ? y : y - 1;
  }
  function inFY(x) { var r = fyRange(M.fy), d = String(x['일자']).slice(0, 10); return d >= r.from && d <= r.to; }
  function vouchersFY() { return M.vouchers.filter(inFY); }
  // 기부금영수증(연말정산)은 회계연도가 아니라 귀속연도(달력 1/1 ~ 12/31)로 센다 — 오직 재정·세법과 같다.
  function vouchersTaxYear() { var y = String(M.ry); return M.vouchers.filter(function (x) { return String(x['일자']).slice(0, 4) === y; }); }
  M.fy = curFY();
  // 영수증의 귀속연도는 회계 기수와 따로 고른다(2026-12-24): 상반기에는 지난해, 하반기에는 올해가 먼저 나온다
  M.ry = (function () { var d = new Date(); return d.getFullYear() - (d.getMonth() < 6 ? 1 : 0); })();
  // 지출 계정 표시: 항-목 (예: 전도비-선물비). 저장·집계는 목(계정명) 그대로.
  function expHang(name) { for (var i = 0; i < M.accounts.length; i++) { var a = M.accounts[i]; if (String(a['구분']) === '지출' && a['계정명'] === name) return a['분류'] || a['상위'] || ''; } return ''; }
  function accLabelExp(name) { var h = expHang(name); return (h && h !== '(미분류)') ? (h + '-' + name) : name; }
  // 감사 표기(입력자·수정자/수정일시). 화면 확인용 — 출력물에는 표기하지 않음.
  function dtMin(d) { if (!d) return ''; var s = String(d); return s.slice(0, 10) + (s.length > 10 ? ' ' + s.slice(11, 16) : ''); }
  // 2026-11-30 담임목사: 입력/수정(입력자 계정 번호)은 화면에 보일 필요 없음 — 목록·수정 창에서 뺌. DB 감사 기록은 그대로.
  function auditText(x) {
    var s = x['입력자'] ? ('입력: ' + esc(x['입력자'])) : '';
    if (x['수정자'] || x['수정일']) s += (s ? ' · ' : '') + '<span style="color:#A33A2A">수정: ' + esc(x['수정자'] || '') + (x['수정일'] ? ' (' + esc(dtMin(x['수정일'])) + ')' : '') + '</span>';
    return s || '—';
  }

  // ── 재정 수정 기록 · 온라인 표시 (2026-12-13 담임목사) ──
  //   "재정 입력 시 수정을 하면 수정 한 로그 기록이 옆에 남아야 합니다. 누가 언제 수정 했는지."
  //   → 고친 전표 옆에 「고침 · 이름 · 시각」(DB 가 적는 것, supabase/20261213_1530_fin_edit_log.sql). 누르면 무엇을 어떻게 고쳤는지.
  //     목록 위 「고친 · 지운 기록」 = 그날 넣고 · 고치고 · 지운 것 전부(지운 전표는 목록에 없으므로 여기서 본다).
  //   "엑셀로 온라인 입력을 했다면 이에 대한 표기가 … 온라인으로 표기를 해든지 색으로 구분" → 수단 칸에 「온라인」(파란 글씨) · 줄 바탕색, 어디서 넣었는지(엑셀 · 은행 파일 · 봉투)
  function isOnline(x) { return /통장|온라인|계좌|이체/.test(String(x['수단'] || '')); }
  // 농협 거래내역(모바일헌금 집금내역)으로 넣은 헌금 — 수단은 늘 온라인(2026-12-13 담임목사: "무조건 온라인으로 잡아야 합니다", DB 도 같은 규칙)
  function isBankV(x) { return String(x['구분']) !== '지출' && (x['출처'] === 'bank' || /^모바일 입금/.test(String(x['적요'] || ''))); }
  function srcLabel(x) {
    var s = String(x['출처'] || ''), m = String(x['적요'] || '');
    if (s === 'excel') return '엑셀'; if (s === 'bank') return '은행 파일'; if (s === 'envelope') return '봉투';
    if (/^봉투 스캔/.test(m)) return '봉투'; if (/^모바일 입금/.test(m)) return '은행 파일';
    return '';
  }
  function methodCell(x) {
    var src = srcLabel(x);
    return (isOnline(x) ? '<span class="fin-mt on">온라인</span>' : '<span class="fin-mt">현금</span>') + (src ? ' <small class="fin-src">' + esc(src) + '</small>' : '');
  }
  function onlSum(list) {
    var on = 0, onN = 0, ca = 0, caN = 0;
    list.forEach(function (x) { var a = Number(x['금액']) || 0; if (isOnline(x)) { on += a; onN++; } else { ca += a; caN++; } });
    return '<div style="font-size:.84rem;color:#565552;margin:-2px 0 8px">현금 ' + caN + '건 · ' + won(ca) + '원 &nbsp;|&nbsp; <span class="fin-mt on">온라인</span> ' + onN + '건 · ' + won(on) + '원 <span style="color:#A7A6A3">(파란 바탕 줄 = 온라인)</span></div>';
  }
  function mdHm(d) { if (!d) return ''; var t = new Date(d); if (isNaN(t)) return String(d).slice(5, 16); function p(n) { return (n < 10 ? '0' : '') + n; } return p(t.getMonth() + 1) + '.' + p(t.getDate()) + ' ' + p(t.getHours()) + ':' + p(t.getMinutes()); }
  function chgCell(x) {
    if (!x['수정일']) return '';
    return '<a href="#" class="fin-chg" data-hist="' + esc(x['전표ID']) + '" title="누르면 무엇을 고쳤는지">고침 · ' + esc(x['수정자'] || '') + ' ' + esc(mdHm(x['수정일'])) + '</a>';
  }
  function logCss() {
    if (document.getElementById('finLogCss')) return;
    var st = document.createElement('style'); st.id = 'finLogCss';
    st.textContent = '.fin-mt{font-size:.85rem;color:#565552}.fin-mt.on{color:#1F4E8C;font-weight:700}.fin-src{color:#898885;font-size:.74rem}' +
      '.fin-table tr.fin-onl-row td{background:#F2F6FB}.fin-chg{display:inline-block;color:#A33A2A;font-size:.76rem;text-decoration:none;white-space:nowrap;margin-left:6px}.fin-chg:hover{text-decoration:underline}' +
      '.fin-log table{width:100%;border-collapse:collapse;font-size:.86rem}.fin-log th,.fin-log td{border-bottom:1px solid #EEEDEA;padding:6px 6px;text-align:left;vertical-align:top}' +
      '.fin-log .a-insert{color:#565552}.fin-log .a-update{color:#A33A2A;font-weight:700}.fin-log .a-delete{color:#111;font-weight:700}.fin-log small{color:#898885}';
    document.head.appendChild(st);
  }
  var LOG_F = { offer_date: '날짜', exp_date: '날짜', category: '항목', account: '계정', service: '예배', giver: '헌금자', payee: '거래처', member_key: '교적 연결', amount: '금액', method: '수단', memo: '적요' };
  function logVal(f, v) {
    if (v == null || v === '') return '(빈칸)';
    if (f === 'amount') return won(v) + '원';
    if (f === 'method') return /통장|온라인|계좌|이체/.test(String(v)) && String(v) !== '계좌' ? '온라인(' + v + ')' : String(v);
    if (f === 'member_key') return String(v).split('|')[0];
    return String(v);
  }
  function logLine(r) {
    var c = r.changes || {};
    if (r.action === 'insert') return '';
    if (r.action === 'delete') return esc([c.category || c.account, c.giver || c.payee, c.amount != null ? won(c.amount) + '원' : '', c.memo].filter(function (v) { return v; }).join(' · '));
    return Object.keys(c).map(function (f) { return esc(LOG_F[f] || f) + ' ' + esc(logVal(f, c[f][0])) + ' → <b>' + esc(logVal(f, c[f][1])) + '</b>'; }).join('<br>');
  }
  function logDialog(title, rows, note) {
    logCss();
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px';
    var NAME = { insert: '넣음', update: '고침', 'delete': '지움' };
    ov.innerHTML = '<div class="fin-card fin-log" style="max-width:640px;width:100%;background:#fff;max-height:86vh;overflow:auto">' +
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="font-size:1.05rem">' + esc(title) + '</b><button class="btn btn-line" data-x style="margin-left:auto;padding:3px 12px">닫기</button></div>' +
      (note ? '<p style="margin:0 0 8px;font-size:.84rem;color:#898885">' + note + '</p>' : '') +
      (rows.length ? '<table><thead><tr><th style="width:92px">언제</th><th style="width:90px">누가</th><th style="width:52px"></th><th>무엇을</th></tr></thead><tbody>' +
        rows.map(function (r) { return '<tr><td>' + esc(mdHm(r.at)) + '</td><td>' + esc(r.actor_name || '') + '</td><td class="a-' + esc(r.action) + '">' + (NAME[r.action] || '') + '</td><td>' + (r.label ? '<small>' + esc(r.label) + '</small><br>' : '') + logLine(r) + '</td></tr>'; }).join('') +
        '</tbody></table>' : '<p style="margin:0;color:#898885">기록이 없습니다.</p>') + '</div>';
    document.body.appendChild(ov);
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.hasAttribute('data-x')) close(); });
  }
  var LOG_NOTE_MISSING = '수정 기록 표가 아직 데이터베이스에 없습니다(SQL 20261213_1530 실행 전).';
  function showHist(x) {
    var tbl = String(x['전표ID']).charAt(0) === 'E' ? 'expenses' : 'offerings';
    WPF.call('editLog', { tbl: tbl, ids: [String(x['전표ID']).slice(1)] }).then(function (r) {
      logDialog((tbl === 'expenses' ? '지출' : '헌금') + ' 전표 ' + x['전표ID'] + ' 기록', r.rows || [], r.missing ? LOG_NOTE_MISSING : '넣은 뒤 고친 것 · 누가 · 언제(데이터베이스가 스스로 적은 것이라 아무도 고치거나 지울 수 없습니다).');
    }).catch(function (e) { alert('기록을 읽지 못했습니다: ' + e.message); });
  }
  function showDayLog(tbl, d) {
    WPF.call('editLog', { tbl: tbl, day: d }).then(function (r) {
      var rows = (r.rows || []).slice().reverse();
      rows.forEach(function (x) { x.label = (tbl === 'expenses' ? 'E' : 'O') + x.row_id; });
      logDialog(d + ' ' + (tbl === 'expenses' ? '지출' : '헌금') + ' 전표 — 넣고 · 고치고 · 지운 기록', rows, r.missing ? LOG_NOTE_MISSING : '최근 것이 위. 지운 전표는 목록에 없으므로 여기서 봅니다(2026-12-13 부터 남김).');
    }).catch(function (e) { alert('기록을 읽지 못했습니다: ' + e.message); });
  }
  function wireLog(box, byId, tbl, d) {
    logCss();
    Array.prototype.forEach.call(box.querySelectorAll('[data-hist]'), function (a) { a.onclick = function (e) { e.preventDefault(); var x = byId[a.getAttribute('data-hist')]; if (x) showHist(x); }; });
    var dl = box.querySelector('[data-daylog]'); if (dl) dl.onclick = function () { showDayLog(tbl, d); };
  }

  // ── 마감(오직 방식): 마감일 이전 전표는 추가·수정·삭제할 수 없다 ──
  // 마감일 = 설정의 마감일(fin_lock_date)과, 결산한 회계연도들의 종료일 가운데 가장 늦은 날.
  function lockDate() {
    var s = M.settings || {}, d = (s.fin_lock_on === '1' && /^\d{4}-\d\d-\d\d$/.test(s.fin_lock_date || '')) ? s.fin_lock_date : '';
    Object.keys(s).forEach(function (k) {
      var m = /^fy_closed_(\d{4})$/.exec(k); if (!m || !s[k]) return;
      var e = fyRange(Number(m[1])).to; if (e > d) d = e;
    });
    return d;
  }
  function lockMsg(d) { return '마감된 기간(' + lockDate() + ' 이전)의 전표입니다' + (d ? ' — ' + d : '') + '.\n추가·수정·삭제하려면 설정에서 마감일을 바꾸거나 결산을 취소하십시오.'; }
  function voucherDate(id) { for (var i = 0; i < M.vouchers.length; i++) if (String(M.vouchers[i]['전표ID']) === String(id)) return fmtD(M.vouchers[i]['일자']); return ''; }
  // 전표를 바꾸는 호출만 가로채서 마감 여부를 본다. 나머지는 그대로 넘긴다.
  var WPF = {
    token: function () { return window.WPF && window.WPF.token(); },
    call: function (action, params) {
      var lk = lockDate(), bad = '';
      if (lk) {
        var p = params || {};
        if (action === 'addVoucher' || action === 'updateVoucher') { var nd = fmtD((p.voucher || {}).date); if (nd && nd <= lk) bad = nd; }
        if (!bad && (action === 'updateVoucher' || action === 'deleteVoucher')) { var od = voucherDate(p.id); if (od && od <= lk) bad = od; }
        if (action === 'addVouchersBulk') (p.vouchers || []).forEach(function (v) { var bd = fmtD(v.date); if (!bad && bd && bd <= lk) bad = bd; });
        if (action === 'clearVouchers') bad = '전체 삭제';
      }
      if (bad) { alert(lockMsg(bad)); return Promise.reject(new Error('마감된 기간의 전표입니다 (' + bad + ')')); }
      // 결의서에서 자동으로 들어간 지출 전표(연결 wk:)를 사람이 고치면 → 연결을 wkx: 로(다음 자동 맞추기가 덮어쓰지 않음)
      //   사람이 지우면 → ledger_skip 에 적어 다시 넣지 않음. (자동 맞추기 자신의 호출은 link · fromSync 를 달고 온다)
      var q = params || {}, lv = (action === 'updateVoucher' || action === 'deleteVoucher') ? voucherLink(q.id) : '';
      if (action === 'updateVoucher' && q.voucher && q.voucher.link === undefined && /^wk:/.test(lv)) q.voucher.link = 'wkx:' + lv.slice(3);
      if (action === 'deleteVoucher' && !q.fromSync && /^wkx?:/.test(lv)) {
        return addLedgerSkip('wk:' + lv.replace(/^wkx?:/, '')).then(function () { return window.WPF.call(action, { id: q.id }); });
      }
      if (q.fromSync) params = { id: q.id };
      return window.WPF.call(action, params).then(function (res) { patchLocal(action, params || {}, res); return res; });
    }
  };
  // 2026-12-06 담임목사: "금액을 입력하고 저장되는 구간에서 로딩하는 레이턴시가 있다. 거의 없는 수준으로"
  //   예전에는 전표 하나를 넣고 고치고 지울 때마다 장부 전체(한 해 헌금 · 지출 수천 건)를 다시 받았다.
  //   이제는 서버가 돌려준 그 전표만 화면 장부에 끼워 넣고 · 바꾸고 · 빼서 바로 다시 그린다.
  //   다른 분이 넣은 전표는 마지막으로 고친 뒤 15초쯤 지나 조용히 새로 받아 반영한다.
  function patchLocal(action, p, res) {
    M.localEdit = false;   // 이번에 그 자리에서 고쳤을 때만 true → 아니면 예전처럼 장부를 다시 받는다
    if (!M.loaded || !M.vouchers) return;
    var v = res && res.voucher, i;
    if (action === 'addVoucher' && v) M.vouchers.push(v);
    else if (action === 'updateVoucher' && v) { for (i = 0; i < M.vouchers.length; i++) if (String(M.vouchers[i]['전표ID']) === String(v['전표ID'])) { M.vouchers[i] = v; break; } }
    else if (action === 'deleteVoucher') M.vouchers = M.vouchers.filter(function (x) { return String(x['전표ID']) !== String(p.id); });
    else return;
    M.localEdit = true;
    clearTimeout(M._bgT);
    M._bgT = setTimeout(bgRefresh, 15000);
  }
  function bgRefresh() {
    window.WPF.call('listVouchers', {}).then(function (r) {
      M.vouchers = r.vouchers || []; M.loaded = true; M.localEdit = false;
      if (typeof M.onRefresh === 'function') { try { M.onRefresh(); } catch (e) { /* 화면이 바뀜 */ } }
    }).catch(function () { /* 다음에 */ });
  }
  // 전표를 바꾼 뒤 장부를 다시 받을지: 그 자리에서 고쳤으면 다시 받지 않는다
  function afterChange() { if (!M.localEdit) M.loaded = false; }
  function autoBadge(x) {
    var l = String(x['연결'] || '');
    if (/^wk:/.test(l)) return ' <span class="fin-pill" style="background:#F2F2F2;color:#565552" title="「지출 자동 입력」으로 지출결의서에서 들어온 전표">자동 입력</span>';
    if (/^wkx:/.test(l)) return ' <span class="fin-pill" style="background:#F2F2F2;color:#898885" title="자동 입력 뒤 손으로 고침 — 다시 덮어쓰지 않음">자동 입력 · 고침</span>';
    return '';
  }
  function voucherLink(id) { for (var i = 0; i < M.vouchers.length; i++) if (String(M.vouchers[i]['전표ID']) === String(id)) return String(M.vouchers[i]['연결'] || ''); return ''; }
  function addLedgerSkip(link) {
    return ensureSettings().then(function () {
      var a = []; try { a = JSON.parse((M.settings || {}).ledger_skip || '[]') || []; } catch (e) { a = []; }
      if (a.indexOf(link) >= 0) return;
      a.push(link);
      return saveSetting('ledger_skip', JSON.stringify(a));
    });
  }

  var tries = 0;
  function boot() {
    if (!window.FINANCE_API_URL) { root.innerHTML = msgCard('준비 중', '재정 API가 설정되지 않았습니다.'); return; }
    if (!(window.WPF && WPF.token())) {
      if (tries++ < 20) { setTimeout(boot, 400); return; }
      root.innerHTML = msgCard('로그인이 필요합니다', '상단에서 로그인 후 이용해 주세요.'); return;
    }
    root.innerHTML = '<p class="qt-loading">권한 확인 중입니다…</p>';
    var mastersP = WPF.call('masters'); mastersP.catch(function () { });   // 확인과 함께 받는다(2026-12-28 속도) — 권한이 없으면 서버가 자료를 주지 않는다
    ensureSettings();
    WPF.call('me').then(function (me) {
      M.me = me;
      if (!me.canFinance) { root.innerHTML = msgCard('접근 권한이 없습니다', '재정관리는 관리자 승인을 받은 회원만 이용할 수 있습니다.'); return; }
      mastersP.then(function (m) {
        M.members = m.members || []; M.accounts = m.accounts || []; M.services = m.services || [];
        // 설정(시작 월·이월금·로고)을 먼저 읽은 뒤 회계연도를 정한다
        ensureSettings().then(function () {
          // 재정장부 브라우저 인증(설정 ▸ 재정장부 브라우저인증관리): 켜져 있으면 등록한 브라우저에서만 연다
          if (window.FinReports && !window.FinReports.browserAllowed(M, me)) { window.FinReports.browserGate(root, repCtx()); return; }
          M.fy = curFY(); render();
        });
      }).catch(function (e) { root.innerHTML = msgCard('불러오기 실패', e.message); });
    }).catch(function (e) { root.innerHTML = msgCard('확인 실패', e.message); });
  }
  function msgCard(t, x) { return '<div class="fin-card" style="text-align:center;padding:40px 18px;"><h3 style="margin:0 0 8px;color:var(--accent,#111111);">' + esc(t) + '</h3><p style="color:var(--ink-soft,#898885);">' + esc(x) + '</p></div>'; }

  // ── 보고서 인쇄/PDF (회의 배포용 전문 양식) ──
  function printDoc(title, inner, sub) {
    var r = fyRange(M.fy);
    var logo = orgInfo().imgLogo;
    var subLine = sub || (M.fy + '년도 회계연도 (' + r.from + ' ~ ' + r.to + ')');
    var w = window.open('', '_blank', 'width=960,height=820');
    if (!w) { alert('팝업이 차단되었습니다. 브라우저에서 팝업을 허용한 뒤 다시 시도해 주세요.'); return; }
    var dt = today();
    var css = [
      '*{box-sizing:border-box}',
      'body{font-family:"Noto Sans KR","Malgun Gothic","맑은 고딕",sans-serif;color:#111111;margin:0;padding:20px 26px;font-size:11px;line-height:1.32}',
      '.doc{max-width:780px;margin:0 auto}',
      '.head{display:flex;align-items:flex-start;gap:14px;margin-bottom:12px}',
      '.head .spacer{flex:1}',
      '.head .rt{text-align:center;padding-top:4px}',
      '.head .rt h1{font-family:"Noto Serif KR",serif;font-size:19px;margin:0;letter-spacing:.12em;color:#1A1916}',
      '.head .rt .period{color:#565552;font-size:11.5px;margin-top:5px}',
      '.head .rt .meta{color:#A7A6A3;font-size:10px;margin-top:3px}',
      '.signwrap{flex:1;display:flex;justify-content:flex-end}',
      '.sign{border-collapse:collapse}',
      '.sign td{border:1px solid #C5C4C1;text-align:center;padding:0;width:62px}',
      '.sign .role{background:#FAF9F6;font-weight:600;font-size:10px;padding:3px 0;border-bottom:1px solid #C5C4C1}',
      '.sign .role small{font-weight:400;color:#81807D;font-size:8px}',
      '.sign .box{height:40px}',
      '.fin-card{margin-bottom:4px}',
      '.fin-card>b{display:block;font-size:12px;font-weight:700;color:#272623;margin:11px 0 5px;padding-left:8px;border-left:3px solid #797875}',
      'table{width:100%;border-collapse:collapse;font-size:11px;margin:0 0 9px}',
      'th{background:#272623;color:#fff;font-weight:600;padding:5px 8px;text-align:left;border:1px solid #272623}',
      'td{padding:4px 8px;border:1px solid #DDDCD9}',
      'tbody tr:nth-child(even){background:#FDFCF9}',
      '.num{text-align:right!important;font-variant-numeric:tabular-nums}',
      'tfoot td,tr[style*="bold"] td,tr[style*="700"] td{font-weight:700;background:#FAF9F6}',
      '.fin-pill{font-size:9px;padding:1px 5px;border-radius:2px;border:1px solid #D5D4D1}',
      '.help{font-size:9px;color:#A7A6A3}',
      '.issuer{text-align:center;margin-top:18px;padding-top:11px;border-top:2px solid #272623}',
      '.issuer .ilogo{height:44px;display:block;margin:0 auto 6px}',
      '.issuer .kr{font-family:"Noto Serif KR",serif;font-size:18px;font-weight:700;letter-spacing:.2em;color:#272623;margin:0}',
      '.issuer .en{font-size:8px;letter-spacing:.32em;color:#969592;margin-top:3px}',
      '.issuer .gen{font-size:9px;color:#B4B3B0;margin-top:5px}',
      '.mng{display:none!important}',
      '@page{size:A4;margin:14mm 13mm}',
      '@media print{body{padding:0}.noprint{display:none}}'
    ].join('');
    var sign = '<table class="sign"><tr>' +
      '<td class="role">작성<br><small>회계</small></td><td class="role">검토<br><small>재정부장</small></td><td class="role">승인<br><small>담임목사</small></td></tr>' +
      '<tr><td class="box"></td><td class="box"></td><td class="box"></td></tr></table>';
    var html = '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>운평장로교회 ' + esc(title) + '</title>' +
      '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700&family=Noto+Serif+KR:wght@600;700&display=swap" rel="stylesheet">' +
      '<style>' + css + '</style></head><body><div class="doc">' +
      '<div class="head"><div class="spacer"></div>' +
      '<div class="rt"><h1>' + esc(title) + '</h1><div class="period">' + esc(subLine) + '</div><div class="meta">출력일 ' + dt + '</div></div>' +
      '<div class="signwrap">' + sign + '</div></div>' +
      inner +
      '<div class="issuer">' + (logo ? '<img class="ilogo" src="' + esc(logo) + '" alt="로고">' : '') + '<p class="kr">운평장로교회</p><div class="en">UNPYEONG PRESBYTERIAN CHURCH</div><div class="gen">재정부 · 교회 회계시스템 생성 (' + dt + ')</div></div>' +
      '<div class="noprint" style="text-align:center;margin-top:22px"><button onclick="window.print()" style="padding:9px 24px;font-size:14px;cursor:pointer;border:0;background:#272623;color:#fff;border-radius:2px">🖨 인쇄 / PDF 저장</button></div>' +
      '<scr' + 'ipt>window.addEventListener("load",function(){setTimeout(function(){try{window.print()}catch(e){}},450)});</scr' + 'ipt>' +
      '</div></body></html>';
    writePrintWin(w, html);
  }
  // 인쇄 창에 쓰기 — 재정 그림(로고 · 직인 · 고유번호증 등)은 공개 주소로 열리지 않으므로 서명 주소로 바꿔 쓴다(2026-11-25)
  function writePrintWin(w, html) {
    function put(h) { try { w.document.write(h); w.document.close(); w.focus(); } catch (e) { } }
    if (window.ChurchUpload && ChurchUpload.signHtml) ChurchUpload.signHtml(html).then(put, function () { put(html); });
    else put(html);
  }
  // 선택 일괄 삭제
  function bulkDelete(ids, after) {
    if (!ids.length) { alert('선택된 항목이 없습니다. 삭제할 항목을 체크해 주세요.'); return; }
    if (!confirm('선택한 ' + ids.length + '건을 삭제할까요?')) return;
    Promise.all(ids.map(function (id) { return WPF.call('deleteVoucher', { id: id }); }))
      .then(function () { afterChange(); after(); })
      .catch(function (e) { alert('삭제 중 오류: ' + e.message); M.loaded = false; after(); });
  }
  // ── 선택 수정 (2026-12-06 담임목사: "선택한 항목의 전표 입력 날짜, 금액 등을 일괄로 변경할 수 있도록") ──
  //   체크한 전표들의 일자 · 금액 · 항목(계정) · 예배 · 수단 · 적요를 한 번에 바꾼다. 「바꾸기」를 체크한 칸만 바뀌고 나머지는 전표마다 그대로.
  //   헌금자 · 거래처는 바꾸지 않는다(사람마다 다르므로). 마감 기간 전표는 마감 검사가 막는다.
  function bulkEdit(ids, after) {
    if (!ids.length) { alert('선택된 항목이 없습니다. 바꿀 전표를 체크해 주세요.'); return; }
    var byId = {}; M.vouchers.forEach(function (x) { byId[String(x['전표ID'])] = x; });
    var list = ids.map(function (id) { return byId[String(id)]; }).filter(Boolean);
    if (!list.length) { alert('선택한 전표를 찾지 못했습니다. 새로고침 후 다시 해 주세요.'); return; }
    var types = {}; list.forEach(function (x) { types[String(x['구분'])] = 1; });
    var one = Object.keys(types).length === 1 ? Object.keys(types)[0] : '';   // 헌금과 지출이 섞이면 계정 · 예배는 못 바꿈
    var isExp = one === '지출';
    var tot = list.reduce(function (a, x) { return a + (Number(x['금액']) || 0); }, 0);
    function row(key, label, input) {
      return '<div style="display:grid;grid-template-columns:110px 70px 1fr;gap:8px;align-items:center;margin:8px 0"><b style="font-size:.9rem">' + label + '</b>' +
        '<label style="display:flex;align-items:center;gap:4px;font-size:.82rem;cursor:pointer"><input type="checkbox" data-on="' + key + '" style="width:auto;margin:0"> 바꾸기</label>' + input + '</div>';
    }
    var f = list[0];
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:200;display:flex;align-items:flex-start;justify-content:center;padding:70px 14px;overflow:auto';
    ov.innerHTML = '<div class="fin-card" style="max-width:560px;width:100%;margin:0"><h3 style="margin:0 0 4px">선택 수정 — ' + list.length + '건</h3>' +
      '<p style="margin:0 0 10px;font-size:.85rem;color:#898885">지금 합계 ' + won(tot) + '원. 「바꾸기」를 체크한 칸만 ' + list.length + '건 모두 같은 값으로 바뀝니다.</p>' +
      row('date', '일자', '<input type="date" id="be_date" value="' + esc(fmtD(f['일자'])) + '">') +
      row('amount', '금액', '<input type="text" id="be_amt" value="' + won(f['금액']) + '" style="text-align:right;font-weight:700">') +
      (one ? row('account', isExp ? '계정' : '항목', '<select id="be_acc">' + (isExp ? accOptions('지출') : accOptions('수입', '헌금')) + '</select>') : '') +
      (one && !isExp ? row('service', '예배', '<select id="be_svc">' + svcOptions() + '</select>') : '') +
      row('method', '수단', '<select id="be_method">' + (isExp ? '<option>계좌</option><option>법인카드</option><option>현금</option>' : '<option>현금</option><option value="통장">온라인(통장)</option>') + '</select>') +
      row('memo', '적요', '<input type="text" id="be_memo" placeholder="비우면 적요를 지움">') +
      (one ? '' : '<p style="font-size:.8rem;color:#C62828;margin:6px 0 0">헌금과 지출이 섞여 있어 항목 · 예배는 바꿀 수 없습니다.</p>') +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><span class="fin-msg" id="be_msg" style="margin-right:auto"></span><button class="btn btn-line" id="be_close">닫기</button><button class="btn btn-solid" id="be_go">' + list.length + '건 바꾸기</button></div></div>';
    document.body.appendChild(ov);
    if (ov.querySelector('#be_acc')) ov.querySelector('#be_acc').value = f['계정'] || '';
    if (ov.querySelector('#be_svc')) ov.querySelector('#be_svc').value = f['예배'] || '';
    ov.querySelector('#be_method').value = f['수단'] || (isExp ? '계좌' : '현금');
    var amtI = ov.querySelector('#be_amt');
    amtI.addEventListener('input', function () { var n = parseNum(amtI.value); amtI.value = n ? won(n) : ''; });
    // 칸을 고치면 「바꾸기」가 저절로 체크
    [['date', '#be_date'], ['amount', '#be_amt'], ['account', '#be_acc'], ['service', '#be_svc'], ['method', '#be_method'], ['memo', '#be_memo']].forEach(function (pr) {
      var el = ov.querySelector(pr[1]); if (!el) return;
      el.addEventListener(el.tagName === 'SELECT' || el.type === 'date' ? 'change' : 'input', function () { ov.querySelector('[data-on="' + pr[0] + '"]').checked = true; });
    });
    function close() { ov.remove(); }
    ov.querySelector('#be_close').onclick = close;
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    ov.querySelector('#be_go').onclick = function () {
      var on = {}; Array.prototype.forEach.call(ov.querySelectorAll('[data-on]'), function (c) { if (c.checked) on[c.getAttribute('data-on')] = true; });
      if (!Object.keys(on).length) { alert('바꿀 칸의 「바꾸기」를 체크해 주세요.'); return; }
      var nv = { date: ov.querySelector('#be_date').value, amount: parseNum(amtI.value), account: ov.querySelector('#be_acc') ? ov.querySelector('#be_acc').value : '',
        service: ov.querySelector('#be_svc') ? ov.querySelector('#be_svc').value : '', method: ov.querySelector('#be_method').value, memo: ov.querySelector('#be_memo').value.trim() };
      if (on.date && !nv.date) { alert('일자를 넣어 주세요.'); return; }
      if (on.amount && !nv.amount) { alert('금액을 넣어 주세요.'); return; }
      var what = Object.keys(on).map(function (k) { return { date: '일자 ' + nv.date, amount: '금액 ' + won(nv.amount) + '원', account: (isExp ? '계정 ' : '항목 ') + nv.account, service: '예배 ' + nv.service, method: '수단 ' + nv.method, memo: '적요 「' + nv.memo + '」' }[k]; }).join(', ');
      var nBank = on.method && nv.method !== '통장' ? list.filter(isBankV).length : 0;
      if (!confirm(list.length + '건의 ' + what + '(으)로 바꿉니다.' + (nBank ? '\n(농협 거래내역으로 넣은 ' + nBank + '건은 수단을 온라인 그대로 둡니다.)' : '') + ' 할까요?')) return;
      var go = ov.querySelector('#be_go'), msg = ov.querySelector('#be_msg'); go.disabled = true; msg.textContent = '바꾸는 중…';
      var done = 0, fail = [];
      list.reduce(function (pr, x) {
        return pr.then(function () {
          var v = { date: on.date ? nv.date : fmtD(x['일자']), type: x['구분'], kind: x['종류'], account: on.account ? nv.account : (x['계정'] || ''),
            service: String(x['구분']) === '지출' ? '' : (on.service ? nv.service : (x['예배'] || '')), payer: x['헌금자'] || '', memberKey: x['매칭키'] || '',
            amount: on.amount ? nv.amount : Number(x['금액']) || 0, method: isBankV(x) ? '통장' : (on.method ? nv.method : (x['수단'] || '')), memo: on.memo ? nv.memo : (x['적요'] || '') };
          return WPF.call('updateVoucher', { id: x['전표ID'], voucher: v }).then(function () { done++; msg.textContent = done + ' / ' + list.length; }, function (e) { fail.push((x['헌금자'] || x['계정'] || '') + ': ' + e.message); });
        });
      }, Promise.resolve()).then(function () {
        afterChange(); close();
        if (fail.length) alert(done + '건 바꿈, ' + fail.length + '건 못 바꿈:\n' + fail.slice(0, 8).join('\n'));
        // 일자를 바꿨으면 목록을 새 날짜로 옮겨 보여 준다
        var di = on.date && (document.querySelector('#o_date') || document.querySelector('#e_date'));
        if (di && di.isConnected) { di.value = nv.date; di.dispatchEvent(new Event('change')); } else after();
      });
    };
  }
  // 체크박스 목록 공통 배선(전체선택 + 선택삭제 + 선택수정)
  function wireChecks(box, reload) {
    var allck = box.querySelector('[data-all]');
    if (allck) allck.onclick = function () { Array.prototype.forEach.call(box.querySelectorAll('.rowck'), function (c) { c.checked = allck.checked; }); };
    var bulk = box.querySelector('[data-bulk]');
    if (bulk) bulk.onclick = function () { bulkDelete(Array.prototype.map.call(box.querySelectorAll('.rowck:checked'), function (c) { return c.value; }), reload); };
    var be = box.querySelector('[data-bulkedit]');
    if (be) be.onclick = function () { bulkEdit(Array.prototype.map.call(box.querySelectorAll('.rowck:checked'), function (c) { return c.value; }), reload); };
  }

  // 보고서 패널에 인쇄 버튼을 얹고 본문을 감싼다
  function withPrint(el, title, contentHTML, sub, csvData) {
    el.innerHTML = '<div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:10px;"><button class="btn btn-line" data-xls>⬇ 엑셀</button><button class="btn btn-line" data-print>🖨 인쇄 / PDF</button></div><div class="rep-body">' + contentHTML + '</div>';
    el.querySelector('[data-print]').onclick = function () { printDoc(title, el.querySelector('.rep-body').innerHTML, sub); };
    el.querySelector('[data-xls]').onclick = function () { exportBodyToCSV(el.querySelector('.rep-body'), title, sub, csvData); };
  }
  // ── 엑셀(CSV) 내보내기 공통 ──
  function safeFile(s) { return String(s == null ? 'export' : s).replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_'); }
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function downloadCSV(filename, matrix) {
    var csv = '﻿' + matrix.map(function (r) { return (r || []).map(csvCell).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  // DOM <table> → 행렬 (체크박스·관리 열 제외)
  function tableToCSV(table) {
    var out = [], skip = {}, headTexts = [];
    var thead = table.querySelector('thead');
    if (thead) {
      var hrows = thead.querySelectorAll('tr'), hrow = hrows[hrows.length - 1];
      if (hrow) Array.prototype.forEach.call(hrow.children, function (c, i) { var t = (c.textContent || '').replace(/\s+/g, ' ').trim(); headTexts[i] = t; if (!t || t === '관리') skip[i] = 1; });
    }
    function rowArr(tr) { var a = []; Array.prototype.forEach.call(tr.children, function (c, i) { if (skip[i]) return; a.push((c.textContent || '').replace(/\s+/g, ' ').trim()); }); return a; }
    if (headTexts.length) { var h = []; headTexts.forEach(function (t, i) { if (!skip[i]) h.push(t); }); out.push(h); }
    Array.prototype.forEach.call(table.querySelectorAll('tbody tr'), function (tr) { out.push(rowArr(tr)); });
    Array.prototype.forEach.call(table.querySelectorAll('tfoot tr'), function (tr) { out.push(rowArr(tr)); });
    return out;
  }
  // 보고서 본문을 CSV로. csvData={headers,rows} 가 있으면 우선(전체 데이터), 없으면 화면의 표를 추출.
  function exportBodyToCSV(body, title, sub, csvData) {
    var matrix = [[title + (sub ? (' (' + sub + ')') : '')], []];
    if (csvData && csvData.rows) {
      if (csvData.headers) matrix.push(csvData.headers);
      csvData.rows.forEach(function (r) { matrix.push(r); });
    } else {
      var tables = body ? body.querySelectorAll('table') : [];
      if (!tables.length) { alert('내보낼 표가 없습니다.'); return; }
      Array.prototype.forEach.call(tables, function (t, idx) { if (idx) matrix.push([]); tableToCSV(t).forEach(function (r) { matrix.push(r); }); });
    }
    downloadCSV(safeFile(title) + '_' + today() + '.csv', matrix);
  }
  // 주(週) 범위: 일요일~토요일
  function ymdOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function weekRange(dateStr) {
    var d = new Date((dateStr || today()) + 'T00:00:00'); var day = d.getDay();
    var s = new Date(d); s.setDate(d.getDate() - day);
    var e = new Date(s); e.setDate(s.getDate() + 6);
    return { from: ymdOf(s), to: ymdOf(e) };
  }

  function ensureVouchers() {
    if (M.loaded) return Promise.resolve();
    return WPF.call('listVouchers', {}).then(function (r) { M.vouchers = r.vouchers || []; M.loaded = true; });
  }
  // 예산은 회기마다(2026-11-29): 고른 회기의 보관본이 있으면 그것(고칠 수 없음), 없으면 지금 예산
  function ensureBudget() {
    if (M._b && M._bfy === M.fy) return Promise.resolve();
    var fy = M.fy;
    return WPF.call('budget', { fy: fy }).then(function (r) { M.budget = r.budget || []; M.budgetSnap = !!r.snap; M._b = true; M._bfy = fy; })
      .catch(function () { M.budget = []; M.budgetSnap = false; M._b = true; M._bfy = fy; });
  }
  function ensureSettings() {
    if (M._s) return Promise.resolve();
    if (M._sP) return M._sP;
    return M._sP = WPF.call('getSettings').then(function (r) { M.settings = r.settings || {}; M.settingsAt = r.at || {}; M._s = true; }).catch(function () { M.settings = {}; M.settingsAt = {}; M._s = true; }).then(function () { M._sP = null; });
  }
  // ── 전기 이월금 (오직 방식) ──
  // 1) 저장된 이월금(결산 후 이월한 값 또는 직접 넣은 값)이 있으면 그 값.
  // 2) 없으면 앞 회계연도의 '이월금 + 수입 - 지출'을 자동으로 계산한다(앞 연도를 결산하지 않아도 0 이 되지 않는다).
  function storedCarry(fy) { var v = (M.settings || {})['carryover_' + fy]; return (v == null || String(v).trim() === '') ? null : parseNum(v); }
  function netBetween(from, toExcl) { // from <= 일자 < toExcl 의 수입 - 지출
    var n = 0;
    (M.vouchers || []).forEach(function (v) { var d = fmtD(v['일자']); if (d >= from && d < toExcl) { var a = Number(v['금액']) || 0; n += (String(v['구분']) === '수입') ? a : -a; } });
    return n;
  }
  function netFY(fy) { return netBetween(fyRange(fy).from, fyRange(fy + 1).from); }
  function firstDataFY() { // 전표나 저장된 이월금이 있는 가장 이른 회계연도
    var min = null;
    (M.vouchers || []).forEach(function (v) { var d = fmtD(v['일자']); if (d.length === 10) { var f = fyOfDate(d); if (min == null || f < min) min = f; } });
    Object.keys(M.settings || {}).forEach(function (k) { var m = /^carryover_(\d{4})$/.exec(k); if (m && storedCarry(Number(m[1])) != null) { var f = Number(m[1]); if (min == null || f < min) min = f; } });
    return min;
  }
  // 앞 회계연도 장부로 계산한 이월금. 앞 연도에 자료가 없으면 null.
  function calcCarry(fy) {
    var first = firstDataFY();
    if (first == null || fy <= first) return null;
    var c = 0;
    for (var y = first; y < fy; y++) { var st = storedCarry(y); if (st != null) c = st; c += netFY(y); }
    return c;
  }
  // { value: 쓰는 값, stored: 저장값|null, calc: 계산값|null, auto: 자동 계산 여부, mismatch: 저장값과 장부가 다름 }
  function carryInfo(fy) {
    fy = fy || M.fy;
    var st = storedCarry(fy), calc = calcCarry(fy);
    // 앞 연도를 이 장부에서 결산했을 때만 '다르다'고 알린다.
    // (앞 연도 전표가 일부만 들어 있거나 이월금을 직접 넣은 경우에는 두 값이 달라도 잘못이 아니다)
    var based = !!(M.settings || {})['fy_closed_' + (fy - 1)];
    return { value: st != null ? st : (calc != null ? calc : 0), stored: st, calc: calc, auto: st == null && calc != null, mismatch: st != null && calc != null && based && st !== calc };
  }
  function carryover(fy) { return carryInfo(fy).value; }
  // 어느 날짜든 그날 시작 전 잔액 = 그날이 속한 회계연도의 이월금 + 회계연도 시작 ~ 전날 순증감
  function balanceBefore(ds) { var f = fyOfDate(ds); return carryover(f) + netBetween(fyRange(f).from, ds); }
  function carryNote(fy) {
    fy = fy || M.fy; var ci = carryInfo(fy);
    if (ci.mismatch) return '<div class="fin-card" style="border-left:4px solid #A33A2A;font-size:.9rem"><b style="color:#A33A2A">전기 이월금을 확인하십시오.</b> 저장된 ' + fy + '년도 전기 이월금은 <b>' + won(ci.stored) + '</b>원인데, ' + (fy - 1) + '년도 장부의 기말 잔액은 <b>' + won(ci.calc) + '</b>원입니다(차이 ' + won(ci.stored - ci.calc) + '원). ' + (fy - 1) + '년도 전표가 이월 뒤에 바뀌었을 수 있습니다. <b>설정</b>에서 다시 이월하십시오.</div>';
    if (ci.auto) return '<p class="help" style="margin:0 0 10px">전기 이월금은 ' + (fy - 1) + '년도 장부의 기말 잔액으로 자동 계산한 값입니다. ' + (fy - 1) + '년도를 결산하면 이 값으로 고정됩니다.</p>';
    return '';
  }
  function ensureReceipts() {
    if (M._rc) return Promise.resolve();
    return WPF.call('listReceipts', {}).then(function (r) { M.receipts = r.receipts || []; M._rc = true; }).catch(function () { M.receipts = []; M._rc = true; });
  }
  // 발급기관(교회) — 기부금영수증 수령인 정보. 설정 탭에서 편집.
  function orgInfo() {
    var s = M.settings || {};
    return {
      name: s.rcp_org || '운평장로교회',
      bizno: s.rcp_bizno || '124-82-62875',
      addr: s.rcp_addr || '경기도 화성시 우정읍 운평길 47',
      rep: s.rcp_rep || '김동석',
      law: s.rcp_law || '「소득세법」 제34조제3항제1호',
      imgLogo: s.rcp_img_logo || '',   // 교회 로고
      imgUid: s.rcp_img_uid || '',     // 고유번호증
      imgAssoc: String(s.rcp_img_assoc || '').split('\n').filter(Boolean), // 총회(교단) 소속증명서 — 해마다 새로 받는다. 여러 장이면 한 줄에 하나(2027-01-01)
      imgCorp: String(s.rcp_img_corp || '').split('\n').filter(Boolean), // 비영리법인 설립허가증(2026-12-24) — 여러 장, 한 줄에 하나
      imgSeal: s.rcp_img_seal || '',   // 직인
      imgChair: s.rcp_img_chair || ''  // 당회장 도장(지출결의서 결재란)
    };
  }

  // =====================================================================
  //  메뉴 (2026-11-29 담임목사: "오직을 분석해서 재정 부분의 UI · 메뉴를 똑같이")
  //   오직 재정과 같은 짜임: 위 탭 7개(홈 · 기초코드등록 · 예산작성 · 전표입력 · 장부관리 · 결산/보고서 · 설정)에
  //   마우스를 올리면 드롭다운, 그 아래 「연 화면 탭 줄」(열어 본 화면이 쌓이고 × 로 닫음), 오른쪽 위 「회계 기수」.
  //   오직에 있으나 아직 없는 화면은 「준비 중」으로 둔다(soon:이름).
  //   주간 재정보고 · 지출결의서는 오직에 없는 메뉴 → 지출결의서는 전표입력, 주간 재정보고서는 장부관리에 둔다.
  //   봉투 스티커(성도 이름 · QR 라벨)는 오직의 「성도바코드 라벨인쇄」 자리 — 기초코드등록(2026-12-07 담임목사: "qr 항목이 전표 입력 란에 있는것이 맞나요?").
  //   2026-12-07 담임목사: "인쇄 항목을 하나 만들어서 인쇄 관련 섹션을 옮겨주세요" — 봉투 · 라벨 네 화면은 위 탭 「인쇄」(자리는 「설정」 바로 앞 — 같은 날 "설정 옆으로").
  //   설정 안의 칸(회계연도 · 이월금 · 마감 · 기부금영수증)은 오직처럼 메뉴마다 따로 연다(set:… → 그 칸만 보임).
  // =====================================================================
  var TABS = [
    ['home', '홈'], ['offering', '헌금전표입력'], ['bulk', '헌금전표엑셀입력'], ['expense', '일반전표입력'], ['ledger', '원장'],
    ['givers', '헌금자통계'], ['gl', '총계정원장'], ['report', '본회계결산서'],
    ['finrep', '재정보고서'], ['bulletin', '헌금자리스트'], ['receipt', '기부금영수증'], ['receiptlog', '영수증 발급대장'],
    ['acct', '계정과목등록'], ['budget', '예산작성'], ['depts', '부서 · 부장 청원'], ['settings', '일반관리'],
    ['set:fy', '회계기수/결산'], ['set:carry', '초기이월금 등록'], ['set:lock', '마감관리'], ['set:rcp', '기부금영수증 설정'],
    ['wk_report', '주간 재정보고서'], ['wk_pet', '지출결의서 작성 · 인쇄'], ['wk_claims', '금주 청구 내역'], ['wk_regular', '정기 지출 등록'],
    ['wk_inst', '할부 등록'], ['wk_rcpts', '영수증 모아보기'], ['mobile', '모바일헌금 집금내역'], ['missing', '헌금누락확인요청'], ['envscan', '봉투 스캔 입력'], ['envsticker', '성도 QR 라벨인쇄'], ['aikey', 'AI 키'], ['offsheet', '헌금 내역서'],
    ['r:envprint', '헌금봉투 인쇄'], ['r:envreq', '감사헌금 봉투 신청'], ['r:items', '항목별명세서'], ['r:summary', '본회계결산서 요약'], ['r:trial', '합계잔액시산표'], ['r:balance', '재무상태표'], ['r:income', '손익계산서'],
    ['r:weekly', '헌금수입주계표'], ['r:years', '회계연도별 헌금/성도 현황'], ['r:monthly', '월별 헌금 현황'], ['r:fund', '자금명세서'], ['r:rank', '헌금자순위'],
    ['r:bank', '계좌/외화 코드등록'], ['r:services', '예배코드관리'], ['r:approval', '결재선관리'], ['r:browser', '재정장부 브라우저인증관리'],
    ['go:gyojeok.html', '성도/거래처 목록'], ['go:gyojeok.html#perm', '권한관리']
  ];
  var OLD_TABS = { weekly: 'wk_report', recurring: 'wk_regular', 'r:envbulk': 'r:envprint' };   // 예전 이름으로 들어와도 열리게
  var GROUPS = [
    { label: '홈', tab: 'home' },
    { label: '기초코드등록', items: ['acct', 'r:bank', 'r:services', 'go:gyojeok.html', 'set:carry', '|', 'depts'] },
    { label: '예산작성', items: ['budget'] },
    { label: '전표입력', items: ['offering', 'bulk', 'envscan', 'mobile', 'missing', 'expense', '|', 'wk_pet', 'wk_claims', 'wk_regular', 'wk_inst', 'wk_rcpts'] },
    { label: '장부관리', items: ['finrep', 'wk_report', 'r:fund', 'ledger', 'gl', 'r:rank', 'bulletin', 'givers', 'receipt', 'receiptlog'] },
    { label: '결산/보고서', items: ['r:items', 'report', 'r:summary', 'r:trial', 'r:balance', 'r:income', 'r:weekly', 'r:years', 'r:monthly'] },
    { label: '인쇄', items: ['offsheet', '|', 'r:envprint', 'r:envreq', '|', 'envsticker'] },
    { label: '설정', items: ['settings', 'set:fy', 'set:lock', 'go:gyojeok.html#perm', 'set:rcp', 'aikey', 'r:approval', 'r:browser'] }
  ];
  var tab = 'home', openTabs = ['home'];
  try {   // finance.html?tab=receipt : 홈 「새 신청」에서 그 화면으로 바로 (js/request-alerts.js)
    var qTab = new URLSearchParams(location.search).get('tab');
    qTab = OLD_TABS[qTab] || qTab;
    if (qTab && !/^go:/.test(qTab) && TABS.some(function (t) { return t[0] === qTab; }) && qTab !== 'home') { tab = qTab; openTabs.push(qTab); }
  } catch (e) { /* 옛 브라우저 */ }
  function tabLabel(k) {
    if (/^soon:/.test(k)) return k.slice(5);
    for (var i = 0; i < TABS.length; i++) if (TABS[i][0] === k) return TABS[i][1];
    return k;
  }
  function groupOf(k) { for (var i = 0; i < GROUPS.length; i++) { var g = GROUPS[i]; if (g.tab === k || (g.items && g.items.indexOf(k) >= 0)) return g; } return null; }
  // 회계 기수: 오직과 같은 번호(1기 = 2024년도 = 2023.12 ~ 2024.11)
  var KISU0 = 2023;
  function kisuText(yr) {
    var r = fyRange(yr);
    function f(d) { return d.slice(2, 4) + '년 ' + d.slice(5, 7) + '월 ' + d.slice(8, 10) + '일'; }
    return (yr - KISU0) + ' 기 ( ' + f(r.from) + '~' + f(r.to) + ' )';
  }
  function fyBar() {
    var d = new Date(), y = d.getFullYear(), opts = '';
    for (var yr = y + 1; yr >= Math.max(KISU0 + 1, y - 4); yr--) opts += '<option value="' + yr + '"' + (yr === M.fy ? ' selected' : '') + '>' + kisuText(yr) + '</option>';
    return '<div class="oj-top"><div class="oj-org"><b>운평장로교회</b><span>일반장부</span></div>' +
      '<label class="oj-kisu">회계 기수 : <select id="fySel">' + opts + '</select></label></div>';
  }
  var menuBound = false;
  function menuHTML() {
    var tabsRow = '<div class="oj-open">' + openTabs.map(function (k) {
      return '<span class="oj-ot' + (k === tab ? ' on' : '') + '" data-t="' + esc(k) + '">' + esc(tabLabel(k)) + (k === 'home' ? '' : '<i data-x="' + esc(k) + '" title="닫기">×</i>') + '</span>';
    }).join('') + '</div>';
    return '<div class="fin-menu oj-menu">' + GROUPS.map(function (grp) {
      var g = groupOf(tab), active = g === grp;
      if (grp.tab) return '<button class="fm-top' + (active ? ' active' : '') + '" data-t="' + grp.tab + '">' + grp.label + '</button>';
      return '<div class="fm-group"><button class="fm-top fm-toggle' + (active ? ' active' : '') + '">' + grp.label + '</button>' +
        '<div class="fm-drop">' + grp.items.map(function (it) {
          if (it === '|') return '<hr>';
          var soon = /^soon:/.test(it);
          return '<button data-t="' + esc(it) + '" class="' + (tab === it ? 'active' : '') + (soon ? ' soon' : '') + '">' + esc(tabLabel(it)) + (soon ? '<small>준비 중</small>' : '') + '</button>';
        }).join('') + '</div></div>';
    }).join('') + '</div>' + tabsRow;
  }
  function openTab(k) {
    k = OLD_TABS[k] || k;
    if (/^go:/.test(k)) { location.href = k.slice(3); return; }
    var prev = tab;
    showTab(k);
    if (k !== prev && window.WPCBack) WPCBack.step(function () { showTab(prev); });      // 뒤로 가면 직전 탭으로(js/back-guard.js)
  }
  function showTab(k) {
    tab = k;
    if (openTabs.indexOf(k) < 0) { openTabs.push(k); if (openTabs.length > 9) openTabs.splice(1, 1); }
    render();
  }
  function soonCard(name) {
    return msgCard('「' + name + '」 준비 중', '오직 재정의 「' + name + '」 화면 자리입니다. 아직 만들지 않았습니다. 필요하시면 먼저 만들 화면으로 알려 주세요.');
  }
  // 설정 화면에서 한 칸만 보이기(오직처럼 메뉴마다 따로)
  var SET_PART = { 'set:fy': ['회계연도 설정', '결산 후 이월'], 'set:carry': ['전기 이월금'], 'set:lock': ['마감 관리'], 'set:rcp': ['기부금영수증 발급기관', '증빙 이미지'] };
  function settingsPart(p, k) {
    renderSettings(p);
    var want = SET_PART[k], tries = 0;
    (function look() {
      if (tab !== k) return;
      var hs = p.querySelectorAll('.fin-card h3');
      if (!hs.length) { if (++tries < 80) setTimeout(look, 100); return; }
      Array.prototype.forEach.call(p.querySelectorAll('.fin-card'), function (c) {
        var h = c.querySelector('h3'), t = h ? h.textContent : '';
        c.style.display = want.some(function (w) { return t.indexOf(w) === 0; }) ? '' : 'none';
      });
    })();
  }
  var WK_TAB = { report: 'wk_report', petition: 'wk_pet', claims: 'wk_claims', regular: 'wk_regular', inst: 'wk_inst', rcpts: 'wk_rcpts' };
  function render() {
    root.innerHTML = fyBar() + menuHTML() + '<div id="finFlowBar"></div><div id="finPanel"></div>';
    var sel = document.getElementById('fySel');
    if (sel) sel.onchange = function () { M.fy = Number(sel.value); render(); };
    Array.prototype.forEach.call(root.querySelectorAll('.fin-menu [data-t], .oj-open [data-t]'), function (b) {
      b.onclick = function (e) {
        var x = e.target.getAttribute && e.target.getAttribute('data-x');
        if (x) { e.stopPropagation(); var i = openTabs.indexOf(x); if (i > 0) openTabs.splice(i, 1); if (tab === x) tab = openTabs[Math.max(0, i - 1)] || 'home'; render(); return; }
        openTab(b.dataset.t);
      };
    });
    // 모바일: 위 탭을 누르면 드롭다운이 펼쳐짐(데스크톱은 마우스를 올리면)
    Array.prototype.forEach.call(root.querySelectorAll('.fin-menu .fm-toggle'), function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var grp = b.parentNode, wasOpen = grp.classList.contains('open');
        Array.prototype.forEach.call(root.querySelectorAll('.fm-group.open'), function (g) { g.classList.remove('open'); });
        if (!wasOpen) grp.classList.add('open');
      };
    });
    if (!menuBound) {
      menuBound = true;
      document.addEventListener('click', function (e) {
        if (!(e.target.closest && e.target.closest('.fm-group'))) Array.prototype.forEach.call(root.querySelectorAll('.fm-group.open'), function (g) { g.classList.remove('open'); });
      });
    }
    var p = document.getElementById('finPanel');
    if (window.FinFlow) window.FinFlow.bar(document.getElementById('finFlowBar'), flowCtx(), tab);
    var WK = { wk_report: 'report', wk_pet: 'petition', wk_claims: 'claims', wk_regular: 'regular', wk_inst: 'inst', wk_rcpts: 'rcpts' };
    if (/^soon:/.test(tab)) p.innerHTML = soonCard(tab.slice(5));
    else if (SET_PART[tab]) settingsPart(p, tab);
    else if (WK[tab]) renderWeekly(p, 'render', WK[tab]);
    else if (tab === 'home') renderHome(p);
    else if (tab === 'offering') renderOffering(p);
    else if (tab === 'bulk') renderBulk(p);
    else if (tab === 'expense') renderExpense(p);
    else if (tab === 'mobile') renderMobile(p);
    else if (tab === 'missing') renderMissing(p);
    else if (tab === 'envscan') renderEnvelope(p);
    else if (tab === 'envsticker') renderSticker(p);
    else if (tab === 'offsheet') { if (window.FinFlow) window.FinFlow.renderSheet(p, flowCtx()); else p.innerHTML = msgCard('불러오기 실패', '헌금 내역서 화면 파일을 읽지 못했습니다. 새로고침해 주세요.'); }
    else if (/^r:/.test(tab)) renderRep(p, tab.slice(2));
    else if (tab === 'aikey') renderAiKey(p);
    else if (tab === 'ledger') renderLedger(p);
    else if (tab === 'givers') renderGivers(p);
    else if (tab === 'gl') renderGL(p);
    else if (tab === 'report') renderReport(p);
    else if (tab === 'finrep') renderFinReport(p);
    else if (tab === 'bulletin') renderGiverList(p);
    else if (tab === 'receipt') renderReceipt(p);
    else if (tab === 'receiptlog') renderReceiptLog(p);
    else if (tab === 'budget' || tab === 'acct') renderBudget(p);
    else if (tab === 'settings') renderSettings(p);
    else if (tab === 'depts') renderWeekly(p, 'renderDepts');
    else renderHome(p);
  }

  // 설정 저장 — 지출결의서(petition_<주일>)는 「내가 읽은 뒤 남이 고쳤으면 저장하지 않음」(2026-11-25).
  //   두 분이 같은 주를 열어 두면 나중에 저장한 쪽이 먼저 넣은 줄을 지우던 것을 막는다.
  //   DB 함수(setting_save_if)가 아직 없으면 예전처럼 그냥 저장한다.
  function saveSetting(k, v) {
    function plain() { return WPF.call('setSetting', { key: k, value: v }).then(function () { M.settings[k] = v; }); }
    if (!/^petition_/.test(k)) return plain();
    M.settingsAt = M.settingsAt || {};
    return WPF.call('saveSettingIf', { key: k, value: v, base: M.settingsAt[k] || null }).then(function (r) {
      if (r && r.conflict) {
        M._s = false;   // 다음에 다시 불러오게
        var e = new Error('다른 분이 이 주 지출결의서를 먼저 고쳤습니다. 최신 내용을 다시 불러옵니다. 방금 고친 것은 다시 넣어 주세요.');
        e.conflict = true; throw e;
      }
      M.settings[k] = v; if (r && r.updated_at) M.settingsAt[k] = r.updated_at;
    }, function (er) {
      if (/setting_save_if|PGRST202|schema cache|404/i.test(String(er && er.message))) return plain();
      throw er;
    });
  }

  /* ── 주간 재정보고 (js/finance-weekly.js) ── */
  // 헌금누락확인요청 (2026-12-06): 성도가 대시보드 「헌금」에서 보낸 요청을 보고 처리함 / 해당 없음으로 답한다
  function renderMissing(panel) {
    var showAll = !!M._missAll;
    loading(panel);
    WPF.call('listMissing', {}).then(function (r) {
      var rows = (r.rows || []).filter(function (x) { return showAll || x.status === 'open'; });
      var nOpen = (r.rows || []).filter(function (x) { return x.status === 'open'; }).length;
      var S = { open: ['확인 중', '#B26A00'], done: ['처리됨', '#2E7D32'], rejected: ['해당 없음', '#898885'] };
      panel.innerHTML = '<div class="fin-card"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px"><h3 style="margin:0">헌금누락확인요청</h3>' +
        '<span style="color:#898885;font-size:.88rem">확인 기다리는 요청 <b style="color:#C62828">' + nOpen + '</b>건</span>' +
        '<label style="margin-left:auto;font-size:.85rem"><input type="checkbox" id="ms_all"' + (showAll ? ' checked' : '') + ' style="width:auto"> 처리한 것도 보기</label></div>' +
        '<p style="margin:0 0 10px;font-size:.84rem;color:#898885">성도님이 대시보드의 「헌금」에서 빠진 헌금을 알린 것입니다. 장부를 확인해 넣었으면 「처리함」, 이미 있거나 아니면 「해당 없음」으로 답하세요. 답은 성도님 화면에 보입니다.</p>' +
        (rows.length ? '<div style="overflow:auto"><table class="fin-table"><thead><tr><th>요청일</th><th>성도</th><th>헌금한 날</th><th>항목</th><th class="num">금액</th><th>메모</th><th>상태 · 답</th><th></th></tr></thead><tbody>' +
          rows.map(function (x) {
            var s = S[x.status] || [x.status, '#555'];
            return '<tr><td style="white-space:nowrap">' + esc(String(x.created_at).slice(0, 10)) + '</td><td>' + esc(x.requester_name || '') + '</td><td style="white-space:nowrap">' + esc(String(x.offer_date)) + '</td>' +
              '<td>' + esc(x.account || '') + '</td><td class="num">' + won(x.amount) + '</td><td style="white-space:normal;max-width:220px">' + esc(x.memo || '') + '</td>' +
              '<td style="white-space:normal;max-width:220px"><b style="color:' + s[1] + '">' + s[0] + '</b>' + (x.reply ? '<br><small>' + esc(x.reply) + '</small>' : '') + '</td>' +
              '<td style="white-space:nowrap">' + (x.status === 'open'
                ? '<button class="btn btn-line" style="padding:3px 9px;font-size:.78rem" data-go="' + esc(String(x.offer_date)) + '">전표 보기</button> <button class="btn btn-solid" style="padding:3px 9px;font-size:.78rem" data-st="done" data-id="' + x.id + '">처리함</button> <button class="btn btn-line" style="padding:3px 9px;font-size:.78rem" data-st="rejected" data-id="' + x.id + '">해당 없음</button>'
                : '<button class="btn btn-line" style="padding:3px 9px;font-size:.78rem" data-st="open" data-id="' + x.id + '">다시 열기</button>') + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<p style="margin:10px 0 0">' + (showAll ? '요청이 없습니다.' : '확인 기다리는 요청이 없습니다.') + '</p>') + '</div>';
      panel.querySelector('#ms_all').onchange = function (e) { M._missAll = e.target.checked; renderMissing(panel); };
      Array.prototype.forEach.call(panel.querySelectorAll('[data-st]'), function (b) {
        b.onclick = function () {
          var stt = b.getAttribute('data-st'), def = stt === 'done' ? '장부에 넣었습니다.' : (stt === 'rejected' ? '이미 장부에 있습니다.' : '');
          var reply = stt === 'open' ? '' : prompt('성도님께 보일 답을 적어 주세요.', def);
          if (reply == null) return;
          WPF.call('handleMissing', { id: b.getAttribute('data-id'), status: stt, reply: reply }).then(function () { renderMissing(panel); }).catch(function (e) { alert('바꾸지 못했습니다: ' + e.message); });
        };
      });
      Array.prototype.forEach.call(panel.querySelectorAll('[data-go]'), function (b) {
        b.onclick = function () { var d = b.getAttribute('data-go'); openTab('offering'); setTimeout(function () { var di = document.getElementById('o_date'); if (di) { di.value = d; di.dispatchEvent(new Event('change')); } }, 400); };
      });
    }).catch(function (e) { panel.innerHTML = msgCard('불러오지 못했습니다', /fin_missing_reqs|schema cache|404/.test(e.message) ? '헌금누락확인요청 표가 아직 없습니다(SQL 20261206_1900 실행 전).' : e.message); });
  }
  // 봉투 스캔 입력 · AI 키 (2026-12-06) — js/finance-envelope.js
  function envCtx() {
    return { M: M, esc: esc, won: won, fmtD: fmtD, call: function (a, q) { return WPF.call(a, q); },
      afterBulk: function () { M.loaded = false; }, reload: function () { return ensureVouchers(); } };
  }
  function renderEnvelope(panel) {
    if (!window.FinEnvelope) { panel.innerHTML = msgCard('불러오기 실패', '봉투 스캔 화면 파일을 읽지 못했습니다. 새로고침해 주세요.'); return; }
    loading(panel);
    ensureVouchers().then(function () { window.FinEnvelope.render(panel, envCtx()); }).catch(function (e) { panel.innerHTML = msgCard('불러오기 실패', e.message); });
  }
  // 봉투 스티커(이름(배우자) · QR — A4 24칸 65×34mm) — js/finance-sticker.js
  function renderSticker(panel) {
    if (!window.FinSticker) { panel.innerHTML = msgCard('불러오기 실패', '봉투 스티커 화면 파일을 읽지 못했습니다. 새로고침해 주세요.'); return; }
    loading(panel);
    ensureVouchers().then(function () { window.FinSticker.render(panel, envCtx()); }).catch(function (e) { panel.innerHTML = msgCard('불러오기 실패', e.message); });
  }
  // 「준비 중」이던 화면 14개(2026-12-07 담임목사: "준비 중인 것들을 다 활성화 하세요") — js/finance-reports.js
  function repCtx() {
    return { M: M, me: M.me, esc: esc, won: won, fmtD: fmtD, pad2: pad2, today: today, call: function (a, q) { return WPF.call(a, q); },
      ensureVouchers: ensureVouchers, ensureBudget: ensureBudget, ensureSettings: ensureSettings, fyRange: fyRange, fyOfDate: fyOfDate,
      carryover: carryover, balanceBefore: balanceBefore, carryNote: carryNote, withPrint: withPrint, msgCard: msgCard, loading: loading,
      saveSetting: saveSetting, weekRange: weekRange, kisuText: kisuText, KISU0: KISU0,
      reloadMasters: function () { return WPF.call('masters').then(function (m) { M.services = m.services || []; }); } };
  }
  function renderRep(panel, kind) {
    if (!window.FinReports) { panel.innerHTML = msgCard('불러오기 실패', '보고서 화면 파일을 읽지 못했습니다. 새로고침해 주세요.'); return; }
    window.FinReports.render(kind, panel, repCtx());
  }
  function renderAiKey(panel) {
    if (!window.FinEnvelope) { panel.innerHTML = msgCard('불러오기 실패', 'AI 키 화면 파일을 읽지 못했습니다. 새로고침해 주세요.'); return; }
    window.FinEnvelope.renderKey(panel, envCtx());
  }
  // 모바일헌금 집금내역(농협 거래내역 파일 → 헌금 전표) — js/finance-mobile.js
  var pendingBankFile = null;   // 헌금전표엑셀입력에 넣은 농협 거래내역 → 이 화면으로 넘겨 온라인으로 넣는다
  function renderMobile(panel) {
    if (!window.FinMobile) { panel.innerHTML = msgCard('불러오기 실패', '모바일헌금 화면 파일을 읽지 못했습니다. 새로고침해 주세요.'); return; }
    loading(panel);
    ensureVouchers().then(function () {
      var bf = pendingBankFile; pendingBankFile = null;
      window.FinMobile.render(panel, { M: M, esc: esc, won: won, fmtD: fmtD, parseXlsx: parseXlsx, call: function (a, q) { return WPF.call(a, q); },
        afterBulk: function () { M.loaded = false; }, reload: function () { return ensureVouchers(); } }, bf);
    }).catch(function (e) { panel.innerHTML = msgCard('불러오기 실패', e.message); });
  }
  function wkCtx() {
    return {
      M: M, fy: function () { return M.fy; }, fyRange: fyRange, carryInfo: carryInfo, balanceBefore: balanceBefore,
      fmtD: fmtD, today: today, won: won, esc: esc, call: function (a, p) { return WPF.call(a, p); },
      save: function (k, v) { return saveSetting(k, v); },
      load: function () { return Promise.all([ensureVouchers(), ensureBudget(), ensureSettings()]); }
    };
  }
  // 「지출 자동 입력」(2026-12-06 담임목사: "지출을 자동으로 입력하기 버튼을 만들어 주세요. 누르면 입력되도록")
  //   그 날짜가 든 주의 지출결의서 정기 지출 · 할부 · 선교헌금을 미리 보여 주고, 「입력」을 누르면 전표로 넣는다.
  //   2026-12-25: 지출결의서 화면의 「지출에 적용하기」도 이 창을 쓴다(o.title · o.go · o.none 으로 글만 바꿈).
  function openAutoExpense(dateStr, after, o) {
    o = o || {};
    var fw = window.FinWeekly;
    if (!fw || !fw.planWeek) { alert('주간 재정보고 화면 파일을 읽지 못했습니다. 새로고침해 주세요.'); return; }
    var X = wkCtx(), sun = fw.sundayOf(dateStr || today());
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:200;display:flex;align-items:flex-start;justify-content:center;padding:60px 14px;overflow:auto';
    ov.innerHTML = '<div class="fin-card" style="max-width:760px;width:100%;margin:0"><h3 style="margin:0 0 6px">' + esc(o.title || '지출 자동 입력') + ' — ' + esc(sun) + ' 주일 (' + esc(fw.weekName(sun)) + ')</h3><div id="ae_body"><p class="qt-loading">그 주 지출결의서를 읽는 중…</p></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><span class="fin-msg" id="ae_msg" style="margin-right:auto"></span><button class="btn btn-line" id="ae_close">닫기</button><button class="btn btn-solid" id="ae_go" disabled>' + esc(o.go || '입력') + '</button></div></div>';
    document.body.appendChild(ov);
    function close() { ov.remove(); }
    ov.querySelector('#ae_close').onclick = close;
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    var body = ov.querySelector('#ae_body'), go = ov.querySelector('#ae_go'), msg = ov.querySelector('#ae_msg'), plan = null;
    fw.planWeek(X, sun).then(function (P) {
      plan = P;
      function sec(title, list, how, color) {
        if (!list.length) return '';
        var t = list.reduce(function (a, o) { return a + (Number((o.w || {}).amount != null ? o.w.amount : (o.v || {})['금액']) || 0); }, 0);
        return '<div style="margin:10px 0 4px;font-weight:700;color:' + (color || '#111') + '">' + title + ' ' + list.length + '건 · ' + won(t) + '원</div><table class="fin-table"><tbody>' +
          list.map(function (o) { var w = o.w || {}, v = o.v || {}; return '<tr><td>' + esc(w.account || v['계정'] || '') + '</td><td>' + esc(w.memo || v['적요'] || '') + '</td><td>' + esc(w.payer || v['헌금자'] || '') + '</td><td class="num">' + won(w.amount != null ? w.amount : v['금액']) + '</td><td style="font-size:.78rem;color:#898885">' + how(o) + '</td></tr>'; }).join('') + '</tbody></table>';
      }
      var todo = P.add.length + P.adopt.length + P.upd.length + P.del.length;
      body.innerHTML =
        sec('새로 넣음', P.add, function () { return ''; }, '#C62828') +
        sec('이미 손으로 넣은 전표와 이음(새로 넣지 않음)', P.adopt, function (o) { return '손 입력 ' + won(o.v['금액']) + '원'; }) +
        sec('결의서와 달라 고침', P.upd, function (o) { return '지금 ' + won(o.v['금액']) + '원 → 결의서대로'; }) +
        sec('결의서에서 빠져 지움', P.del, function () { return '자동 입력했던 전표'; }) +
        sec('이미 들어가 있음', P.same, function () { return ''; }, '#898885') +
        sec('손으로 고치거나 지워서 건드리지 않음', P.skip, function () { return ''; }, '#898885') +
        (P.other.length ? '<p style="font-size:.84rem;color:#898885;margin:10px 0 0">그 밖에 이 주에 손으로 넣은 지출 ' + P.other.length + '건은 그대로 둡니다.</p>' : '') +
        (!todo ? '<p style="margin:10px 0 0"><b>넣을 것이 없습니다.</b> ' + esc(o.none || '이 주 지출결의서의 정기 지출은 모두 들어가 있습니다.') + '</p>' : '');
      go.disabled = !todo;
      go.textContent = todo ? (o.go || '입력') + ' (' + todo + '건)' : (o.go || '입력');
    }).catch(function (e) { body.innerHTML = msgCard('읽지 못했습니다', e.message); });
    go.onclick = function () {
      if (!plan) return;
      go.disabled = true; msg.style.color = '#898885'; msg.textContent = '넣는 중…';
      fw.applyPlan(X, plan).then(function (n) {
        M.loaded = false; close();
        if (after) after(n);
      }).catch(function (e) { go.disabled = false; msg.style.color = '#A33A2A'; msg.textContent = '넣지 못했습니다: ' + e.message; });
    };
  }
  function renderWeekly(panel, fn, view) {
    if (!window.FinWeekly) { panel.innerHTML = msgCard('불러오기 실패', '주간 재정보고 화면 파일을 읽지 못했습니다. 새로고침해 주세요.'); return; }
    window.FinWeekly[fn || 'render'](panel, {
      view: view, goto: function (v) { if (WK_TAB[v]) openTab(WK_TAB[v]); },
      autoExpense: openAutoExpense,   // 지출결의서 「지출에 적용하기」
      M: M, fy: function () { return M.fy; }, fyRange: fyRange, carryInfo: carryInfo, balanceBefore: balanceBefore,
      fmtD: fmtD, today: today, won: won, esc: esc, call: function (a, p) { return WPF.call(a, p); },
      save: function (k, v) { return saveSetting(k, v); },
      load: function () { return Promise.all([ensureVouchers(), ensureBudget(), ensureSettings()]); }
    });
  }

  // 「이번 주 헌금 정리」(2026-12-09 담임목사) — js/finance-flow.js: 홈 박스 · 화면 위 진행 줄 · 헌금 내역서
  function flowCtx() {
    return { M: M, esc: esc, won: won, fmtD: fmtD, today: today, openTab: openTab, rerender: render, printDoc: printDoc, msgCard: msgCard, loading: loading,
      ensureVouchers: ensureVouchers, autoExpense: openAutoExpense, setWeek: (window.FinWeekly && window.FinWeekly.setWeek) || null,
      planWeek: (window.FinWeekly && window.FinWeekly.planWeek) ? function (sun) { return window.FinWeekly.planWeek(wkCtx(), sun); } : null };
  }

  /* ── 홈 대시보드 ── */
  // 「헌금봉투 신청이 들어왔는데, 재정관리 홈에서 보여야 합니다」(2026-12-07 담임목사)
  //   인쇄를 기다리는 신청(open)과 인쇄해 두고 아직 나눠 주지 않은 것(printed). 없으면 칸을 만들지 않는다.
  function homeEnvReqs(box) {
    if (!box) return;
    WPF.call('listEnvReqs', {}).then(function (r) {
      var all = (r && r.rows) || [], open = all.filter(function (x) { return x.status === 'open'; }), printed = all.filter(function (x) { return x.status === 'printed'; });
      if (!open.length && !printed.length) { box.innerHTML = ''; return; }
      var EN = { common: '감사헌금', season: '절기', monthly: '월정', baptism: '세례교인 의무금', special: '특별', hoebi: '회비', ilcheon: '일천번' };
      function line(x) {
        return '<tr><td style="white-space:nowrap">' + esc(String(x.created_at || '').slice(5, 10)) + '</td><td><b>' + esc(x.name1 + (x.name2 ? ' · ' + x.name2 : '')) + '</b></td><td>' + esc((EN[x.env] || '감사헌금') + (x.org ? ' · ' + x.org : '')) + (x.kind === 'couple' ? ' · 부부' : ' · 개인') + '</td><td class="num">' + esc(String(x.qty)) + '장</td><td style="color:#565552">' + esc(x.memo || '') + '</td></tr>';
      }
      box.innerHTML = '<div class="fin-card" style="border-left:4px solid #C62828"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">' +
        '<b style="font-size:1.05rem">✉ 감사헌금 봉투 신청</b>' +
        '<span>인쇄 기다림 <b style="color:#C62828">' + open.length + '</b>건' + (printed.length ? ' · 인쇄해 둠(나눠 주기 전) <b>' + printed.length + '</b>건' : '') + '</span>' +
        '<button type="button" class="btn btn-solid" data-envreq style="margin-left:auto;padding:6px 14px">신청 보기 · 인쇄 →</button></div>' +
        (open.length ? '<div style="overflow:auto;margin-top:8px"><table class="fin-table" style="font-size:.88rem"><thead><tr><th>신청일</th><th>이름</th><th>봉투</th><th class="num">장수</th><th>남긴 말</th></tr></thead><tbody>' + open.slice(0, 8).map(line).join('') + '</tbody></table></div>' +
          (open.length > 8 ? '<p style="margin:6px 0 0;color:#898885;font-size:.84rem">외 ' + (open.length - 8) + '건</p>' : '') : '') + '</div>';
      box.querySelector('[data-envreq]').onclick = function () { openTab('r:envreq'); };
    }).catch(function () { box.innerHTML = ''; });
  }
  function renderHome(panel) {
    loading(panel);
    Promise.all([ensureVouchers(), ensureBudget(), ensureSettings()]).then(function () {
      function p2(n) { return ('0' + n).slice(-2); }
      function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
      function shift(ds, n) { var d = new Date(ds + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); }
      function mWeek(ds) { var d = new Date(ds + 'T00:00:00'); var day = (d.getDay() + 6) % 7; var s = new Date(d); s.setDate(d.getDate() - day); var e = new Date(s); e.setDate(s.getDate() + 6); return { from: ymd(s), to: ymd(e) }; } // 월~일
      function isGrp(c) { return String(c || '').slice(-4) === '0000'; }
      function parOf(c) { return String(c || '').slice(0, 3) + '0000'; }
      var fyR = fyRange(M.fy);
      var thisWk = mWeek(today()), lastWk = mWeek(shift(today(), -7));

      var fy = vouchersFY(), ti = 0, te = 0, months = {}, order = [];
      fy.forEach(function (v) { var amt = Number(v['금액']) || 0, m = String(v['일자']).slice(0, 7); if (!months[m]) { months[m] = { inc: 0, exp: 0 }; order.push(m); } if (String(v['구분']) === '수입') { ti += amt; months[m].inc += amt; } else { te += amt; months[m].exp += amt; } });
      order.sort();
      var carry = carryover(), bal = carry + ti - te;

      function sumByAcc(gubun, from, to) { var m = {}; M.vouchers.forEach(function (v) { if (String(v['구분']) !== gubun) return; var d = fmtD(v['일자']); if (d < from || d > to) return; var a = v['계정'] || ''; m[a] = (m[a] || 0) + (Number(v['금액']) || 0); }); return m; }

      // 항/목 트리 상태표 (cols = [{label, from, to}, …])
      function statusTable(gubun, cols) {
        var maps = cols.map(function (c) { return sumByAcc(gubun, c.from, c.to); });
        var all = M.budget.filter(function (b) { return String(b['구분']) === gubun; });
        var groups = all.filter(function (b) { return isGrp(b['계정코드']); }).sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); });
        var byParent = {}; all.filter(function (b) { return !isGrp(b['계정코드']); }).forEach(function (b) { var pp = parOf(b['계정코드']); (byParent[pp] = byParent[pp] || []).push(b); });
        var totals = cols.map(function () { return 0; }), seen = {};
        var body = groups.map(function (gr) {
          var kids = (byParent[gr['계정코드']] || []).sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); });
          var gs = cols.map(function () { return 0; });
          var kidRows = kids.map(function (k) {
            // 전표에는 계정 이름만 있어서, 같은 이름의 목이 두 항에 있으면(예: 목회비-원로목사 · 휴가비-원로목사)
            // 금액을 양쪽에 다 넣으면 합계가 두 배가 된다. 코드가 앞선 쪽에만 넣는다.
            var nm = k['계정이름'], dupName = !!seen[nm]; seen[nm] = 1;
            var vals = maps.map(function (mp, i) { var v = dupName ? 0 : (mp[nm] || 0); gs[i] += v; return v; });
            if (vals.every(function (v) { return !v; })) return '';   // 빈(0) 목 숨김
            return '<tr><td style="padding-left:20px;color:#5B5A57">' + esc(nm) + '</td>' + vals.map(function (v) { return '<td class="num">' + won(v) + '</td>'; }).join('') + '</tr>';
          }).join('');
          gs.forEach(function (v, i) { totals[i] += v; });
          if (gs.every(function (v) { return !v; })) return '';      // 빈(0) 항 숨김
          return '<tr style="font-weight:700;background:#FDFCF9"><td>' + esc(gr['계정이름']) + '</td>' + gs.map(function (v) { return '<td class="num">' + won(v) + '</td>'; }).join('') + '</tr>' + kidRows;
        }).join('');
        var others = cols.map(function () { return 0; }), hasOther = false;
        maps.forEach(function (mp, i) { Object.keys(mp).forEach(function (nm) { if (!seen[nm]) { others[i] += mp[nm]; if (mp[nm]) hasOther = true; } }); });
        if (hasOther) { totals = totals.map(function (v, i) { return v + others[i]; }); body += '<tr><td style="padding-left:20px;color:#A7A6A3">기타</td>' + others.map(function (v) { return '<td class="num">' + won(v) + '</td>'; }).join('') + '</tr>'; }
        if (!body) body = '<tr><td colspan="' + (cols.length + 1) + '" style="color:#A7A6A3;padding:14px;text-align:center">내역 없음</td></tr>';
        return '<div style="overflow:auto;max-height:430px;margin-top:10px"><table class="fin-table"><thead><tr><th>' + gubun + ' 항목</th>' + cols.map(function (c) { return '<th class="num">' + c.label + '</th>'; }).join('') + '</tr></thead>' +
          '<tbody><tr style="font-weight:700;color:' + (gubun === '수입' ? '#111111' : '#A33A2A') + '"><td>' + gubun + ' 합계</td>' + totals.map(function (v) { return '<td class="num">' + won(v) + '</td>'; }).join('') + '</tr>' + body + '</tbody></table></div>';
      }

      function stat(label, val, color) { return '<div style="flex:1;min-width:150px;background:#fff;border:1px solid #F7F6F3;border-radius:2px;padding:14px 16px"><div style="color:#898885;font-size:.78rem;margin-bottom:6px">' + label + '</div><div style="font-size:1.3rem;font-weight:700;color:' + color + '">' + won(val) + '<span style="font-size:.8rem;font-weight:400">원</span></div></div>'; }

      // 월별 차트 (막대 + 추세선 + 호버 hit영역)
      function monthChart() {
        var n = order.length; if (!n) return '<p style="color:#A7A6A3;margin-top:14px">내역 없음</p>';
        var W = Math.max(360, n * 80), H = 210, PT = 14, PB = 30, PL = 12, PR = 12;
        var ph = H - PT - PB, pw = W - PL - PR, baseY = PT + ph;
        var maxV = Math.max.apply(null, order.map(function (m) { return Math.max(months[m].inc, months[m].exp); }).concat([1]));
        function cx(i) { return PL + (i + 0.5) * (pw / n); }
        function yv(v) { return PT + ph - (v / maxV) * ph; }
        var INC = '#34C759', EXP = '#FF3B30';
        var bw = 11, rects = '', incPts = [], expPts = [], dots = '', hits = '', labels = '';
        order.forEach(function (m, i) {
          var c = cx(i), inc = months[m].inc, exp = months[m].exp, xi = c - bw - 1.5, xe = c + 1.5;
          rects += '<rect x="' + xi + '" y="' + yv(inc) + '" width="' + bw + '" height="' + (baseY - yv(inc)) + '" rx="3" fill="' + INC + '" opacity="0.42"></rect>';
          rects += '<rect x="' + xe + '" y="' + yv(exp) + '" width="' + bw + '" height="' + (baseY - yv(exp)) + '" rx="3" fill="' + EXP + '" opacity="0.42"></rect>';
          incPts.push((xi + bw / 2).toFixed(1) + ',' + yv(inc).toFixed(1));
          expPts.push((xe + bw / 2).toFixed(1) + ',' + yv(exp).toFixed(1));
          dots += '<circle cx="' + (xi + bw / 2) + '" cy="' + yv(inc) + '" r="3.6" fill="' + INC + '" stroke="#fff" stroke-width="1.6"></circle><circle cx="' + (xe + bw / 2) + '" cy="' + yv(exp) + '" r="3.6" fill="' + EXP + '" stroke="#fff" stroke-width="1.6"></circle>';
          hits += '<rect class="mc-hit" data-i="' + i + '" x="' + (c - (pw / n) / 2) + '" y="' + PT + '" width="' + (pw / n) + '" height="' + ph + '" fill="transparent" style="cursor:pointer"></rect>';
          labels += '<text x="' + c + '" y="' + (H - 10) + '" text-anchor="middle" font-size="11" fill="#8D8C89">' + m.slice(5) + '월</text>';
        });
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" preserveAspectRatio="xMidYMid meet" style="height:auto;max-width:' + W + 'px">' +
          rects +
          '<polyline points="' + incPts.join(' ') + '" fill="none" stroke="' + INC + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></polyline>' +
          '<polyline points="' + expPts.join(' ') + '" fill="none" stroke="' + EXP + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></polyline>' +
          dots + labels + hits + '</svg>';
      }

      // 헌금 항목별 도넛(연간 수입) — 클릭 상세
      var incFY = sumByAcc('수입', fyR.from, fyR.to);
      var PAL = ['#858481', '#30D158', '#FF9F0A', '#FF453A', '#BF5AF2', '#FF375F', '#B3B2AF', '#FF9500', '#A2A19E', '#8B8A87', '#66D4CF', '#FFD60A', '#FF6482', '#8D8C89', '#81807D', '#34C759'];
      var dnEnts = Object.keys(incFY).map(function (k) { return { k: k, v: incFY[k] }; }).filter(function (e) { return e.v > 0; }).sort(function (a, b) { return b.v - a.v; });
      var dnTotal = dnEnts.reduce(function (s, e) { return s + e.v; }, 0);
      var dnCount = {}; M.vouchers.forEach(function (v) { if (String(v['구분']) !== '수입') return; var d = fmtD(v['일자']); if (d < fyR.from || d > fyR.to) return; var a = v['계정'] || ''; dnCount[a] = (dnCount[a] || 0) + 1; });
      function donut() {
        if (!dnTotal) return '<p style="color:#A7A6A3;margin-top:12px">내역 없음</p>';
        var R = 68, SW = 22, C = 2 * Math.PI * R, GAP = dnEnts.length > 1 ? 2.5 : 0, off = 0;
        var segs = dnEnts.map(function (e, i) { var frac = e.v / dnTotal * C, len = Math.max(0.5, frac - GAP); var s = '<circle class="dn-seg" data-i="' + i + '" r="' + R + '" cx="90" cy="90" fill="none" stroke="' + PAL[i % PAL.length] + '" stroke-width="' + SW + '" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 90 90)" style="cursor:pointer;transition:opacity .15s"></circle>'; off += frac; return s; }).join('');
        var svg = '<svg viewBox="0 0 180 180" width="230" height="230" style="flex:0 0 auto;max-width:64vw">' + segs + '<text x="90" y="85" text-anchor="middle" font-size="11" fill="#8D8C89">헌금 합계</text><text x="90" y="107" text-anchor="middle" font-size="14" font-weight="700" fill="#13120F">' + won(dnTotal) + '</text></svg>';
        var legend = '<div style="flex:1;min-width:220px;display:flex;flex-direction:column;gap:2px">' + dnEnts.map(function (e, i) { return '<div class="dn-leg" data-i="' + i + '" style="display:flex;align-items:center;gap:8px;font-size:.85rem;cursor:pointer;padding:3px 7px;border-radius:2px"><span style="width:10px;height:10px;border-radius:50%;background:' + PAL[i % PAL.length] + ';flex:0 0 auto"></span><span style="flex:1;color:#13120F">' + esc(e.k) + '</span><b style="font-variant-numeric:tabular-nums">' + won(e.v) + '</b><span style="color:#A7A6A3;width:42px;text-align:right">' + (e.v / dnTotal * 100).toFixed(0) + '%</span></div>'; }).join('') + '</div>';
        return '<div><div style="display:flex;gap:22px;flex-wrap:wrap;align-items:center;justify-content:center;margin-top:12px">' + svg + legend + '</div>' +
          '<div id="dnDetail" style="margin-top:14px;padding:11px 14px;background:#FDFCF9;border:1px solid #F9F8F5;border-radius:2px;font-size:.9rem;color:#898885">항목(도넛·범례)을 클릭하면 금액·비율·건수가 표시됩니다.</div></div>';
      }

      var wkCols = [{ label: '지난주', from: lastWk.from, to: lastWk.to }, { label: '이번주', from: thisWk.from, to: thisWk.to }];
      function totMap(m) { var s = 0; for (var k in m) s += m[k]; return s; }
      var incLT = totMap(sumByAcc('수입', lastWk.from, lastWk.to)), incTT = totMap(sumByAcc('수입', thisWk.from, thisWk.to));
      var expLT = totMap(sumByAcc('지출', lastWk.from, lastWk.to)), expTT = totMap(sumByAcc('지출', thisWk.from, thisWk.to));
      var incFYt = totMap(incFY), expFYt = totMap(sumByAcc('지출', fyR.from, fyR.to));
      function wkRight(l, t) { return '<span style="color:#A7A6A3">지난주</span> <b>' + won(l) + '</b> <span style="color:#A7A6A3">· 이번주</span> <b>' + won(t) + '</b>'; }
      function cardHead(title, color, right) { return '<div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:6px"><b style="color:' + color + '">' + title + '</b><span style="font-size:.85rem">' + right + '</span></div>'; }
      panel.innerHTML =
        '<div id="homeFlow"></div><div id="homeEnvReq"></div>' +
        // 월별 차트 + 도넛 (상단)
        '<div class="fin-card"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:24px">' +
          '<div><b>📊 월별 수입·지출</b> <span style="font-size:.76rem"><span style="color:#34C759">● 수입</span> <span style="color:#FF3B30">● 지출</span> <span style="color:#A7A6A3">· 막대+추세선</span></span>' +
            '<div id="mcWrap" style="position:relative;margin-top:14px">' + monthChart() + '<div id="mcTip" style="position:absolute;display:none;background:#111111;color:#fff;font-size:.76rem;line-height:1.45;padding:6px 9px;border-radius:2px;pointer-events:none;white-space:nowrap;z-index:5;box-shadow:0 4px 12px rgba(0,0,0,.25)"></div></div></div>' +
          '<div><b>🍩 헌금 항목별 (연간)</b>' + donut() + '</div>' +
        '</div></div>' +
        // KPI 요약
        carryNote() + '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:18px">' + stat('전기 이월금', carry, '#898885') + stat('당기 수입', ti, '#111111') + stat('당기 지출', te, '#A33A2A') + stat('현재 잔액', bal, '#111111') + '</div>' +
        // 주간 수입/지출 현황
        '<h3 style="margin:6px 0 10px;color:var(--accent,#111111)">주간 현황 <span style="font-size:.8rem;font-weight:400;color:#A7A6A3">지난주 ' + esc(lastWk.from) + '~' + esc(lastWk.to) + ' · 이번주 ' + esc(thisWk.from) + '~' + esc(thisWk.to) + '</span></h3>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:16px;margin-bottom:8px">' +
          '<div class="fin-card">' + cardHead('＋ 수입 현황', '#111111', wkRight(incLT, incTT)) + statusTable('수입', wkCols) + '</div>' +
          '<div class="fin-card">' + cardHead('－ 지출 현황', '#A33A2A', wkRight(expLT, expTT)) + statusTable('지출', wkCols) + '</div>' +
        '</div>' +
        // 연간 현황
        '<h3 style="margin:22px 0 10px;color:var(--accent,#111111)">' + M.fy + '년 현황 <span style="font-size:.8rem;font-weight:400;color:#A7A6A3">' + esc(fyR.from) + ' ~ ' + esc(fyR.to) + '</span></h3>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:16px">' +
          '<div class="fin-card">' + cardHead('수입 (연간 누계)', '#111111', '<b style="color:#111111">' + won(incFYt) + '원</b>') + statusTable('수입', [{ label: '금액', from: fyR.from, to: fyR.to }]) + '</div>' +
          '<div class="fin-card">' + cardHead('지출 (연간 누계)', '#A33A2A', '<b style="color:#A33A2A">' + won(expFYt) + '원</b>') + statusTable('지출', [{ label: '금액', from: fyR.from, to: fyR.to }]) + '</div>' +
        '</div>';
      if (window.FinFlow) window.FinFlow.homeBox(panel.querySelector('#homeFlow'), flowCtx());
      homeEnvReqs(panel.querySelector('#homeEnvReq'));
      var mcWrap = panel.querySelector('#mcWrap'), mcTip = panel.querySelector('#mcTip');
      if (mcWrap && mcTip) Array.prototype.forEach.call(mcWrap.querySelectorAll('.mc-hit'), function (h) {
        function show(e) {
          var i = +h.getAttribute('data-i'), m = order[i];
          mcTip.innerHTML = '<b>' + m + '</b><br>수입 ' + won(months[m].inc) + '원<br>지출 ' + won(months[m].exp) + '원';
          var r = mcWrap.getBoundingClientRect(), x = e.clientX - r.left + 12, y = e.clientY - r.top + 10;
          if (x > r.width - 130) x = e.clientX - r.left - 130;
          mcTip.style.left = x + 'px'; mcTip.style.top = y + 'px'; mcTip.style.display = 'block';
        }
        h.addEventListener('mousemove', show); h.addEventListener('mouseenter', show);
        h.addEventListener('mouseleave', function () { mcTip.style.display = 'none'; });
      });
      // 도넛 클릭 → 상세(금액·비율·건수) + 선택 강조
      var dnDetail = panel.querySelector('#dnDetail');
      function selDonut(i) {
        var e = dnEnts[i]; if (!e || !dnDetail) return;
        dnDetail.innerHTML = '<span style="display:inline-block;width:13px;height:13px;border-radius:50%;background:' + PAL[i % PAL.length] + ';margin-right:9px;vertical-align:middle"></span><b style="color:#13120F">' + esc(e.k) + '</b> &nbsp;·&nbsp; <b style="color:#111111">' + won(e.v) + '원</b> &nbsp;·&nbsp; ' + (e.v / dnTotal * 100).toFixed(1) + '% &nbsp;·&nbsp; ' + (dnCount[e.k] || 0) + '건';
        Array.prototype.forEach.call(panel.querySelectorAll('.dn-seg'), function (s) { s.style.opacity = (+s.getAttribute('data-i') === i) ? '1' : '0.25'; });
        Array.prototype.forEach.call(panel.querySelectorAll('.dn-leg'), function (l) { l.style.background = (+l.getAttribute('data-i') === i) ? '#FBFAF7' : 'transparent'; });
      }
      Array.prototype.forEach.call(panel.querySelectorAll('.dn-seg,.dn-leg'), function (x) { x.addEventListener('click', function () { selDonut(+x.getAttribute('data-i')); }); });
    }).catch(function (e) { panel.innerHTML = msgCard('조회 실패', e.message); });
  }

  function accOptions(type, group) {
    return M.accounts.filter(function (a) { return String(a['구분']) === type && (!group || String(a['분류']) === group); })
      .map(function (a) { return '<option value="' + esc(a['계정명']) + '">' + esc(a['계정명']) + '</option>'; }).join('');
  }
  function svcOptions() { return M.services.map(function (s) { return '<option value="' + esc(s['예배명']) + '">' + esc(s['예배명']) + '</option>'; }).join(''); }
  function loading(el) { el.innerHTML = '<p class="qt-loading">불러오는 중…</p>'; }

  /* ── 헌금입력 (입력/조회 서브탭) ── */
  function renderOffering(panel) {
    panel.innerHTML =
      '<div style="display:flex;gap:8px;margin-bottom:14px">' +
      '<button type="button" class="btn os2" data-s="input">＋ 입력</button>' +
      '<button type="button" class="btn os2" data-s="lookup">🔍 조회</button>' +
      '</div><div id="o_sub"></div>';
    var sub = panel.querySelector('#o_sub');
    var tabs = panel.querySelectorAll('.os2');
    function setA(b) { Array.prototype.forEach.call(tabs, function (x) { x.style.background = '#fff'; x.style.color = 'var(--accent,#111111)'; x.style.border = '1px solid #D9D8D5'; }); b.style.background = 'var(--accent,#111111)'; b.style.color = '#fff'; b.style.border = '1px solid var(--accent,#111111)'; }
    function show(s, b) { setA(b); if (s === 'lookup') renderOfferingLookup(sub); else renderOfferingInput(sub); }
    Array.prototype.forEach.call(tabs, function (b) { b.onclick = function () { show(b.dataset.s, b); }; });
    show('input', tabs[0]);
  }

  // 조회: 이름·기간으로 헌금 즉시 검색
  function renderOfferingLookup(panel) {
    panel.innerHTML =
      '<div class="fin-card"><div class="fin-grid">' +
      '<div class="form-field"><label>헌금자 이름</label><input type="text" id="oq_name" placeholder="이름 일부"></div>' +
      '<div class="form-field"><label>시작일</label><input type="date" id="oq_from"></div>' +
      '<div class="form-field"><label>종료일</label><input type="date" id="oq_to"></div>' +
      '<div class="form-field" style="align-self:end"><button class="btn btn-solid" id="oq_go">조회</button></div>' +
      '</div></div><div id="oq_out"></div>';
    var out = panel.querySelector('#oq_out');
    function draw() {
      loading(out);
      ensureVouchers().then(function () {
        var nm = panel.querySelector('#oq_name').value.trim();
        var f = panel.querySelector('#oq_from').value, t = panel.querySelector('#oq_to').value;
        var list = M.vouchers.filter(function (x) {
          if (String(x['종류']) !== '헌금') return false;
          var d = fmtD(x['일자']);
          if (f && d < f) return false; if (t && d > t) return false;
          if (nm && String(x['헌금자'] || '').indexOf(nm) < 0) return false;
          return true;
        }).sort(function (a, b) { return fmtD(b['일자']).localeCompare(fmtD(a['일자'])); });
        var tot = list.reduce(function (s, x) { return s + (Number(x['금액']) || 0); }, 0);
        if (!list.length) { out.innerHTML = '<div class="fin-card">조회된 헌금이 없습니다.</div>'; return; }
        out.innerHTML = '<div class="fin-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>' + list.length + '건</b><b style="color:#111111">' + won(tot) + '원</b></div><div style="overflow:auto;max-height:520px"><table class="fin-table"><thead><tr><th>일자</th><th>항목</th><th>헌금자</th><th class="num">금액</th></tr></thead><tbody>' +
          list.map(function (x) { return '<tr><td style="white-space:nowrap">' + esc(fmtD(x['일자'])) + '</td><td>' + esc(x['계정'] || '') + '</td><td>' + esc(x['헌금자'] || '') + '</td><td class="num">' + won(x['금액']) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
      }).catch(function (e) { out.innerHTML = msgCard('조회 실패', e.message); });
    }
    panel.querySelector('#oq_go').onclick = draw;
    panel.querySelector('#oq_name').addEventListener('keydown', function (e) { if (e.key === 'Enter') draw(); });
    draw();
  }

  // 입력 폼
  function renderOfferingInput(panel) {
    // 2026-11-29: 오직 헌금전표입력처럼 한 줄 입력(머리 줄 + 입력 줄). 칸 id 는 그대로라 아래 동작은 같다.
    panel.innerHTML =
      '<div class="fin-card"><div class="oj-bar"><b style="margin-right:auto">헌금전표입력</b><span class="fin-msg" id="o_msg"></span><span id="o_acctot" style="font-size:.9rem;padding:5px 12px;border:1px solid #E5E4E1;background:#FDFCF9;border-radius:2px;white-space:nowrap"></span><button class="btn btn-solid" id="o_add">전표추가</button></div>' +
      '<div class="oj-scroll"><div class="oj-line" style="grid-template-columns:158px minmax(120px,1fr) 100px minmax(120px,1.1fr) minmax(120px,1.2fr) minmax(120px,1.2fr) 120px minmax(130px,1.4fr)">' +
      '<div class="form-field"><label>일자</label><input type="date" id="o_date" value="' + today() + '"></div>' +
      '<div class="form-field"><label>예배</label><select id="o_svc">' + svcOptions() + '</select></div>' +
      '<div class="form-field"><label>수단</label><select id="o_method"><option>현금</option><option value="통장">온라인(통장)</option></select></div>' +
      '<div class="form-field"><label>계정이름</label><div id="o_acc_wrap" style="display:flex;gap:0;position:relative;align-items:center"><input type="text" id="o_acc_name" autocomplete="off" lang="ko" inputmode="text" placeholder="계정 이름 → 선택" style="flex:1"><button type="button" class="btn btn-line" id="o_acc_btn" style="padding:4px 9px;margin-right:6px;font-size:.9rem" title="전체 보기">🔍</button></div><input type="hidden" id="o_acc"></div>' +
      '<div class="form-field"><label>이름</label><div style="position:relative"><input type="text" id="o_payer" autocomplete="off" lang="ko" inputmode="text" placeholder="이름 → 선택"></div><input type="hidden" id="o_key"><input type="hidden" id="o_spouseKey"></div>' +
      '<div class="form-field"><label class="sw" style="display:flex;align-items:center;gap:5px;cursor:pointer" title="체크하면 헌금자의 배우자를 자동으로 채웁니다"><input type="checkbox" id="o_couple_top" style="width:auto;margin:0"> 배우자 (부부)</label><div style="position:relative"><input type="text" id="o_spouse" autocomplete="off" lang="ko" inputmode="text" placeholder="부부 함께 시 자동"></div><input type="hidden" id="o_spouse_key"></div>' +
      '<div class="form-field"><label>금액</label><input type="text" id="o_amt" lang="ko" placeholder="0" style="text-align:right;font-weight:700"></div>' +
      '<div class="form-field"><label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="o_memo_on" style="width:auto;margin:0"> 적요</label><input type="text" id="o_memo" disabled placeholder="체크하면 입력"></div>' +
      '</div></div></div><div id="o_today"></div>';
    var payerEl = panel.querySelector('#o_payer'), spouseEl = panel.querySelector('#o_spouse'), coupleTop = panel.querySelector('#o_couple_top');
    var lastPick = null;
    function focusAmt() { setTimeout(function () { var a = panel.querySelector('#o_amt'); if (a) { a.focus(); a.select(); } }, 0); }
    // 계정이름 찾기 (2026-12-06 담임목사: "계정이름을 입력하여 검색될 수 있도록"). 한 번 고른 계정은 다음 전표에도 그대로 남는다.
    var incAccs = M.accounts.filter(function (a) { return String(a['구분']) === '수입'; });
    var accName = panel.querySelector('#o_acc_name'), accHidden = panel.querySelector('#o_acc');
    function setAcc(nm) { accHidden.value = nm || ''; accName.value = nm || ''; }
    setupAccountSearch(accName, accHidden, incAccs, panel.querySelector('#o_acc_wrap'), panel.querySelector('#o_acc_btn'), function (a) { accName.value = a['계정명']; showAccTot(); setTimeout(function () { payerEl.focus(); }, 0); });
    accName.addEventListener('input', function () { showAccTot(); });
    if (incAccs.length) setAcc(incAccs[0]['계정명']);
    function accResolve() {   // 고르지 않고 이름만 친 경우: 같은 이름(또는 하나만 맞는) 계정
      if (accHidden.value) return accHidden.value;
      var q = accName.value.trim().replace(/^헌금-/, '');
      if (!q) return '';
      var ex = incAccs.filter(function (a) { return a['계정명'] === q; });
      if (ex.length) return ex[0]['계정명'];
      var part = incAccs.filter(function (a) { return String(a['계정명']).indexOf(q) >= 0; });
      return part.length === 1 ? part[0]['계정명'] : '';
    }
    // 배우자 찾기 (2026-12-06 담임목사: "부부연동을 누르면 부부연동이 되어야 하는데 안 된다")
    //   교적의 배우자 칸 → 배우자 열쇠 → 상대가 나를 배우자로 적은 것 → 같은 세대의 세대주 · 배우자 순서로 찾는다.
    function spouseOf(m) {
      if (!m) return '';
      if (m.spouse) return String(m.spouse).trim();
      var all = M.members || [];
      if (m.spouseKey) { var k = all.filter(function (x) { return x.key === m.spouseKey; })[0]; if (k) return k.name; }
      var back = all.filter(function (x) { return x.key !== m.key && ((m.key && x.spouseKey === m.key) || (x.spouse && x.spouse === m.name)); });
      if (back.length === 1) return back[0].name;
      if (m.head) {
        var fam = all.filter(function (x) { return x.key !== m.key && x.head === m.head; });
        var heads = /^(신앙)?세대주$/, sp = /^배우자$/;
        var other = heads.test(m.rel || '') ? fam.filter(function (x) { return sp.test(x.rel || ''); }) : (sp.test(m.rel || '') ? fam.filter(function (x) { return heads.test(x.rel || ''); }) : []);
        if (other.length === 1) return other[0].name;
      }
      return '';
    }
    function pickPayer(m) {
      panel.querySelector('#o_spouseKey').value = (m && m.spouseKey) || '';
      lastPick = m ? { name: m.name, spouse: spouseOf(m) } : null;
      if (coupleTop.checked) spouseEl.value = (lastPick && lastPick.spouse) || '';  // 부부 함께 → 배우자칸 자동 채움(없으면 비움)
    }
    setupMemberSearch(payerEl, panel.querySelector('#o_key'), function (m) { pickPayer(m); focusAmt(); });
    // 목록에서 고르지 않고 이름을 다 쳤을 때: 같은 이름이 한 분뿐이면 고른 것으로 본다
    payerEl.addEventListener('change', function () {
      if (panel.querySelector('#o_key').value) return;
      var nm = payerEl.value.trim(), hits = (M.members || []).filter(function (x) { return x.name === nm; });
      if (hits.length === 1) { panel.querySelector('#o_key').value = hits[0].key || ''; pickPayer(hits[0]); }
    });
    setupMemberSearch(spouseEl, panel.querySelector('#o_spouse_key'), function () { focusAmt(); }); // 배우자 직접 검색/선택
    coupleTop.addEventListener('change', function () { if (coupleTop.checked && lastPick && lastPick.spouse && !spouseEl.value.trim()) spouseEl.value = lastPick.spouse; if (!coupleTop.checked) { spouseEl.value = ''; panel.querySelector('#o_spouse_key').value = ''; } });
    var amt = panel.querySelector('#o_amt');
    amt.addEventListener('input', function () { var n = parseNum(amt.value); amt.value = n ? won(n) : ''; });
    // 「배우자 (부부)」를 체크하고 배우자를 넣었는데 교적에서 아직 서로 부부가 아니면 → 교적에서 부부로 잇는다
    //   (2026-12-06 담임목사: "부부연동을 클릭하고 입력을 하면 자동으로 교적에서 부부로 수정되게")
    //   이미 다른 분과 부부로 적혀 있으면 묻고, 두 분 모두 교적에서 찾을 수 있을 때만.
    function memberByKeyOrName(key, name) {
      var all = M.members || [];
      if (key) { var k = all.filter(function (x) { return x.key === key; })[0]; if (k) return k; }
      var hits = all.filter(function (x) { return x.name === name; });
      return hits.length === 1 ? hits[0] : null;
    }
    function linkCoupleIfNeeded(payerKey, payerName, spKey, spName) {
      if (!coupleTop.checked || !spName) return;
      var a = memberByKeyOrName(payerKey, payerName), b = memberByKeyOrName(spKey, spName);
      var msg = panel.querySelector('#o_msg');
      if (!a || !b || a.key === b.key) return;
      if (a.spouseKey === b.key && b.spouseKey === a.key) return;   // 이미 부부
      var clash = [];
      if (a.spouse && a.spouse !== b.name) clash.push(a.name + '의 배우자: ' + a.spouse);
      if (b.spouse && b.spouse !== a.name) clash.push(b.name + '의 배우자: ' + b.spouse);
      if (clash.length && !confirm('교적에 다른 배우자가 적혀 있습니다.\n' + clash.join('\n') + '\n\n' + a.name + ' · ' + b.name + ' 두 분을 부부로 고칠까요?')) return;
      WPF.call('linkSpouse', { a: { key: a.key, name: a.name }, b: { key: b.key, name: b.name } }).then(function () {
        a.spouse = b.name; a.spouseKey = b.key; b.spouse = a.name; b.spouseKey = a.key;
        var t = document.createElement('span'); t.style.cssText = 'color:green;margin-left:8px'; t.textContent = '· 교적에서 ' + a.name + ' · ' + b.name + ' 부부로 연결함';
        msg.appendChild(t);
      }).catch(function (e) { var t = document.createElement('span'); t.style.cssText = 'color:#A33A2A;margin-left:8px'; t.textContent = '· 교적 부부 연결 못 함: ' + e.message; msg.appendChild(t); });
    }
    function doAddOffering(v) {
      var msg = panel.querySelector('#o_msg');
      var coupleArgs = [panel.querySelector('#o_key').value || v.memberKey, panel.querySelector('#o_payer').value.trim().replace(/\s*\([^)]*\)\s*$/, ''),
        panel.querySelector('#o_spouse_key').value, panel.querySelector('#o_spouse').value.trim()];
      msg.style.color = '#898885'; msg.textContent = '저장 중…';
      // 누르자마자 칸을 비우고 다음 이름으로 — 저장은 뒤에서(실패하면 칸을 되돌린다)
      var keep = { payer: panel.querySelector('#o_payer').value, key: panel.querySelector('#o_key').value, sk: panel.querySelector('#o_spouseKey').value, sp: panel.querySelector('#o_spouse').value, spk: panel.querySelector('#o_spouse_key').value, memo: panel.querySelector('#o_memo').value };
      panel.querySelector('#o_payer').value = ''; panel.querySelector('#o_key').value = ''; panel.querySelector('#o_spouseKey').value = ''; panel.querySelector('#o_spouse').value = ''; panel.querySelector('#o_spouse_key').value = ''; lastPick = null; /* 금액은 남김 */ panel.querySelector('#o_memo').value = '';
      panel.querySelector('#o_payer').focus();
      WPF.call('addVoucher', { voucher: v }).then(function () {
        msg.style.color = 'green'; msg.textContent = '✓ 추가됨 — ' + (v.payer || '') + ' ' + won(v.amount) + '원';
        afterChange(); loadToday(v.date);
        linkCoupleIfNeeded.apply(null, coupleArgs);
      }).catch(function (e) {
        msg.style.color = '#A33A2A'; msg.textContent = '저장하지 못했습니다(' + (v.payer || '') + ' ' + won(v.amount) + '원): ' + e.message;
        if (!panel.querySelector('#o_payer').value) { panel.querySelector('#o_payer').value = keep.payer; panel.querySelector('#o_key').value = keep.key; panel.querySelector('#o_spouseKey').value = keep.sk; panel.querySelector('#o_spouse').value = keep.sp; panel.querySelector('#o_spouse_key').value = keep.spk; panel.querySelector('#o_memo').value = keep.memo; amt.value = won(v.amount); }
      });
    }
    function submitOffering() {
      var base = panel.querySelector('#o_payer').value.trim().replace(/\s*\([^)]*\)\s*$/, '');
      var spouse = panel.querySelector('#o_spouse').value.trim();
      var payerName = base + (spouse ? ' (' + spouse + ')' : '');
      var acc = accResolve();
      if (!acc) { var mm = panel.querySelector('#o_msg'); mm.style.color = '#A33A2A'; mm.textContent = '계정이름을 목록에서 고르세요.'; accName.focus(); return; }
      setAcc(acc);
      var v = { date: panel.querySelector('#o_date').value, type: '수입', kind: '헌금', account: acc, service: panel.querySelector('#o_svc').value, payer: payerName, memberKey: panel.querySelector('#o_key').value, amount: parseNum(amt.value), method: panel.querySelector('#o_method').value, memo: panel.querySelector('#o_memo').value.trim() };
      var msg = panel.querySelector('#o_msg');
      if (!v.date || !v.amount) { msg.style.color = '#A33A2A'; msg.textContent = '일자와 금액을 입력하세요.'; return; }
      // 교적 매칭 확인: 선택(매칭키)도 없고 이름이 교적에 없으면 → 등록 팝업
      if (!v.memberKey && base) {
        var hits = M.members.filter(function (m) { return m.name === base; });
        if (hits.length === 1) { v.memberKey = hits[0].key; doAddOffering(v); return; }
        if (hits.length === 0) {
          askRegister(base, function (res) {
            if (!res) { msg.style.color = '#A33A2A'; msg.textContent = '취소되었습니다.'; return; }
            if (res.key) { v.memberKey = res.key; v.payer = res.name + (spouse ? ' (' + spouse + ')' : ''); }
            doAddOffering(v);
          });
          return;
        }
      }
      doAddOffering(v);
    }
    panel.querySelector('#o_add').onclick = submitOffering;
    // 빠른 입력: 적요 체크박스 토글 + 금액에서 Enter/Tab 즉시 추가
    var memoOn = panel.querySelector('#o_memo_on'), memoEl = panel.querySelector('#o_memo');
    memoOn.addEventListener('change', function () { memoEl.disabled = !memoOn.checked; if (memoOn.checked) memoEl.focus(); else memoEl.value = ''; });
    amt.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (memoOn.checked) memoEl.focus(); else submitOffering(); }
      else if (e.key === 'Tab' && !e.shiftKey && !memoOn.checked) { e.preventDefault(); submitOffering(); }
    });
    memoEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submitOffering(); } });
    var box = panel.querySelector('#o_today');
    // 지금 입력하는 계정의 그 날짜 누계 (2026-12-06 담임목사: "감사헌금을 입력하고 있다면 감사헌금 현재까지 입력 누계가 표기되어야 장부와 맞출 때 실수가 없다")
    function showAccTot() {
      var el = panel.querySelector('#o_acctot'); if (!el) return;
      var d = panel.querySelector('#o_date').value, a = accHidden.value;
      if (!a || !d) { el.innerHTML = '<span style="color:#A7A6A3">계정을 고르면 그날 누계가 보입니다</span>'; return; }
      ensureVouchers().then(function () {
        if (accHidden.value !== a || panel.querySelector('#o_date').value !== d) return;   // 그사이 바뀜
        var n = 0, t = 0;
        M.vouchers.forEach(function (x) { if (String(x['종류']) === '헌금' && fmtD(x['일자']) === d && x['계정'] === a) { n++; t += Number(x['금액']) || 0; } });
        el.innerHTML = '<b>' + esc(a) + '</b> 누계 <span style="color:#898885">(' + esc(d.slice(5).replace('-', '.')) + ' · ' + n + '건)</span> <b style="color:#C62828;margin-left:4px">' + won(t) + '원</b>';
      });
    }
    if (!document.getElementById('oAccCss')) { var st = document.createElement('style'); st.id = 'oAccCss'; st.textContent = '.o-acc{color:inherit;text-decoration:underline dotted #BDBDBD;text-underline-offset:3px;cursor:pointer}.o-acc:hover{color:#C62828;text-decoration-color:#C62828}'; document.head.appendChild(st); }
    // 항목 합계를 화면 아래에 띄우는 칸(헌금전표입력 화면을 떠나면 저절로 감춤)
    function floatBar() {
      var fl = document.getElementById('o_pickfloat');
      if (!fl) {
        fl = document.createElement('div'); fl.id = 'o_pickfloat';
        fl.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:150;display:none;align-items:baseline;gap:8px;background:#111;color:#fff;padding:11px 18px;border-radius:2px;box-shadow:0 8px 24px rgba(0,0,0,.25);font-size:.95rem;white-space:nowrap';
        document.body.appendChild(fl);
        (function watch() { if (!document.querySelector('#o_pickinfo')) { fl.style.display = 'none'; } setTimeout(watch, 800); })();
      }
      return fl;
    }
    var pickedAcc = '';   // 목록에서 누른 항목 — 다시 그려도(추가 · 수정 · 삭제) 남는다
    function accSum(d, a) {
      var n = 0, t = 0;
      M.vouchers.forEach(function (x) { if (String(x['종류']) === '헌금' && fmtD(x['일자']) === d && x['계정'] === a) { n++; t += Number(x['금액']) || 0; } });
      return { n: n, t: t };
    }
    function loadToday(d) {
      if (!M.loaded) loading(box);   // 화면 장부가 있으면 깜빡이지 않게 바로 다시 그림
      ensureVouchers().then(function () {
        showAccTot();
        // 입력한 순서(전표 번호 순) — 2026-12-06 담임목사: "헌금자 표기는 입력 순으로 해야 장부와 맞출 수 있다". 수정해도 번호는 그대로라 자리가 그대로다.
        var list = M.vouchers.filter(function (x) { return fmtD(x['일자']) === d && String(x['종류']) === '헌금'; })
          .sort(function (a, b) { return (parseInt(String(a['전표ID']).slice(1), 10) || 0) - (parseInt(String(b['전표ID']).slice(1), 10) || 0); });
        var tot = list.reduce(function (s, x) { return s + (Number(x['금액']) || 0); }, 0);
        if (!list.length) { box.innerHTML = '<div class="fin-card"><b>' + esc(d) + '</b> 헌금 내역이 없습니다.</div>'; return; }
        var byId = {}; list.forEach(function (x) { byId[x['전표ID']] = x; });
        box.innerHTML = '<div class="fin-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>' + esc(d) + ' 헌금</b><span id="o_pickinfo" style="margin:0 auto 0 14px;font-size:.9rem"></span><div style="display:flex;gap:10px;align-items:center"><button class="btn btn-line" style="padding:4px 12px;font-size:.8rem" data-daylog title="이날 헌금 전표를 넣고 · 고치고 · 지운 분과 시각">고친 · 지운 기록</button><button class="btn btn-line" style="padding:4px 12px;font-size:.8rem" data-bulkedit>✏ 선택 수정</button><button class="btn btn-line" style="padding:4px 12px;font-size:.8rem" data-bulk>🗑 선택 삭제</button><b style="color:#111111">' + won(tot) + '원</b></div></div>' + onlSum(list) + '<div style="overflow:auto"><table class="fin-table"><thead><tr><th style="width:30px;text-align:center"><input type="checkbox" data-all></th><th>예배</th><th>항목</th><th>헌금자</th><th>수단</th><th class="num">금액</th><th>관리</th></tr></thead><tbody>' +
          list.map(function (x) { return '<tr' + (isOnline(x) ? ' class="fin-onl-row"' : '') + '><td style="text-align:center"><input type="checkbox" class="rowck" value="' + esc(x['전표ID']) + '"></td><td>' + esc(x['예배'] || '') + '</td><td><a href="#" class="o-acc" data-acc="' + esc(x['계정']) + '" title="누르면 이 항목의 합계">' + esc(x['계정']) + '</a></td><td>' + esc(x['헌금자'] || '') + '</td><td style="white-space:nowrap">' + methodCell(x) + '</td><td class="num">' + won(x['금액']) + '</td><td style="white-space:nowrap"><button class="btn btn-line" style="padding:3px 9px;font-size:.78rem" data-edit="' + esc(x['전표ID']) + '">수정</button> <button class="btn btn-line" style="padding:3px 9px;font-size:.78rem" data-del="' + esc(x['전표ID']) + '">삭제</button>' + chgCell(x) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
        wireChecks(box, function () { loadToday(d); });
        wireLog(box, byId, 'offerings', d);
        function showPick() {
          var info = box.querySelector('#o_pickinfo');
          Array.prototype.forEach.call(box.querySelectorAll('tbody tr'), function (tr) {
            var a = tr.querySelector('.o-acc'), on = !!pickedAcc && a && a.getAttribute('data-acc') === pickedAcc;
            tr.style.background = on ? '#FBEDEA' : '';
          });
          var fl = floatBar();
          if (!pickedAcc) { info.innerHTML = '<span style="color:#A7A6A3">항목을 누르면 그 항목 합계</span>'; fl.style.display = 'none'; return; }
          var r = accSum(d, pickedAcc);
          if (!r.n) { pickedAcc = ''; showPick(); return; }
          // 아래로 내려도 보이게 — 화면 아래에 떠 있는 합계 (2026-12-06 담임목사: "스크롤해서 내려가면 헌금 항목의 내역이 보이지 않는다")
          fl.innerHTML = '<span style="color:#BDBDBD">' + esc(d.slice(5).replace('-', '.')) + '</span> <b>' + esc(pickedAcc) + '</b> ' + r.n + '건 · <b style="color:#FFB4A8;font-size:1.1rem">' + won(r.t) + '원</b> <a href="#" style="color:#BDBDBD;margin-left:10px;text-decoration:none" title="끄기">✕</a>';
          fl.querySelector('a').onclick = function (e) { e.preventDefault(); pickedAcc = ''; showPick(); };
          fl.style.display = 'flex';
          info.innerHTML = '<b>' + esc(pickedAcc) + '</b> ' + r.n + '건 · <b style="color:#C62828">' + won(r.t) + '원</b> <a href="#" id="o_pickoff" style="color:#A7A6A3;margin-left:6px;font-size:.8rem">✕</a>';
          info.querySelector('#o_pickoff').onclick = function (e) { e.preventDefault(); pickedAcc = ''; showPick(); };
        }
        Array.prototype.forEach.call(box.querySelectorAll('.o-acc'), function (a) {
          a.onclick = function (e) { e.preventDefault(); var v = a.getAttribute('data-acc'); pickedAcc = pickedAcc === v ? '' : v; showPick(); };
        });
        showPick();
        Array.prototype.forEach.call(box.querySelectorAll('[data-edit]'), function (b) { b.onclick = function () { openEditor(byId[b.dataset.edit], function () { loadToday(d); }); }; });
        Array.prototype.forEach.call(box.querySelectorAll('[data-del]'), function (b) { b.onclick = function () { if (!confirm('삭제할까요?')) return; WPF.call('deleteVoucher', { id: b.dataset.del }).then(function () { afterChange(); loadToday(d); }); }; });
        M.onRefresh = function () { if (box.isConnected) loadToday(d); };
      }).catch(function (e) { box.innerHTML = msgCard('조회 실패', e.message); });
    }
    panel.querySelector('#o_date').addEventListener('change', function () { loadToday(this.value); });
    loadToday(panel.querySelector('#o_date').value);
  }
  function setupMemberSearch(input, hidden, onPick) {
    var pop = null, hi = -1, matches = [];
    function close() { if (pop) { pop.remove(); pop = null; hi = -1; } }
    input.addEventListener('input', function () {
      hidden.value = ''; var q = input.value.trim().toLowerCase(); close(); if (!q) return;
      matches = M.members.filter(function (m) { return (m.name || '').toLowerCase().indexOf(q) >= 0; }).slice(0, 8); if (!matches.length) return;
      pop = document.createElement('div'); pop.className = 'fin-sugg';
      pop.style.top = '100%'; pop.style.left = '0'; pop.style.right = '0'; pop.style.marginTop = '4px'; pop.style.minWidth = '0';
      matches.forEach(function (m) { var bd = (String(m.key || '').split('|')[1]) || ''; var bs = bd.length === 8 ? bd.slice(0, 4) + '-' + bd.slice(4, 6) + '-' + bd.slice(6, 8) : String(m.birth || '').slice(0, 10); var d = document.createElement('div'); d.innerHTML = esc(m.name) + ' <span style="color:#A7A6A3;font-size:.78rem">' + esc(bs) + ' · ' + esc(m.group || '') + '</span>'; d.onmousedown = function (e) { e.preventDefault(); pick(m); }; pop.appendChild(d); });
      input.parentElement.appendChild(pop);
    });
    input.addEventListener('keydown', function (e) { if (!pop) return; var rows = pop.querySelectorAll('div'); if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.min(hi + 1, rows.length - 1); } else if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(hi - 1, 0); } else if (e.key === 'Enter') { if (matches.length) { e.preventDefault(); pick(matches[hi >= 0 ? hi : 0]); } return; } else if (e.key === 'Escape') { close(); return; } else return; Array.prototype.forEach.call(rows, function (r, i) { r.classList.toggle('hi', i === hi); }); });
    input.addEventListener('blur', function () { setTimeout(close, 180); });
    function pick(m) { input.value = m.name; hidden.value = m.key || ''; close(); if (onPick) onPick(m); }
  }
  // 계정 검색 자동완성: 🔍 클릭→전체, 입력→계정명/항으로 필터·추천
  function setupAccountSearch(input, hidden, accs, container, btn, onPick) {
    var pop = null, hi = -1, matches = [];
    function close() { if (pop) { pop.remove(); pop = null; hi = -1; } }
    function hangOf(a) { return a['분류'] || a['상위'] || '(미분류)'; }
    function open(q) {
      close(); q = String(q || '').trim().toLowerCase();
      matches = accs.filter(function (a) {
        if (!q) return true;
        return String(a['계정명'] || '').toLowerCase().indexOf(q) >= 0 || String(hangOf(a)).toLowerCase().indexOf(q) >= 0;
      }).slice(0, 300);
      if (!matches.length) { return; }
      pop = document.createElement('div'); pop.className = 'fin-sugg';
      pop.style.maxHeight = '300px'; pop.style.top = '100%'; pop.style.left = '0'; pop.style.right = '0'; pop.style.marginTop = '4px'; pop.style.minWidth = '0';
      matches.forEach(function (a) {
        var d = document.createElement('div');
        d.innerHTML = '<b>' + esc(a['계정명']) + '</b> <span style="color:#A7A6A3;font-size:.78rem;float:right">' + esc(hangOf(a)) + '</span>';
        d.addEventListener('mousedown', function (e) { e.preventDefault(); pick(a); });
        pop.appendChild(d);
      });
      (container || input.parentElement).appendChild(pop);
    }
    function pick(a) { var h = a['분류'] || a['상위'] || ''; input.value = (h && h !== '(미분류)') ? (h + '-' + a['계정명']) : a['계정명']; hidden.value = a['계정명']; close(); if (onPick) onPick(a); }
    input.addEventListener('input', function () { hidden.value = ''; open(input.value); });
    input.addEventListener('focus', function () { if (!pop) open(input.value); });
    input.addEventListener('keydown', function (e) {
      if (!pop) { if (e.key === 'ArrowDown') open(input.value); return; }
      var rows = pop.querySelectorAll('div');
      if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.min(hi + 1, rows.length - 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(hi - 1, 0); }
      else if (e.key === 'Enter') { if (matches.length) { e.preventDefault(); pick(matches[hi >= 0 ? hi : 0]); } return; }
      else if (e.key === 'Escape') { close(); return; }
      else return;
      Array.prototype.forEach.call(rows, function (r, i) { r.classList.toggle('hi', i === hi); if (i === hi) r.scrollIntoView({ block: 'nearest' }); });
    });
    input.addEventListener('blur', function () { setTimeout(close, 180); });
    if (btn) btn.onclick = function () { input.focus(); if (pop) close(); else open(''); };
  }

  var ymdStr = function (v) { return String(v == null ? '' : v).slice(0, 10); };

  /* ── 교적 등록 팝업(헌금 입력 중 새 이름) ── */
  function askRegister(name, cb) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px';
    ov.innerHTML = '<div class="fin-card" style="max-width:420px;width:100%;background:#fff">' +
      '<h3 style="margin:0 0 8px;color:var(--accent,#111111)">교적에 등록할까요?</h3>' +
      '<p style="color:var(--ink-soft);font-size:.88rem;margin-bottom:14px"><b>' + esc(name) + '</b>님은 교적에 없습니다. 등록하면 다음부터 검색·헌금 집계가 연결됩니다. <b>생년월일은 비워도 됩니다.</b></p>' +
      '<div class="form-field"><label>이름</label><input type="text" id="rg_name" value="' + esc(name) + '"></div>' +
      '<div class="form-field" style="margin-top:8px"><label>생년월일 (선택)</label><input type="text" id="rg_birth" maxlength="10" placeholder="예: 1981-08-19 (없으면 비움)" inputmode="numeric"></div>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:16px;flex-wrap:wrap"><button class="btn btn-solid" id="rg_save">교적 등록 후 추가</button><button class="btn btn-line" id="rg_skip">등록 없이 추가</button><button class="btn btn-line" id="rg_cancel">취소</button></div>' +
      '<span class="fin-msg" id="rg_msg" style="display:block;margin-top:8px"></span></div>';
    document.body.appendChild(ov);
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) { close(); cb(null); } });
    ov.querySelector('#rg_cancel').onclick = function () { close(); cb(null); };
    ov.querySelector('#rg_skip').onclick = function () { close(); cb({ key: '', name: name }); };
    ov.querySelector('#rg_save').onclick = function () {
      var nm = ov.querySelector('#rg_name').value.trim();
      var birth = ov.querySelector('#rg_birth').value.replace(/[^0-9]/g, '');
      var msg = ov.querySelector('#rg_msg');
      if (!nm) { msg.style.color = '#A33A2A'; msg.textContent = '이름을 입력하세요.'; return; }
      if (birth && birth.length !== 8) { msg.style.color = '#A33A2A'; msg.textContent = '생년월일은 8자리(예: 19810819)로 입력하거나 비워 두세요.'; return; }
      msg.style.color = '#898885'; msg.textContent = '교적 등록 중…';
      WPF.call('addGyojeok', { name: nm, birth: birth }).then(function (r) {
        WPF.call('masters').then(function (m) { M.members = m.members || M.members; }).catch(function () { });
        close(); cb({ key: r.key, name: nm });
      }).catch(function (e) {
        if (/unknown action/i.test(e.message)) { msg.style.color = '#A33A2A'; msg.textContent = '교적 등록은 Apps Script 재배포 후 가능합니다. 우선 "등록 없이 추가"를 눌러 주세요.'; }
        else { msg.style.color = '#A33A2A'; msg.textContent = '등록 실패: ' + e.message; }
      });
    };
  }

  /* ── 전표 수정 모달(헌금/지출 공용) ── */
  function openEditor(x, onSaved) {
    if (!x) return;
    var isExp = String(x['구분']) === '지출';
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px';
    ov.innerHTML = '<div class="fin-card" style="max-width:460px;width:100%;background:#fff;max-height:90vh;overflow:auto">' +
      '<h3 style="margin:0 0 14px;color:var(--accent,#111111)">' + (isExp ? '지출' : '헌금') + ' 전표 수정</h3>' +
      '<div class="form-field"><label>일자</label><input type="date" id="ed_date" value="' + esc(ymdStr(x['일자'])) + '"></div>' +
      '<div class="form-field"><label>계정</label><select id="ed_acc">' + (isExp ? accOptions('지출') : accOptions('수입', '헌금')) + '</select></div>' +
      (isExp ? '' : '<div class="form-field"><label>예배</label><select id="ed_svc">' + svcOptions() + '</select></div>') +
      '<div class="form-field"><label>' + (isExp ? '거래처/수령인' : '헌금자') + '</label><input type="text" id="ed_payer" value="' + esc(x['헌금자'] || '') + '"></div>' +
      '<div class="form-field"><label>금액</label><input type="text" id="ed_amt" inputmode="numeric" value="' + won(x['금액']) + '" style="text-align:right;font-weight:700"></div>' +
      '<div class="form-field"><label>수단</label><select id="ed_method">' + (isExp ? '<option>계좌</option><option>법인카드</option><option>현금</option>' : '<option>현금</option><option value="통장">온라인(통장)</option>') + '</select></div>' +
      '<div class="form-field"><label>적요</label><input type="text" id="ed_memo" value="' + esc(x['적요'] || '') + '"></div>' +
      '<div style="display:flex;gap:10px;align-items:center;margin-top:16px"><button class="btn btn-solid" id="ed_save">저장</button><button class="btn btn-line" id="ed_cancel">취소</button><span class="fin-msg" id="ed_msg"></span></div>' +
      '</div>';
    document.body.appendChild(ov);
    ov.querySelector('#ed_acc').value = x['계정'] || '';
    if (!isExp) ov.querySelector('#ed_svc').value = x['예배'] || '';
    // 목록에 없는 수단(예전 값)도 그대로 두어, 고치지 않았는데 수단이 바뀌어 기록되지 않게(2026-12-13)
    var mSel = ov.querySelector('#ed_method'), mCur = x['수단'] || (isExp ? '' : '현금');
    if (mCur && !Array.prototype.some.call(mSel.options, function (o) { return o.value === mCur; })) { var mo = document.createElement('option'); mo.value = mo.textContent = mCur; mSel.appendChild(mo); }
    if (!mCur && isExp) { var me = document.createElement('option'); me.value = ''; me.textContent = '(없음)'; mSel.insertBefore(me, mSel.firstChild); }
    mSel.value = mCur;
    var bankV = isBankV(x);
    if (bankV) { mSel.value = '통장'; mSel.disabled = true; mSel.insertAdjacentHTML('afterend', '<small id="ed_bank" style="display:block;color:#1F4E8C;margin-top:4px">농협 거래내역으로 넣은 헌금이라 늘 온라인입니다.</small>'); }
    var amtI = ov.querySelector('#ed_amt');
    amtI.addEventListener('input', function () { var n = parseNum(amtI.value); amtI.value = n ? won(n) : ''; });
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    ov.querySelector('#ed_cancel').onclick = close;
    ov.querySelector('#ed_save').onclick = function () {
      var v = {
        date: ov.querySelector('#ed_date').value, type: x['구분'], kind: x['종류'],
        account: ov.querySelector('#ed_acc').value, service: isExp ? '' : ov.querySelector('#ed_svc').value,
        payer: ov.querySelector('#ed_payer').value.trim(), memberKey: x['매칭키'] || '',
        amount: parseNum(amtI.value), method: bankV ? '통장' : ov.querySelector('#ed_method').value, memo: ov.querySelector('#ed_memo').value.trim()
      };
      var msg = ov.querySelector('#ed_msg');
      if (!v.date || !v.amount) { msg.style.color = '#A33A2A'; msg.textContent = '일자·금액을 확인하세요.'; return; }
      msg.style.color = '#898885'; msg.textContent = '저장 중…';
      WPF.call('updateVoucher', { id: x['전표ID'], voucher: v }).then(function () { afterChange(); close(); if (onSaved) onSaved(); }).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = e.message; });
    };
  }

  /* ── 엑셀(.xlsx) → 2차원 배열(행×열, 문자열). JSZip으로 압축 해제 후 XML 파싱 ── */
  function xlsxColToIdx(ref) { var s = String(ref).replace(/[0-9]+$/, ''); var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n - 1; }
  function sheetXmlToRows(xml, shared) {
    var doc = new DOMParser().parseFromString(xml, 'application/xml');
    var rowEls = doc.getElementsByTagName('row'), rows = [];
    for (var r = 0; r < rowEls.length; r++) {
      var cEls = rowEls[r].getElementsByTagName('c'), arr = [];
      for (var c = 0; c < cEls.length; c++) {
        var cell = cEls[c], idx = xlsxColToIdx(cell.getAttribute('r') || ''), t = cell.getAttribute('t'), val = '';
        if (t === 's') { var vEl = cell.getElementsByTagName('v')[0]; if (vEl) val = shared[Number(vEl.textContent)] || ''; }
        else if (t === 'inlineStr') { var isEls = cell.getElementsByTagName('t'); for (var k = 0; k < isEls.length; k++) val += isEls[k].textContent; }
        else { var vE = cell.getElementsByTagName('v')[0]; if (vE) val = vE.textContent; }
        if (idx >= 0) { while (arr.length < idx) arr.push(''); arr[idx] = String(val == null ? '' : val).trim(); }
      }
      rows.push(arr);
    }
    return rows;
  }
  function parseXlsx(arrayBuffer) {
    if (!window.JSZip) return Promise.reject(new Error('압축 해제 모듈(JSZip)이 로드되지 않았습니다. 새로고침 후 다시 시도해 주세요.'));
    return window.JSZip.loadAsync(arrayBuffer).then(function (zip) {
      var ssFile = zip.file('xl/sharedStrings.xml');
      return (ssFile ? ssFile.async('string') : Promise.resolve('')).then(function (ssXml) {
        var shared = [];
        if (ssXml) {
          var sdoc = new DOMParser().parseFromString(ssXml, 'application/xml'), sis = sdoc.getElementsByTagName('si');
          for (var i = 0; i < sis.length; i++) { var ts = sis[i].getElementsByTagName('t'), txt = ''; for (var j = 0; j < ts.length; j++) txt += ts[j].textContent; shared.push(txt); }
        }
        var sheetNames = Object.keys(zip.files).filter(function (n) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(n); }).sort();
        if (!sheetNames.length) return [];
        return Promise.all(sheetNames.map(function (n) { return zip.file(n).async('string'); })).then(function (xmls) {
          var best = [], bestCount = -1;   // 셀이 가장 많은 시트를 데이터 시트로 채택(빈 'Worksheet' 시트 제외)
          xmls.forEach(function (xml) { var rows = sheetXmlToRows(xml, shared); var cnt = rows.reduce(function (s, r) { return s + r.filter(function (c) { return c !== ''; }).length; }, 0); if (cnt > bestCount) { bestCount = cnt; best = rows; } });
          return best;
        });
      });
    });
  }
  // 헌금 항목(계정) 후보 — 파일 종류 자동판별·항목 인식에 사용
  var OFFER_CATS = { '십일조': 1, '감사헌금': 1, '주일헌금': 1, '생일감사': 1, '맥추절': 1, '맥추감사': 1, '추수감사': 1, '건축헌금': 1, '선교헌금': 1, '유년부': 1, '차량헌금': 1, '일천번기도': 1, '절기헌금': 1, '임직헌금': 1, '특별헌금': 1, '주정헌금': 1, '심방헌금': 1, '장학헌금': 1 };

  /* ── 엑셀 자동입력 (헌금자 리스트/재정보고서 드래그&드롭 → 자동분류 → 미리보기 → 저장) ── */
  function renderBulk(panel) {
    function normName(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }
    function isAmount(s) { return /^[\d,]+$/.test(String(s).trim()) && parseNum(s) > 0; }
    function offeringAccounts() {
      return M.accounts.filter(function (a) { return String(a['구분']) === '수입' && String(a['분류']) === '헌금'; })
        .map(function (a) { return String(a['계정명']); });
    }
    panel.innerHTML =
      '<div class="fin-card" style="border-color:#F1F0ED;background:#fbfdff">' +
      '<div id="b_drop" style="border:2px dashed #D9D8D5;border-radius:2px;padding:22px 16px;text-align:center;color:#6F6E6B;cursor:pointer;transition:background .15s,border-color .15s">' +
      '<div style="font-size:1.5rem;margin-bottom:6px">📂 엑셀 파일 자동 입력</div>' +
      '<div style="font-size:.92rem"><b>헌금자 리스트</b> 또는 <b>재정보고서(지출)</b> 엑셀(.xlsx)을 여기로 <b>끌어다 놓거나</b> 클릭해서 선택하세요.</div>' +
      '<div style="font-size:.78rem;color:#A7A6A3;margin-top:6px">파일 종류를 자동 판별해 항목별로 분류하고, 헌금은 교적까지 매칭해 미리보기로 보여줍니다. (저장 전 반드시 확인)</div>' +
      '<div style="font-size:.8rem;color:#1F4E8C;margin-top:4px">농협 입금 내역(거래내역) 파일을 넣으면 「모바일헌금 집금내역」으로 넘어가 모두 온라인으로 들어갑니다.</div>' +
      '<input type="file" id="b_file" accept=".xlsx,.xls,.csv" style="display:none">' +
      '</div></div>' +
      '<div class="fin-card"><div class="fin-grid" style="align-items:end">' +
      '<div class="form-field"><label>일자(주일)</label><input type="date" id="b_date" value="' + today() + '"></div>' +
      '<div class="form-field"><label>예배</label><select id="b_svc">' + svcOptions() + '</select></div>' +
      '<div class="form-field"><label>수단 <b style="color:#A33A2A">(꼭 고르기)</b></label><select id="b_method"><option value="">— 현금 · 온라인 —</option><option>현금</option><option value="통장">온라인(통장)</option></select></div>' +
      '</div>' +
      '<div class="form-field" style="margin-top:10px"><label>헌금자 명단 붙여넣기 <span style="font-weight:400;color:var(--ink-soft);font-size:.82rem">— 엑셀(헌금자 리스트)에서 항목·이름·금액 영역을 그대로 복사해 붙여넣으세요</span></label>' +
      '<textarea id="b_text" style="width:100%;min-height:190px;padding:10px;border:1px solid #F4F3F0;border-radius:2px;font:inherit;white-space:pre;overflow:auto" placeholder="십일조&#9;&#10;신용화(차영선)&#9;100000&#9;임수만(정춘란)&#9;50000&#10;감사헌금&#10;구성호&#9;50000&#9;김가엘&#9;5000 ..."></textarea></div>' +
      '<div style="display:flex;gap:10px;align-items:center;margin-top:8px;flex-wrap:wrap"><button class="btn btn-line" id="b_prev">미리보기 · 교적매칭</button><button class="btn btn-solid" id="b_save" disabled>일괄 저장</button><span class="fin-msg" id="b_msg"></span></div>' +
      '<p class="help" style="margin-top:8px">· 항목명만 있는 줄(예: 십일조, 감사헌금)은 <b>항목 구분</b>으로 인식하고, 그 아래 「이름〔탭〕금액」들을 해당 항목 헌금으로 읽습니다.<br>· 「신용화(차영선)」처럼 괄호가 있으면 <b>부부 합산</b>으로 보고 대표자(신용화)로 교적 매칭합니다. · 제목·기간·누계·합계 줄은 자동 무시됩니다.</p>' +
      '</div>' +
      '<div class="fin-card" style="border-color:#f1c9c4;background:#fffaf9">' +
      '<details><summary style="cursor:pointer;color:#A33A2A;font-weight:700">⚠ 기존 수입(헌금) 전표 전체 삭제</summary>' +
      '<p class="help" style="margin-top:8px">새 명단을 넣기 전에 <b>기존에 입력된 모든 수입(헌금) 전표를 한 번에 삭제</b>합니다. 지출 내역은 보존됩니다. <b>되돌릴 수 없습니다.</b></p>' +
      '<button class="btn btn-line" id="b_clear" style="color:#A33A2A;border-color:#e0a39c">수입 전표 전체 삭제</button> <span class="fin-msg" id="b_clearmsg"></span>' +
      '</details></div>' +
      '<div id="b_out"></div>';

    var parsed = [];
    var mode = 'offer', parsedExp = [];   // 'offer'(헌금) | 'exp'(지출)
    function parse() {
      var accSet = {}; offeringAccounts().forEach(function (a) { accSet[normName(a)] = a; });
      var lines = (panel.querySelector('#b_text').value || '').split(/\r?\n/);
      var cat = '', items = [];
      lines.forEach(function (raw) {
        var cells = raw.split(/[\t ]+/).map(function (c) { return c.trim(); }).filter(function (c) { return c !== ''; });
        if (!cells.length) return;
        var joined = cells.join(' ');
        if (/^헌금자\s*리스트/.test(joined) || /^기간/.test(joined) || /누\s*계/.test(joined) || /합\s*계/.test(joined)) return;
        if (/^\(?\d{4}[.\-\/]\d{1,2}[.\-\/]\d{1,2}/.test(joined)) return;   // 기간 줄 "(2026.10.26~2026.11.01)" 은 항목이 아니다
        // 항목 구분 줄: 금액이 하나도 없는 줄. 띄어쓰기가 든 항목("명절 가정 감사")도 한 항목으로 읽는다.
        if (!cells.some(isAmount)) { cat = joined; return; }
        for (var i = 0; i < cells.length; i += 2) {
          var name = cells[i], amt = cells[i + 1];
          if (!name || isAmount(name)) continue;
          if (!amt || !isAmount(amt)) continue;
          items.push({ cat: cat, payer: name, base: name.replace(/\(.*\)$/, '').trim(), amount: parseNum(amt) });
        }
      });
      items.forEach(function (it) {
        var hits = M.members.filter(function (m) { return m.name === it.base; });
        if (hits.length === 1) { it.key = hits[0].key; it.match = 'ok'; it.matchName = hits[0].name; }
        else if (hits.length === 0) { it.key = ''; it.match = 'none'; }
        else { it.key = ''; it.match = 'dup'; }
        it.accountKnown = !!accSet[normName(it.cat)];
      });
      parsed = items;
      return items;
    }

    function preview() {
      mode = 'offer';
      var items = parse();
      var out = panel.querySelector('#b_out');
      var saveBtn = panel.querySelector('#b_save');
      if (!items.length) { out.innerHTML = '<div class="fin-card">인식된 헌금 내역이 없습니다. 붙여넣은 형식을 확인해 주세요.</div>'; saveBtn.disabled = true; return; }
      var tot = items.reduce(function (s, i) { return s + i.amount; }, 0);
      var nMatch = items.filter(function (i) { return i.match === 'ok'; }).length;
      var nNone = items.filter(function (i) { return i.match === 'none'; }).length;
      var nDup = items.filter(function (i) { return i.match === 'dup'; }).length;
      var unk = {}; items.forEach(function (i) { if (!i.accountKnown) unk[i.cat] = 1; });
      var unkList = Object.keys(unk);
      // 항목별 소계
      var byCat = {}; var catOrder = [];
      items.forEach(function (i) { if (!byCat[i.cat]) { byCat[i.cat] = { c: 0, s: 0 }; catOrder.push(i.cat); } byCat[i.cat].c++; byCat[i.cat].s += i.amount; });
      out.innerHTML = '<div class="fin-card">' +
        '<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><b>' + items.length + '건</b><b style="color:#111111">' + won(tot) + '원</b>' +
        '<span class="fin-pill in">교적매칭 ' + nMatch + '</span>' + (nNone ? '<span class="fin-pill out">미등록 ' + nNone + '</span>' : '') + (nDup ? '<span class="fin-pill out">동명이인 ' + nDup + '</span>' : '') + '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' + catOrder.map(function (c) { return '<span class="fin-pill" style="background:#FAF9F6;color:#4F4E4B">' + esc(c) + ' ' + byCat[c].c + '건 · ' + won(byCat[c].s) + '</span>'; }).join('') + '</div>' +
        (unkList.length ? '<p class="help" style="color:#A33A2A">계정과목에 없는 항목: <b>' + esc(unkList.join(', ')) + '</b> — <b>저장할 수 없습니다.</b> 헌금자 리스트 파일이 맞는지 확인하십시오(재정보고서를 넣으면 이렇게 됩니다). 새 헌금 항목이면 예산·계정에서 먼저 추가하십시오.</p>' : '') +
        '<div style="overflow:auto;max-height:420px"><table class="fin-table"><thead><tr><th>항목</th><th>헌금자</th><th class="num">금액</th><th>교적</th></tr></thead><tbody>' +
        items.map(function (i) {
          var badge = i.match === 'ok' ? '<span class="fin-pill in">✓ ' + esc(i.matchName) + '</span>' : i.match === 'dup' ? '<span class="fin-pill out">동명이인(수동확인)</span>' : '<span style="color:#A7A6A3">미등록</span>';
          return '<tr><td>' + esc(i.cat) + '</td><td>' + esc(i.payer) + '</td><td class="num">' + won(i.amount) + '</td><td>' + badge + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (nNone || nDup ? '<p class="help">미등록·동명이인 건도 헌금자 이름은 그대로 저장됩니다(헌금자통계엔 표시). 다만 개인 "내 헌금 조회"에는 교적 매칭된 건만 잡히므로, 저장 후 <b>거래장부</b>에서 해당 건을 열어 헌금자를 교적과 연결하면 됩니다.</p>' : '') +
        '</div>';
      saveBtn.disabled = unkList.length > 0;   // 모르는 항목이 있으면 저장을 막는다(오직도 등록된 계정만 받는다)
    }

    function save() {
      if (!parsed.length) { preview(); }
      if (!parsed.length) return;
      if (parsed.some(function (i) { return !i.accountKnown; })) { alert('계정과목에 없는 항목이 있어 저장할 수 없습니다.'); return; }
      var date = panel.querySelector('#b_date').value;
      var svc = panel.querySelector('#b_svc').value;
      var method = panel.querySelector('#b_method').value;
      var msg = panel.querySelector('#b_msg');
      var saveBtn = panel.querySelector('#b_save');
      if (!date) { msg.style.color = '#A33A2A'; msg.textContent = '일자를 선택하세요.'; return; }
      // 2026-12-13 담임목사: 엑셀로 넣은 온라인 헌금이 표시되지 않았다 → 수단을 꼭 고르게(기본 현금으로 들어가던 것)
      if (!method) { msg.style.color = '#A33A2A'; msg.textContent = '수단을 고르세요 — 통장으로 들어온 헌금이면 「온라인(통장)」, 봉투 · 헌금함이면 「현금」.'; panel.querySelector('#b_method').focus(); return; }
      if (!confirm(date + ' 헌금 ' + parsed.length + '건을 「' + (method === '통장' ? '온라인' : '현금') + '」으로 저장할까요?')) return;
      var vouchers = parsed.map(function (i) {
        return { date: date, type: '수입', kind: '헌금', account: i.cat, service: svc, payer: i.payer, memberKey: i.key || '', amount: i.amount, method: method, memo: '', source: 'excel' };
      });
      saveBtn.disabled = true; msg.style.color = '#898885'; msg.textContent = '저장 중… (' + vouchers.length + '건)';
      function done(n) { msg.style.color = 'green'; msg.textContent = '✓ ' + n + '건 저장 완료. 거래장부·내 헌금 조회에서 확인하세요.'; M.loaded = false; saveBtn.disabled = false; }
      function seq(i) {
        if (i >= vouchers.length) { done(i); return; }
        msg.textContent = '저장 중… (' + (i + 1) + '/' + vouchers.length + ')';
        WPF.call('addVoucher', { voucher: vouchers[i] }).then(function () { seq(i + 1); })
          .catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = (i) + '건 저장 후 실패: ' + e.message; saveBtn.disabled = false; });
      }
      WPF.call('addVouchersBulk', { vouchers: vouchers }).then(function (r) { done(r.count || vouchers.length); })
        .catch(function (e) {
          if (/unknown action/i.test(e.message)) { msg.textContent = '저장 중… (개별 저장 모드)'; seq(0); }
          else { msg.style.color = '#A33A2A'; msg.textContent = '저장 실패: ' + e.message; saveBtn.disabled = false; }
        });
    }

    // ── 지출(재정보고서) 파싱·미리보기·저장 ──
    var EXP_SKIP = { '지출합계': 1, '지출누계': 1, '차인잔액': 1, '합계': 1, '수입합계': 1, '수입누계': 1, '지출항목': 1, '이월잔액': 1, '전잔액': 1, '이월금': 1 };
    // 오직의 재정보고서(수입항목·적요·금액 | 지출항목·적요·금액)와 지출내역서(지출항목·적요·금액이 두 단)를 모두 읽는다.
    // 머리줄의 '지출항목' 칸마다 그 오른쪽의 '적요'·'금액' 칸을 짝지어, 단마다 지출을 모은다.
    function parseExpRows(rows) {
      var sets = [];
      for (var r = 0; r < rows.length; r++) {
        var hd = rows[r].map(function (c) { return String(c == null ? '' : c).replace(/\s+/g, ''); });
        if (hd.indexOf('지출항목') < 0) continue;
        hd.forEach(function (c, i) {
          if (c !== '지출항목') return;
          var amt = -1, memo = -1;
          for (var j = i + 1; j < hd.length && hd[j] !== '지출항목' && hd[j] !== '수입항목'; j++) { if (hd[j] === '금액' && amt < 0) amt = j; if (hd[j] === '적요' && memo < 0) memo = j; }
          sets.push({ acc: i, amt: amt < 0 ? i + 2 : amt, memo: memo });
        });
        break;
      }
      if (!sets.length) sets.push({ acc: 3, amt: 5, memo: 4 });   // 머리줄을 못 찾으면 기본 칸 위치
      var items = [];
      sets.forEach(function (st) {   // 왼쪽 단을 다 읽은 뒤 오른쪽 단
        rows.forEach(function (row) {
          var acc = String(row[st.acc] == null ? '' : row[st.acc]).trim();
          if (!acc || EXP_SKIP[acc] || EXP_SKIP[acc.replace(/\s+/g, '')]) return;
          var amt = parseNum(row[st.amt]);
          if (!amt) return;
          items.push({ account: acc, amount: amt, memo: (st.memo >= 0 ? String(row[st.memo] == null ? '' : row[st.memo]) : '').trim() });
        });
      });
      return items;
    }
    function previewExp(items) {
      mode = 'exp'; parsedExp = items;
      var out = panel.querySelector('#b_out'), saveBtn = panel.querySelector('#b_save');
      if (!items.length) { out.innerHTML = '<div class="fin-card">인식된 지출 내역이 없습니다. 파일 형식을 확인해 주세요.</div>'; saveBtn.disabled = true; return; }
      var tot = items.reduce(function (s, i) { return s + i.amount; }, 0);
      var known = {}; M.accounts.filter(function (a) { return String(a['구분']) === '지출'; }).forEach(function (a) { known[normName(a['계정명'])] = 1; });
      var unk = items.filter(function (i) { return !known[normName(i.account)]; });
      out.innerHTML = '<div class="fin-card">' +
        '<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><b>지출 ' + items.length + '건</b><b style="color:#A33A2A">' + won(tot) + '원</b><span class="fin-pill out">지출</span></div>' +
        (unk.length ? '<p class="help" style="color:#A33A2A">⚠ 계정과목 마스터에 없는 항목: <b>' + esc(unk.map(function (i) { return i.account; }).join(', ')) + '</b> — 그대로 저장되며 거래장부엔 보이지만, 결산 분류에서 빠질 수 있습니다. 필요하면 설정에서 계정 추가 후 다시 하세요.</p>' : '') +
        '<div style="overflow:auto;max-height:420px"><table class="fin-table"><thead><tr><th>계정</th><th>적요</th><th class="num">금액</th></tr></thead><tbody>' +
        items.map(function (i) { return '<tr><td>' + esc(i.account) + '</td><td>' + esc(i.memo || '') + '</td><td class="num">' + won(i.amount) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
      saveBtn.disabled = false;
    }
    function saveExp() {
      var date = panel.querySelector('#b_date').value, method = panel.querySelector('#b_method').value;
      var msg = panel.querySelector('#b_msg'), saveBtn = panel.querySelector('#b_save');
      if (!date) { msg.style.color = '#A33A2A'; msg.textContent = '일자를 선택하세요.'; return; }
      if (!parsedExp.length) return;
      if (!confirm(date + ' 지출 ' + parsedExp.length + '건을 저장할까요?')) return;
      var vouchers = parsedExp.map(function (i) { return { date: date, type: '지출', account: i.account, payer: '', amount: i.amount, method: method, memo: i.memo || '' }; });
      saveBtn.disabled = true; msg.style.color = '#898885'; msg.textContent = '저장 중… (' + vouchers.length + '건)';
      WPF.call('addVouchersBulk', { vouchers: vouchers })
        .then(function (r) { msg.style.color = 'green'; msg.textContent = '✓ 지출 ' + (r.count || vouchers.length) + '건 저장 완료. 거래장부에서 확인하세요.'; M.loaded = false; saveBtn.disabled = false; })
        .catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '저장 실패: ' + e.message; saveBtn.disabled = false; });
    }

    // ── 드롭된/선택된 엑셀 파일 처리: 종류 자동 판별 → 미리보기 ──
    // 2026-12-13 담임목사: "엑셀로 농협의 입금 내역을 넣는 것은 무조건 온라인으로 잡아야 합니다."
    //   → 농협 거래내역 파일(거래일 · 입금 머리 줄, 또는 .xls · .csv · 웹 표)은 여기서 현금으로 넣지 않고
    //     모바일헌금 집금내역 화면으로 넘긴다(그 화면은 늘 온라인으로 넣는다).
    function toBank(file) { pendingBankFile = file; openTab('mobile'); }
    function isBankRows(rows, flat) {
      if (/헌금자\s*리스트|재정\s*보고서/.test(flat)) return false;
      return rows.slice(0, 25).some(function (r) { var j = (r || []).join('|'); return /입금|맡기신/.test(j) && /거래일|일자|일시|날짜/.test(j); });
    }
    function handleFile(file) {
      var msg = panel.querySelector('#b_msg');
      if (file && /\.(xls|csv|htm|html)$/i.test(file.name)) { toBank(file); return; }
      if (!file || !/\.xlsx$/i.test(file.name)) { msg.style.color = '#A33A2A'; msg.textContent = '엑셀(.xlsx) 파일만 지원합니다. (헌금자 리스트 / 재정보고서)'; return; }
      msg.style.color = '#898885'; msg.textContent = '📄 ' + file.name + ' 읽는 중…';
      file.arrayBuffer().then(parseXlsx).then(function (rows) {
        if (!rows || !rows.length) throw new Error('빈 파일이거나 데이터를 찾지 못했습니다.');
        var flat = rows.map(function (r) { return r.join(' '); }).join('\n');
        if (isBankRows(rows, flat)) { toBank(file); return; }
        // 기간(예: 2026.06.29 ~ 2026.07.05)에서 종료일=주일을 일자로 자동 세팅
        var mper = flat.match(/(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})\s*[~\-]\s*(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})/);
        if (mper) { var de = panel.querySelector('#b_date'); if (de) de.value = mper[4] + '-' + ('0' + mper[5]).slice(-2) + '-' + ('0' + mper[6]).slice(-2); }
        var isExp = /재정\s*보고서/.test(flat) || rows.some(function (r) { return r.some(function (c) { return String(c).replace(/\s+/g, '') === '지출항목'; }); });
        var isOff = /헌금자\s*리스트/.test(flat) || rows.some(function (r) { return r.some(function (c) { return OFFER_CATS[String(c).replace(/\s+/g, '')]; }); });
        // 재정보고서에는 수입 쪽에 헌금 항목 이름(십일조 등)이 함께 나온다. 그것만 보고 헌금자 리스트로 읽으면
        // 지출이 헌금으로 들어간다(2026-11-01 주에 실제로 그랬다). '헌금자 리스트' 제목이 없으면 재정보고서가 먼저다.
        if (isExp && !/헌금자\s*리스트/.test(flat)) {
          var items = parseExpRows(rows);
          msg.style.color = '#898885'; msg.textContent = '✓ 재정보고서(지출) 인식 — ' + items.length + '건. 아래 미리보기를 확인하고 [일괄 저장]을 누르세요.';
          previewExp(items);
        } else if (isOff) {
          panel.querySelector('#b_text').value = rowsToTsv(rows);
          msg.style.color = '#898885'; msg.textContent = '✓ 헌금자 리스트 인식 — 아래 미리보기·교적매칭 결과를 확인하고 [일괄 저장]을 누르세요.';
          preview();
        } else {
          msg.style.color = '#A33A2A'; msg.textContent = '파일 형식을 알 수 없습니다. 헌금자 리스트 또는 재정보고서 엑셀인지 확인해 주세요.';
        }
      }).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '엑셀을 읽지 못했습니다: ' + (e.message || e); });
    }
    // 엑셀 행 → 붙여넣기 파서가 읽는 탭 구분 텍스트(항목/이름·금액 구조 그대로)
    function rowsToTsv(rows) { return rows.map(function (r) { return r.join('\t').replace(/\t+$/, ''); }).filter(function (l) { return l.replace(/\t/g, '').trim() !== ''; }).join('\n'); }

    // ── 드래그&드롭 + 클릭 선택 ──
    var drop = panel.querySelector('#b_drop'), fileInp = panel.querySelector('#b_file');
    if (drop && fileInp) {
      drop.onclick = function () { fileInp.click(); };
      fileInp.onchange = function () { if (fileInp.files && fileInp.files[0]) handleFile(fileInp.files[0]); fileInp.value = ''; };
      ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); drop.style.background = '#FCFBF8'; drop.style.borderColor = '#ADACA9'; }); });
      ['dragleave', 'dragend'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); drop.style.background = ''; drop.style.borderColor = '#D9D8D5'; }); });
      drop.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); drop.style.background = ''; drop.style.borderColor = '#D9D8D5'; var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) handleFile(f); });
    }

    panel.querySelector('#b_prev').onclick = preview;
    panel.querySelector('#b_save').onclick = function () { (mode === 'exp' ? saveExp : save)(); };
    panel.querySelector('#b_text').addEventListener('input', function () { mode = 'offer'; panel.querySelector('#b_save').disabled = true; });

    // 기존 수입(헌금) 전표 전체 삭제 — 이중 확인
    var clearBtn = panel.querySelector('#b_clear');
    if (clearBtn) clearBtn.onclick = function () {
      var cm = panel.querySelector('#b_clearmsg');
      if (!confirm('기존 수입(헌금) 전표를 전부 삭제합니다.\n지출 내역은 보존됩니다. 계속할까요?')) return;
      var t = prompt('정말 삭제하려면 "삭제" 라고 입력하세요.');
      if (t !== '삭제') { cm.style.color = '#898885'; cm.textContent = '취소되었습니다.'; return; }
      clearBtn.disabled = true; cm.style.color = '#898885'; cm.textContent = '삭제 중…';
      WPF.call('clearVouchers', { type: '수입' }).then(function (r) {
        cm.style.color = 'green'; cm.textContent = '✓ 수입 전표 ' + (r.deleted || 0) + '건 삭제됨' + (r.kept != null ? ' (지출 ' + r.kept + '건 보존)' : '');
        M.loaded = false; clearBtn.disabled = false;
      }).catch(function (e) {
        clearBtn.disabled = false;
        if (/fin_clear_vouchers|PGRST202|schema cache/i.test(e.message)) { cm.style.color = '#A33A2A'; cm.textContent = '전체 삭제는 아직 준비되지 않았습니다(supabase/20261125_1210_fin_clear_vouchers.sql 실행 필요).'; }
        else { cm.style.color = '#A33A2A'; cm.textContent = '삭제 실패: ' + e.message; }
      });
    };
  }

  /* ── 지출입력 ── */
  function renderExpense(panel) {
    var expAccs = M.accounts.filter(function (a) { return String(a['구분']) === '지출'; });
    function hangOf(a) { return a['분류'] || a['상위'] || '(미분류)'; }
    function hangList() { var seen = {}, out = []; expAccs.forEach(function (a) { var h = hangOf(a); if (!seen[h]) { seen[h] = 1; out.push(h); } }); return out; }
    function mokOptions(hang) { return expAccs.filter(function (a) { return hangOf(a) === hang; }).map(function (a) { return '<option value="' + esc(a['계정명']) + '">' + esc(a['계정명']) + '</option>'; }).join(''); }
    var firstHang = hangList()[0] || '';
    // 2026-11-29: 오직 일반전표입력처럼 한 줄 입력. 칸 id 는 그대로.
    panel.innerHTML =
      '<div class="fin-card"><div class="oj-bar"><b style="margin-right:auto">일반전표입력 (지출)</b><span class="fin-msg" id="e_msg"></span><button class="btn btn-line" id="e_auto" title="그 날짜가 든 주의 지출결의서 정기 지출 · 할부 · 선교헌금을 미리 보고 한 번에 넣습니다">⚡ 지출 자동 입력</button><button class="btn btn-solid" id="e_add">전표추가</button></div>' +
      '<div class="oj-scroll"><div class="oj-line" style="grid-template-columns:158px minmax(200px,1.6fr) 110px minmax(120px,1fr) 120px minmax(140px,1.4fr)">' +
      '<div class="form-field"><label>일자</label><input type="date" id="e_date" value="' + today() + '"></div>' +
      '<div class="form-field"><label>계정이름</label><div id="e_acc_wrap" style="display:flex;gap:0;position:relative;align-items:center"><input type="text" id="e_acc_name" autocomplete="off" lang="ko" inputmode="text" placeholder="계정명 · 항 → 선택" style="flex:1"><button type="button" class="btn btn-line" id="e_acc_btn" style="padding:4px 9px;margin-right:6px;font-size:.9rem" title="전체 보기">🔍</button></div><input type="hidden" id="e_acc"></div>' +
      '<div class="form-field"><label>계좌</label><select id="e_method"><option>계좌</option><option>법인카드</option><option>현금</option></select></div>' +
      '<div class="form-field"><label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="e_payer_on" style="width:auto;margin:0"> 거래처</label><input type="text" id="e_payer" disabled placeholder="체크하면 입력"></div>' +
      '<div class="form-field"><label>금액</label><input type="text" id="e_amt" lang="ko" placeholder="0" style="text-align:right;font-weight:700"></div>' +
      '<div class="form-field"><label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="e_memo_on" style="width:auto;margin:0"> 적요</label><input type="text" id="e_memo" disabled placeholder="체크하면 입력"></div>' +
      '</div></div></div><div id="e_today"></div>';
    var amt = panel.querySelector('#e_amt');
    amt.addEventListener('input', function () { var n = parseNum(amt.value); amt.value = n ? won(n) : ''; });
    var accName = panel.querySelector('#e_acc_name'), accHidden = panel.querySelector('#e_acc'), accWrap = panel.querySelector('#e_acc_wrap');
    setupAccountSearch(accName, accHidden, expAccs, accWrap, panel.querySelector('#e_acc_btn'), function () { setTimeout(function () { amt.focus(); amt.select(); }, 0); });
    var emOn = panel.querySelector('#e_memo_on'), emEl = panel.querySelector('#e_memo');
    emOn.addEventListener('change', function () { emEl.disabled = !emOn.checked; if (emOn.checked) emEl.focus(); else emEl.value = ''; });
    var epOn = panel.querySelector('#e_payer_on'), epEl = panel.querySelector('#e_payer');
    epOn.addEventListener('change', function () { epEl.disabled = !epOn.checked; if (epOn.checked) epEl.focus(); else epEl.value = ''; });
    function submitExpense() {
      var v = { date: panel.querySelector('#e_date').value, type: '지출', kind: '일반', account: accHidden.value, service: '', payer: epEl.value.trim(), memberKey: '', amount: parseNum(amt.value), method: panel.querySelector('#e_method').value, memo: emEl.value.trim() };
      var msg = panel.querySelector('#e_msg');
      if (!v.date || !v.account || !v.amount) { msg.style.color = '#A33A2A'; msg.textContent = '일자·계정·금액을 입력하세요. (계정은 목록에서 선택)'; return; }
      msg.style.color = '#898885'; msg.textContent = '저장 중…';
      WPF.call('addVoucher', { voucher: v }).then(function () { msg.style.color = 'green'; msg.textContent = '✓ 추가됨'; emEl.value = ''; epEl.value = ''; amt.value = ''; accName.value = ''; accHidden.value = ''; afterChange(); loadExp(v.date); accName.focus(); }).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = e.message; });
    }
    amt.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submitExpense(); } else if (e.key === 'Tab' && !e.shiftKey && !emOn.checked && !epOn.checked) { e.preventDefault(); submitExpense(); } });
    panel.querySelector('#e_add').onclick = submitExpense;
    var ebox = panel.querySelector('#e_today');
    function loadExp(d) {
      if (!M.loaded) loading(ebox);
      ensureVouchers().then(function () {
        var list = M.vouchers.filter(function (x) { return fmtD(x['일자']) === d && String(x['구분']) === '지출'; });
        var tot = list.reduce(function (s, x) { return s + (Number(x['금액']) || 0); }, 0);
        if (!list.length) { ebox.innerHTML = '<div class="fin-card"><b>' + esc(d) + '</b> 지출 내역이 없습니다.</div>'; return; }
        var byId = {}; list.forEach(function (x) { byId[x['전표ID']] = x; });
        ebox.innerHTML = '<div class="fin-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>' + esc(d) + ' 지출</b><div style="display:flex;gap:10px;align-items:center"><button class="btn btn-line" style="padding:4px 12px;font-size:.8rem" data-daylog title="이날 지출 전표를 넣고 · 고치고 · 지운 분과 시각">고친 · 지운 기록</button><button class="btn btn-line" style="padding:4px 12px;font-size:.8rem" data-bulkedit>✏ 선택 수정</button><button class="btn btn-line" style="padding:4px 12px;font-size:.8rem" data-bulk>🗑 선택 삭제</button><b style="color:#A33A2A">' + won(tot) + '원</b></div></div><div style="overflow:auto"><table class="fin-table"><thead><tr><th style="width:30px;text-align:center"><input type="checkbox" data-all></th><th>계정</th><th>적요</th><th>거래처</th><th class="num">금액</th><th>관리</th></tr></thead><tbody>' +
          list.map(function (x) { return '<tr><td style="text-align:center"><input type="checkbox" class="rowck" value="' + esc(x['전표ID']) + '"></td><td>' + esc(accLabelExp(x['계정'])) + autoBadge(x) + '</td><td>' + esc(x['적요'] || '') + '</td><td>' + esc(x['헌금자'] || '') + '</td><td class="num">' + won(x['금액']) + '</td><td style="white-space:nowrap"><button class="btn btn-line" style="padding:3px 9px;font-size:.78rem" data-edit="' + esc(x['전표ID']) + '">수정</button> <button class="btn btn-line" style="padding:3px 9px;font-size:.78rem" data-del="' + esc(x['전표ID']) + '">삭제</button>' + chgCell(x) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
          (list.some(function (x) { return /^wk/.test(String(x['연결'] || '')); }) ? '<p style="margin:8px 0 0;font-size:.8rem;color:#898885">「자동 입력」 = 「지출 자동 입력」 단추로 그 주 지출결의서의 정기 지출 · 할부 · 선교헌금을 넣은 전표입니다. 고치거나 지울 수 있고, 손댄 전표는 다시 눌러도 덮어쓰거나 다시 넣지 않습니다.</p>' : '') + '</div>';
        wireChecks(ebox, function () { loadExp(d); });
        wireLog(ebox, byId, 'expenses', d);
        Array.prototype.forEach.call(ebox.querySelectorAll('[data-edit]'), function (b) { b.onclick = function () { openEditor(byId[b.dataset.edit], function () { loadExp(d); }); }; });
        Array.prototype.forEach.call(ebox.querySelectorAll('[data-del]'), function (b) { b.onclick = function () {
          var auto = /^wk/.test(voucherLink(b.dataset.del));
          if (!confirm(auto ? '「지출 자동 입력」으로 들어간 전표입니다. 지우면 이 주에는 다시 눌러도 넣지 않습니다. 삭제할까요?' : '삭제할까요?')) return;
          WPF.call('deleteVoucher', { id: b.dataset.del }).then(function () { afterChange(); loadExp(d); }); }; });
      }).catch(function (e) { ebox.innerHTML = msgCard('조회 실패', e.message); });
    }
    panel.querySelector('#e_date').addEventListener('change', function () { loadExp(this.value); });
    panel.querySelector('#e_auto').onclick = function () {
      var d = panel.querySelector('#e_date').value || today();
      openAutoExpense(d, function (n) {
        var m = panel.querySelector('#e_msg'); m.style.color = 'green';
        m.textContent = '✓ 자동 입력: 새로 ' + n.add + ' · 고침 ' + n.upd + ' · 지움 ' + n.del;
        var sun = window.FinWeekly.sundayOf(d); panel.querySelector('#e_date').value = sun; loadExp(sun);
      });
    };
    loadExp(panel.querySelector('#e_date').value);
  }

  /* ── 거래장부 ── */
  function renderLedger(panel) {
    var _r = fyRange(M.fy);
    panel.innerHTML = '<div class="fin-card"><div class="fin-grid"><div class="form-field"><label>시작일</label><input type="date" id="l_from" value="' + _r.from + '"></div><div class="form-field"><label>종료일</label><input type="date" id="l_to" value="' + _r.to + '"></div><div class="form-field"><label>검색(계정/이름/적요)</label><input type="text" id="l_q"></div><div class="form-field" style="align-self:end"><button class="btn btn-solid" id="l_go">조회</button></div></div></div><div id="l_out"></div>';
    var out = panel.querySelector('#l_out');
    function draw() {
      loading(out);
      ensureVouchers().then(function () {
        var f = panel.querySelector('#l_from').value, t = panel.querySelector('#l_to').value, q = panel.querySelector('#l_q').value.trim().toLowerCase();
        var list = M.vouchers.filter(function (x) { var dd = fmtD(x['일자']); return (!f || dd >= f) && (!t || dd <= t) && (!q || (String(x['계정']) + x['헌금자'] + x['적요']).toLowerCase().indexOf(q) >= 0); }).slice().sort(function (a, b) { return fmtD(b['일자']).localeCompare(fmtD(a['일자'])); });
        var inc = 0, exp = 0; list.forEach(function (x) { if (String(x['구분']) === '수입') inc += Number(x['금액']) || 0; else exp += Number(x['금액']) || 0; });
        withPrint(out, '거래장부', '<div class="fin-card" style="display:flex;gap:24px;flex-wrap:wrap;align-items:center"><div>수입 <b style="color:#111111">' + won(inc) + '</b></div><div>지출 <b style="color:#A33A2A">' + won(exp) + '</b></div><div>차액 <b>' + won(inc - exp) + '</b></div><div style="margin-left:auto">' + list.length + '건</div><button class="btn btn-line mng" style="padding:4px 12px;font-size:.8rem" data-bulk>🗑 선택 삭제</button></div>' +
          '<div class="fin-card" style="overflow:auto;max-height:560px"><table class="fin-table"><thead><tr><th class="mng" style="width:30px;text-align:center"><input type="checkbox" data-all></th><th>일자</th><th>구분</th><th>계정</th><th>상대/적요</th><th class="num">수입</th><th class="num">지출</th><th class="mng">관리</th></tr></thead><tbody>' +
          list.slice(0, 1500).map(function (x) { var isIn = String(x['구분']) === '수입'; return '<tr><td class="mng" style="text-align:center"><input type="checkbox" class="rowck" value="' + esc(x['전표ID']) + '"></td><td>' + esc(fmtD(x['일자'])) + '</td><td><span class="fin-pill ' + (isIn ? 'in' : 'out') + '">' + esc(x['구분']) + '</span>' + (isIn && isOnline(x) ? ' <small class="fin-mt on">온라인</small>' : '') + '</td><td>' + esc(isIn ? x['계정'] : accLabelExp(x['계정'])) + '</td><td>' + esc(x['헌금자'] || x['적요'] || '') + '</td><td class="num">' + (isIn ? won(x['금액']) : '') + '</td><td class="num">' + (!isIn ? won(x['금액']) : '') + '</td><td class="mng" style="white-space:nowrap"><button class="btn btn-line" style="padding:3px 8px;font-size:.76rem" data-edit="' + esc(x['전표ID']) + '">수정</button> <button class="btn btn-line" style="padding:3px 8px;font-size:.76rem" data-del="' + esc(x['전표ID']) + '">삭제</button>' + chgCell(x) + '</td></tr>'; }).join('') + '</tbody></table>' + (list.length > 1500 ? '<p class="help" style="padding:8px">최근 1,500건만 표시(합계·엑셀은 전체 기준).</p>' : '') + '</div>',
          null,
          { headers: ['일자', '구분', '계정', '상대/적요', '수입', '지출'], rows: list.map(function (x) { var isIn = String(x['구분']) === '수입'; return [fmtD(x['일자']), x['구분'], x['계정'], (x['헌금자'] || x['적요'] || ''), (isIn ? (Number(x['금액']) || 0) : ''), (!isIn ? (Number(x['금액']) || 0) : '')]; }) });
        var byId = {}; list.forEach(function (x) { byId[x['전표ID']] = x; });
        wireChecks(out, draw);
        wireLog(out, byId, null, null);
        Array.prototype.forEach.call(out.querySelectorAll('[data-edit]'), function (b) { b.onclick = function () { openEditor(byId[b.dataset.edit], draw); }; });
        Array.prototype.forEach.call(out.querySelectorAll('[data-del]'), function (b) { b.onclick = function () { if (!confirm('삭제할까요?')) return; WPF.call('deleteVoucher', { id: b.dataset.del }).then(function () { afterChange(); draw(); }); }; });
      }).catch(function (e) { out.innerHTML = msgCard('조회 실패', e.message); });
    }
    panel.querySelector('#l_go').onclick = draw; draw();
  }

  /* ── 헌금자통계 ── */
  function renderGivers(panel) {
    loading(panel);
    ensureVouchers().then(function () {
      var map = {};
      vouchersFY().filter(function (x) { return String(x['종류']) === '헌금'; }).forEach(function (v) {
        var key = v['매칭키'] || ('이름:' + (v['헌금자'] || '무명')); if (!map[key]) map[key] = { name: v['헌금자'] || '무명', key: v['매칭키'], count: 0, total: 0 };
        map[key].count++; map[key].total += Number(v['금액']) || 0;
      });
      var rows = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.total - a.total; });
      var tot = rows.reduce(function (s, r) { return s + r.total; }, 0);
      withPrint(panel, '헌금자 통계', '<div class="fin-card"><div style="display:flex;justify-content:space-between;margin-bottom:8px"><b>헌금자 순위 (' + rows.length + '명/팀)</b><b style="color:#111111">' + won(tot) + '원</b></div><div style="overflow:auto;max-height:600px"><table class="fin-table"><thead><tr><th>순위</th><th>헌금자</th><th>구분</th><th class="num">건수</th><th class="num">총 헌금액</th></tr></thead><tbody>' +
        rows.map(function (r, i) { return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(r.name) + '</b></td><td>' + (r.key ? '<span class="fin-pill in">교인</span>' : '<span style="color:#A7A6A3">미등록</span>') + '</td><td class="num">' + r.count + '</td><td class="num"><b>' + won(r.total) + '</b></td></tr>'; }).join('') + '</tbody></table></div></div>');
    }).catch(function (e) { panel.innerHTML = msgCard('조회 실패', e.message); });
  }

  /* ── 총계정원장 (계정별 집계) ── */
  function renderGL(panel) {
    loading(panel);
    ensureVouchers().then(function () {
      var content = '';
      ['수입', '지출'].forEach(function (type) {
        var byAcc = {}; var tot = 0;
        vouchersFY().filter(function (x) { return String(x['구분']) === type; }).forEach(function (v) { var a = v['계정'] || '?'; if (!byAcc[a]) byAcc[a] = { count: 0, sum: 0 }; byAcc[a].count++; byAcc[a].sum += Number(v['금액']) || 0; tot += Number(v['금액']) || 0; });
        var rows = Object.keys(byAcc).map(function (k) { return { acc: k, count: byAcc[k].count, sum: byAcc[k].sum }; }).sort(function (a, b) { return b.sum - a.sum; });
        content += '<div class="fin-card" style="margin-bottom:16px"><div style="display:flex;justify-content:space-between;margin-bottom:8px"><b>' + type + ' 계정별 집계</b><b style="color:' + (type === '수입' ? '#111111' : '#A33A2A') + '">' + won(tot) + '원</b></div><div style="overflow:auto"><table class="fin-table"><thead><tr><th>계정</th><th class="num">건수</th><th class="num">금액</th><th class="num">비율</th></tr></thead><tbody>' +
          rows.map(function (r) { return '<tr><td><b>' + esc(type === '지출' ? accLabelExp(r.acc) : r.acc) + '</b></td><td class="num">' + r.count + '</td><td class="num"><b>' + won(r.sum) + '</b></td><td class="num">' + (tot ? (r.sum / tot * 100).toFixed(1) + '%' : '-') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
      });
      withPrint(panel, '총계정원장', content);
    }).catch(function (e) { panel.innerHTML = msgCard('조회 실패', e.message); });
  }

  /* ── 결산보고서 (월별현황 + 예산대비) ── */
  function renderReport(panel) {
    loading(panel);
    Promise.all([ensureVouchers(), ensureBudget(), ensureSettings()]).then(function () {
      var months = {}; var order = [];
      vouchersFY().forEach(function (v) { var m = String(v['일자']).slice(0, 7); if (!months[m]) { months[m] = { inc: 0, exp: 0 }; order.push(m); } if (String(v['구분']) === '수입') months[m].inc += Number(v['금액']) || 0; else months[m].exp += Number(v['금액']) || 0; });
      order.sort();
      var ti = 0, te = 0;
      var monthTbl = order.map(function (m) { ti += months[m].inc; te += months[m].exp; return '<tr><td>' + esc(m) + '</td><td class="num">' + won(months[m].inc) + '</td><td class="num">' + won(months[m].exp) + '</td><td class="num"><b>' + won(months[m].inc - months[m].exp) + '</b></td></tr>'; }).join('');
      var budIn = 0, budExp = 0;
      M.budget.forEach(function (b) { var code = String(b['계정코드'] || ''); var amt = Number(b['예산']) || 0; if (code.slice(-4) === '0000') return; if (/^1/.test(code)) budIn += amt; else if (/^2/.test(code)) budExp += amt; });
      var carry = carryover();
      withPrint(panel, '결산보고서',
        carryNote() + '<div class="fin-card" style="display:flex;gap:22px;flex-wrap:wrap;align-items:center"><div>전기 이월금 <b>' + won(carry) + '</b></div><div>당기 수입 <b style="color:#111111">' + won(ti) + '</b></div><div>당기 지출 <b style="color:#A33A2A">' + won(te) + '</b></div><div style="margin-left:auto;font-size:1.05rem">기말 잔액 <b style="color:var(--accent,#111111)">' + won(carry + ti - te) + '</b></div></div>' +
        '<div class="fin-card"><b>월별 수입·지출 현황</b><div style="overflow:auto;margin-top:8px"><table class="fin-table"><thead><tr><th>월</th><th class="num">수입</th><th class="num">지출</th><th class="num">차액</th></tr></thead><tbody>' + monthTbl +
        '</tbody><tfoot><tr style="font-weight:700;background:#FDFCF9"><td>합계</td><td class="num">' + won(ti) + '</td><td class="num">' + won(te) + '</td><td class="num">' + won(ti - te) + '</td></tr></tfoot></table></div></div>' +
        (M.budget.length ? '<div class="fin-card"><b>예산 대비 실적</b><div style="overflow:auto;margin-top:8px"><table class="fin-table"><thead><tr><th>구분</th><th class="num">연간 예산</th><th class="num">실적 누계</th><th class="num">집행률</th></tr></thead><tbody>' +
          '<tr><td>수입</td><td class="num">' + won(budIn) + '</td><td class="num">' + won(ti) + '</td><td class="num">' + (budIn ? (ti / budIn * 100).toFixed(1) + '%' : '-') + '</td></tr>' +
          '<tr><td>지출</td><td class="num">' + won(budExp) + '</td><td class="num">' + won(te) + '</td><td class="num">' + (budExp ? (te / budExp * 100).toFixed(1) + '%' : '-') + '</td></tr>' +
          '</tbody></table></div><p class="help">예산=연간 기준, 실적=입력된 ' + order.length + '개월 누계.</p></div>' : ''));
    }).catch(function (e) { panel.innerHTML = msgCard('조회 실패', e.message); });
  }

  /* ── 재정보고서 (월별/주별/분기별/직접 기간) ── */
  function renderFinReport(panel) {
    panel.innerHTML =
      '<div class="fin-card"><div class="fin-grid" style="align-items:end">' +
      '<div class="form-field"><label>기간 구분</label><select id="fr_type"><option value="month">월별</option><option value="week">주별</option><option value="quarter">분기별</option><option value="custom">직접 선택</option></select></div>' +
      '<div class="form-field" id="fr_month_wrap"><label>월</label><select id="fr_month"></select></div>' +
      '<div class="form-field" id="fr_quarter_wrap" style="display:none"><label>분기</label><select id="fr_quarter">' + [1, 2, 3, 4].map(function (q) { var a = (fyStartMonth() - 1 + (q - 1) * 3) % 12 + 1, b = (a + 1) % 12 + 1; return '<option value="' + q + '">' + q + '분기(' + a + '~' + b + '월)</option>'; }).join('') + '</select></div>' +
      '<div class="form-field" id="fr_week_wrap" style="display:none"><label>기준일(해당 주)</label><input type="date" id="fr_week" value="' + today() + '"></div>' +
      '<div class="form-field" id="fr_from_wrap" style="display:none"><label>시작일</label><input type="date" id="fr_from"></div>' +
      '<div class="form-field" id="fr_to_wrap" style="display:none"><label>종료일</label><input type="date" id="fr_to"></div>' +
      '<div class="form-field"><button class="btn btn-solid" id="fr_go">조회</button></div>' +
      '</div></div><div id="fr_out"></div>';
    // 월·분기는 회계연도 안의 달이다(12월 시작이면 2026년도의 12월 = 2025년 12월). 회계연도 차례로 늘어놓는다.
    var msel = panel.querySelector('#fr_month'), nowM = new Date().getMonth() + 1, im = '';
    function ymOfFY(k) { var sy = Number(fyRange(M.fy).from.slice(0, 4)), mm = fyStartMonth() - 1 + k; return { y: sy + Math.floor(mm / 12), m: mm % 12 + 1 }; } // k = 회계연도의 k번째 달(0부터)
    for (var i = 0; i < 12; i++) { var ym0 = ymOfFY(i); im += '<option value="' + i + '"' + (ym0.m === nowM ? ' selected' : '') + '>' + ym0.y + '년 ' + ym0.m + '월</option>'; }
    msel.innerHTML = im;
    var typeSel = panel.querySelector('#fr_type');
    function toggle() {
      var t = typeSel.value;
      panel.querySelector('#fr_month_wrap').style.display = t === 'month' ? '' : 'none';
      panel.querySelector('#fr_quarter_wrap').style.display = t === 'quarter' ? '' : 'none';
      panel.querySelector('#fr_week_wrap').style.display = t === 'week' ? '' : 'none';
      panel.querySelector('#fr_from_wrap').style.display = t === 'custom' ? '' : 'none';
      panel.querySelector('#fr_to_wrap').style.display = t === 'custom' ? '' : 'none';
    }
    typeSel.onchange = toggle; toggle();
    function range() {
      var t = typeSel.value;
      if (t === 'month') { var a = ymOfFY(Number(msel.value)); return { from: a.y + '-' + pad2(a.m) + '-01', to: a.y + '-' + pad2(a.m) + '-' + pad2(lastDay(a.y, a.m)), label: a.y + '년 ' + a.m + '월' }; }
      if (t === 'quarter') { var q = Number(panel.querySelector('#fr_quarter').value), qa = ymOfFY((q - 1) * 3), qb = ymOfFY((q - 1) * 3 + 2); return { from: qa.y + '-' + pad2(qa.m) + '-01', to: qb.y + '-' + pad2(qb.m) + '-' + pad2(lastDay(qb.y, qb.m)), label: M.fy + '년도 ' + q + '분기 (' + qa.y + '.' + qa.m + '~' + qb.y + '.' + qb.m + ')' }; }
      if (t === 'week') { var w = weekRange(panel.querySelector('#fr_week').value); return { from: w.from, to: w.to, label: w.from + ' ~ ' + w.to + ' (주간)' }; }
      var f = panel.querySelector('#fr_from').value, tt = panel.querySelector('#fr_to').value; return { from: f, to: tt, label: (f || '?') + ' ~ ' + (tt || '?') };
    }
    var out = panel.querySelector('#fr_out');
    function go() {
      var rg = range();
      if (!rg.from || !rg.to) { out.innerHTML = msgCard('기간 확인', '시작일과 종료일을 선택하세요.'); return; }
      loading(out);
      Promise.all([ensureVouchers(), ensureSettings()]).then(function () {
        var list = M.vouchers.filter(function (x) { var d = fmtD(x['일자']); return d >= rg.from && d <= rg.to; });
        var inc = 0, exp = 0, accIn = {}, accEx = {};
        list.forEach(function (v) { var amt = Number(v['금액']) || 0, a = v['계정'] || '?'; if (String(v['구분']) === '수입') { inc += amt; if (!accIn[a]) accIn[a] = { c: 0, s: 0 }; accIn[a].c++; accIn[a].s += amt; } else { exp += amt; if (!accEx[a]) accEx[a] = { c: 0, s: 0 }; accEx[a].c++; accEx[a].s += amt; } });
        // 기초 이월 잔액 = 기간 시작일이 속한 회계연도의 이월금 + (그 회계연도 시작 ~ 기간 시작 전) 순증감
        // (주별·직접 선택처럼 기간이 회계연도 경계에 걸려도 맞게 나온다)
        var opening = balanceBefore(rg.from), ending = opening + inc - exp;
        function tbl(map, tot) { var rows = Object.keys(map).map(function (k) { return { a: k, c: map[k].c, s: map[k].s }; }).sort(function (a, b) { return b.s - a.s; }); if (!rows.length) return '<p class="help">내역 없음</p>'; return '<table class="fin-table"><thead><tr><th>계정</th><th class="num">건수</th><th class="num">금액</th><th class="num">비율</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(r.a) + '</td><td class="num">' + r.c + '</td><td class="num"><b>' + won(r.s) + '</b></td><td class="num">' + (tot ? (r.s / tot * 100).toFixed(1) + '%' : '-') + '</td></tr>'; }).join('') + '</tbody><tfoot><tr style="font-weight:700;background:#FDFCF9"><td>합계</td><td class="num">' + rows.reduce(function (s, r) { return s + r.c; }, 0) + '</td><td class="num">' + won(tot) + '</td><td class="num">100%</td></tr></tfoot></table>'; }
        var content = '<div class="fin-card" style="display:flex;gap:18px;flex-wrap:wrap;align-items:center"><b>' + esc(rg.label) + '</b>' +
          '<div style="margin-left:auto">기초 이월 <b>' + won(opening) + '</b></div>' +
          '<div>수입 <b style="color:#111111">' + won(inc) + '</b></div>' +
          '<div>지출 <b style="color:#A33A2A">' + won(exp) + '</b></div>' +
          '<div>당기차액 <b>' + won(inc - exp) + '</b></div>' +
          '<div>기말 잔액 <b style="color:var(--accent,#111111)">' + won(ending) + '</b></div>' +
          '<div style="color:#A7A6A3">' + list.length + '건</div></div>' +
          '<div class="fin-card"><b>수입 계정별</b><div style="overflow:auto;margin-top:8px">' + tbl(accIn, inc) + '</div></div>' +
          '<div class="fin-card"><b>지출 계정별</b><div style="overflow:auto;margin-top:8px">' + tbl(accEx, exp) + '</div></div>';
        withPrint(out, '재정보고서', content, rg.label);
      }).catch(function (e) { out.innerHTML = msgCard('조회 실패', e.message); });
    }
    panel.querySelector('#fr_go').onclick = go; go();
  }

  /* ── 헌금명단 (주보용: 주간·항목별 명단) ── */
  function renderGiverList(panel) {
    function ck(id, label, on) { return '<label class="sw" style="display:inline-flex;gap:5px;align-items:center;margin-right:14px;font-size:.86rem"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '> ' + label + '</label>'; }
    panel.innerHTML =
      '<div class="fin-card"><div class="fin-grid" style="align-items:end">' +
      '<div class="form-field"><label>기준일(해당 주)</label><input type="date" id="gl2_date" value="' + today() + '"></div>' +
      '<div class="form-field"><label>주간 선택</label><div style="display:flex;gap:6px"><button class="btn btn-line" id="gl2_this">이번주</button><button class="btn btn-line" id="gl2_last">지난주</button></div></div>' +
      '<div class="form-field"><button class="btn btn-solid" id="gl2_go">조회</button></div>' +
      '</div>' +
      '<div style="margin-top:12px;padding-top:12px;border-top:1px solid #F9F8F5"><b style="font-size:.85rem;color:var(--ink-soft);margin-right:10px">출력 항목</b>' +
      ck('opt_name', '이름', true) + ck('opt_role', '직분', false) + ck('opt_memo', '헌금 사유', false) + ck('opt_spouse', '배우자 함께 표시', false) +
      '</div><p class="help" style="margin-top:8px">주보용 헌금자 명단 — 항목별 명단을 <b>한 칸에 모아</b> 표시합니다(드래그 복사용). 금액은 표기하지 않습니다. ‘배우자 함께 표시’ 체크 시 <b>김동석 (신은주)</b> 형식으로 나옵니다.</p></div><div id="gl2_out"></div>';
    var dateInp = panel.querySelector('#gl2_date');
    panel.querySelector('#gl2_this').onclick = function () { dateInp.value = today(); go(); };
    panel.querySelector('#gl2_last').onclick = function () { var d = new Date(today() + 'T00:00:00'); d.setDate(d.getDate() - 7); dateInp.value = ymdOf(d); go(); };
    ['opt_name', 'opt_role', 'opt_memo', 'opt_spouse'].forEach(function (id) { panel.querySelector('#' + id).onchange = go; });
    var out = panel.querySelector('#gl2_out');
    function go() {
      var w = weekRange(dateInp.value);
      var oName = panel.querySelector('#opt_name').checked, oRole = panel.querySelector('#opt_role').checked,
        oMemo = panel.querySelector('#opt_memo').checked, oSpouse = panel.querySelector('#opt_spouse').checked;
      loading(out);
      ensureVouchers().then(function () {
        var list = M.vouchers.filter(function (x) { var d = fmtD(x['일자']); return d >= w.from && d <= w.to && String(x['종류']) === '헌금'; });
        if (!list.length) { out.innerHTML = '<div class="fin-card">해당 주(' + w.from + ' ~ ' + w.to + ') 헌금 내역이 없습니다.</div>'; return; }
        var mp = {}; M.members.forEach(function (m) { if (m.key) mp[m.key] = m; });
        var roleByName = {}; M.members.forEach(function (m) { if (m.name && m.role) roleByName[m.name] = m.role; });
        function baseName(s) { return String(s || '').replace(/\(.*\)$/, '').trim(); }
        function roleOf(v) { var m = v['매칭키'] && mp[v['매칭키']]; return (m && m.role) || roleByName[baseName(v['헌금자'])] || ''; }
        // 2026-12-06 담임목사: "배우자와 함께 표시할 때는 배우자와 함께 헌금을 한 사람만 표기되어야" →
        //   교적의 배우자가 아니라, 그 전표에 함께 적힌 배우자(헌금전표입력의 「배우자 (부부)」로 넣은 「이름 (배우자)」)만 붙인다
        function spouseOf(v) { return (String(v['헌금자'] || '').match(/\(([^)]+)\)\s*$/) || [])[1] || ''; }
        function nameOf(v) {
          var base = baseName(v['헌금자']) || (v['헌금자'] || '무명');
          if (oSpouse) { var sp = spouseOf(v); if (sp && sp !== base) base += ' (' + sp + ')'; }
          var t = oName ? base : '';
          if (oRole && roleOf(v)) t += (t ? ' ' : '') + roleOf(v);
          if (oMemo && v['적요']) t += ' (' + v['적요'] + ')';
          return t.trim() || base;
        }
        var byAcc = {}, order = [];
        list.forEach(function (v) { var a = v['계정'] || '기타'; if (!byAcc[a]) { byAcc[a] = []; order.push(a); } byAcc[a].push(v); });
        function accSum(a) { return byAcc[a].reduce(function (s, v) { return s + (Number(v['금액']) || 0); }, 0); }
        order.sort(function (a, b) { return accSum(b) - accSum(a); });

        // 항목별 명단을 한 칸(카드)에 모두 — 드래그 복사 편의
        var blocks = order.map(function (a) {
          var names = byAcc[a].map(nameOf);
          // 이름 사이에 '실제 공백 문자'를 넣어 복사·붙여넣기 해도 이름이 붙지 않도록 한다(margin은 화면 여백용).
          return '<div style="margin-bottom:12px"><b style="color:var(--accent,#111111)">' + esc(a) + ' (' + names.length + '명)</b>' +
            '<div style="line-height:2;font-size:.95rem;margin-top:2px">' + names.map(function (n) { return '<span style="margin-right:12px">' + esc(n) + '</span>'; }).join(' ') + '</div></div>';
        }).join('');
        var content = '<div class="fin-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b>' + w.from + ' ~ ' + w.to + ' 헌금자 명단</b><span style="color:var(--ink-soft);font-size:.9rem">총 ' + list.length + '건</span></div>' + blocks + '</div>';
        withPrint(out, '헌금자 명단', content, w.from + ' ~ ' + w.to + ' 주간');
      }).catch(function (e) { out.innerHTML = msgCard('조회 실패', e.message); });
    }
    panel.querySelector('#gl2_go').onclick = go; go();
  }

  /* ── 기부금영수증 발급 ── */
  function birthFromKey(k) { var bd = (k || '').split('|')[1] || ''; return bd ? bd.slice(0, 4) + '-' + bd.slice(4, 6) + '-' + bd.slice(6, 8) : ''; }
  function birthDigits(k) { return (k || '').split('|')[1] || ''; }
  // 가족합산에 넣을 수 있는 사람 — 배우자 · 자녀 · 부모, 같은 세대 안에서만(DB 의 tax_family 와 같은 기준, 20261226_2000)
  function familyOf(me) {
    if (!me.key) return [];
    var sp = me.spouseKey ? (memByKey(me.spouseKey) || { key: me.spouseKey, name: me.spouse || me.spouseKey.split('|')[0] }) : null, h = me.head || me.name;
    var KID = /^(장남|차남|삼남|사남|아들|장녀|차녀|삼녀|사녀|딸|자녀)$/, PAR = /^(부|모)$/, isHead = function (m) { return m.name === h && (m.head || m.name) === h; };
    var pos = h === me.name || (me.spouse && h === me.spouse) ? 'top' : KID.test(me.rel || '') ? 'child' : PAR.test(me.rel || '') ? 'parent' : '';
    function relOf(m) {
      if (pos === 'top') return KID.test(m.rel || '') ? '자녀' : PAR.test(m.rel || '') ? '부모' : '';
      if (pos === 'child') return isHead(m) || m.rel === '배우자' ? '부모' : '';
      return pos === 'parent' && isHead(m) ? '자녀' : '';
    }
    var rest = M.members.filter(isHead).length === 1 ? M.members.filter(function (m) { return m.key && m.key !== me.key && m.key !== me.spouseKey && (m.head || m.name) === h; })
      .map(function (m) { return { key: m.key, name: m.name, rel: relOf(m), birth: String(m.birth || '9') }; }).filter(function (m) { return m.rel; })
      .sort(function (a, b) { return a.rel !== b.rel ? (a.rel === '자녀' ? -1 : 1) : a.birth.localeCompare(b.birth); }) : [];
    return (sp ? [{ key: sp.key, name: sp.name, rel: '배우자' }] : []).concat(rest.map(function (m) { return { key: m.key, name: m.name, rel: m.rel }; }));
  }
  function methodK(r) { return r.method === 'pdf' ? 'PDF' : r.method === 'mail' ? '메일' : '출력'; }
  function memByKey(k) { for (var i = 0; i < M.members.length; i++) if (M.members[i].key === k) return M.members[i]; return null; }
  // 키 집합의 회계연도 헌금 전표
  function receiptVouchers(keys) { return vouchersTaxYear().filter(function (x) { return String(x['종류']) === '헌금' && keys.indexOf(x['매칭키']) >= 0; }); }
  // 명세방식별 기부내용 행 [{date,content,amount}]
  function detailRowsFor(vs, mode) {
    var rows = [];
    if (mode === 'month') {
      var byM = {}, ord = [];
      vs.forEach(function (v) { var m = fmtD(v['일자']).slice(0, 7); if (!byM[m]) { byM[m] = 0; ord.push(m); } byM[m] += Number(v['금액']) || 0; });
      ord.sort();
      ord.forEach(function (m) { rows.push({ date: m, content: '헌금(' + m.slice(5) + '월)', amount: byM[m] }); });
    } else if (mode === 'account') {
      var byA = {}, oa = [];
      vs.forEach(function (v) { var a = v['계정'] || '헌금'; if (!byA[a]) { byA[a] = 0; oa.push(a); } byA[a] += Number(v['금액']) || 0; });
      oa.sort(function (a, b) { return byA[b] - byA[a]; });
      oa.forEach(function (a) { rows.push({ date: String(M.ry), content: a, amount: byA[a] }); });
    } else {
      var t = vs.reduce(function (s, v) { return s + (Number(v['금액']) || 0); }, 0);
      rows.push({ date: String(M.ry), content: '헌금(종교단체)', amount: t });
    }
    return rows;
  }
  // 활성 영수증으로 커버된 매칭키 → 영수증
  function coveredMap() {
    var map = {};
    (M.receipts || []).filter(function (r) { return r.status === 'issued' && r.fy === M.ry; }).forEach(function (r) {
      var ks = (r.includedKeys && r.includedKeys.length) ? r.includedKeys : [r.key];
      ks.forEach(function (k) { if (k) map[k] = r; });
    });
    return map;
  }
  function renderReceipt(panel) {
    loading(panel);
    Promise.all([ensureVouchers(), ensureSettings(), ensureReceipts(), WPF.call('listTaxRequests').then(function (r) { return r.requests || []; }, function () { return []; })]).then(function (got) {
      var reqs = got[3], map = {};
      vouchersTaxYear().filter(function (x) { return String(x['종류']) === '헌금' && x['매칭키']; }).forEach(function (v) { var k = v['매칭키']; if (!map[k]) map[k] = { name: v['헌금자'], key: k, total: 0, count: 0 }; map[k].total += Number(v['금액']) || 0; map[k].count++; });
      var rows = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.total - a.total; });
      var tot = rows.reduce(function (s, r) { return s + r.total; }, 0);
      var cov = coveredMap();
      var org = orgInfo();
      panel.innerHTML =
        (org.bizno ? '' : '<div style="background:#FBEDEA;border:1px solid #f5b7b1;color:#922b21;padding:9px 13px;border-radius:2px;font-size:.83rem;margin-bottom:10px">⚠ 발급기관 <b>고유번호(사업자등록번호)</b>가 비어 있습니다. <b>설정 → 기부금영수증 발급기관</b>에서 먼저 입력하세요. (영수증 효력에 필요)</div>') +
        taxReqHTML(reqs) +
        '<div class="fin-card"><div style="background:#fff8e8;border:1px solid #BFBEBB;color:#4F4E4B;padding:10px 14px;border-radius:2px;font-size:.85rem;margin-bottom:12px">연말정산 기부금영수증 — 교적 매칭된 교인의 <b>' + M.ry + '년 귀속(' + M.ry + '-01-01 ~ ' + M.ry + '-12-31)</b> 헌금 누계입니다. 회계연도가 아니라 달력 1년으로 셉니다(오직 재정과 같음). <b>발급</b> 버튼으로 공식 양식(소득세법 시행규칙 별지 제45호의2서식) 영수증을 출력/PDF 저장합니다. (미등록 헌금자 제외)</div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px"><b>교인별 헌금 누계 (' + rows.length + '명)</b> <label style="margin-left:8px;font-size:.88rem">귀속연도 <select id="rcp_year" style="padding:5px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;background:#fff">' + taxYears(reqs).map(function (y) { return '<option value="' + y + '"' + (y === M.ry ? ' selected' : '') + '>' + y + '년</option>'; }).join('') + '</select></label><span><b style="color:#111111;margin-right:12px">' + won(tot) + '원</b><button class="btn btn-line" id="rcp_xls">⬇ 엑셀</button></span></div>' +
        '<div style="overflow:auto;max-height:640px"><table class="fin-table"><thead><tr><th>이름</th><th>생년월일</th><th class="num">건수</th><th class="num">헌금 누계</th><th>발급</th></tr></thead><tbody>' +
        rows.map(function (r, i) {
          var rc = cov[r.key];
          var st;
          if (rc) {
            var byOther = (rc.key && rc.key !== r.key);
            st = '<span class="rcp-badge ok">✓ 발급완료 · ' + methodK(rc) + (rc.spouse ? (byOther ? ' · 가족합산에 포함' : ' · 가족합산') : '') + '</span>' +
              (byOther ? '' : ' <button class="btn btn-line rcp-cancel" data-cancel="' + rc.id + '" style="padding:3px 9px;font-size:.76rem">발급취소</button>');
          } else {
            st = '<button class="btn btn-solid rcp-issue" data-idx="' + i + '" style="padding:4px 12px;font-size:.8rem">발급</button>';
          }
          return '<tr><td><b>' + esc(r.name) + '</b></td><td>' + esc(birthFromKey(r.key)) + '</td><td class="num">' + r.count + '</td><td class="num"><b>' + won(r.total) + '</b></td><td style="white-space:nowrap">' + st + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
      bindMail(panel, function () { renderReceipt(panel); });
      panel.querySelector('#rcp_year').onchange = function () { M.ry = Number(this.value); renderReceipt(panel); };
      Array.prototype.forEach.call(panel.querySelectorAll('[data-req]'), function (b) {
        b.onclick = function () {
          var q = reqs.filter(function (x) { return String(x.id) === b.dataset.req; })[0], t = taxReqSum(q), m = memByKey(q.key) || {};
          M.ry = q.fy;
          openReceiptModal({ key: q.key, name: m.name || q.name, total: t.self, count: t.selfCount }, function () { renderReceipt(panel); }, q);
        };
      });
      panel.querySelector('#rcp_xls').onclick = function () {
        downloadCSV('교인별_헌금누계_' + M.ry + '_' + today() + '.csv',
          [['교인별 헌금 누계 · ' + M.ry + '년도'], [], ['이름', '생년월일', '건수', '헌금누계', '발급상태']].concat(
            rows.map(function (r) { var rc = cov[r.key]; var stat = rc ? ('발급완료(' + methodK(rc) + (rc.spouse ? (rc.key && rc.key !== r.key ? '·가족합산에 포함' : '·가족합산') : '') + ')') : '미발급'; return [r.name, birthFromKey(r.key), r.count, r.total, stat]; })
          ));
      };
      Array.prototype.forEach.call(panel.querySelectorAll('.rcp-issue'), function (b) {
        b.onclick = function () { openReceiptModal(rows[Number(b.dataset.idx)], function () { renderReceipt(panel); }); };
      });
      Array.prototype.forEach.call(panel.querySelectorAll('.rcp-cancel'), function (b) {
        b.onclick = function () {
          if (!confirm('이 영수증 발급을 취소할까요? (발급대장에서 취소 상태로 기록됩니다)')) return;
          b.disabled = true; b.textContent = '취소 중…';
          WPF.call('cancelReceipt', { id: Number(b.dataset.cancel) }).then(function () { M._rc = false; ensureReceipts().then(function () { renderReceipt(panel); }); })
            .catch(function (e) { alert('취소 실패: ' + e.message); b.disabled = false; b.textContent = '발급취소'; });
        };
      });
    }).catch(function (e) { panel.innerHTML = msgCard('조회 실패', e.message); });
  }

  /* ── 기부금영수증 신청(2026-12-24 담임목사): 신청자를 이 화면 위에 보이고, 신청한 해의 내역으로 바로 발급한다 ── */
  function taxYears(reqs) {
    var now = new Date().getFullYear(), ys = {}; ys[now] = ys[now - 1] = ys[M.ry] = 1;
    (M.vouchers || []).forEach(function (v) { var y = Number(String(v['일자']).slice(0, 4)); if (y > 2000 && y <= now) ys[y] = 1; });
    reqs.forEach(function (q) { ys[q.fy] = 1; });
    return Object.keys(ys).map(Number).sort(function (a, b) { return b - a; });
  }
  function taxReqSum(q) {   // 신청한 해의 헌금 — self 본인 것 · total 고른 범위
    var fk = (q.family || []).map(function (m) { return m.key; }), out = { self: 0, selfCount: 0, total: 0, count: 0, family: fk.length };
    if (q.key) (M.vouchers || []).forEach(function (v) {
      if (String(v['종류']) !== '헌금' || String(v['일자']).slice(0, 4) !== String(q.fy)) return;
      var me = v['매칭키'] === q.key, n = Number(v['금액']) || 0;
      if (me) { out.self += n; out.selfCount++; }
      if (me || fk.indexOf(v['매칭키']) >= 0) { out.total += n; out.count++; }
    });
    return out;
  }
  function mailBtn(rc, email) {
    return ' <button class="btn btn-line" data-mail="' + rc.id + '" data-to="' + esc(email || '') + '" style="padding:3px 9px;font-size:.76rem">' + (rc.mailedAt ? '다시 보내기' : '메일 보내기') + '</button>' +
      (rc.mailedAt ? '<div style="font-size:.76rem;color:#898885">' + esc(ymdOf(new Date(rc.mailedAt))) + ' ' + esc(rc.mailedTo) + ' 로 보냄</div>' : '');
  }
  function bindMail(panel, after) {
    Array.prototype.forEach.call(panel.querySelectorAll('[data-mail]'), function (b) {
      b.onclick = function () { var rc = (M.receipts || []).filter(function (r) { return String(r.id) === b.dataset.mail; })[0]; if (rc) mailIssued(rc, b.dataset.to, b, after); };
    });
  }
  function taxReqHTML(reqs) {
    if (!reqs.length) return '';
    var rows = reqs.map(function (q) {
      // 신청한 뒤에 발급한 것만 그 신청의 발급으로 본다. 신청 전에 발급한 것(old)은 알려만 주고 단추는 그대로 둔다(2027-01-01 담임목사) — 서버의 request_alerts() 와 같은 기준
      var all = (M.receipts || []).filter(function (r) { return r.status === 'issued' && r.fy === q.fy && q.key && ((r.includedKeys && r.includedKeys.length) ? r.includedKeys : [r.key]).indexOf(q.key) >= 0; });
      var rc = all.filter(function (r) { return new Date(r.issuedAt) >= new Date(q.at); })[0];
      return { q: q, t: taxReqSum(q), rc: rc, old: rc ? null : all[all.length - 1] };
    }).sort(function (a, b) { return (a.rc ? 1 : 0) - (b.rc ? 1 : 0); });
    var wait = rows.filter(function (x) { return !x.rc; }).length;
    return '<div class="fin-card" id="rcp_reqs" style="margin-bottom:14px"><b>기부금영수증 신청 (' + reqs.length + '건 · 발급할 신청 ' + wait + '건)</b>' +
      '<div style="overflow:auto;margin-top:8px"><table class="fin-table"><thead><tr><th>신청일</th><th>이름</th><th>생년월일</th><th>귀속연도</th><th>범위</th><th class="num">헌금 누계</th><th>발급</th></tr></thead><tbody>' +
      rows.map(function (x) {
        var q = x.q, warn = !q.key ? '교적에서 찾지 못했습니다. 아래 표에서 이름을 찾아 발급해 주세요' : !q.linked ? '교적과 연결되지 않은 계정입니다. 본인이 맞는지 확인해 주세요' : !q.same ? '신청서 이름이 연결된 교적 이름과 다릅니다. 확인해 주세요'
          : q.scope === 'family' && !x.t.family ? '고른 가족을 교적의 같은 세대에서 찾지 못해 합산할 수 없습니다' : '';
        return '<tr><td>' + esc(fmtD(q.at)) + '</td><td><b>' + esc(q.name) + '</b>' + (warn ? '<div style="font-size:.78rem;color:#A33A2A;white-space:normal;max-width:260px">' + warn + '</div>' : '') + '</td><td>' + esc(q.birth) + '</td><td>' + q.fy + '년</td>' +
          '<td>' + (q.scope === 'family' ? '가족 합산' + ((q.family || []).length ? ' (' + esc(q.family.map(function (m) { return m.name; }).join(' · ')) + ')' : '') : q.scope === 'self' ? '나' : '고르지 않음') + '</td><td class="num"><b>' + won(x.t.total) + '</b> <span style="color:#898885">' + x.t.count + '건</span></td>' +
          '<td style="white-space:nowrap">' + (x.rc ? '<span class="rcp-badge ok">✓ 발급완료 · ' + esc(x.rc.no) + '</span>' + (x.rc.key === q.key ? mailBtn(x.rc, q.email) : '') : x.t.total ? '<button class="btn btn-solid" data-req="' + q.id + '" style="padding:4px 12px;font-size:.8rem">출력 · 메일</button>' + (x.old ? '<div style="font-size:.76rem;color:#898885">신청 전 발급 ' + esc(x.old.no) + ' (' + esc(ymdOf(new Date(x.old.issuedAt))) + ')</div>' : '') : '<span style="color:#898885;font-size:.84rem">' + (q.key ? q.fy + '년 헌금 내역 없음' : '-') + '</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  // 발급 팝업. req = 신청에서 열었을 때 그 신청(주소 · 주민번호 · 가족 합산을 미리 채운다)
  function openReceiptModal(member, after, req) {
    var me = memByKey(member.key) || {};
    var fam = familyOf(me);
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(23,17,12,.55);z-index:9000;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 14px';
    var addr = (req && req.addr) || me.address || '';
    var bd6 = birthDigits(member.key).slice(2), rrn0 = req && req.same && /^\d\*{6}$/.test(req.rrn || '') && bd6.length === 6 && String(req.birth || '').replace(/\D/g, '') === birthDigits(member.key) ? bd6 + '-' + req.rrn : '';
    ov.innerHTML =
      '<div style="background:#fff;border-radius:2px;max-width:680px;width:100%;box-shadow:0 18px 50px rgba(0,0,0,.35);padding:22px 24px 26px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><h3 style="margin:0;color:var(--accent,#111111)">기부금영수증 발급 — ' + esc(member.name) + '</h3><button id="rc_x" style="border:0;background:none;font-size:1.5rem;cursor:pointer;color:#A4A3A0">&times;</button></div>' +
      '<p style="color:var(--ink-soft);font-size:.84rem;margin:0 0 14px">' + M.ry + '년 귀속 헌금 누계 <b>' + won(member.total) + '원</b> · ' + member.count + '건. 발급 옵션을 선택하면 미리보기가 갱신됩니다.' + (M.ry === new Date().getFullYear() ? ' <b style="color:#A33A2A">' + M.ry + '년이 아직 끝나지 않아 오늘까지 입력된 헌금만 들어갑니다.</b>' : '') + '</p>' +
      '<div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:12px">' +
      '<div><div style="font-size:.78rem;color:var(--ink-soft);margin-bottom:4px">명세 방식</div>' +
      '<label class="rc-r"><input type="radio" name="rc_detail" value="sum" checked> 합계(1줄)</label> ' +
      '<label class="rc-r"><input type="radio" name="rc_detail" value="month"> 월별</label> ' +
      '<label class="rc-r"><input type="radio" name="rc_detail" value="account"> 항목별</label></div>' +
      (fam.length ? '<div><div style="font-size:.78rem;color:var(--ink-soft);margin-bottom:4px">가족합산</div>' + fam.map(function (m, k) {
        var on = req && req.scope === 'family' && (req.family || []).some(function (x) { return x.key === m.key; });
        return '<label class="rc-r"><input type="checkbox" class="rc_fam" value="' + k + '"' + (on ? ' checked' : '') + '> ' + esc(m.name) + ' <span style="color:var(--ink-soft)">' + m.rel + '</span></label> ';
      }).join('') + '</div>' : '') +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px">' +
      '<div class="form-field" style="margin:0"><label>주민등록번호 <span style="color:#A4A3A0;font-weight:400">(선택)</span></label><input type="text" id="rc_rrn" value="' + esc(rrn0) + '" placeholder="앞 6자리 또는 전체" autocomplete="off"></div>' +
      '<div class="form-field" style="margin:0"><label>주소</label><input type="text" id="rc_addr" value="' + esc(addr) + '" placeholder="기부자 주소"></div>' +
      '</div>' +
      '<div class="form-field" style="margin:0 0 12px"><label>받는 메일 <span style="color:#A4A3A0;font-weight:400">(메일로 보낼 때만)</span></label><input type="email" id="rc_to" value="' + esc((req && req.email) || '') + '" placeholder="name@example.com" autocomplete="off"></div>' +
      '<div id="rc_prev" style="border:1px solid #F5F4F1;border-radius:2px;padding:12px;background:#fafbfd;margin-bottom:14px;max-height:230px;overflow:auto"></div>' +
      '<div style="display:flex;gap:9px;justify-content:flex-end;flex-wrap:wrap;align-items:center"><span id="rc_msg" style="font-size:.82rem;color:#A33A2A;margin-right:auto"></span>' +
      '<button class="btn btn-line" id="rc_print">🖨 인쇄(출력)</button><button class="btn btn-solid" id="rc_pdf">📄 PDF로 저장</button><button class="btn btn-solid" id="rc_mail">메일로 보내기</button></div>' +
      '</div>';
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    function close() { ov.remove(); document.body.style.overflow = ''; }
    ov.querySelector('#rc_x').onclick = close;
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    function opts() {
      var mode = (ov.querySelector('input[name="rc_detail"]:checked') || {}).value || 'sum';
      return { mode: mode, family: Array.prototype.map.call(ov.querySelectorAll('.rc_fam:checked'), function (c) { return fam[Number(c.value)]; }) };
    }
    function gather() {
      var o = opts();
      var keys = [member.key].concat(o.family.map(function (m) { return m.key; }));
      var vs = receiptVouchers(keys);
      var rows = detailRowsFor(vs, o.mode);
      var total = vs.reduce(function (s, v) { return s + (Number(v['금액']) || 0); }, 0);
      return { mode: o.mode, spouse: o.family.length > 0, family: o.family, keys: keys, vs: vs, rows: rows, total: total };
    }
    function refresh() {
      var g = gather();
      var prev = ov.querySelector('#rc_prev');
      prev.innerHTML = '<div style="font-size:.8rem;color:var(--ink-soft);margin-bottom:6px">기부내용 미리보기 · 합계 <b style="color:#111111">' + won(g.total) + '원</b> (' + g.vs.length + '건)</div>' +
        '<table class="fin-table" style="font-size:.84rem"><thead><tr><th>연월일</th><th>내용</th><th class="num">금액</th></tr></thead><tbody>' +
        g.rows.map(function (r) { return '<tr><td>' + esc(r.date) + '</td><td>' + esc(r.content) + '</td><td class="num">' + won(r.amount) + '</td></tr>'; }).join('') +
        '</tbody></table>';
      // 배우자 이미 발급 경고
      var cov = coveredMap();
      var msg = ov.querySelector('#rc_msg');
      var dup = g.family.filter(function (m) { return cov[m.key]; }).map(function (m) { return m.name; });
      if (cov[member.key]) msg.textContent = '⚠ ' + member.name + ' 님에게 ' + M.ry + '년 영수증(' + cov[member.key].no + ')이 이미 발급되어 있습니다. 새로 발급하면 두 장이 모두 유효하니, 앞의 것은 발급대장에서 취소해 주세요.';
      else if (dup.length) msg.textContent = '⚠ ' + dup.join(' · ') + ' 님에게 이미 발급된 영수증이 있습니다. 합산 발급 시 중복될 수 있습니다.';
      else if (!orgInfo().bizno) msg.textContent = '⚠ 설정에서 발급기관 고유번호를 먼저 입력하세요.';
      else msg.textContent = '';
    }
    Array.prototype.forEach.call(ov.querySelectorAll('input[name="rc_detail"]'), function (r) { r.onchange = refresh; });
    Array.prototype.forEach.call(ov.querySelectorAll('.rc_fam'), function (c) { c.onchange = refresh; });
    refresh();

    function issue(method) {
      var g = gather();
      if (!g.total) { ov.querySelector('#rc_msg').textContent = '발급할 헌금 내역이 없습니다.'; return; }
      var rrn = ov.querySelector('#rc_rrn').value.trim();
      var addrV = ov.querySelector('#rc_addr').value.trim();
      var r = { from: M.ry + '-01-01', to: M.ry + '-12-31' };   // 귀속연도
      var no = nextReceiptNo();
      var rec = {
        no: no, fy: M.ry, key: member.key, name: member.name, birth: birthDigits(member.key),
        rrn: rrn, addr: addrV, includedKeys: g.keys, detail: g.mode, spouse: g.spouse,
        period: M.ry + '년 귀속(' + r.from + '~' + r.to + ')', amount: g.total, cnt: g.vs.length, method: method
      };
      var btnP = ov.querySelector('#rc_print'), btnD = ov.querySelector('#rc_pdf'), btnM = ov.querySelector('#rc_mail');
      function lock(on) { btnP.disabled = btnD.disabled = btnM.disabled = on; }
      if (method === 'mail') { issueMail(rec, g, lock); return; }
      // 인쇄 창을 먼저 연다 — 창이 막혔는데 발급완료로만 남는 일이 없게(2027-01-01)
      var w = openPrintWin();
      if (!w) { ov.querySelector('#rc_msg').style.color = '#A33A2A'; ov.querySelector('#rc_msg').textContent = '인쇄 창이 막혀 발급하지 않았습니다. 브라우저에서 팝업을 허용한 뒤 다시 눌러 주세요.'; return; }
      lock(true); ov.querySelector('#rc_msg').style.color = '#898885'; ov.querySelector('#rc_msg').textContent = '발급 기록 중…';
      WPF.call('addReceipt', { receipt: rec }).then(function (res) {
        if (res && res.receipt && res.receipt.no) rec.no = res.receipt.no;   // 번호는 DB 가 매긴 것으로(2026-11-25 — 동시에 발급해도 겹치지 않게)
        writePrintWin(w, receiptHTML(rec, orgInfo(), g.rows));
        M._rc = false;
        ensureReceipts().then(function () { close(); if (after) after(); });
      }).catch(function (e) { w.close(); lock(false); ov.querySelector('#rc_msg').style.color = '#A33A2A'; ov.querySelector('#rc_msg').textContent = '발급 실패: ' + e.message; });
    }
    ov.querySelector('#rc_print').onclick = function () { issue('print'); };
    ov.querySelector('#rc_pdf').onclick = function () { issue('pdf'); };
    ov.querySelector('#rc_mail').onclick = function () { issue('mail'); };
    // 메일: 보낼 수 있는지 먼저 확인 → 발급 기록 → PDF 를 만들어 보낸다
    function issueMail(rec, g, lock) {
      var to = ov.querySelector('#rc_to').value.trim(), msg = ov.querySelector('#rc_msg'), done = false;
      function say(t, bad) { msg.style.color = bad ? '#A33A2A' : '#898885'; msg.textContent = t; }
      if (!isEmail(to)) { say('받는 메일 주소를 적어 주세요.', true); return; }
      if (!confirm(rec.name + ' 님의 ' + rec.fy + '년 기부금영수증(' + won(rec.amount) + '원)을\n' + to + ' 로 보낼까요?')) return;
      lock(true); say('메일을 보낼 수 있는지 확인하는 중…');
      WPF.call('mailReady').then(function () { say('발급 기록 중…'); return WPF.call('addReceipt', { receipt: rec }); }).then(function (res) {
        done = true; rec = Object.assign(rec, { id: res.receipt.id, no: res.receipt.no || rec.no, issuedAt: res.receipt.issuedAt }); M._rc = false;
        say('영수증을 만들어 보내는 중…'); return mailReceipt(rec, g.rows, to);
      }).then(function () { alert(to + ' 로 보냈습니다.'); }).catch(function (e) {
        if (!done) { lock(false); say('보내지 못했습니다: ' + e.message, true); throw 0; }
        alert('영수증은 발급되었지만 메일은 보내지 못했습니다: ' + e.message + '\n신청 목록이나 발급대장의 「메일 보내기」로 다시 보내 주세요.');
      }).then(function () { return ensureReceipts().then(function () { close(); if (after) after(); }); }).catch(function () { });
    }
  }

  // 다음 일련번호 (회계연도-순번4자리) — 화면에 미리 보이는 값. 실제 번호는 DB 가 발급할 때 매긴다(donation_receipts_no_trg)
  function nextReceiptNo() {
    var pre = M.ry + '-';
    var max = 0;
    (M.receipts || []).forEach(function (r) { if (String(r.no || '').indexOf(pre) === 0) { var n = parseInt(String(r.no).slice(pre.length), 10) || 0; if (n > max) max = n; } });
    return pre + ('000' + (max + 1)).slice(-4);
  }

  // 공식 기부금영수증 인쇄 (별지 제45호의2서식)
  function openPrintWin() {
    var w = window.open('', '_blank', 'width=900,height=940');
    if (w) try { w.document.write('<p style="font-family:sans-serif;padding:24px">영수증을 만드는 중입니다…</p>'); w.document.close(); } catch (e) { }
    return w;
  }
  // 뒷장 붙임: 올려 둔 것만 정해진 차례로 번호를 매긴다.
  //  양면 인쇄(2026-12-24 담임목사): 법인설립허가서(총회 표지)는 낱장 — 새 종이 앞면에서 시작하고 뒷면은 비운다.
  //  비영리법인 설립허가증은 그다음 종이의 앞 · 뒷면. 설립허가증 칸에 올린 것이 3장(홀수)이면 첫 장을 표지로 본다.
  function attachHTML(org) {
    var corp = org.imgCorp || [], cover = corp.length >= 3 && corp.length % 2 ? corp.slice(0, 1) : [], n = 0, page = 1, out = '';   // page = 여기까지 찍힌 쪽수(영수증 1쪽)
    function blank() { page++; out += '<div class="attach blank">&nbsp;</div>'; }
    function add(name, urls, front) {
      if (!urls.length) return;
      if (front && page % 2) blank();   // 다음 쪽이 종이 뒷면이면 비우고 새 종이에서
      n++;
      urls.forEach(function (u, k) {
        page++; out += '<div class="attach"><div class="attach-t">[붙임 ' + n + '] ' + name + (urls.length > 1 ? ' (' + (k + 1) + '/' + urls.length + ')' : '') + '</div><img src="' + esc(u) + '" alt="' + name + '"></div>';
      });
    }
    add('고유번호증', org.imgUid ? [org.imgUid] : []);
    add('총회소속증명서', org.imgAssoc || []);
    add('법인설립허가서', cover, true);
    add('비영리법인 설립허가증', cover.length ? corp.slice(1) : corp, true);   // 표지 뒤라면 여기서 빈 장이 한 장 들어간다
    return out;
  }
  function receiptHTML(rec, org, rows, forMail) {
    var dt = rec.issuedAt ? ymdOf(new Date(rec.issuedAt)) : today(); var d = new Date(dt + 'T00:00:00');
    var dateK = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    var rrn = rec.rrn ? esc(rec.rrn) : (birthDigits(rec.key) ? birthDigits(rec.key).slice(2) + '-*******' : '');
    var bodyRows = rows.map(function (r) {
      return '<tr><td class="c">종교단체기부금</td><td class="c">41</td><td class="c">금전</td><td class="c">' + esc(r.date) + '</td><td>' + esc(r.content) + '</td><td class="r">' + won(r.amount) + '</td></tr>';
    }).join('');
    var css = [
      '*{box-sizing:border-box}',
      'body{font-family:"Noto Sans KR","Malgun Gothic",sans-serif;color:#111111;margin:0;padding:24px 30px;font-size:12px;line-height:1.4}',
      '.doc{max-width:760px;margin:0 auto}',
      // 영수증 한 장을 A4 한 쪽 높이로 잡고 남는 자리를 표 · 확인 글 · 교회 이름 사이에 고르게 나눈다(2027-01-01 담임목사: 로고와 교회 이름을 하단 가운데로)
      '.page{display:flex;flex-direction:column;min-height:262mm}',
      '.no{font-size:11px;color:#201F1C}',
      '.lh{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:auto;padding-top:20px}',
      '.lh img{height:46px}',
      '.lh .lh-kr{font-family:"Noto Serif KR",serif;font-size:22px;font-weight:700;letter-spacing:.14em;color:#272623}',
      'h1{text-align:center;font-size:28px;letter-spacing:.5em;text-indent:.5em;margin:18px 0 8px;font-weight:700}',
      '.law-top{text-align:center;font-size:10.5px;color:#2A2926;margin:0 0 22px;padding-bottom:16px;border-bottom:2px solid #272623}',
      'table{width:100%;border-collapse:collapse;margin-bottom:12px}',
      '.org{table-layout:fixed}',
      'td,th{border:1px solid #565552;padding:8px 8px;vertical-align:middle}',
      '.sec{background:#F8F7F4;font-weight:700;text-align:center;width:96px}',
      '.lbl{background:#FCFBF8;font-weight:600;text-align:center;width:104px;font-size:11px}',
      '.c{text-align:center}.r{text-align:right;font-variant-numeric:tabular-nums}',
      'thead th{background:#F8F7F4;text-align:center;font-weight:700;font-size:11.5px}',
      'tfoot td{background:#FAF9F6;font-weight:700}',
      '.subt{font-weight:700;margin:8px 0 6px;font-size:12.5px}',
      '.cert{margin-top:auto;padding-top:14px}',
      '.stmt{font-size:12px;margin:0;line-height:1.7;word-break:keep-all}',
      '.dt{text-align:center;margin:14px 0 10px;font-size:13px}',
      '.sign{text-align:right;margin:0;font-size:12.5px}',
      '.ul{display:inline-block;min-width:120px;border-bottom:1px solid #111111;text-align:center;font-weight:700}',
      '.ul.big{min-width:180px;font-size:15px;font-family:"Noto Serif KR",serif}',
      '.foot{margin-top:12px;font-size:9.5px;color:#898885;border-top:1px solid #DEDDDA;padding-top:8px;text-align:center}',
      '.seal{height:58px;vertical-align:middle;margin-left:-6px;position:relative;top:-2px}',
      // 줄이 많을 때(월별 · 계정별)는 촘촘하게 — 영수증은 한 쪽에 들어가야 뒷장 양면 차례가 맞는다
      '.long td,.long th{padding:3px 8px}.long h1{margin:4px 0 4px;font-size:25px}.long .law-top{margin-bottom:12px;padding-bottom:8px}.long table{margin-bottom:8px}',
      '.long .cert{padding-top:8px}.long .dt{margin:6px 0 4px}.long .seal{height:50px}.long .lh{padding-top:8px}.long .lh img{height:38px}.long .foot{margin-top:6px;padding-top:6px}',
      '.attach{page-break-before:always;break-before:page;padding-top:6px}',
      '.attach-t{font-size:12.5px;font-weight:700;color:#272623;margin:0 0 8px;border-left:3px solid #797875;padding-left:8px}',
      '.attach img{display:block;max-width:100%;max-height:245mm;margin:0 auto;border:1px solid #CDCCC9}',
      '@page{size:A4;margin:16mm 14mm}',
      '@media print{body{padding:0}.noprint{display:none}}'
    ].join('');
    var html = '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>기부금영수증 ' + esc(rec.no) + '</title>' +
      '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700&family=Noto+Serif+KR:wght@600;700&display=swap" rel="stylesheet">' +
      '<style>' + css + '</style></head><body><div class="doc">' +
      '<div class="page' + (rows.length > 6 ? ' long' : '') + '">' +
      '<div class="no">※ 일련번호 &nbsp;<b>' + esc(rec.no) + '</b></div>' +
      '<h1>기부금영수증</h1>' +
      '<p class="law-top">「소득세법」 제34조ㆍ제59조의4, 「조세특례제한법」 제76조ㆍ제88조의4 및 「법인세법」 제24조에 따른 기부금</p>' +
      '<table class="org"><colgroup><col style="width:13%"><col style="width:15%"><col><col style="width:16%"><col style="width:27%"></colgroup>' +
      '<tr><td class="sec" rowspan="2">① 기부자</td><td class="lbl">성명(법인명)</td><td>' + esc(rec.name) + '</td><td class="lbl">주민등록번호<br>(사업자등록번호)</td><td>' + rrn + '</td></tr>' +
      '<tr><td class="lbl">주소(소재지)</td><td colspan="3">' + esc(rec.addr || '') + '</td></tr>' +
      '</table>' +
      '<table class="org"><colgroup><col style="width:13%"><col style="width:15%"><col><col style="width:16%"><col style="width:27%"></colgroup>' +
      '<tr><td class="sec" rowspan="2">② 기부금<br>단체</td><td class="lbl">단체명</td><td>' + esc(org.name) + '</td><td class="lbl">사업자등록번호<br>(고유번호)</td><td>' + esc(org.bizno || '') + '</td></tr>' +
      '<tr><td class="lbl">소재지</td><td>' + esc(org.addr) + '</td><td class="lbl">기부금공제대상<br>근거법령</td><td>' + esc(org.law) + '</td></tr>' +
      '</table>' +
      '<div class="subt">③ 기부내용</div>' +
      '<table><thead><tr><th>유형</th><th>코드</th><th>구분</th><th>연월일</th><th>내용</th><th>금액</th></tr></thead>' +
      '<tbody>' + bodyRows + '</tbody>' +
      '<tfoot><tr><td class="c" colspan="5">합 계</td><td class="r">' + won(rec.amount) + '</td></tr></tfoot></table>' +
      '<div class="cert"><p class="stmt">「소득세법」 제34조, 「조세특례제한법」 제76조ㆍ제88조의4 및 「법인세법」 제24조에 따른 기부금을 위와 같이 기부하였음을 확인하여 주시기 바랍니다.</p>' +
      '<p class="dt">' + dateK + '</p>' +
      '<p class="sign">신청인(기부자) &nbsp; <span class="ul">' + esc(rec.name) + '</span> &nbsp;(서명 또는 인)</p></div>' +
      '<div class="cert"><p class="stmt">위와 같이 기부금을 기부받았음을 증명합니다.</p>' +
      '<p class="dt">' + dateK + '</p>' +
      '<p class="sign">기부금 수령인 &nbsp; <span class="ul big">' + esc(org.name) + '</span>' + (org.imgSeal ? '<img class="seal" src="' + esc(org.imgSeal) + '" alt="직인">' : ' &nbsp;(직인)') + '</p></div>' +
      (org.imgLogo ? '<div class="lh"><img src="' + esc(org.imgLogo) + '" alt="로고"><span class="lh-kr">' + esc(org.name) + '</span></div>' : '') +
      '<div class="foot">발급방식: ' + (rec.method === 'pdf' ? 'PDF 저장' : rec.method === 'mail' ? '메일 발송' : '인쇄 출력') + ' · 귀속연도: ' + esc(rec.period || (M.ry + '년')) + ' · 발급일 ' + dt + ' · 운평장로교회 회계시스템</div></div>' +
      attachHTML(org) +
      (forMail ? '' : '<div class="noprint" style="text-align:center;margin-top:20px"><button onclick="window.print()" style="padding:9px 24px;font-size:14px;cursor:pointer;border:0;background:#272623;color:#fff;border-radius:2px">🖨 인쇄 / PDF 저장</button>' + ((org.imgCorp || []).length > 1 ? '<p style="font-size:12px;color:#565552;margin:10px 0 0">인쇄 창에서 「양면 인쇄 · 긴 쪽으로 넘김」을 골라 주세요. 법인설립허가서 뒤의 빈 장은 양면을 맞추려고 넣은 것입니다.</p>' : '') + '</div>' +
      '<scr' + 'ipt>window.addEventListener("load",function(){setTimeout(function(){try{window.print()}catch(e){}},500)});</scr' + 'ipt>') +
      '</div></body></html>';
    return html;
  }

  /* ── 영수증 메일(2026-12-24 담임목사): PDF 로 만들어 붙여 보낸다. 보내는 일은 재정 Apps Script(sendReceipt) ── */
  function loadLib(src, ready) {
    return ready() ? Promise.resolve() : new Promise(function (ok, no) {
      var t = document.createElement('script'); t.src = src; t.onload = ok; t.onerror = function () { no(new Error('PDF 만들기 도구를 불러오지 못했습니다.')); }; document.head.appendChild(t);
    });
  }
  // 파일 하나 → 그림 파일들(PDF 는 쪽마다 한 장)
  function pageImages(f) {
    if (/^image\//.test(f.type)) return Promise.resolve([f]);
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) return Promise.reject(new Error('그림이나 PDF 만 올릴 수 있습니다.'));
    var cdn = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
    return loadLib(cdn + 'pdf.min.js', function () { return !!window.pdfjsLib; }).then(function () { pdfjsLib.GlobalWorkerOptions.workerSrc = cdn + 'pdf.worker.min.js'; return f.arrayBuffer(); })
      .then(function (b) { return pdfjsLib.getDocument({ data: b, cMapUrl: cdn + 'cmaps/', cMapPacked: true }).promise; }).then(function (doc) {
        if (doc.numPages > 10) throw new Error('10쪽이 넘는 PDF 입니다.');
        var out = [], chain = Promise.resolve();
        for (var i = 1; i <= doc.numPages; i++) (function (n) {
          chain = chain.then(function () { return doc.getPage(n); }).then(function (pg) {
            var v = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 1600 / Math.max(v.width, v.height) }), c = document.createElement('canvas');
            c.width = Math.round(vp.width); c.height = Math.round(vp.height); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
            return pg.render({ canvasContext: x, viewport: vp }).promise.then(function () { return new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', .9); }); });
          }).then(function (b) { out.push(new File([b], f.name.replace(/\.pdf$/i, '') + '_' + n + '.jpg', { type: 'image/jpeg' })); });
        })(i);
        return chain.then(function () { return out; });
      });
  }
  function isEmail(s) { return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s); }
  // 메일에는 주민번호 뒷자리를 첫 숫자만 남긴다(메일은 남의 손에 들어갈 수 있다)
  function maskRrn(v) { var n = String(v || '').replace(/[^\d*]/g, ''); return n.length > 7 ? n.slice(0, 6) + '-' + n.slice(6, 7) + '******' : String(v || ''); }
  function receiptPdf(rec, rows) {   // → base64
    var html = receiptHTML(Object.assign({}, rec, { rrn: maskRrn(rec.rrn) }), orgInfo(), rows, true), fr;
    return Promise.all([loadLib('html2canvas.min.js', function () { return !!window.html2canvas; }), loadLib('pdf-lib.min.js', function () { return !!window.PDFLib; }),
      window.ChurchUpload && ChurchUpload.signHtml ? ChurchUpload.signHtml(html).catch(function () { return html; }) : html]).then(function (a) {
      fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;left:-3000px;top:0;width:794px;height:1123px;border:0';
      // 그림은 글자로 바꿔 넣은 뒤 그린다 — 직인이 빠진 영수증이 나가지 않게, 하나라도 못 읽으면 멈춘다
      var doc = new DOMParser().parseFromString(a[2], 'text/html');
      return Promise.all(Array.prototype.map.call(doc.querySelectorAll('img'), function (im) {
        var src = im.getAttribute('src') || ''; if (/^data:/.test(src)) return null;
        return fetch(new URL(src, location.href).href).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) {
          return new Promise(function (ok, no) { var f = new FileReader(); f.onload = function () { im.setAttribute('src', f.result); ok(); }; f.onerror = no; f.readAsDataURL(b); });
        }).catch(function () { throw new Error((im.alt || '그림') + ' 그림을 읽지 못했습니다.'); });
      })).then(function () {
        document.body.appendChild(fr);
        return new Promise(function (ok) { fr.onload = ok; fr.srcdoc = '<!DOCTYPE html>' + doc.documentElement.outerHTML; });
      });
    }).then(function () { return Promise.race([fr.contentDocument.fonts.ready, new Promise(function (r) { setTimeout(r, 8000); })]); }).then(function () {
      var box = fr.contentDocument.querySelector('.doc'), att = Array.prototype.slice.call(box.querySelectorAll('.attach'));
      att.forEach(function (x) { x.remove(); });
      return window.PDFLib.PDFDocument.create().then(function (pdf) {
        pdf.setTitle('기부금영수증 ' + rec.no);
        return [null].concat(att).reduce(function (p, x) {
          return p.then(function () {
            if (x) { box.innerHTML = ''; box.appendChild(x); }
            return window.html2canvas(box, { scale: 2, backgroundColor: '#ffffff', logging: false, windowWidth: 794 });
          }).then(function (c) { return pdf.embedJpg(c.toDataURL('image/jpeg', .92)); }).then(function (im) {
            var W = 595.28, H = 841.89, m = 40, k = Math.min((W - m * 2) / im.width, (H - m * 2) / im.height);
            pdf.addPage([W, H]).drawImage(im, { x: (W - im.width * k) / 2, y: H - m - im.height * k, width: im.width * k, height: im.height * k });
          });
        }, Promise.resolve()).then(function () { return pdf.saveAsBase64(); });
      });
    }).then(function (b) { fr.remove(); return b; }, function (e) { if (fr) fr.remove(); throw e; });
  }
  function mailReceipt(rec, rows, to) {
    return receiptPdf(rec, rows).then(function (pdf) { return WPF.call('sendReceipt', { to: to, no: rec.no, fy: rec.fy, name: rec.name, pdf: pdf }); })
      .then(function () { return WPF.call('receiptMailed', { id: rec.id, to: to }).catch(function () { }); });   // 보낸 뒤 표시만 못 남긴 것은 실패로 보지 않는다
  }
  // 이미 발급한 영수증을 메일로(다시) 보내기 — 새로 발급하지 않는다. 발급 뒤 헌금이 바뀌었으면 보내지 않는다
  function mailIssued(rc, email, btn, after) {
    var to = prompt(rc.name + ' 님의 ' + rc.fy + '년 기부금영수증(' + won(rc.amount) + '원)을 보낼 메일 주소입니다.\n확인을 누르면 바로 보냅니다.', rc.mailedTo || email || '');
    if (to === null) return;
    to = to.trim(); if (!isEmail(to)) { alert('메일 주소를 다시 확인해 주세요.'); return; }
    M.ry = rc.fy;
    var vs = receiptVouchers(rc.includedKeys.length ? rc.includedKeys : [rc.key]), rows = detailRowsFor(vs, rc.detail), t = btn.textContent;
    if (rows.reduce(function (s, r) { return s + r.amount; }, 0) !== Number(rc.amount)) { alert('발급한 뒤에 헌금 내역이 바뀌어 금액이 다릅니다. 발급을 취소하고 다시 발급해 주세요.'); return; }
    btn.disabled = true; btn.textContent = '보내는 중…';
    WPF.call('mailReady').then(function () { return mailReceipt(rc, rows, to); }).then(function () {
      M._rc = false; return ensureReceipts().then(function () { alert(to + ' 로 보냈습니다.'); after(); });
    }).catch(function (e) { alert('보내지 못했습니다: ' + e.message); btn.disabled = false; btn.textContent = t; });
  }

  /* ── 기부금영수증 발급대장 ── */
  function renderReceiptLog(panel) {
    loading(panel);
    Promise.all([ensureReceipts(), ensureSettings(), ensureVouchers()]).then(function () {
      var list = (M.receipts || []).slice().sort(function (a, b) { return String(b.no).localeCompare(String(a.no)); });
      var issued = list.filter(function (r) { return r.status === 'issued'; });
      var totAmt = issued.reduce(function (s, r) { return s + (Number(r.amount) || 0); }, 0);
      var detailK = { sum: '합계', month: '월별', account: '항목별' };
      panel.innerHTML = '<div class="fin-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px"><b>기부금영수증 발급대장 (전체 ' + list.length + '건 · 유효 ' + issued.length + '건)</b>' +
        '<span><b style="color:#111111;margin-right:12px">' + won(totAmt) + '원</b><button class="btn btn-line" id="rcl_xls">⬇ 엑셀(세무서 보고용)</button></span></div>' +
        '<div style="overflow:auto;max-height:640px"><table class="fin-table"><thead><tr><th>일련번호</th><th>발급일</th><th>기부자</th><th>생년월일</th><th>귀속연도</th><th>명세</th><th>합산</th><th class="num">금액</th><th>방식</th><th>상태</th><th>관리</th></tr></thead><tbody>' +
        (list.length ? list.map(function (r) {
          var cancelled = r.status === 'cancelled';
          return '<tr' + (cancelled ? ' style="color:#B4B3B0;text-decoration:line-through"' : '') + '><td>' + esc(r.no) + '</td><td>' + esc(fmtD(r.issuedAt)) + '</td><td><b>' + esc(r.name) + '</b></td><td>' + esc(r.birth ? (r.birth.slice(0, 4) + '-' + r.birth.slice(4, 6) + '-' + r.birth.slice(6, 8)) : '') + '</td><td>' + esc(String(r.fy)) + '년</td><td>' + esc(detailK[r.detail] || r.detail) + '</td><td>' + (r.spouse ? '가족' : '-') + '</td><td class="num"><b>' + won(r.amount) + '</b></td><td>' + methodK(r) + '</td><td>' + (cancelled ? '취소됨' : '<span style="color:#111111">유효</span>') + '</td><td>' + (cancelled ? '' : '<button class="btn btn-line" data-cancel="' + r.id + '" style="padding:3px 9px;font-size:.76rem">발급취소</button>' + mailBtn(r)) + '</td></tr>';
        }).join('') : '<tr><td colspan="11" style="text-align:center;color:#A7A6A3;padding:24px">발급된 영수증이 없습니다.</td></tr>') +
        '</tbody></table></div></div>';
      Array.prototype.forEach.call(panel.querySelectorAll('[data-cancel]'), function (b) {
        b.onclick = function () {
          if (!confirm('이 영수증 발급을 취소할까요?')) return;
          b.disabled = true; b.textContent = '취소 중…';
          WPF.call('cancelReceipt', { id: Number(b.dataset.cancel) }).then(function () { M._rc = false; ensureReceipts().then(function () { renderReceiptLog(panel); }); })
            .catch(function (e) { alert('취소 실패: ' + e.message); b.disabled = false; b.textContent = '발급취소'; });
        };
      });
      bindMail(panel, function () { renderReceiptLog(panel); });
      panel.querySelector('#rcl_xls').onclick = function () { exportReceiptCSV(list, detailK); };
    }).catch(function (e) { panel.innerHTML = msgCard('조회 실패', e.message); });
  }

  function exportReceiptCSV(list, detailK) {
    var head = ['일련번호', '발급일', '기부자성명', '생년월일', '주민등록번호', '주소', '귀속연도', '명세방식', '가족합산', '헌금건수', '금액', '발급방식', '상태'];
    function q(v) { v = String(v == null ? '' : v); return '"' + v.replace(/"/g, '""') + '"'; }
    var lines = [head.map(q).join(',')];
    list.forEach(function (r) {
      lines.push([r.no, fmtD(r.issuedAt), r.name, r.birth || '', r.rrn || '', r.addr || '', r.fy + '년', (detailK[r.detail] || r.detail), (r.spouse ? '가족합산' : ''), r.cnt, r.amount, methodK(r), (r.status === 'cancelled' ? '취소' : '유효')].map(q).join(','));
    });
    var csv = '﻿' + lines.join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '기부금영수증_발급대장_' + M.fy + '_' + today() + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ── 예산(앱 내 직접 편집 → 구글시트 저장) ── */
  function renderBudget(panel) {
    var editing = false;
    function pad2(n) { return ('0' + n).slice(-2); }
    function isGroup(c) { return String(c || '').slice(-4) === '0000'; }      // 항(상위)
    function parentOf(c) { return String(c || '').slice(0, 3) + '0000'; }
    function reload() { M._b = false; ensureBudget().then(draw); }
    function nextGroup(prefix, g) {
      var codes = M.budget.filter(function (b) { return String(b['구분']) === g && isGroup(b['계정코드']) && String(b['계정코드']).charAt(0) === prefix; }).map(function (b) { return parseInt(String(b['계정코드']).slice(1, 3), 10) || 0; });
      return prefix + pad2((codes.length ? Math.max.apply(null, codes) : 0) + 1) + '0000';
    }
    function nextDetail(groupCode, g) {
      var base3 = String(groupCode).slice(0, 3);
      var codes = M.budget.filter(function (b) { return String(b['구분']) === g && !isGroup(b['계정코드']) && String(b['계정코드']).slice(0, 3) === base3; }).map(function (b) { return parseInt(String(b['계정코드']).slice(3, 5), 10) || 0; });
      return base3 + pad2((codes.length ? Math.max.apply(null, codes) : 0) + 1) + '00';
    }
    function draw() {
      if (M.budgetSnap) editing = false;   // 지난 회기 예산(보관본)은 고치지 않는다
      panel.innerHTML = '';
      var bar = document.createElement('div'); bar.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:10px';
      bar.innerHTML = '<span id="bud_msg" style="font-size:.85rem;color:var(--ink-soft)"></span><span style="display:flex;gap:8px"><button class="btn btn-line" id="bud_xls">⬇ 엑셀</button><button class="btn ' + (editing ? 'btn-solid' : 'btn-line') + '" id="bud_edit">' + (editing ? '✓ 편집 완료' : '✏️ 계정·예산 수정') + '</button></span>';
      panel.appendChild(bar);
      var msg = bar.querySelector('#bud_msg');
      function flash(t, ok) { msg.textContent = t; msg.style.color = ok === false ? '#A33A2A' : (ok ? 'green' : 'var(--ink-soft)'); }
      bar.querySelector('#bud_edit').onclick = function () { editing = !editing; draw(); };
      if (M.budgetSnap) { bar.querySelector('#bud_edit').style.display = 'none'; flash(M.fy + '년도 예산은 보관본이라 고칠 수 없습니다. 지금 예산은 회계 기수를 새 회기로 바꾸어 고치세요.'); }
      bar.querySelector('#bud_xls').onclick = function () {
        var rows = M.budget.slice().sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); }).map(function (b) {
          return [b['구분'], b['계정코드'], b['계정이름'], (isGroup(b['계정코드']) ? '항' : '목'), Number(b['예산']) || 0, Number(b['전년예산']) || 0, Number(b['전년결산']) || 0];
        });
        downloadCSV('예산_' + M.fy + '_' + today() + '.csv', [['예산서 · ' + M.fy + '년도'], [], ['구분', '계정코드', '계정이름', '항/목', '금년예산', '전년예산', '전년결산']].concat(rows));
      };
      if (editing) { var hint = document.createElement('p'); hint.className = 'help'; hint.style.marginBottom = '12px'; hint.textContent = '편집 모드: 항(분류)·목(계정)을 추가·이름수정·삭제할 수 있습니다. 금년예산 칸은 언제든 클릭해 바로 저장됩니다.'; panel.appendChild(hint); }

      ['수입', '지출'].forEach(function (g) {
        var prefix = g === '수입' ? '1' : '2';
        var all = M.budget.filter(function (b) { return String(b['구분']) === g; });
        var groups = all.filter(function (b) { return isGroup(b['계정코드']); }).sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); });
        var byParent = {}; all.filter(function (b) { return !isGroup(b['계정코드']); }).forEach(function (b) { var p = parentOf(b['계정코드']); (byParent[p] = byParent[p] || []).push(b); });
        function total() { return all.filter(function (b) { return !isGroup(b['계정코드']); }).reduce(function (s, b) { return s + (Number(b['예산']) || 0); }, 0); }
        var card = document.createElement('div'); card.className = 'fin-card'; card.style.marginBottom = '16px';
        var head = document.createElement('div'); head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px';
        head.innerHTML = '<b>' + g + ' 예산</b><b class="g-total">' + won(total()) + '원</b>';
        card.appendChild(head);
        var wrap = document.createElement('div'); wrap.style.overflow = 'auto';
        var tbl = document.createElement('table'); tbl.className = 'fin-table';
        tbl.innerHTML = '<thead><tr><th>코드</th><th>계정(항/목)</th><th class="num">전년예산</th><th class="num">전년결산</th><th class="num">금년예산</th>' + (editing ? '<th>관리</th>' : '') + '</tr></thead><tbody></tbody>';
        var tb = tbl.querySelector('tbody');
        function budgetInput(b) {
          var inp = document.createElement('input'); inp.type = 'text'; inp.inputMode = 'numeric'; inp.value = won(b['예산']);
          inp.style.cssText = 'width:120px;text-align:right;border:1px solid #F4F3F0;border-radius:2px;padding:4px 7px;font:inherit';
          inp.addEventListener('input', function () { var n = parseNum(inp.value); inp.value = n ? won(n) : ''; });
          inp.addEventListener('change', function () {
            var n = parseNum(inp.value), prev = Number(b['예산']) || 0; if (n === prev) return;
            WPF.call('updateBudget', { code: b['계정코드'], amount: n }).then(function () { b['예산'] = n; M._b = false; inp.style.borderColor = '#111111'; head.querySelector('.g-total').textContent = won(total()) + '원'; flash('✓ 저장됨', true); setTimeout(function () { inp.style.borderColor = '#F4F3F0'; }, 1000); })
              .catch(function (e) { inp.style.borderColor = '#A33A2A'; inp.value = won(prev); flash('저장 실패: ' + e.message, false); });
          });
          return inp;
        }
        function mng(actions) { var td = document.createElement('td'); td.style.whiteSpace = 'nowrap'; actions.forEach(function (a) { var x = document.createElement('button'); x.className = 'btn btn-line'; x.style.cssText = 'padding:2px 8px;font-size:.75rem;margin-right:4px'; x.textContent = a.label; x.onclick = a.fn; td.appendChild(x); }); return td; }
        function detailRows(parentCode) {
          (byParent[parentCode] || []).sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); }).forEach(function (b) {
            var tr = document.createElement('tr');
            tr.innerHTML = '<td style="color:#A7A6A3">' + esc(b['계정코드']) + '</td><td>' + esc(b['계정이름']) + '</td><td class="num">' + won(b['전년예산']) + '</td><td class="num">' + won(b['전년결산']) + '</td>';
            var td = document.createElement('td'); td.className = 'num'; td.appendChild(budgetInput(b)); tr.appendChild(td);
            if (editing) tr.appendChild(mng([
              { label: '✏ 수정', fn: function () { var nm = prompt('목(계정) 이름 수정', b['계정이름']); if (nm && nm.trim()) WPF.call('updateAccount', { code: b['계정코드'], fields: { name: nm.trim() } }).then(reload).catch(function (e) { flash(e.message, false); }); } },
              { label: '🗑 삭제', fn: function () { if (confirm('「' + b['계정이름'] + '」 목(계정)을 삭제할까요?')) WPF.call('deleteAccount', { code: b['계정코드'] }).then(reload).catch(function (e) { flash(e.message, false); }); } }
            ]));
            tb.appendChild(tr);
          });
        }
        groups.forEach(function (gr) {
          var sub = (byParent[gr['계정코드']] || []).reduce(function (s, b) { return s + (Number(b['예산']) || 0); }, 0);
          var tr = document.createElement('tr'); tr.style.cssText = 'font-weight:700;background:#FDFCF9';
          tr.innerHTML = '<td>' + esc(gr['계정코드']) + '</td><td>' + esc(gr['계정이름']) + ' <span style="color:#A7A6A3;font-weight:400">(항)</span></td><td class="num"></td><td class="num"></td><td class="num">' + won(sub) + '</td>';
          if (editing) tr.appendChild(mng([
            { label: '＋ 목 추가', fn: function () { var nm = prompt('「' + gr['계정이름'] + '」에 추가할 목(계정) 이름'); if (nm && nm.trim()) WPF.call('addAccount', { code: nextDetail(gr['계정코드'], g), atype: g, name: nm.trim(), budget: 0 }).then(reload).catch(function (e) { flash(e.message, false); }); } },
            { label: '✏ 수정', fn: function () { var nm = prompt('항(분류) 이름 수정', gr['계정이름']); if (nm && nm.trim()) WPF.call('updateAccount', { code: gr['계정코드'], fields: { name: nm.trim() } }).then(reload).catch(function (e) { flash(e.message, false); }); } },
            { label: '🗑 삭제', fn: function () { var kids = byParent[gr['계정코드']] || []; if (!confirm('「' + gr['계정이름'] + '」 항' + (kids.length ? '과 하위 목 ' + kids.length + '개를 모두' : '을') + ' 삭제할까요?')) return; flash('삭제 중…'); WPF.call('deleteAccountTree', { code: gr['계정코드'] }).then(function (r) { flash('✓ ' + (r.deleted || 0) + '개 삭제됨', true); reload(); }).catch(function (e) { flash('삭제 실패: ' + e.message, false); }); } }
          ]));
          tb.appendChild(tr);
          detailRows(gr['계정코드']);
        });
        Object.keys(byParent).filter(function (p) { return !groups.some(function (gr) { return gr['계정코드'] === p; }); }).forEach(detailRows);
        wrap.appendChild(tbl);
        if (editing) {
          var addG = document.createElement('button'); addG.className = 'btn btn-solid'; addG.style.cssText = 'margin-bottom:12px;padding:6px 14px;font-size:.85rem'; addG.textContent = '＋ 새 ' + g + ' 항(분류) 추가';
          addG.onclick = function () { var nm = prompt('새 ' + g + ' 항(분류) 이름'); if (nm && nm.trim()) WPF.call('addAccount', { code: nextGroup(prefix, g), atype: g, name: nm.trim(), budget: 0 }).then(reload).catch(function (e) { flash(e.message, false); }); };
          card.appendChild(addG);
        }
        card.appendChild(wrap);
        panel.appendChild(card);
      });
    }
    loading(panel);
    ensureBudget().then(draw).catch(function (e) { panel.innerHTML = msgCard('조회 실패', e.message); });
  }

  /* ── 설정(회계연도 시작 월) ── */
  function renderSettings(panel) {
    loading(panel);
    Promise.all([ensureSettings(), ensureVouchers()]).then(function () {
      var sm = fyStartMonth();
      var mopts = '';
      for (var i = 1; i <= 12; i++) mopts += '<option value="' + i + '"' + (i === sm ? ' selected' : '') + '>' + i + '월</option>';
      var r = fyRange(M.fy);
      var carry = carryover(), ci = carryInfo(M.fy), lk = lockDate(), S0 = M.settings || {};
      var nextClosed = !!S0['fy_closed_' + (M.fy + 1)];
      // 회계연도 마감용 집계
      var incFY = 0, expFY = 0;
      vouchersFY().forEach(function (x) { if (String(x['구분']) === '수입') incFY += Number(x['금액']) || 0; else expFY += Number(x['금액']) || 0; });
      var ending = carry + incFY - expFY;           // 기말 잔액 = 이월금 + 수입 - 지출
      var nextFY = M.fy + 1;
      var closedAt = (M.settings || {})['fy_closed_' + M.fy] || '';
      panel.innerHTML = '<div class="fin-card" style="max-width:560px">' +
        '<h3 style="margin:0 0 6px;color:var(--accent,#111111)">회계연도 설정</h3>' +
        '<p style="color:var(--ink-soft);font-size:.88rem;margin-bottom:16px">회계연도가 시작하는 월을 정합니다. 거래장부·통계·결산보고서·기부금영수증이 선택한 회계연도 범위로 집계됩니다.</p>' +
        '<div class="form-field" style="max-width:220px"><label>회계연도 시작 월</label><select id="set_sm">' + mopts + '</select></div>' +
        '<p class="help" style="margin-top:10px">예) <b>12월</b> → 12/1 ~ 익년 11/30(오직 재정과 같음) · <b>1월</b> → 1/1 ~ 12/31 · <b>3월</b> → 3/1 ~ 익년 2/말</p>' +
        '<p style="margin-top:6px;font-size:.86rem">현재 <b>' + M.fy + '년도</b> 범위: <b>' + r.from + ' ~ ' + r.to + '</b></p>' +
        '<div style="margin-top:14px;display:flex;gap:10px;align-items:center"><button class="btn btn-solid" id="set_save">저장</button><span class="fin-msg" id="set_msg"></span></div>' +
        '<p style="color:#A7A6A3;font-size:.78rem;margin-top:12px">※ 시작 월은 서버에 저장되어 모든 기기에 똑같이 적용됩니다. 시작 월을 바꾸면 회계연도 범위와 이월금 기준일이 함께 바뀝니다.</p></div>' +
        '<div class="fin-card" style="max-width:560px">' +
        '<h3 style="margin:0 0 6px;color:var(--accent,#111111)">전기 이월금 — ' + M.fy + '년도</h3>' +
        '<p style="color:var(--ink-soft);font-size:.88rem;margin-bottom:14px"><b>' + r.from + '</b> 시작 시점의 <b>이월 잔액</b>입니다. 앞 회계연도를 결산하면 그 기말 잔액이 여기로 넘어옵니다. 저장된 값이 없으면 앞 회계연도 장부로 자동 계산합니다.</p>' +
        '<table class="fin-table" style="margin-bottom:12px"><tbody>' +
        '<tr><td>저장된 이월금</td><td class="num">' + (ci.stored != null ? won(ci.stored) : '없음') + '</td></tr>' +
        ((ci.stored == null || ci.mismatch) ? '<tr><td>' + (M.fy - 1) + '년도 장부로 계산한 이월금</td><td class="num">' + (ci.calc != null ? won(ci.calc) : '앞 연도 자료 없음') + '</td></tr>' : '') +
        '<tr style="font-weight:700;background:#FDFCF9"><td>지금 쓰는 값' + (ci.auto ? ' (자동 계산)' : '') + '</td><td class="num">' + won(carry) + '</td></tr>' +
        '</tbody></table>' +
        (ci.mismatch ? '<p style="font-size:.86rem;color:#A33A2A;margin-bottom:10px">저장된 값과 장부로 계산한 값이 ' + won(ci.stored - ci.calc) + '원 다릅니다. ' + (M.fy - 1) + '년도 전표가 이월 뒤에 바뀌었을 수 있습니다.</p>' : '') +
        '<div class="form-field" style="max-width:260px"><label>이월금 직접 넣기 (원)</label><input type="text" id="set_carry" inputmode="numeric" value="' + (ci.stored != null ? won(ci.stored) : '') + '" placeholder="비우면 자동 계산" style="text-align:right;font-weight:700"></div>' +
        '<div style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn btn-solid" id="set_carry_save">이월금 저장</button>' +
        (ci.mismatch ? '<button class="btn btn-line" id="set_carry_sync">장부로 계산한 값으로 맞추기</button>' : '') +
        '<span class="fin-msg" id="set_carry_msg"></span></div></div>' +
        '<div class="fin-card" style="max-width:560px">' +
        '<h3 style="margin:0 0 6px;color:var(--accent,#111111)">결산 후 이월 — ' + M.fy + '년도</h3>' +
        '<p style="color:var(--ink-soft);font-size:.88rem;margin-bottom:12px">결산하면 <b>기말 잔액이 ' + nextFY + '년도 전기 이월금으로 고정</b>되고, ' + M.fy + '년도 전표(' + r.to + ' 이전)는 <b>추가·수정·삭제할 수 없게 잠깁니다</b>. 고칠 일이 생기면 결산을 취소한 뒤 고치고 다시 결산하십시오.</p>' +
        '<table class="fin-table" style="margin-bottom:12px"><tbody>' +
        '<tr><td>전기 이월금</td><td class="num">' + won(carry) + '</td></tr>' +
        '<tr><td>당기 수입</td><td class="num" style="color:#111111">＋ ' + won(incFY) + '</td></tr>' +
        '<tr><td>당기 지출</td><td class="num" style="color:#A33A2A">－ ' + won(expFY) + '</td></tr>' +
        '<tr style="font-weight:700;background:#FDFCF9"><td>기말 잔액 (다음 연도 이월액)</td><td class="num">' + won(ending) + '</td></tr>' +
        '</tbody></table>' +
        (closedAt ? '<p style="font-size:.82rem;color:#111111;margin-bottom:8px">결산 후 이월 완료 (' + esc(fmtD(closedAt)) + ')' + (nextClosed ? ' — ' + nextFY + '년도 결산을 먼저 취소해야 이 결산을 취소할 수 있습니다.' : '') + '</p>' : '<p style="font-size:.82rem;color:#A33A2A;margin-bottom:8px">미결산</p>') +
        '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
        (closedAt ? (nextClosed ? '' : '<button class="btn btn-line" id="set_unclose">결산 취소</button>') : '<button class="btn btn-solid" id="set_close" style="background:#272623">' + M.fy + '년도 결산 후 ' + nextFY + '년도로 이월</button>') +
        '<span class="fin-msg" id="set_close_msg"></span></div></div>' +
        '<div class="fin-card" style="max-width:560px">' +
        '<h3 style="margin:0 0 6px;color:var(--accent,#111111)">마감 관리</h3>' +
        '<p style="color:var(--ink-soft);font-size:.88rem;margin-bottom:12px">마감 기능을 쓰면 정한 날짜 이전의 전표는 추가·수정·삭제할 수 없습니다. 주간·월간 보고를 마친 뒤 숫자가 바뀌지 않게 할 때 씁니다.</p>' +
        '<label style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><input type="checkbox" id="lock_on"' + (S0.fin_lock_on === '1' ? ' checked' : '') + '> 마감 기능 사용</label>' +
        '<div class="form-field" style="max-width:220px"><label>마감일</label><input type="date" id="lock_date" value="' + esc(S0.fin_lock_date || '') + '"></div>' +
        '<p style="font-size:.86rem;margin-top:6px">지금 잠긴 기간: <b>' + (lk ? lk + ' 이전' : '없음') + '</b>' + (lk && lk !== S0.fin_lock_date ? ' (결산한 회계연도 포함)' : '') + '</p>' +
        '<div style="margin-top:10px;display:flex;gap:10px;align-items:center"><button class="btn btn-solid" id="lock_save">마감 저장</button><span class="fin-msg" id="lock_msg"></span></div></div>' +
        (function () {
          var o = orgInfo();
          return '<div class="fin-card" style="max-width:560px">' +
            '<h3 style="margin:0 0 6px;color:var(--accent,#111111)">기부금영수증 발급기관</h3>' +
            '<p style="color:var(--ink-soft);font-size:.88rem;margin-bottom:14px">공식 기부금영수증(별지 제45호의2서식)에 인쇄되는 <b>기부금 수령인(교회)</b> 정보입니다. 특히 <b>고유번호(사업자등록번호)</b>는 영수증 효력에 필요합니다.</p>' +
            '<div class="form-field"><label>단체명</label><input type="text" id="org_name" value="' + esc(o.name) + '"></div>' +
            '<div class="form-field"><label>고유번호(사업자등록번호)</label><input type="text" id="org_bizno" value="' + esc(o.bizno) + '" placeholder="000-00-00000"></div>' +
            '<div class="form-field"><label>소재지</label><input type="text" id="org_addr" value="' + esc(o.addr) + '"></div>' +
            '<div class="form-field"><label>대표자(담임목사)</label><input type="text" id="org_rep" value="' + esc(o.rep) + '"></div>' +
            '<div class="form-field"><label>기부금공제대상 근거법령</label><input type="text" id="org_law" value="' + esc(o.law) + '"></div>' +
            '<div style="margin-top:6px;display:flex;gap:10px;align-items:center"><button class="btn btn-solid" id="org_save">발급기관 저장</button><span class="fin-msg" id="org_msg"></span></div></div>';
        })() +
        (function () {
          var o = orgInfo();
          var slots = [
            { key: 'rcp_img_logo', label: '교회 로고', url: o.imgLogo, hint: '영수증 맨 아래 가운데에 교회명과 함께 출력 (투명 PNG 권장)' },
            { key: 'rcp_img_uid', label: '고유번호증', url: o.imgUid, hint: '영수증 뒷장에 붙임으로 첨부' },
            { key: 'rcp_img_assoc', label: '총회(교단) 소속증명서', urls: o.imgAssoc, hint: 'PDF 나 그림. 올려 두면 영수증 뒤에 붙고, 없으면 나머지만 나옵니다. 해마다 새로 받으면 「새것으로 바꾸기」' },
            { key: 'rcp_img_corp', label: '비영리법인 설립허가증', urls: o.imgCorp, hint: 'PDF 한 개나 그림 여러 장. 법인설립허가서(표지) · 허가증 앞면 · 뒷면 차례로 3장을 올리면 표지는 낱장, 허가증은 양면으로 찍히게 빈 장이 들어갑니다' },
            { key: 'rcp_img_seal', label: '직인', url: o.imgSeal, hint: '운평장로교회 옆에 날인 (투명 PNG 권장)' },
            { key: 'rcp_img_chair', label: '당회장 도장', url: o.imgChair, hint: '지출결의서 결재란 「당회장」 칸에 찍힘 (투명 PNG 권장)' }
          ];
          function slotHTML(s) {
            if (s.urls) return '<div class="rcp-pages" data-key="' + s.key + '" style="border:1px solid #F5F4F1;border-radius:2px;padding:12px;margin-bottom:10px">' +
              '<div style="font-weight:700">' + s.label + (s.urls.length ? ' <span style="font-weight:400;color:var(--ink-soft)">' + s.urls.length + '장</span>' : '') + '</div><div style="font-size:.78rem;color:var(--ink-soft)">' + s.hint + '</div>' +
              '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:9px">' + (s.urls.map(function (u, i) {
                return '<div style="text-align:center"><div style="width:96px;height:124px;border:1px dashed #D9D8D5;border-radius:2px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#FDFCF9"><img src="' + esc(u) + '" alt="' + (i + 1) + '장" style="max-width:100%;max-height:100%"></div>' +
                  '<button class="btn btn-line rcp-pg-del" data-i="' + i + '" style="padding:3px 10px;font-size:.76rem;margin-top:5px">' + (i + 1) + '장 삭제</button></div>';
              }).join('') || '<div style="width:96px;height:72px;border:1px dashed #D9D8D5;border-radius:2px;display:flex;align-items:center;justify-content:center;background:#FDFCF9;font-size:.72rem;color:#A7A6A3">미등록</div>') + '</div>' +
              '<div style="margin-top:9px;display:flex;gap:7px;align-items:center;flex-wrap:wrap"><label class="btn btn-line" style="padding:4px 12px;font-size:.8rem;cursor:pointer;margin:0">' + (s.urls.length ? '더 올리기' : '업로드') + '<input type="file" accept="image/*,application/pdf" multiple hidden></label>' +
              (s.urls.length ? '<label class="btn btn-line" style="padding:4px 12px;font-size:.8rem;cursor:pointer;margin:0">새것으로 바꾸기<input type="file" data-replace="1" accept="image/*,application/pdf" multiple hidden></label>' : '') + '<span class="rcp-up-msg" style="font-size:.78rem"></span></div></div>';
            return '<div class="rcp-up" data-key="' + s.key + '" style="border:1px solid #F5F4F1;border-radius:2px;padding:12px;margin-bottom:10px;display:flex;gap:12px;align-items:center">' +
              '<div class="rcp-up-prev" style="width:96px;height:72px;flex:0 0 auto;border:1px dashed #D9D8D5;border-radius:2px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#FDFCF9;font-size:.72rem;color:#A7A6A3">' +
              (s.url ? '<img src="' + esc(s.url) + '" style="max-width:100%;max-height:100%">' : '미등록') + '</div>' +
              '<div style="flex:1;min-width:0"><div style="font-weight:700">' + s.label + '</div><div style="font-size:.78rem;color:var(--ink-soft)">' + s.hint + '</div>' +
              '<div style="margin-top:7px;display:flex;gap:7px;align-items:center;flex-wrap:wrap">' +
              '<label class="btn btn-line" style="padding:4px 12px;font-size:.8rem;cursor:pointer;margin:0">' + (s.url ? '교체' : '업로드') + '<input type="file" accept="image/*" hidden></label>' +
              (s.url ? '<button class="btn btn-line rcp-up-del" style="padding:4px 12px;font-size:.8rem">삭제</button>' : '') +
              '<span class="rcp-up-msg" style="font-size:.78rem"></span></div></div></div>';
          }
          return '<div class="fin-card" style="max-width:560px">' +
            '<h3 style="margin:0 0 6px;color:var(--accent,#111111)">증빙 이미지 · 도장</h3>' +
            '<p style="color:var(--ink-soft);font-size:.88rem;margin-bottom:14px">고유번호증·총회소속증명서·비영리법인 설립허가증·직인을 업로드하면 기부금영수증을 출력하거나 메일로 보낼 때 자동으로 반영됩니다. (증명서는 뒷장에 첨부, 직인은 교회명 옆에 날인)</p>' +
            slots.map(slotHTML).join('') +
            (window.ChurchUpload && ChurchUpload.isReady() ? '' : '<p style="color:#A33A2A;font-size:.8rem">⚠ 업로드 서버가 설정되지 않아 업로드를 사용할 수 없습니다.</p>') +
            '</div>';
        })();
      panel.querySelector('#set_save').onclick = function () {
        var v = Number(panel.querySelector('#set_sm').value);
        var msg = panel.querySelector('#set_msg'); msg.style.color = '#898885'; msg.textContent = '저장 중…';
        WPF.call('setSetting', { key: 'fy_start_month', value: v }).then(function () {
          M.settings.fy_start_month = String(v);
          M.fy = curFY();
          msg.style.color = 'green'; msg.textContent = '저장됨';
          setTimeout(render, 700);
        }).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '저장 실패: ' + e.message; });
      };
      var carryEl = panel.querySelector('#set_carry');
      carryEl.addEventListener('input', function () { var n = parseNum(carryEl.value); carryEl.value = n ? won(n) : ''; });
      function saveCarry(val) { // val: 숫자 또는 ''(자동 계산으로 되돌림)
        var msg = panel.querySelector('#set_carry_msg'); msg.style.color = '#898885'; msg.textContent = '저장 중…';
        WPF.call('setSetting', { key: 'carryover_' + M.fy, value: val }).then(function () {
          M.settings['carryover_' + M.fy] = String(val);
          msg.style.color = 'green'; msg.textContent = '저장됨';
          setTimeout(render, 600);
        }).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '저장 실패: ' + e.message; });
      }
      panel.querySelector('#set_carry_save').onclick = function () { saveCarry(carryEl.value.trim() === '' ? '' : parseNum(carryEl.value)); };
      var syncBtn = panel.querySelector('#set_carry_sync');
      if (syncBtn) syncBtn.onclick = function () {
        if (!confirm(M.fy + '년도 전기 이월금을 ' + won(ci.stored) + '원에서 ' + won(ci.calc) + '원(' + (M.fy - 1) + '년도 장부의 기말 잔액)으로 바꿉니다. 진행할까요?')) return;
        saveCarry(ci.calc);
      };
      var uncloseBtn = panel.querySelector('#set_unclose');
      if (uncloseBtn) uncloseBtn.onclick = function () {
        if (!confirm(M.fy + '년도 결산을 취소합니다.\n\n' + M.fy + '년도 전표를 다시 고칠 수 있게 되고, ' + nextFY + '년도 전기 이월금은 ' + M.fy + '년도 장부에 따라 자동으로 계산됩니다.\n\n진행할까요?')) return;
        var um = panel.querySelector('#set_close_msg'); um.style.color = '#898885'; um.textContent = '취소 처리 중…';
        Promise.all([
          WPF.call('setSetting', { key: 'fy_closed_' + M.fy, value: '' }),
          WPF.call('setSetting', { key: 'carryover_' + nextFY, value: '' })
        ]).then(function () {
          M.settings['fy_closed_' + M.fy] = ''; M.settings['carryover_' + nextFY] = '';
          um.style.color = 'green'; um.textContent = '결산을 취소했습니다.';
          setTimeout(render, 700);
        }).catch(function (e) { um.style.color = '#A33A2A'; um.textContent = '취소 실패: ' + e.message; });
      };
      panel.querySelector('#lock_save').onclick = function () {
        var on = panel.querySelector('#lock_on').checked, dt = panel.querySelector('#lock_date').value;
        var lm = panel.querySelector('#lock_msg');
        if (on && !dt) { lm.style.color = '#A33A2A'; lm.textContent = '마감일을 고르십시오.'; return; }
        lm.style.color = '#898885'; lm.textContent = '저장 중…';
        Promise.all([
          WPF.call('setSetting', { key: 'fin_lock_on', value: on ? '1' : '0' }),
          WPF.call('setSetting', { key: 'fin_lock_date', value: dt })
        ]).then(function () {
          M.settings.fin_lock_on = on ? '1' : '0'; M.settings.fin_lock_date = dt;
          lm.style.color = 'green'; lm.textContent = '저장됨';
          setTimeout(render, 600);
        }).catch(function (e) { lm.style.color = '#A33A2A'; lm.textContent = '저장 실패: ' + e.message; });
      };
      var closeBtn = panel.querySelector('#set_close');
      if (closeBtn) closeBtn.onclick = function () {
        if (!confirm(M.fy + '년도를 결산합니다.\n\n기말 잔액 ' + won(ending) + '원이 ' + nextFY + '년도 전기 이월금으로 이월되고, ' + M.fy + '년도 전표(' + r.to + ' 이전)는 잠깁니다. 화면은 ' + nextFY + '년도로 바뀝니다.\n\n진행할까요?')) return;
        var cmsg = panel.querySelector('#set_close_msg'); cmsg.style.color = '#898885'; cmsg.textContent = '결산 처리 중…';
        Promise.all([
          WPF.call('setSetting', { key: 'carryover_' + nextFY, value: ending }),
          WPF.call('setSetting', { key: 'fy_closed_' + M.fy, value: today() })
        ]).then(function () {
          M.settings['carryover_' + nextFY] = String(ending);
          M.settings['fy_closed_' + M.fy] = today();
          cmsg.style.color = 'green'; cmsg.textContent = '결산 완료 — ' + nextFY + '년도로 이월했습니다.';
          M.fy = nextFY;
          setTimeout(render, 800);
        }).catch(function (e) { cmsg.style.color = '#A33A2A'; cmsg.textContent = '결산 실패: ' + e.message; });
      };
      var orgSave = panel.querySelector('#org_save');
      if (orgSave) orgSave.onclick = function () {
        var omsg = panel.querySelector('#org_msg'); omsg.style.color = '#898885'; omsg.textContent = '저장 중…';
        var fields = { rcp_org: '#org_name', rcp_bizno: '#org_bizno', rcp_addr: '#org_addr', rcp_rep: '#org_rep', rcp_law: '#org_law' };
        var jobs = Object.keys(fields).map(function (k) { var v = panel.querySelector(fields[k]).value.trim(); return WPF.call('setSetting', { key: k, value: v }).then(function () { M.settings[k] = v; }); });
        Promise.all(jobs).then(function () { omsg.style.color = 'green'; omsg.textContent = '✓ 저장됨'; })
          .catch(function (e) { omsg.style.color = '#A33A2A'; omsg.textContent = '저장 실패: ' + e.message; });
      };
      // 여러 장짜리 증빙(총회소속증명서 · 비영리법인 설립허가증): 그림 여러 장 또는 PDF → 한 장씩 그림으로 올려 줄로 이어 저장
      Array.prototype.forEach.call(panel.querySelectorAll('.rcp-pages'), function (slot) {
        var key = slot.dataset.key, msg = slot.querySelector('.rcp-up-msg');
        function say(t, bad) { msg.style.color = bad ? '#A33A2A' : '#898885'; msg.textContent = t; }
        function now() { return String(M.settings[key] || '').split('\n').filter(Boolean); }
        function save(list) { var v = list.join('\n'); return WPF.call('setSetting', { key: key, value: v }).then(function () { M.settings[key] = v; renderSettings(panel); }); }
        Array.prototype.forEach.call(slot.querySelectorAll('input[type="file"]'), function (file) { file.addEventListener('change', function () {
          var had = file.dataset.replace ? [] : now();   // 새것으로 바꾸기: 다 올라간 뒤에야 옛 장을 밀어낸다
          var fs = Array.prototype.slice.call(file.files || []); file.value = ''; if (!fs.length) return;
          if (!(window.ChurchUpload && ChurchUpload.isReady())) { say('업로드 서버 미설정', true); return; }
          fs.sort(function (a, b) { return a.name.localeCompare(b.name, 'ko', { numeric: true }); });
          say('읽는 중…');
          fs.reduce(function (p, f) { return p.then(function (all) { return pageImages(f).then(function (x) { return all.concat(x); }); }); }, Promise.resolve([])).then(function (pages) {
            if (had.length + pages.length > 10) throw new Error('모두 10장까지 올릴 수 있습니다.');
            return pages.reduce(function (p, f, i) {
              return p.then(function (urls) { say('업로드 중… ' + (i + 1) + '/' + pages.length); return ChurchUpload.upload(f, { folder: 'finance/receipt', compress: true }).then(function (r) { return urls.concat(r.url); }); });
            }, Promise.resolve([]));
          }).then(function (urls) { return save(had.concat(urls)); }).catch(function (e) { say('실패: ' + e.message, true); });
        }); });
        Array.prototype.forEach.call(slot.querySelectorAll('.rcp-pg-del'), function (b) {
          b.onclick = function () {
            if (!confirm((Number(b.dataset.i) + 1) + '장을 삭제할까요?')) return;
            save(now().filter(function (u, i) { return i !== Number(b.dataset.i); })).catch(function (e) { say('실패: ' + e.message, true); });
          };
        });
      });
      // 증빙 이미지 업로드/삭제
      Array.prototype.forEach.call(panel.querySelectorAll('.rcp-up'), function (slot) {
        var key = slot.dataset.key;
        var seal = (key === 'rcp_img_seal' || key === 'rcp_img_logo' || key === 'rcp_img_chair'); // 직인·로고·당회장 도장은 투명 PNG 보존(무압축)
        var prev = slot.querySelector('.rcp-up-prev');
        var msg = slot.querySelector('.rcp-up-msg');
        var file = slot.querySelector('input[type="file"]');
        function setPrev(url) {
          prev.innerHTML = url ? '<img src="' + esc(url) + '" style="max-width:100%;max-height:100%">' : '미등록';
        }
        file.addEventListener('change', function () {
          var f = file.files && file.files[0]; if (!f) return;
          if (!(window.ChurchUpload && ChurchUpload.isReady())) { msg.style.color = '#A33A2A'; msg.textContent = '업로드 서버 미설정'; return; }
          msg.style.color = '#898885'; msg.textContent = '업로드 중…';
          // 직인은 투명 PNG 보존 위해 압축하지 않음
          ChurchUpload.upload(f, { folder: 'finance/receipt', compress: !seal }).then(function (res) {
            var url = res.url;
            return WPF.call('setSetting', { key: key, value: url }).then(function () {
              M.settings[key] = url; setPrev(url);
              msg.style.color = 'green'; msg.textContent = '✓ 저장됨';
              setTimeout(function () { renderSettings(panel); }, 600);
            });
          }).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '실패: ' + e.message; });
          file.value = '';
        });
        var del = slot.querySelector('.rcp-up-del');
        if (del) del.onclick = function () {
          if (!confirm('이 이미지를 삭제할까요?')) return;
          msg.style.color = '#898885'; msg.textContent = '삭제 중…';
          WPF.call('setSetting', { key: key, value: '' }).then(function () {
            M.settings[key] = ''; setPrev(''); renderSettings(panel);
          }).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '실패: ' + e.message; });
        };
      });
    }).catch(function (e) { panel.innerHTML = msgCard('설정 조회 실패', e.message); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
