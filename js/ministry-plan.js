/* ministry-plan.js — 목회행정 매니저 > 목회 계획 (관리자 전용, 2026-12-28 담임목사 "목회 계획 캘린더를 만들어주세요")
 *  · 달력(한 달) / 한 해 보기, 분류로 가려 보기, 계획 더하기 · 고치기 · 지우기
 *  · 「여러 계획 넣기」: 요람의 목회 계획표처럼 한 줄에 하나씩 적어 한꺼번에 넣는다(날짜와 제목이 같은 것은 건너뛴다)
 *  · 날짜가 정해지지 않은 계획은 달만 적어 두고 그 달 달력 위에 따로 보인다
 *  · 자료: church_settings 의 'ministry_plan' 한 줄(관리자만 읽고 쓴다) = { items: [{ id, d, e, m, c, t, w, n }] }
 *      d 날짜 · e 끝나는 날(이어지는 계획만) · m 달(날짜가 없을 때, 'YYYY-MM') · c 분류 · t 제목 · w 대상 · n 메모
 *    다른 화면에서 먼저 고쳤으면 덮어쓰지 않고 다시 불러온다(updated_at 으로 견준다).
 *  · 설교와 예배 일정은 설교관리 · 예배매니저의 달력에 있다. 여기에는 한 해 목회 계획만 둔다.
 *  affairs.js 의 '목회 계획' 탭이 WPCMinistryPlan.render(panel, { api, esc, msgCard, pushBackClose }) 로 부른다.
 */
