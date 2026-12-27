/* fin-transfers.js — 재정부장 송금 안내 (2026-12-13 담임목사 지시)
 *  "지급완료를 누르면 재정부장인 장로님에게 송금할 금액과 계좌가 안내로 가야합니다. ... 대시보드에서 확인할 수 있고,
 *   송금 완료를 누르면 사라지게, 송금 내역은 아카이브. 송금하기를 누르면 토스로 그 계좌에 그 금액이.
 *   다른 청원자들의 계좌도 저장해서 이름만 올라와도 송금할 수 있도록."
 *
 *  FinTransfers.card(el, {data})      대시보드 카드 — 보낼 것(주 · 받는 분별로 묶음) · 토스로 송금하기 · 송금 완료 · 빼기 ·
 *                                     계좌 없는 줄에 계좌 적기 · 송금 내역(보관) · 계좌 장부
 *  FinTransfers.queueDialog(o)        재정관리 ▸ 지출결의서 「지급 완료로 적기」 — 결의서 줄을 골라 재정부장께 보낸다
 *  FinTransfers.bookDialog(o)         받는 사람 계좌 장부(이름 → 은행 · 계좌번호 · 예금주). 바꾸면 예전 계좌는 보관
 *  FinTransfers.loadBook()            장부 전체를 읽어 돌려준다(지출결의서 「받는 분별 지급 합계」)
 *  SQL: supabase/20261213_1300_fin_treasurer_transfers.sql
 *  토스: supertoss://send?bank=은행&accountNo=숫자&amount=금액 (js/forms.js 와 같은 규칙 — 토스 앱이 있는 휴대폰에서 열림)
 */
console.log('[fin-transfers.js] v20261227pp1 (재정부장 송금 안내 · 계좌 장부 읽기 · 선지급 빼기)');

