/* finance-ledger-docs.js — 재정관리 ▸ 장부관리 ▸ 장부 원본 (2026-12-27)
   담임목사: "장부 관리에 장부 원본을 만들고 그곳에 PDF를 드래그 앤 드랍으로 올리면 주차 별로 관리 되고 열람 할 수 있도록"
   · 주는 홈 「이번 주 헌금 정리」와 같다(주일 ~ 토요일, 「12월 4주」= 그 달의 넷째 주일).
   · 위 칸에 놓으면 고른 주로, 아래 목록의 어느 주 줄에 놓으면 그 주로 들어간다.
   · 파일은 지키는 폴더(financereceipt)에 올라가고, 열 때마다 서명 주소를 받는다 — 재정 권한자만 열린다.
   · 「빼기」는 숨기기만 한다(「뺀 파일 보기」에서 되돌림). 표: supabase/20261227_1400_fin_ledger_docs.sql
   finance.js 가 window.FinLedgerDocs.render(panel, C) 를 부른다.
*/
console.log('[finance-ledger-docs.js] v20261227ld1');
window.FinLedgerDocs = (function () {
  'use strict';
  var FOLDER = 'financereceipt', MAX = 100 * 1024 * 1024;
  var st = { sun: null, fy: null, hidden: false, busy: 0, notes: [], jobs: [] };
  var live = null;   // 지금 열려 있는 화면 { panel, C, draw }

  function pad2(n) { return ('0' + n).slice(-2); }
  function dt(s) { return new Date(s + 'T00:00:00'); }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function addDays(s, n) { var d = dt(s); d.setDate(d.getDate() + n); return ymd(d); }
  function sundayOf(s) { return addDays(s, -dt(s).getDay()); }
  function md(s) { var d = dt(s); return (d.getMonth() + 1) + '.' + d.getDate(); }
  function weekName(s) { var d = dt(s); return (d.getMonth() + 1) + '월 ' + (Math.floor((d.getDate() - 1) / 7) + 1) + '주'; }
  function weekFull(s) { return dt(s).getFullYear() + '년 ' + weekName(s) + ' (' + md(s) + ' 주일 ~ ' + md(addDays(s, 6)) + ')'; }
  function sizeText(n) { n = Number(n) || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB'; }
  // 그 회계 기수의 주일들(새 주가 위, 아직 오지 않은 주는 뺀다)
  function weeksOf(C) {
    var r = C.fyRange(C.M.fy), last = sundayOf(r.to < C.today() ? r.to : C.today()), out = [];
    for (var s = last; s >= r.from; s = addDays(s, -7)) out.push(s);
    return out;
  }
  function fileUrl(key) { return (window.R2_UPLOAD_URL || '').replace(/\/$/, '') + '/f/' + key.split('/').map(encodeURIComponent).join('/'); }

  function css() {
    if (document.getElementById('ldCss')) return;
    var s = document.createElement('style'); s.id = 'ldCss';
    s.textContent =
      '.ld-drop{border:2px dashed #C5C4C1;background:#FBFAF7;padding:30px 16px;text-align:center;margin-top:12px;cursor:pointer}' +
      '.ld-drop b{display:block;font-size:1.02rem;margin-bottom:6px}.ld-drop span{color:#777673;font-size:.88rem}' +
      '.ld-drop:focus-visible{outline:2px solid #C62828;outline-offset:2px}' +
      '.ld-over{border-color:#C62828!important;background:#FDF3F2!important}' +
      '.ld-month{margin:18px 0 0;padding:0 0 6px;font-size:.92rem;font-weight:700;border-bottom:1px solid #111}' +
      '.ld-week{display:flex;gap:14px;align-items:flex-start;padding:11px 8px;border:1px solid transparent;border-bottom-color:#EEEDEA}' +
      '.ld-week.ld-over{border-style:dashed}' +
      '.ld-w{flex:0 0 150px}.ld-w b{display:block}.ld-w small,.ld-f small{color:#777673}' +
      '.ld-fs{flex:1 1 auto;min-width:0}.ld-none{color:#8A8986;font-size:.88rem;line-height:1.9}' +
      '.ld-f{display:flex;gap:4px 10px;align-items:center;flex-wrap:wrap;padding:2px 0 6px}' +
      '.ld-f .ld-nm{border:0;background:none;padding:0;font:inherit;font-weight:600;color:#111;text-decoration:underline;text-underline-offset:3px;cursor:pointer;text-align:left;overflow-wrap:anywhere}' +
      '.ld-f.off .ld-nm{color:#8A8986}' +
      '.ld-acts{display:flex;gap:4px;margin-left:auto}.ld-b{padding:3px 9px!important;font-size:.78rem!important;white-space:nowrap}' +
      '.ld-job{font-size:.86rem;padding:4px 0}.ld-job i{display:block;height:4px;background:#C62828;margin-top:3px}' +
      '.ld-note{font-size:.88rem;margin:8px 0 0;padding:8px 12px;background:#F4F3F0}.ld-note.bad{background:#FDF3F2;color:#A33A2A}' +
      '@media(max-width:700px){.ld-week{flex-wrap:wrap;gap:6px 10px}.ld-w{flex:1 1 60%}.ld-fs{flex:1 1 100%;order:3}.ld-acts{margin-left:0;width:100%}}';
    document.head.appendChild(s);
  }

  // PDF 인지 이름과 첫머리(%PDF)로 본다
  function isPdf(f) {
    if (!/\.pdf$/i.test(f.name || '')) return Promise.resolve(false);
    return new Promise(function (res) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).indexOf('%PDF') >= 0); };
      r.onerror = function () { res(false); };
      r.readAsBinaryString(f.slice(0, 1024));
    });
  }

  function note(text, bad) { st.notes.push({ t: text, bad: !!bad }); }
  function redraw() { if (live && live.panel.isConnected) live.draw(); }

  // 여러 파일을 차례로 올린다. 화면을 옮겨도 이어서 올라간다.
  function putFiles(C, files, sun) {
    files = Array.prototype.slice.call(files || []);
    if (!files.length) return Promise.resolve();
    if (!window.ChurchUpload || !window.ChurchUpload.isReady()) { note('파일 올리기를 준비하지 못했습니다. 새로고침한 뒤 다시 해 주세요.', true); redraw(); return Promise.resolve(); }
    if (!st.busy) st.notes = [];
    var jobs = files.map(function (f) { return { f: f, sun: sun, p: 0 }; }), done = 0;
    st.jobs = st.jobs.concat(jobs); st.busy += jobs.length;
    redraw();
    return jobs.reduce(function (chain, j) {
      return chain.then(function () { return putOne(C, j); }).then(function (ok) { if (ok) done++; }, function (e) {
        note('「' + j.f.name + '」 올리지 못했습니다: ' + errText(e), true);
      }).then(function () { st.busy--; st.jobs = st.jobs.filter(function (x) { return x !== j; }); redraw(); });
    }, Promise.resolve()).then(function () {
      if (done) note(weekFull(sun) + '에 ' + done + '개를 올렸습니다.');
      return refresh(C);
    });
  }
  function putOne(C, j) {
    var f = j.f;
    if (f.size > MAX) { note('「' + f.name + '」은 100MB가 넘어 올릴 수 없습니다. 스캔 해상도를 낮추거나 나눠서 올려 주세요.', true); return Promise.resolve(false); }
    return isPdf(f).then(function (yes) {
      if (!yes) { note('「' + f.name + '」은 PDF 파일이 아니라서 올리지 않았습니다.', true); return false; }
      var same = (C.M.ledgerDocs || []).some(function (d) { return !d.hidden && d.week_sunday === j.sun && d.file_name === f.name && Number(d.file_size) === f.size; });
      if (same) { note('「' + f.name + '」은 이미 이 주에 있어 다시 올리지 않았습니다.'); return false; }
      var up = new File([f], f.name.replace(/\.pdf$/i, '.pdf'), { type: 'application/pdf' });
      return window.ChurchUpload.upload(up, { folder: FOLDER, compress: false, onProgress: function (p) { j.p = p; progress(); } }).then(function (r) {
        return C.call('addLedgerDoc', { row: { week_sunday: j.sun, file_name: f.name.slice(-200), file_key: r.key, file_size: f.size } }).then(function (row) {
          C.M.ledgerDocs = (C.M.ledgerDocs || []).concat(row.row ? [row.row] : []);
          return true;
        }, function (e) {   // 적지 못했으면 방금 올린 파일도 거둔다(목록에 없는 파일이 남지 않게)
          return Promise.resolve(window.ChurchUpload.remove(r.key)).then(function () { throw e; });
        });
      });
    });
  }
  function errText(e) {
    var m = String((e && e.message) || e);
    if (/row-level security|permission denied|42501|JWT/i.test(m)) return '권한을 확인하지 못했습니다. 다시 로그인해 주세요.';
    return m.slice(0, 160);
  }
  function progress() {
    if (!live || !live.panel.isConnected) return;
    var box = live.panel.querySelector('#ld_jobs'); if (box) box.innerHTML = jobsHTML(live.C);
  }
  function jobsHTML(C) {
    return st.jobs.map(function (j) {
      var p = Math.round(j.p * 100);
      return '<div class="ld-job">' + C.esc(j.f.name) + ' <small>' + (p ? (p < 100 ? '올리는 중 ' + p + '%' : '마무리 중') : '기다리는 중') + '</small><i style="width:' + p + '%"></i></div>';
    }).join('');
  }
  function refresh(C) {
    return C.call('listLedgerDocs', {}).then(function (r) { C.M.ledgerDocs = r.rows || []; C.M.ledgerDocsMissing = !!r.missing; redraw(); });
  }
  if (typeof window.addEventListener === 'function') window.addEventListener('beforeunload', function (e) { if (st.busy) { e.preventDefault(); e.returnValue = ''; } });

  // 서명 주소를 받아 연다(빈 창을 먼저 열어 팝업 차단을 피한다)
  function openDoc(d, down) {
    var u = fileUrl(d.file_key), w = down ? null : window.open('', '_blank');
    return window.ChurchUpload.signUrls([u]).then(function (m) {
      var to = m[u];
      if (!to || to === u) { if (w) w.close(); alert('파일을 열지 못했습니다. 다시 로그인한 뒤 해 주세요.'); return; }
      if (down) {
        var a = document.createElement('a'); a.href = to + '&dl=' + encodeURIComponent(d.file_name); a.rel = 'noopener';
        document.body.appendChild(a); a.click(); a.remove();
      } else if (w) w.location.href = to;
      else alert('새 창이 막혔습니다. 브라우저에서 팝업을 허용하거나 「내려받기」를 눌러 주세요.');
    });
  }

  function dropOn(el, cb) {
    var n = 0;
    el.addEventListener('dragenter', function (e) { e.preventDefault(); n++; el.classList.add('ld-over'); });
    el.addEventListener('dragleave', function () { if (--n <= 0) { n = 0; el.classList.remove('ld-over'); } });
    el.addEventListener('dragover', function (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
    el.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); n = 0; el.classList.remove('ld-over'); cb(e.dataTransfer && e.dataTransfer.files); });
  }

  function render(panel, C) {
    css();
    if (st.fy !== C.M.fy) { st.fy = C.M.fy; st.sun = null; }
    live = { panel: panel, C: C, draw: function () { draw(panel, C); } };
    // 칸을 벗어나 놓으면 브라우저가 그 PDF 로 화면을 넘겨 버린다 → 이 화면에서는 막는다
    if (!window.__ldGuard) {
      window.__ldGuard = true;
      ['dragover', 'drop'].forEach(function (t) { document.addEventListener(t, function (e) { if (live && live.panel.isConnected && live.panel.querySelector('#ld_drop')) e.preventDefault(); }); });
    }
    C.loading(panel);
    refresh(C).catch(function (e) { panel.innerHTML = C.msgCard('불러오지 못했습니다', errText(e)); });
  }

  function draw(panel, C) {
    var esc = C.esc, weeks = weeksOf(C), all = C.M.ledgerDocs || [];
    if (C.M.ledgerDocsMissing) { panel.innerHTML = C.msgCard('장부 원본 준비 중', '보관함 표가 아직 없습니다(SQL 20261227_1400 실행 전).'); return; }
    if (!weeks.length) { panel.innerHTML = C.msgCard('아직 시작하지 않은 회계 기수입니다', '위 「회계 기수」에서 다른 기수를 골라 주세요.'); return; }
    if (weeks.indexOf(st.sun) < 0) st.sun = weeks[0];
    var by = {}, nFile = 0, nWeek = 0, nHid = 0;
    all.forEach(function (d) {
      if (weeks.indexOf(d.week_sunday) < 0) return;
      if (d.hidden) { nHid++; if (!st.hidden) return; }
      else { nFile++; if (!(by[d.week_sunday] || []).some(function (x) { return !x.hidden; })) nWeek++; }
      (by[d.week_sunday] = by[d.week_sunday] || []).push(d);
    });
    function opts(sel) { return weeks.map(function (s) { return '<option value="' + s + '"' + (s === sel ? ' selected' : '') + '>' + weekFull(s) + '</option>'; }).join(''); }
    function b(act, id, label) { return '<button type="button" class="btn btn-line ld-b" data-' + act + '="' + id + '">' + label + '</button>'; }
    function fileRow(d) {
      return '<div class="ld-f' + (d.hidden ? ' off' : '') + '"><button type="button" class="ld-nm" data-open="' + d.id + '" title="새 창에서 보기">' + esc(d.file_name) + '</button>' +
        '<small>' + sizeText(d.file_size) + ' · ' + esc(d.uploaded_name || '') + ' ' + esc(md(ymd(new Date(d.uploaded_at)))) + ' 올림' + (d.hidden ? ' · ' + esc(d.updated_name || '') + ' 뺌' : '') + '</small>' +
        '<span class="ld-acts">' + (d.hidden ? b('back', d.id, '되돌리기') : b('open', d.id, '보기') + b('down', d.id, '내려받기') + b('move', d.id, '주 바꾸기') + b('hide', d.id, '빼기')) + '</span></div>';
    }
    var html = '<div class="fin-card"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b style="font-size:1.05rem">장부 원본 올리기</b>' +
      '<button type="button" class="btn btn-line" data-w="1" style="padding:2px 9px" title="앞 주" aria-label="앞 주">◀</button>' +
      '<select id="ld_week" aria-label="올릴 주" style="max-width:100%">' + opts(st.sun) + '</select>' +
      '<button type="button" class="btn btn-line" data-w="-1" style="padding:2px 9px" title="다음 주" aria-label="다음 주">▶</button></div>' +
      '<div class="ld-drop" id="ld_drop" role="button" tabindex="0"><b>PDF를 여기에 끌어다 놓으세요</b><span>' + weekFull(st.sun) + '에 들어갑니다. 눌러서 파일을 골라도 되고, 여러 개를 한 번에 올려도 됩니다.</span></div>' +
      '<input type="file" id="ld_file" accept="application/pdf,.pdf" multiple hidden>' +
      '<div id="ld_jobs" aria-live="polite">' + jobsHTML(C) + '</div>' +
      st.notes.map(function (n) { return '<p class="ld-note' + (n.bad ? ' bad' : '') + '">' + esc(n.t) + '</p>'; }).join('') + '</div>';
    html += '<div class="fin-card"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><b style="font-size:1.05rem">주차별 장부 원본</b>' +
      '<span style="color:#777673;font-size:.88rem">' + weeks.length + '주 가운데 ' + nWeek + '주 · 파일 ' + nFile + '개</span>' +
      (nHid ? '<label style="margin-left:auto;font-size:.85rem"><input type="checkbox" id="ld_hid"' + (st.hidden ? ' checked' : '') + ' style="width:auto"> 뺀 파일 보기 (' + nHid + ')</label>' : '') + '</div>';
    var mon = '';
    weeks.forEach(function (s) {
      var m = s.slice(0, 7);
      if (m !== mon) { mon = m; html += '<div class="ld-month">' + Number(m.slice(0, 4)) + '년 ' + Number(m.slice(5)) + '월</div>'; }
      html += '<div class="ld-week" data-week="' + s + '"><div class="ld-w"><b>' + weekName(s) + '</b><small>' + md(s) + ' 주일 ~ ' + md(addDays(s, 6)) + '</small></div><div class="ld-fs">' +
        ((by[s] || []).map(fileRow).join('') || '<span class="ld-none">아직 없음</span>') + '</div>' + b('pick', s, '올리기') + '</div>';
    });
    panel.innerHTML = html + '</div>';

    var q = function (x) { return panel.querySelector(x); }, inp = q('#ld_file'), drop = q('#ld_drop'), target = st.sun;
    function pick(s) { target = s; inp.click(); }
    function byId(id) { return all.filter(function (d) { return String(d.id) === String(id); })[0]; }
    function save(id, patch, msg) {
      return C.call('updateLedgerDoc', { id: id, row: patch }).then(function () { st.notes = []; note(msg); return refresh(C); })
        .catch(function (e) { alert('바꾸지 못했습니다: ' + errText(e)); });
    }
    q('#ld_week').onchange = function (e) { st.sun = e.target.value; draw(panel, C); };
    if (q('#ld_hid')) q('#ld_hid').onchange = function (e) { st.hidden = e.target.checked; draw(panel, C); };
    drop.onclick = function () { pick(st.sun); };
    drop.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(st.sun); } };
    inp.onchange = function () { putFiles(C, inp.files, target); };
    dropOn(drop, function (fs) { putFiles(C, fs, st.sun); });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-week]'), function (r) { dropOn(r, function (fs) { putFiles(C, fs, r.getAttribute('data-week')); }); });
    panel.onclick = function (e) {
      var t = e.target.closest && e.target.closest('button'); if (!t) return;
      var g = function (k) { return t.getAttribute('data-' + k); }, d;
      if (g('w')) { var i = weeks.indexOf(st.sun) + Number(g('w')); if (weeks[i]) { st.sun = weeks[i]; draw(panel, C); } }
      else if (g('pick')) pick(g('pick'));
      else if (g('open')) openDoc(byId(g('open')));
      else if (g('down')) openDoc(byId(g('down')), true);
      else if (g('back')) { d = byId(g('back')); save(d.id, { hidden: false }, '「' + d.file_name + '」을 되돌렸습니다.'); }
      else if (g('hide')) { d = byId(g('hide')); if (confirm('「' + d.file_name + '」을 목록에서 뺄까요?\n파일은 지워지지 않고 「뺀 파일 보기」에서 되돌릴 수 있습니다.')) save(d.id, { hidden: true }, '「' + d.file_name + '」을 뺐습니다. 「뺀 파일 보기」에서 되돌릴 수 있습니다.'); }
      else if (g('move')) {
        d = byId(g('move'));
        var box = t.parentNode;
        box.innerHTML = '<select aria-label="옮길 주">' + opts(d.week_sunday) + '</select>' + b('cancel', d.id, '그만');
        var sel = box.querySelector('select'); sel.focus();
        sel.onchange = function () { save(d.id, { week_sunday: sel.value }, '「' + d.file_name + '」을 ' + weekFull(sel.value) + '로 옮겼습니다.'); };
      }
      else if (g('cancel')) draw(panel, C);
    };
  }

  return { render: render, _put: putFiles, _weekFull: weekFull };
})();