window.WPCMinistryPlan = (function () {
  'use strict';
  var KEY = 'ministry_plan';
  var CATS = [['예배 · 절기', '#8A4B3A'], ['설교 주제', '#6A5A8C'], ['교육', '#3F6B5C'], ['심방 · 기도', '#9A7B3C'], ['교제 · 섬김', '#4F6F93'], ['회의 · 행정', '#5F5E5B'], ['대외 사역', '#8C5A74'], ['기타', '#8A8A86']];
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var CSS =
    '.mp2-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}' +
    '.mp2-acts{display:flex;flex-wrap:wrap;gap:6px}' +
    '.mp2-acts .btn,.mp2-dlg .btn{padding:8px 14px;font-size:.86rem}' +
    '.mp2-seg{display:inline-flex;border:1px solid #DAD9D6;border-radius:3px;overflow:hidden}' +
    '.mp2-seg button{background:#fff;border:0;padding:8px 14px;font:inherit;font-size:.86rem;cursor:pointer;color:#565552}' +
    '.mp2-seg button[aria-pressed=true]{background:#111;color:#fff}' +
    '.mp2-cats{display:flex;flex-wrap:wrap;gap:6px;padding:0 24px 18px}' +
    '.mp2-cat{display:inline-flex;align-items:center;gap:6px;border:1px solid #E1E0DD;border-radius:2px;background:#fff;padding:5px 10px;font:inherit;font-size:.8rem;color:#3A3936;cursor:pointer}' +
    '.mp2-cat i{width:9px;height:9px;border-radius:50%;background:var(--c)}' +
    '.mp2-cat[aria-pressed=false]{color:#8A8A86;background:#F7F6F3;text-decoration:line-through}.mp2-cat[aria-pressed=false] i{opacity:.35}' +
    '.mp2-side{border-top:1px solid #F4F3F0;padding:14px 24px}.mp2-side h4{margin:0 0 8px;font-size:.84rem;font-weight:700;color:#3A3936}' +
    '.mp2-row{display:flex;gap:12px;align-items:baseline;width:100%;text-align:left;border:0;border-left:3px solid var(--c);background:none;padding:7px 10px;margin:0 0 4px;font:inherit;font-size:.92rem;cursor:pointer;color:#22211F}' +
    '.mp2-row:hover{background:#FAF9F6}.mp2-row .d{flex:none;min-width:8.6em;color:#62615E;font-size:.84rem;font-variant-numeric:tabular-nums}.mp2-row .t{flex:1;min-width:0;word-break:keep-all}.mp2-row small{color:#73726F;font-size:.8rem}' +
    '.mp2-month{margin-bottom:22px}.mp2-month h3{margin:0 0 8px;font-size:1.05rem;padding-bottom:6px;border-bottom:1px solid #E6E5E1}' +
    '.mp2-ov{position:fixed;inset:0;background:rgba(20,19,17,.45);z-index:9500;display:flex;align-items:flex-start;justify-content:center;padding:5vh 14px;overflow:auto}' +
    '.mp2-dlg{background:#fff;border-radius:4px;padding:22px;width:100%;max-width:560px}.mp2-dlg h3{margin:0 0 14px;font-size:1.1rem}' +
    '.mp2-f{display:grid;grid-template-columns:1fr 1fr;gap:12px}.mp2-f .w{grid-column:1/-1}' +
    '.mp2-foot{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;align-items:center}.mp2-foot .x{margin-left:auto}' +
    '.mp2-msg{font-size:.86rem;margin:10px 0 0;min-height:1.3em;color:#3A3936;white-space:pre-line}.mp2-msg.bad{color:#A33A2A}' +
    '@media(max-width:700px){.mp2-cats,.mp2-side{padding-left:16px;padding-right:16px}.mp2-f{grid-template-columns:1fr}.mp2-row{flex-direction:column;gap:1px}}';

  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function day(s) { return new Date(s + 'T00:00:00'); }
  function real(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(day(s)) && ymd(day(s)) === s; }
  function span(x) { return x.e ? Math.round((day(x.e) - day(x.d)) / 864e5) + 1 : 1; }
  function color(c) { for (var i = 0; i < CATS.length; i++) if (CATS[i][0] === c) return CATS[i][1]; return '#8A8A86'; }
  function short(s) { var d = day(s); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + WD[d.getDay()] + ')'; }
  function when(x) { return !x.d ? '날짜 정하기 전' : x.e ? short(x.d) + ' ~ ' + short(x.e) : short(x.d); }
  function order(a, b) { var x = a.d || a.m + '-99', y = b.d || b.m + '-99'; return x < y ? -1 : x > y ? 1 : 0; }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* 한 줄 읽기: 날짜 | 분류 | 제목 | 대상 | 메모 — 날짜는 2027-01-03 · 2027-01-10~2027-02-06 · 2027-06(날짜를 정하기 전) */
  function parse(text) {
    var out = [], bad = [];
    String(text || '').split(/\r?\n/).forEach(function (ln, i) {
      if (!ln.trim()) return;
      var p = ln.split(ln.indexOf('\t') >= 0 ? '\t' : '|').map(function (s) { return s.trim(); });
      var m = p[0].match(/^(\d{4}-\d{2})(-\d{2})?(?:\s*~\s*(\d{4}-\d{2}-\d{2}))?$/), x = null;
      if (m && p[2] && CATS.some(function (c) { return c[0] === p[1]; })) {
        if (m[2]) { if (real(m[1] + m[2]) && (!m[3] || (real(m[3]) && m[3] >= m[1] + m[2]))) { x = { d: m[1] + m[2] }; if (m[3] && m[3] !== x.d) x.e = m[3]; } }
        else if (!m[3] && real(m[1] + '-01')) x = { m: m[1] };
      }
      if (!x) { bad.push(i + 1); return; }
      x.id = newId(); x.c = p[1]; x.t = p[2]; if (p[3]) x.w = p[3]; if (p[4]) x.n = p[4];
      out.push(x);
    });
    return { items: out, bad: bad };
  }

  function render(panel, ctx) {
    var api = ctx.api, esc = ctx.esc, items = [], at = null, off = {}, view = 'month', now = new Date(), Y = now.getFullYear(), M = now.getMonth();
    if (!document.getElementById('mp2Css')) { var st = document.createElement('style'); st.id = 'mp2Css'; st.textContent = CSS; document.head.appendChild(st); }
    panel.innerHTML = ctx.msgCard('목회 계획', '불러오는 중…');
    function alive() { return document.body.contains(panel); }
    function load() {
      return api('GET', 'church_settings?key=eq.' + KEY + '&select=data,updated_at').then(function (r) {
        r = (r || [])[0]; items = (r && r.data && Array.isArray(r.data.items) ? r.data.items : []).slice().sort(order); at = r ? r.updated_at : null;
      });
    }
    /* 저장: 읽은 뒤로 아무도 고치지 않았을 때만 */
    function save(next) {
      next = next.slice().sort(order);
      var body = { key: KEY, data: { items: next }, updated_at: new Date().toISOString() };
      return (at ? api('PATCH', 'church_settings?key=eq.' + KEY + '&updated_at=eq.' + encodeURIComponent(at), body, 'return=representation') : api('POST', 'church_settings', body, 'return=representation')).then(function (r) {
        if (!r || !r.length) throw new Error('stale');
        items = next; at = r[0].updated_at; draw();
      }).catch(function (e) {
        if (!/stale|23505|duplicate/.test(e.message)) throw new Error('저장하지 못했습니다. 잠시 뒤 다시 눌러 주십시오.');
        return load().then(function () { draw(); throw new Error('다른 화면에서 먼저 고친 내용이 있어 새로 불러왔습니다. 확인하고 다시 저장해 주십시오.'); });
      });
    }
    function shown() { return items.filter(function (x) { return !off[x.c]; }); }
    function rowHTML(x) {
      return '<button type="button" class="mp2-row" data-id="' + esc(x.id) + '" style="--c:' + color(x.c) + '"><span class="d">' + when(x) + '</span><span class="t">' + esc(x.t) + (x.w || x.n ? ' <small>' + esc([x.w, x.n].filter(Boolean).join(' · ')) + '</small>' : '') + '</span></button>';
    }
    function monthHTML() {
      var ym = Y + '-' + p2(M + 1), first = ym + '-01', n = new Date(Y, M + 1, 0).getDate(), last = ym + '-' + p2(n), lead = new Date(Y, M, 1).getDay(), prev = new Date(Y, M, 0).getDate(), today = ymd(new Date()), by = {}, long = [], un = [];
      shown().forEach(function (x) {
        if (!x.d) { if (x.m === ym) un.push(x); return; }
        if (x.d > last || (x.e || x.d) < first) return;
        if (span(x) > 7) { long.push(x); if (x.d >= first) (by[x.d] = by[x.d] || []).push(x); return; }   // 긴 일정은 시작하는 날과 달력 위에만
        for (var d = day(x.d), z = x.e || x.d; ymd(d) <= z; d.setDate(d.getDate() + 1)) { var k = ymd(d); if (k >= first && k <= last) (by[k] = by[k] || []).push(x); }
      });
      var h = (long.length ? '<div class="mp2-side"><h4>이어지는 계획</h4>' + long.map(rowHTML).join('') + '</div>' : '') +
        (un.length ? '<div class="mp2-side"><h4>날짜를 정하기 전</h4>' + un.map(rowHTML).join('') + '</div>' : '') +
        '<div class="cal-grid">' + WD.map(function (w, i) { return '<div class="cal-wd" data-dow="' + i + '">' + w + '</div>'; }).join('');
      for (var b = 0; b < lead; b++) h += '<div class="cal-pad" aria-hidden="true"><span>' + (prev - lead + b + 1) + '</span></div>';
      for (var i = 1; i <= n; i++) {
        var ds = ym + '-' + p2(i), list = by[ds] || [];
        h += '<div class="cal-day' + (ds === today ? ' is-today' : '') + (!list.length && ds !== today ? ' cal-empty' : '') + '" data-date="' + ds + '" data-dow="' + day(ds).getDay() + '">' +
          '<button type="button" class="cal-date-btn" aria-label="' + short(ds) + ' 계획 더하기"><span class="cal-date-num">' + i + '</span><span class="cal-dw">' + short(ds) + '</span>' + (ds === today ? '<span class="cal-today-tag">오늘</span>' : '') + '<span class="cal-add" aria-hidden="true">＋</span></button>' +
          '<div class="cal-events">' + list.map(function (x) {
            return '<button type="button" class="cal-item" data-id="' + esc(x.id) + '" style="--service-color:' + color(x.c) + '" title="' + esc(when(x) + ' · ' + x.t + (x.w ? ' · ' + x.w : '') + (x.n ? ' · ' + x.n : '')) + '"><span class="cal-service">' + esc(x.c) + '</span><strong class="cal-event-title">' + esc(x.t) + '</strong>' + (x.w ? '<span class="cal-scripture">' + esc(x.w) + '</span>' : '') + '</button>';
          }).join('') + '</div></div>';
      }
      for (var t = 1, tail = (7 - (lead + n) % 7) % 7; t <= tail; t++) h += '<div class="cal-pad" aria-hidden="true"><span>' + t + '</span></div>';
      return h + '</div>';
    }
    function yearHTML() {
      var by = {}; shown().forEach(function (x) { var k = x.d ? x.d.slice(0, 7) : x.m; if (k.slice(0, 4) === String(Y)) (by[k] = by[k] || []).push(x); });
      var ks = Object.keys(by).sort();
      return '<div class="mp2-side">' + (ks.length ? ks.map(function (k) { return '<section class="mp2-month"><h3>' + Number(k.slice(5)) + '월</h3>' + by[k].map(rowHTML).join('') + '</section>'; }).join('') : '<p style="margin:0;color:#73726F">' + Y + '년에 넣은 계획이 없습니다.</p>') + '</div>';
    }
    function draw() {
      if (!alive()) return;
      var used = {}; items.forEach(function (x) { used[x.c] = 1; });
      panel.innerHTML = '<div class="fin-card mp2-bar"><div><b style="font-size:1.08rem">목회 계획</b><div style="font-size:.84rem;color:#73726F;margin-top:4px">날짜를 누르면 계획을 더하고, 계획을 누르면 고칠 수 있습니다. 관리자만 봅니다.</div></div>' +
        '<div class="mp2-acts"><button type="button" class="btn btn-line" data-a="bulk">여러 계획 넣기</button><button type="button" class="btn btn-solid" data-a="add">계획 더하기</button></div></div>' +
        '<section class="fin-card sm-calendar" style="padding:0;overflow:hidden" aria-label="목회 계획"><div class="cal-toolbar"><div class="cal-month-nav"><h3>' + Y + '년' + (view === 'month' ? ' <strong>' + (M + 1) + '월</strong>' : '') + '</h3><div class="cal-nav-buttons">' +
        '<button type="button" class="btn btn-line" data-a="prev" aria-label="' + (view === 'month' ? '이전 달' : '지난해') + '">‹</button><button type="button" class="btn btn-line" data-a="today">오늘</button><button type="button" class="btn btn-line" data-a="next" aria-label="' + (view === 'month' ? '다음 달' : '다음 해') + '">›</button></div></div>' +
        '<div class="mp2-seg" role="group" aria-label="보기"><button type="button" data-v="month" aria-pressed="' + (view === 'month') + '">한 달</button><button type="button" data-v="year" aria-pressed="' + (view === 'year') + '">한 해</button></div></div>' +
        '<div class="mp2-cats" role="group" aria-label="보일 분류">' + CATS.filter(function (c) { return used[c[0]]; }).map(function (c) { return '<button type="button" class="mp2-cat" data-c="' + esc(c[0]) + '" aria-pressed="' + !off[c[0]] + '" style="--c:' + c[1] + '"><i aria-hidden="true"></i>' + esc(c[0]) + '</button>'; }).join('') + '</div>' +
        (view === 'month' ? monthHTML() : yearHTML()) + '</section>';
    }
    function step(n) { if (view === 'year') { Y += n; return; } var d = new Date(Y, M + n, 1); Y = d.getFullYear(); M = d.getMonth(); }
    panel.onclick = function (e) {
      var q = function (s) { return e.target.closest(s); }, b;
      if ((b = q('[data-a]'))) {
        var a = b.dataset.a;
        if (a === 'add') return edit(null); if (a === 'bulk') return bulk();
        if (a === 'today') { Y = new Date().getFullYear(); M = new Date().getMonth(); } else step(a === 'next' ? 1 : -1);
        draw(); var f = panel.querySelector('[data-a="' + a + '"]'); if (f) f.focus(); return;
      }
      if ((b = q('[data-v]'))) { view = b.dataset.v; draw(); return; }
      if ((b = q('[data-c]'))) { off[b.dataset.c] = !off[b.dataset.c]; draw(); return; }
      if ((b = q('[data-id]'))) { edit(items.filter(function (x) { return x.id === b.dataset.id; })[0]); return; }
      if ((b = q('[data-date]'))) edit(null, b.dataset.date);
    };
    /* 창: 뒤로 가기 · Esc · 바깥 누르기로 닫힌다 */
    function dialog(title, html) {
      var was = document.activeElement, ov = document.createElement('div');
      ov.className = 'mp2-ov'; ov.innerHTML = '<form class="mp2-dlg" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" novalidate><h3>' + esc(title) + '</h3>' + html + '<p class="mp2-msg" role="status"></p></form>';
      document.body.appendChild(ov);
      var close = ctx.pushBackClose(function () { ov.remove(); document.removeEventListener('keydown', key); if (was && document.body.contains(was)) was.focus(); });
      function key(e) { if (e.key === 'Escape') close(); }
      document.addEventListener('keydown', key);
      ov.onmousedown = function (e) { if (e.target === ov) close(); };
      var form = ov.firstChild, msg = form.querySelector('.mp2-msg');
      return { form: form, close: close, say: function (t, bad) { msg.textContent = t; msg.className = 'mp2-msg' + (bad ? ' bad' : ''); } };
    }
    function busy(form, on) { Array.prototype.forEach.call(form.querySelectorAll('button'), function (b) { b.disabled = on; }); }
    function edit(x, date) {
      var v = x || { d: date || '', c: CATS[0][0] };
      var D = dialog(x ? '계획 고치기' : '계획 더하기', '<div class="mp2-f">' +
        '<div class="af-field w"><label for="mp2t">제목</label><input id="mp2t" name="t" maxlength="120" value="' + esc(v.t || '') + '"></div>' +
        '<div class="af-field"><label for="mp2d">날짜</label><input id="mp2d" name="d" type="date" value="' + esc(v.d || '') + '"></div>' +
        '<div class="af-field"><label for="mp2e">끝나는 날 (이어질 때만)</label><input id="mp2e" name="e" type="date" value="' + esc(v.e || '') + '"></div>' +
        '<div class="af-field w"><label for="mp2m">날짜를 정하기 전이면 달만</label><input id="mp2m" name="m" type="month" placeholder="2027-06" value="' + esc(v.m || '') + '"></div>' +
        '<div class="af-field"><label for="mp2c">분류</label><select id="mp2c" name="c">' + CATS.map(function (c) { return '<option' + (c[0] === v.c ? ' selected' : '') + '>' + esc(c[0]) + '</option>'; }).join('') + '</select></div>' +
        '<div class="af-field"><label for="mp2w">대상</label><input id="mp2w" name="w" maxlength="40" value="' + esc(v.w || '') + '"></div>' +
        '<div class="af-field w"><label for="mp2n">메모</label><textarea id="mp2n" name="n" maxlength="500">' + esc(v.n || '') + '</textarea></div></div>' +
        '<div class="mp2-foot"><button type="submit" class="btn btn-solid">저장</button><button type="button" class="btn btn-line" data-x="close">닫기</button>' + (x ? '<button type="button" class="btn btn-line x" data-x="del">지우기</button>' : '') + '</div>');
      var f = D.form, el = f.elements;
      if (!x) el.t.focus();
      function run(next) { busy(f, true); D.say('저장하는 중…'); save(next).then(D.close).catch(function (e) { busy(f, false); D.say(e.message, true); }); }
      f.querySelector('[data-x=close]').onclick = D.close;
      if (x) f.querySelector('[data-x=del]').onclick = function () { if (confirm('「' + x.t + '」 계획을 지울까요?')) run(items.filter(function (y) { return y.id !== x.id; })); };
      f.onsubmit = function (ev) {
        ev.preventDefault();
        var g = function (k) { return el[k].value.trim(); }, o = { id: x ? x.id : newId(), c: g('c'), t: g('t') };
        if (!o.t) { D.say('제목을 적어 주십시오.', true); el.t.focus(); return; }
        if (g('d')) { o.d = g('d'); if (g('e') && g('e') !== o.d) { if (g('e') < o.d) { D.say('끝나는 날이 시작하는 날보다 앞섭니다.', true); el.e.focus(); return; } o.e = g('e'); } }
        else if (/^\d{4}-\d{2}$/.test(g('m')) && real(g('m') + '-01')) o.m = g('m');
        else { D.say('날짜를 고르거나, 정하기 전이면 달을 골라 주십시오.', true); el.d.focus(); return; }
        if (g('w')) o.w = g('w'); if (g('n')) o.n = g('n');
        run(items.filter(function (y) { return y.id !== o.id; }).concat([o]));
      };
    }
    function bulk() {
      var D = dialog('여러 계획 넣기', '<p style="margin:0 0 10px;font-size:.88rem;line-height:1.7;color:#565552">한 줄에 하나씩 「날짜 | 분류 | 제목 | 대상 | 메모」로 적습니다. 대상과 메모는 비워도 됩니다.<br>날짜는 2027-01-03, 이어지면 2027-01-10~2027-02-06, 정하기 전이면 2027-06처럼 적습니다.<br>분류: ' + CATS.map(function (c) { return esc(c[0]); }).join(', ') + '</p>' +
        '<div class="af-field"><label for="mp2b">계획</label><textarea id="mp2b" name="b" style="min-height:240px;font-size:.88rem" placeholder="2027-01-03 | 예배 · 절기 | 신년감사예배 | 전교인"></textarea></div>' +
        '<div class="mp2-foot"><button type="submit" class="btn btn-solid">넣기</button><button type="button" class="btn btn-line" data-x="close">닫기</button></div>');
      var f = D.form; f.elements.b.focus();
      f.querySelector('[data-x=close]').onclick = D.close;
      f.onsubmit = function (ev) {
        ev.preventDefault();
        var r = parse(f.elements.b.value), have = {}, add = [];
        if (r.bad.length) { D.say('읽지 못한 줄이 있어 아직 넣지 않았습니다: ' + r.bad.slice(0, 12).join(', ') + '번째 줄' + (r.bad.length > 12 ? ' 밖에 ' + (r.bad.length - 12) + '줄' : ''), true); return; }
        function k(x) { return (x.d || x.m) + '|' + x.t; }
        items.forEach(function (x) { have[k(x)] = 1; });
        r.items.forEach(function (x) { if (!have[k(x)]) { have[k(x)] = 1; add.push(x); } });
        if (!add.length) { D.say(r.items.length ? '모두 이미 들어 있는 계획입니다.' : '계획을 적어 주십시오.', true); return; }
        busy(f, true); D.say('넣는 중…');
        save(items.concat(add)).then(function () {
          busy(f, false); f.elements.b.value = '';
          D.say(add.length + '건을 넣었습니다.' + (r.items.length > add.length ? ' 이미 있던 ' + (r.items.length - add.length) + '건은 건너뛰었습니다.' : ''));
        }).catch(function (e) { busy(f, false); D.say(e.message, true); });
      };
    }
    load().then(draw).catch(function () { if (alive()) panel.innerHTML = ctx.msgCard('목회 계획을 불러오지 못했습니다', '잠시 뒤에 다시 열어 주십시오.'); });
  }
  return { render: render, parse: parse };
})();