window.FinTransfers = (function () {
  var FIXED = ['담임목사', '원로목사'];   // 늘 장부에 보이는 이름(계좌가 없으면 적으라는 안내)

  // ── 서버 ──
  function ref() { try { return (window.SUPABASE_URL || '').match(/https:\/\/([^.]+)\./)[1]; } catch (e) { return ''; } }
  function token() {
    if (window.WPF && WPF.token) { var t = WPF.token(); if (t) return t; }
    try { var s = JSON.parse(localStorage.getItem('sb-' + ref() + '-auth-token') || 'null'); return (s && (s.access_token || (s.currentSession && s.currentSession.access_token))) || null; } catch (e) { return null; }
  }
  function hdr() { var h = { apikey: window.SUPABASE_ANON_KEY || '', 'Content-Type': 'application/json' }; var t = token(); if (t) h.Authorization = 'Bearer ' + t; return h; }
  function parse(r) {
    return r.text().then(function (t) {
      var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
      if (!r.ok) { var er = new Error((j && (j.message || j.error)) || t || ('HTTP ' + r.status)); er.status = r.status; er.code = j && j.code; throw er; }
      return j;
    });
  }
  function rpc(fn, body) { return fetch((window.SUPABASE_URL || '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: hdr(), body: JSON.stringify(body || {}) }).then(parse); }
  function get(path) { return fetch((window.SUPABASE_URL || '') + '/rest/v1/' + path, { headers: hdr() }).then(parse); }
  function missing(e) { return e && (e.status === 404 || /PGRST202|PGRST205|42P01|42883|does not exist|Could not find/i.test(String(e.code || '') + ' ' + e.message)); }

  // ── 도움 ──
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function won(n) { return (Number(n) || 0).toLocaleString('ko-KR'); }
  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function lastWord(s) { s = norm(s); return s.replace(/^.*\s/, ''); }
  function digits(s) { return String(s || '').replace(/[^0-9]/g, ''); }
  function md(d) { d = String(d || '').slice(0, 10); var p = d.split('-'); return p.length === 3 ? Number(p[1]) + '.' + Number(p[2]) : d; }
  function weekName(sun) { var d = new Date(String(sun).slice(0, 10) + 'T00:00:00'); return (d.getMonth() + 1) + '월 ' + (Math.floor((d.getDate() - 1) / 7) + 1) + '주'; }
  function isPhone() { return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''); }
  function tossUrl(bank, acct, amount) {
    var a = digits(acct); if (!bank || !a) return '';
    return 'supertoss://send?bank=' + encodeURIComponent(bank) + '&accountNo=' + a + (amount > 0 ? '&amount=' + Math.round(amount) : '');
  }
  function copy(text, btn) {
    function done() { if (btn) { var o = btn.textContent; btn.textContent = '복사했습니다'; setTimeout(function () { btn.textContent = o; }, 1400); } }
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, function () { fallback(); }); return; }
    fallback();
    function fallback() { var t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { prompt('계좌번호', text); } document.body.removeChild(t); }
  }
  // 장부에서 이름으로 찾기(서버 fin_book_find 와 같은 규칙): 같은 이름 → 마지막 낱말
  function findBook(book, name) {
    var n = norm(name); if (!n) return null;
    var hit = book.filter(function (b) { return b.name === n; })[0];
    return hit || book.filter(function (b) { return b.name === lastWord(n); })[0] || null;
  }
  // 장부 전체(이름 → 은행 · 계좌 · 예금주). 지출결의서의 「받는 분별 지급 합계」가 쓴다(2026-12-25). 표가 없거나 권한이 없으면 빈 목록.
  function loadBook() {
    return get('fin_payee_book?select=name,bank,account_no,holder&active=eq.true&order=name&limit=1000').then(function (b) { return b || []; }, function () { return []; });
  }

  function injectCSS() {
    if (document.getElementById('ftCss')) return;
    var css = [
      '.ft-card h3{margin:0;font-size:1rem;color:var(--accent,#111)}',
      '.ft-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px}',
      '.ft-sum{margin:0 0 10px;font-size:.88rem;color:#565552}',
      '.ft-wk{font-size:.8rem;color:#898885;margin:14px 0 6px;letter-spacing:.02em}',
      '.ft-grp{border:1px solid #E6E5E1;border-radius:3px;padding:12px 13px;margin:0 0 10px;background:#fff}',
      '.ft-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}',
      '.ft-top b.amt{font-size:1.08rem;white-space:nowrap}',
      '.ft-lines{margin:6px 0 0;padding:0;list-style:none;font-size:.84rem;color:#565552}',
      '.ft-lines li{display:flex;justify-content:space-between;gap:8px;padding:2px 0}',
      '.ft-lines .x{border:0;background:none;color:#9A9995;cursor:pointer;font:inherit;font-size:.78rem;padding:0 0 0 6px}',
      '.ft-acct{margin:9px 0 0;padding:8px 10px;background:#FAF9F7;border:1px solid #EFEDEA;border-radius:2px;font-size:.88rem;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}',
      '.ft-acct .src{font-size:.74rem;color:#898885}',
      '.ft-miss{margin:9px 0 0;padding:9px 10px;border:1px solid #E8D6D2;background:#FCF8F7;border-radius:2px;font-size:.84rem;color:#7A3A2E}',
      '.ft-miss .row{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}',
      '.ft-miss input[type=text]{flex:1 1 110px;min-width:0;padding:7px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;font-size:.86rem;color:#222}',
      '.ft-miss label{font-size:.8rem;color:#565552;display:inline-flex;align-items:center;gap:4px}',
      '.ft-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}',
      '.ft-btns .btn{padding:8px 13px;font-size:.86rem;min-height:38px}',
      '.ft-note{font-size:.78rem;color:#898885;margin:6px 0 0;line-height:1.55}',
      '.ft-arch{margin-top:12px;border-top:1px solid #F0EFEC;padding-top:9px}',
      '.ft-arch summary{cursor:pointer;font-size:.88rem;color:#4A4946}',
      '.ft-tbl{width:100%;border-collapse:collapse;font-size:.8rem;margin-top:8px}',
      '.ft-tbl th{text-align:left;font-weight:600;color:#6F6E6B;border-bottom:1px solid #E6E5E1;padding:5px 4px}',
      '.ft-tbl td{border-bottom:1px solid #F3F2EF;padding:6px 4px;vertical-align:top}',
      '.ft-tbl td.n{text-align:right;white-space:nowrap}',
      '.ft-tbl .st{font-size:.74rem;color:#6F6E6B;white-space:nowrap}',
      '.ft-tbl .st.c{color:#A0473A}',
      '.ft-tbl .un{border:0;background:none;color:#6F6E6B;text-decoration:underline;cursor:pointer;font:inherit;font-size:.74rem;padding:0}',
      // 창
      '.ft-ov{position:fixed;inset:0;background:rgba(20,20,18,.38);z-index:9000;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:4vh 10px}',
      '.ft-dlg{background:#fff;color:#222;width:min(820px,100%);border-radius:3px;box-shadow:0 10px 40px rgba(0,0,0,.25);padding:18px 18px 14px;font-size:.9rem}',
      '.ft-dlg h3{margin:0 0 6px;font-size:1.05rem}',
      '.ft-dlg p.lead{margin:0 0 10px;color:#565552;font-size:.86rem;line-height:1.6}',
      '.ft-dlg table{width:100%;border-collapse:collapse;font-size:.84rem}',
      '.ft-dlg th{text-align:left;font-weight:600;color:#6F6E6B;border-bottom:1px solid #E1E0DD;padding:6px 5px;white-space:nowrap}',
      '.ft-dlg td{border-bottom:1px solid #F1F0ED;padding:7px 5px;vertical-align:top}',
      '.ft-dlg td.n{text-align:right;white-space:nowrap}',
      '.ft-dlg .ac{font-size:.78rem;color:#565552}',
      '.ft-dlg .ac.no{color:#A0473A}',
      '.ft-dlg .tag{display:inline-block;font-size:.72rem;color:#6F6E6B;border:1px solid #E1E0DD;border-radius:2px;padding:1px 5px;margin-left:4px;white-space:nowrap}',
      '.ft-dlg .foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px}',
      '.ft-dlg .foot .tot{margin-right:auto;font-size:.88rem}',
      '.ft-dlg input[type=text]{width:100%;box-sizing:border-box;padding:6px 7px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;font-size:.84rem}',
      '.ft-dlg .msg{font-size:.82rem;color:#A0473A;margin:8px 0 0}',
      '@media (max-width:640px){.ft-dlg{padding:14px 12px}.ft-dlg .hide-s{display:none}}'
    ].join('\n');
    var st = document.createElement('style'); st.id = 'ftCss'; st.textContent = css; document.head.appendChild(st);
  }
  function overlay(html) {
    injectCSS();
    var ov = document.createElement('div'); ov.className = 'ft-ov';
    ov.innerHTML = '<div class="ft-dlg" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(ov);
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    return { el: ov.firstChild, close: close };
  }

  // =====================================================================
  //  1) 대시보드 카드
  // =====================================================================
  function card(el, opts) {
    injectCSS();
    opts = opts || {};
    function reload() { return rpc('fin_transfer_list', { p_limit: 100 }).then(function (d) { draw(d); }).catch(function (e) { el.innerHTML = '<div class="form-card" style="margin-bottom:22px;padding:16px 18px;color:#A33A2A">송금 안내를 불러오지 못했습니다: ' + esc(e.message) + '</div>'; }); }
    function draw(d) {
      if (!d || !d.show || (!d.treasurer && !(d.pending && d.pending.length))) { el.innerHTML = ''; return; }
      var pend = d.pending || [], done = d.done || [];
      var total = pend.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0);
      // 주 → 받는 분(이름 + 계좌)으로 묶는다: 같은 분께 한 번에 보내도록
      var weeks = [], byWeek = {};
      pend.forEach(function (x) {
        var w = String(x.week_sunday).slice(0, 10);
        if (!byWeek[w]) { byWeek[w] = { week: w, groups: [], gmap: {} }; weeks.push(byWeek[w]); }
        var nm = norm(x.payee) || norm(x.name) || '받는 분 없음';
        var key = nm + '|' + digits(x.account_no);
        var g = byWeek[w].gmap[key];
        if (!g) { g = byWeek[w].gmap[key] = { name: nm, items: [], bank: x.bank, account_no: x.account_no, holder: x.holder, from_book: x.from_book }; byWeek[w].groups.push(g); }
        g.items.push(x);
      });
      var phone = isPhone();
      var h = '<div class="form-card ft-card" style="margin-bottom:22px;padding:16px 18px;">' +
        '<div class="ft-head"><h3>송금 안내' + (d.treasurer ? '' : ' <span style="font-size:.78rem;color:#898885;font-weight:400">재정부장님께 간 것 · 관리자 보기</span>') + '</h3>' +
        '<button type="button" class="btn btn-line" data-act="book" style="padding:5px 11px;font-size:.8rem;min-height:32px">계좌 장부</button></div>';
      h += pend.length
        ? '<p class="ft-sum">보낼 것 <b>' + pend.length + '건</b> · 합계 <b>' + won(total) + '원</b> — 보낸 뒤 「송금 완료」를 누르면 송금 내역으로 옮겨집니다.</p>'
        : '<p class="ft-sum">지금 보낼 것이 없습니다. 재정부에서 「지급 완료로 적기」를 누르면 이곳에 받는 분 · 금액 · 계좌가 옵니다.</p>';
      weeks.forEach(function (W) {
        h += '<div class="ft-wk">' + esc(weekName(W.week)) + ' 지출결의서 (' + md(W.week) + ' 주일)</div>';
        W.groups.forEach(function (g, gi) {
          var sum = g.items.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0);
          var ids = g.items.map(function (x) { return x.id; }).join(',');
          var has = !!(g.bank && digits(g.account_no));
          h += '<div class="ft-grp" data-ids="' + ids + '">' +
            '<div class="ft-top"><b>' + esc(g.name) + '</b><b class="amt">' + won(sum) + '원</b></div>' +
            '<ul class="ft-lines">' + g.items.map(function (x) {
              return '<li><span>' + esc(x.memo || '(내역 없음)') + (x.hang ? ' <span style="color:#A9A8A4">· ' + esc(x.hang) + '</span>' : '') + '</span><span style="white-space:nowrap">' + won(x.amount) + '원' +
                (g.items.length > 1 ? '<button type="button" class="x" data-act="cancel1" data-id="' + x.id + '" title="이 줄만 빼기">빼기</button>' : '') + '</span></li>';
            }).join('') + '</ul>';
          if (has) {
            h += '<div class="ft-acct"><span><b>' + esc(g.bank) + ' ' + esc(g.account_no) + '</b> · 예금주 ' + esc(g.holder || '-') + '</span>' +
              '<span class="src">' + (g.from_book ? '계좌 장부' : (g.items.some(function (x) { return x.petition_id; }) ? '청원 계좌' : '적어 둔 계좌')) + '</span>' +
              '<button type="button" class="btn btn-line" data-act="copy" data-v="' + esc(String(g.account_no).replace(/[^0-9-]/g, '')) + '" style="padding:3px 9px;font-size:.76rem;min-height:28px;margin-left:auto">계좌번호 복사</button></div>';
          } else {
            h += '<div class="ft-miss">계좌가 없습니다. <b>' + esc(g.name) + '</b>님께 계좌를 받아 적어 주세요. 「계좌 장부에도 저장」을 두면 다음부터는 이름만 와도 이 계좌로 보냅니다.' +
              '<div class="row"><input type="text" data-f="bank" placeholder="은행" autocomplete="off"><input type="text" data-f="acct" placeholder="계좌번호" inputmode="numeric" autocomplete="off"><input type="text" data-f="holder" placeholder="예금주" autocomplete="off"></div>' +
              '<div class="row" style="align-items:center"><label><input type="checkbox" data-f="save" checked> 계좌 장부에도 저장</label><button type="button" class="btn btn-solid" data-act="acct" style="padding:6px 12px;font-size:.82rem;min-height:32px;margin-left:auto">계좌 적기</button></div></div>';
          }
          h += '<div class="ft-btns">' +
            (has ? '<a class="btn btn-solid" data-act="toss" href="' + esc(tossUrl(g.bank, g.account_no, sum)) + '">토스로 송금하기</a>' : '') +
            '<button type="button" class="btn btn-line" data-act="done">송금 완료</button>' +
            '<button type="button" class="btn btn-line" data-act="cancel" title="보내지 않을 것(현금으로 드림 · 자동이체 등)">빼기</button></div>';
          if (has && !phone && gi === 0) h += '<p class="ft-note">「토스로 송금하기」는 토스 앱이 있는 휴대폰에서 송금 화면(계좌 · 금액 채워짐)으로 열립니다. 컴퓨터에서는 계좌번호를 복사해 보내 주세요.</p>';
          h += '</div>';
        });
      });
      // 송금 내역(보관)
      h += '<details class="ft-arch"' + (opts.openArchive ? ' open' : '') + '><summary>송금 내역 ' + done.length + '건' + (done.length >= 100 ? ' (최근 100건)' : '') + '</summary>';
      if (!done.length) h += '<p class="ft-note">아직 없습니다.</p>';
      else {
        h += '<table class="ft-tbl"><thead><tr><th>결의서</th><th>받는 분 · 내역</th><th style="text-align:right">금액</th><th>처리</th></tr></thead><tbody>' +
          done.map(function (x) {
            var c = x.status === 'cancelled';
            return '<tr><td style="white-space:nowrap">' + esc(weekName(x.week_sunday)) + '</td>' +
              '<td>' + esc(norm(x.payee) || x.name || '') + '<div style="color:#898885">' + esc(x.memo || '') + (x.account_no ? ' · ' + esc(x.bank) + ' ' + esc(x.account_no) : '') + (x.note ? ' · ' + esc(x.note) : '') + '</div></td>' +
              '<td class="n">' + won(x.amount) + '원</td>' +
              '<td><span class="st' + (c ? ' c' : '') + '">' + (c ? '뺌' : '송금 완료') + ' ' + esc(md(String(x.done_at || '').slice(0, 10))) + (x.done_by_name ? ' · ' + esc(x.done_by_name) : '') + '</span><br>' +
              '<button type="button" class="un" data-act="undo" data-id="' + x.id + '" title="잘못 눌렀을 때 다시 보낼 것으로">되돌리기</button></td></tr>';
          }).join('') + '</tbody></table>';
      }
      h += '</details></div>';
      el.innerHTML = h;
    }
    function grpIds(btn) { var g = btn.closest('.ft-grp'); return g ? g.getAttribute('data-ids').split(',').map(Number) : []; }
    function grpName(btn) { var g = btn.closest('.ft-grp'), b = g && g.querySelector('.ft-top b'); return b ? b.textContent : ''; }
    function grpSum(btn) { var g = btn.closest('.ft-grp'), b = g && g.querySelector('.ft-top b.amt'); return b ? b.textContent : ''; }
    el.onclick = function (e) {
      var b = e.target.closest('[data-act]'); if (!b || !el.contains(b)) return;
      var act = b.getAttribute('data-act');
      if (act === 'toss') return;   // 링크 그대로(토스 앱)
      e.preventDefault();
      if (act === 'book') { bookDialog({ onSaved: reload }); return; }
      if (act === 'copy') { copy(b.getAttribute('data-v'), b); return; }
      if (act === 'done') {
        if (!confirm(grpName(b) + '님께 ' + grpSum(b) + '을 보내셨습니까?\n「송금 완료」로 적으면 보낼 것에서 빠지고 송금 내역에 남습니다.')) return;
        b.disabled = true;
        rpc('fin_transfer_set', { p_ids: grpIds(b), p_status: 'done', p_note: '' }).then(reload).catch(function (er) { b.disabled = false; alert('적지 못했습니다: ' + er.message); });
        return;
      }
      if (act === 'cancel' || act === 'cancel1') {
        var ids = act === 'cancel1' ? [Number(b.getAttribute('data-id'))] : grpIds(b);
        var why = prompt('보내지 않을 것으로 뺍니다. 까닭을 적어 두면 송금 내역에 남습니다(예: 현금으로 드림 · 자동이체).', '');
        if (why === null) return;
        b.disabled = true;
        rpc('fin_transfer_set', { p_ids: ids, p_status: 'cancelled', p_note: why }).then(reload).catch(function (er) { b.disabled = false; alert('빼지 못했습니다: ' + er.message); });
        return;
      }
      if (act === 'undo') {
        if (!confirm('이 줄을 다시 「보낼 것」으로 되돌립니다.')) return;
        rpc('fin_transfer_set', { p_ids: [Number(b.getAttribute('data-id'))], p_status: 'pending', p_note: '' }).then(function () { opts.openArchive = true; return reload(); }).catch(function (er) { alert('되돌리지 못했습니다: ' + er.message); });
        return;
      }
      if (act === 'acct') {
        var box = b.closest('.ft-miss'), f = function (k) { var i = box.querySelector('[data-f="' + k + '"]'); return i ? (i.type === 'checkbox' ? i.checked : i.value.trim()) : ''; };
        var bank = f('bank'), acct = f('acct'), holder = f('holder'), save = f('save');
        if (!bank || digits(acct).length < 4 || !holder) { alert('은행 · 계좌번호 · 예금주를 모두 적어 주세요.'); return; }
        b.disabled = true;
        var list = grpIds(b);
        list.reduce(function (p, id, i) { return p.then(function () { return rpc('fin_transfer_account', { p_id: id, p_bank: bank, p_account: acct, p_holder: holder, p_save: !!save && i === 0 }); }); }, Promise.resolve())
          .then(reload).catch(function (er) { b.disabled = false; alert('계좌를 적지 못했습니다: ' + er.message); });
      }
    };
    if (opts.data) draw(opts.data); else reload();
    return { reload: reload };
  }

  // =====================================================================
  //  2) 「지급 완료로 적기」 창 — 재정관리 ▸ 지출결의서
  //   o: { week, rows:[{src,payee,name,memo,hang,amount,petition_id,bank,account_no,holder}], onlineCount, onlineSum,
  //        held:[{src,payee,memo,amount,why}] (선지급 완료 · 마이너스 줄로 뺀 줄 — 보내지 않고 보여 주기만),
  //        markPaid: function→Promise (온라인 청원 지급 완료로 적기, 없으면 null), done: function }
  // =====================================================================
  function queueDialog(o) {
    var rows = (o.rows || []).filter(function (r) { return (Number(r.amount) || 0) > 0 && r.src; });
    var D = overlay('<h3>' + esc(weekName(o.week)) + ' 지출결의서 — 지급 완료 · 재정부장님께 송금 안내</h3><p class="lead">불러오는 중…</p>');
    var book = [], have = {}, ready = true;
    Promise.all([
      get('fin_payee_book?select=name,bank,account_no,holder&active=eq.true&order=name&limit=1000').catch(function (e) { if (missing(e)) { ready = false; return []; } throw e; }),
      get('fin_transfers?select=src,status&week_sunday=eq.' + encodeURIComponent(o.week) + '&limit=1000').catch(function (e) { if (missing(e)) { ready = false; return []; } throw e; })
    ]).then(function (res) {
      book = res[0] || []; (res[1] || []).forEach(function (t) { have[t.src] = t.status; });
      draw();
    }).catch(function (e) { D.el.querySelector('.lead').textContent = '불러오지 못했습니다: ' + e.message; });

    function acctOf(r) {
      if (r.bank && digits(r.account_no)) return { t: '청원 계좌', bank: r.bank, no: r.account_no, holder: r.holder };
      var b = findBook(book, r.name || r.payee);
      return b ? { t: '계좌 장부', bank: b.bank, no: b.account_no, holder: b.holder } : null;
    }
    function draw() {
      var ST = { pending: '이미 보냄', done: '송금 완료', cancelled: '뺌' };
      var h = '<h3>' + esc(weekName(o.week)) + ' 지출결의서 — 지급 완료 · 재정부장님께 송금 안내</h3>' +
        '<p class="lead">' + (o.onlineCount ? '온라인 청원 <b>' + o.onlineCount + '건</b>(' + won(o.onlineSum) + '원)을 「지급 완료」로 적습니다(청원자 화면에 보임). ' : '') +
        (ready ? '고른 줄은 <b>재정부장님 대시보드</b>에 받는 분 · 금액 · 계좌로 갑니다. 재정부장님이 토스로 보내고 「송금 완료」를 누르면 송금 내역에 남습니다. 자동이체 · 카드처럼 보낼 필요가 없는 줄은 끄세요.'
               : '<span style="color:#A0473A">재정부장 송금 안내는 SQL(20261213_1300) 실행 뒤에 쓸 수 있습니다. 지금은 지급 완료만 적습니다.</span>') + '</p>';
      if (ready && rows.length) {
        h += '<div style="overflow-x:auto"><table><thead><tr><th style="width:28px"><input type="checkbox" data-all title="모두"></th><th>받는 분(비고)</th><th>지출 내역</th><th style="text-align:right">금액</th><th class="hide-s">계좌</th></tr></thead><tbody>' +
          rows.map(function (r, i) {
            var st = have[r.src], a = acctOf(r), on = !st, dis = st === 'done';
            return '<tr><td><input type="checkbox" data-i="' + i + '"' + (on ? ' checked' : '') + (dis ? ' disabled' : '') + '></td>' +
              '<td>' + esc(r.payee || '(비고 없음)') + (st ? '<span class="tag">' + ST[st] + '</span>' : '') + '</td>' +
              '<td>' + esc(r.memo || '') + '</td><td class="n">' + won(r.amount) + '원</td>' +
              '<td class="hide-s"><span class="ac' + (a ? '' : ' no') + '">' + (a ? esc(a.bank + ' ' + a.no) + ' <span style="color:#A9A8A4">(' + a.t + ')</span>' : '계좌 없음 — 재정부장님이 받아 적습니다') + '</span></td></tr>';
          }).join('') + '</tbody></table></div>';
      } else if (ready) h += '<p class="lead">결의서에 금액이 있는 줄이 없습니다.</p>';
      if (ready && (o.held || []).length) {
        h += '<p class="lead" data-held style="margin-top:10px">보내지 않는 줄: ' + o.held.map(function (r) {
          return esc((r.payee ? r.payee + ' ' : '') + (r.memo || '')) + ' ' + won(r.amount) + '원 (' + esc(r.why) + ')' +
            (have[r.src] === 'pending' ? ' <b style="color:#A0473A">앞서 보낸 송금 안내가 남아 있습니다. 대시보드 「송금 안내」에서 「빼기」를 눌러 주세요.</b>' : '');
        }).join(' · ') + '</p>';
      }
      h += '<p class="msg" data-msg hidden></p>' +
        '<div class="foot"><span class="tot" data-tot></span>' +
        (ready ? '<button type="button" class="btn btn-line" data-book>받는 사람 계좌 장부</button>' : '') +
        '<button type="button" class="btn btn-line" data-close>닫기</button>' +
        '<button type="button" class="btn btn-solid" data-go>' + (ready ? '지급 완료로 적고 송금 안내 보내기' : '지급 완료로 적기') + '</button></div>';
      D.el.innerHTML = h;
      var boxes = D.el.querySelectorAll('input[data-i]');
      function picked() { return Array.prototype.filter.call(boxes, function (b) { return b.checked && !b.disabled; }).map(function (b) { return rows[Number(b.getAttribute('data-i'))]; }); }
      function tot() {
        var p = picked(), s = p.reduce(function (a, r) { return a + (Number(r.amount) || 0); }, 0);
        var t = D.el.querySelector('[data-tot]'); if (t) t.innerHTML = ready ? '송금 안내 <b>' + p.length + '건</b> · ' + won(s) + '원' : '';
      }
      Array.prototype.forEach.call(boxes, function (b) { b.onchange = tot; });
      var all = D.el.querySelector('[data-all]');
      if (all) all.onchange = function () { Array.prototype.forEach.call(boxes, function (b) { if (!b.disabled) b.checked = all.checked; }); tot(); };
      tot();
      D.el.querySelector('[data-close]').onclick = D.close;
      var bk = D.el.querySelector('[data-book]');
      if (bk) bk.onclick = function () {
        var names = rows.map(function (r) { return norm(r.name || r.payee); }).filter(Boolean);
        bookDialog({ extraNames: names, onSaved: function () { get('fin_payee_book?select=name,bank,account_no,holder&active=eq.true&order=name&limit=1000').then(function (b) { book = b || []; draw(); }); } });
      };
      D.el.querySelector('[data-go]').onclick = function () {
        var go = this, p = ready ? picked() : [];
        if (!o.markPaid && !p.length) { msg('지급 완료로 적을 온라인 청원도, 보낼 줄도 없습니다.'); return; }
        go.disabled = true;
        var n = { paid: null, sent: 0 };
        Promise.resolve(o.markPaid ? o.markPaid() : null).then(function (r) { n.paid = r && r.count != null ? r.count : (o.markPaid ? o.onlineCount : null); })
          .then(function () {
            if (!p.length) return null;
            var items = p.map(function (r) { return { src: r.src, payee: r.payee || '', name: r.name || '', memo: r.memo || '', hang: r.hang || '', amount: Number(r.amount) || 0, petition_id: r.petition_id || null, bank: r.bank || '', account_no: r.account_no || '', holder: r.holder || '' }; });
            return rpc('fin_transfers_queue', { p_week: o.week, p_items: items }).then(function (r) { n.sent = (r && (r.added + r.updated)) || 0; });
          })
          .then(function () {
            D.close();
            alert((n.paid != null ? '온라인 청원 ' + n.paid + '건을 지급 완료로 적었습니다.\n' : '') + (p.length ? '재정부장님 대시보드로 송금 안내 ' + n.sent + '건을 보냈습니다.' : ''));
            if (o.done) o.done();
          })
          .catch(function (er) { go.disabled = false; msg('다 하지 못했습니다: ' + er.message); });
      };
    }
    function msg(t) { var m = D.el.querySelector('[data-msg]'); if (m) { m.hidden = false; m.textContent = t; } }
    return D;
  }

  // =====================================================================
  //  3) 받는 사람 계좌 장부
  // =====================================================================
  function bookDialog(o) {
    o = o || {};
    var D = overlay('<h3>받는 사람 계좌 장부</h3><p class="lead">불러오는 중…</p>');
    function load() {
      return get('fin_payee_book?select=id,name,bank,account_no,holder,source,created_at&active=eq.true&order=name&limit=1000').then(draw)
        .catch(function (e) { D.el.querySelector('.lead').textContent = missing(e) ? '계좌 장부는 SQL(20261213_1300) 실행 뒤에 쓸 수 있습니다.' : '불러오지 못했습니다: ' + e.message; });
    }
    function draw(book) {
      book = book || [];
      var names = [], seen = {};
      function add(n) { n = norm(n); if (n && !seen[n]) { seen[n] = 1; names.push(n); } }
      FIXED.forEach(add); book.forEach(function (b) { add(b.name); }); (o.extraNames || []).forEach(function (n) { if (!findBook(book, n)) add(n); });
      var h = '<h3>받는 사람 계좌 장부</h3>' +
        '<p class="lead">지출결의서 <b>비고</b>에 적는 이름으로 계좌를 찾습니다(예: 담임목사 · 원로목사 · 홍길동). 「교육부 홍길동」처럼 적어도 마지막 낱말(홍길동)로 찾습니다. ' +
        '온라인 청원에 적힌 계좌는 그 이름으로 저절로 남습니다. 계좌를 바꾸면 예전 계좌는 지우지 않고 보관합니다.</p>' +
        '<div style="overflow-x:auto"><table><thead><tr><th>이름</th><th>은행</th><th>계좌번호</th><th>예금주</th><th></th></tr></thead><tbody>' +
        names.map(function (n) {
          var b = book.filter(function (x) { return x.name === n; })[0];
          return '<tr data-name="' + esc(n) + '"><td style="white-space:nowrap"><b>' + esc(n) + '</b>' + (b ? (b.source === 'petition' ? '<span class="tag">청원 계좌</span>' : '') : '<div class="ac no">계좌 없음</div>') + '</td>' +
            '<td><input type="text" data-f="bank" value="' + esc(b ? b.bank : '') + '" placeholder="은행" autocomplete="off"></td>' +
            '<td><input type="text" data-f="acct" value="' + esc(b ? b.account_no : '') + '" placeholder="계좌번호" inputmode="numeric" autocomplete="off"></td>' +
            '<td><input type="text" data-f="holder" value="' + esc(b ? b.holder : '') + '" placeholder="예금주" autocomplete="off"></td>' +
            '<td><button type="button" class="btn btn-line" data-save style="padding:5px 10px;font-size:.8rem;min-height:30px">저장</button></td></tr>';
        }).join('') +
        '<tr data-new><td><input type="text" data-f="name" placeholder="새 이름" autocomplete="off"></td>' +
        '<td><input type="text" data-f="bank" placeholder="은행" autocomplete="off"></td><td><input type="text" data-f="acct" placeholder="계좌번호" inputmode="numeric" autocomplete="off"></td>' +
        '<td><input type="text" data-f="holder" placeholder="예금주" autocomplete="off"></td><td><button type="button" class="btn btn-solid" data-save style="padding:5px 10px;font-size:.8rem;min-height:30px">더하기</button></td></tr>' +
        '</tbody></table></div><p class="msg" data-msg hidden></p>' +
        '<div class="foot"><span class="tot" style="font-size:.8rem;color:#898885">원로목사님 계좌가 없으면 재정부장님 대시보드에 「계좌를 받아 적어 주세요」가 나옵니다.</span><button type="button" class="btn btn-line" data-close>닫기</button></div>';
      D.el.innerHTML = h;
      D.el.querySelector('[data-close]').onclick = D.close;
      Array.prototype.forEach.call(D.el.querySelectorAll('[data-save]'), function (btn) {
        btn.onclick = function () {
          var tr = btn.closest('tr'), v = function (k) { var i = tr.querySelector('[data-f="' + k + '"]'); return i ? i.value.trim() : ''; };
          var name = tr.hasAttribute('data-new') ? v('name') : tr.getAttribute('data-name');
          var bank = v('bank'), acct = v('acct'), holder = v('holder');
          if (!name || !bank || digits(acct).length < 4 || !holder) { msg('이름 · 은행 · 계좌번호 · 예금주를 모두 적어 주세요.'); return; }
          btn.disabled = true;
          rpc('fin_book_save', { p_name: name, p_bank: bank, p_account: acct, p_holder: holder })
            .then(function () { if (o.onSaved) o.onSaved(); return load(); })
            .then(function () { msg(name + ' 계좌를 저장했습니다.', true); })
            .catch(function (er) { btn.disabled = false; msg('저장하지 못했습니다: ' + er.message); });
        };
      });
    }
    function msg(t, good) { var m = D.el.querySelector('[data-msg]'); if (m) { m.hidden = false; m.textContent = t; m.style.color = good ? '#2F6B3A' : '#A0473A'; } }
    load();
    return D;
  }

  return { card: card, queueDialog: queueDialog, bookDialog: bookDialog, loadBook: loadBook, _findBook: findBook, _tossUrl: tossUrl };
})();
