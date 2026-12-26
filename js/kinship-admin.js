/* kinship-admin.js — 교적관리 「가계도」: 사람을 찾아 부모 · 부부 · 자녀를 잇고 끊는다 (2026-12-26 담임목사 "가계도는 별개 입니다")
 *  · supabase/20261226_2200_kinship.sql 의 kin_* 함수만 부른다. 세대주 · 관계 · 분가(「가족관계」)는 고치지 않는다.
 *  · 그림은 js/kinship-terms.js · kinship.js · kinship-tree.js 가 그린다. 그분이 대시보드에서 볼 것과 같은 묶음이다.
 *  WPKinAdmin.mount(칸)
 *  WPKinAdmin.show(칸, 'g12', 이름)   그분의 가계도 그림만(「가족관계」 오른쪽)
 *  WPKinAdmin.open('g12', 이름)       「가계도」 탭을 그분으로 연다
 *  WPKinAdmin.follow([교적ID …])      방금 고친 분들의 분명한 관계(교적에서 채우기와 같은 규칙)를 가계도에 잇는다 → 이은 수
 */
(function () {
  'use strict';
  var PK = { birth: '친', adopted: '양', step: '새' }, CK = { married: '혼인', divorced: '이혼', widowed: '사별' };
  var ROLE = { parent: '부모', spouse: '부부', child: '자녀' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rpc(fn, body) {
    return fetch(window.SUPABASE_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + WPF.token(), 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
        if (r.ok) return j;
        var e = new Error(j && j.code === 'P0001' && j.message ? j.message : r.status === 404 ? '아직 준비되지 않았습니다.' : r.status === 401 ? '다시 로그인해 주세요.' : r.status === 403 ? '교적을 고칠 수 있는 분만 쓸 수 있습니다.' : '처리하지 못했습니다. 다시 눌러 주세요.');
        e.missing = r.status === 404; throw e;
      });
    }, function () { throw new Error('인터넷 연결을 확인해 주세요.'); });
  }

  var CSS = '.ka [hidden],.ka-dlg [hidden]{display:none!important}.ka-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.ka-row>.ka-grow{flex:1 1 220px;min-width:0}' +
    '.ka .btn,.ka-dlg .btn{min-height:40px;padding:7px 14px;font-size:.88rem}' +
    '.ka-in{display:block;width:100%;min-height:40px;padding:8px 10px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;font-size:1rem;background:#fff;color:#111;box-sizing:border-box}' +
    '.ka-find{position:relative}.ka-list{list-style:none;margin:4px 0 0;padding:0;border:1px solid #D9D8D5;border-radius:2px;background:#fff;max-height:264px;overflow:auto;overscroll-behavior:contain}' +
    '.ka-pop{position:absolute;left:0;right:0;top:100%;z-index:30}.ka-list li{padding:10px 12px;min-height:44px;box-sizing:border-box;cursor:pointer;font-size:.94rem}.ka-list li[aria-selected=true],.ka-list li:hover{background:#F4F3F0}.ka-list li.ka-none{cursor:default;color:#6F6E6B;background:none}' +
    '.ka-sub{color:#6F6E6B;font-size:.84rem;margin-left:6px}.ka-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px;margin-top:14px}' +
    '.ka-col h4{margin:0;font-size:.94rem}.ka-colh{display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid #111;padding-bottom:6px}' +
    '.ka-p{display:flex;align-items:center;gap:4px;border-bottom:1px solid #ECEBE8;padding:4px 0}.ka-p>button.ka-name{flex:1;min-width:0;text-align:left;overflow-wrap:anywhere}' +
    '.ka-t{border:0;background:none;font:inherit;font-size:.9rem;min-height:40px;padding:6px 8px;color:#111;cursor:pointer;border-radius:2px}.ka-t:hover{background:#F4F3F0}.ka-t.ka-un{text-decoration:underline;text-underline-offset:3px;font-size:.84rem}' +
    '.ka :focus-visible,.ka-dlg :focus-visible{outline:2px solid #111;outline-offset:1px}.ka-err{color:#A33A2A;font-size:.88rem;margin:8px 0 0}.ka-err:empty{display:none}' +
    '.ka-ov{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:10010;padding:24px 12px;overflow:auto;overscroll-behavior:contain;box-sizing:border-box}' +
    '.ka-dlg{background:#fff;color:#111;border-radius:2px;width:100%;max-width:460px;margin:auto;padding:18px;box-sizing:border-box}.ka-dlg.ka-wide{max-width:680px}.ka-dh{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.ka-dh h3{margin:0;font-size:1.05rem}.ka-x{border:0;background:none;font-size:1.4rem;line-height:1;width:40px;height:40px;cursor:pointer;color:#111}' +
    '.ka-f{display:block;margin-bottom:12px;font-size:.84rem;color:#555}.ka-f .ka-in{margin-top:4px}.ka-ck{display:flex;align-items:center;gap:8px;min-height:40px;font-size:.94rem;cursor:pointer}.ka-ck input{width:18px;height:18px}.ka-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}' +
    '.ka-item{display:flex;align-items:center;gap:6px;border-bottom:1px solid #ECEBE8;padding:6px 0;font-size:.92rem}.ka-item>button{flex:none}.ka-item>span:first-child{flex:1 1 0;min-width:0;overflow-wrap:anywhere}.ka-sure{max-height:42vh;overflow:auto;overscroll-behavior:contain;margin-top:8px}.ka-h{margin:18px 0 4px;font-size:.94rem}' +
    '.ka-list li[aria-checked]{display:flex;align-items:center;gap:8px}.ka-list li[aria-checked]>span:first-child{flex:1 1 0;min-width:0;overflow-wrap:anywhere}' +
    '.ka-box{flex:none;width:20px;height:20px;border:1px solid #8A8986;border-radius:2px;background:#fff;box-sizing:border-box;position:relative}li[aria-checked=true]>.ka-box{background:#111;border-color:#111}li[aria-checked=true]>.ka-box::after{content:"";position:absolute;left:6px;top:2px;width:5px;height:10px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}.ka-list li[aria-disabled=true]{cursor:default;opacity:.5}' +
    '.ka-got{list-style:none;margin:0 0 12px;padding:0}.ka-got li{display:flex;align-items:center;gap:6px;border-bottom:1px solid #ECEBE8;padding:2px 0;font-size:.94rem}.ka-got li>span{flex:1 1 0;min-width:0;overflow-wrap:anywhere}' +
    '.ka-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#111;color:#fff;padding:11px 18px;border-radius:2px;font-size:.92rem;z-index:10020;max-width:calc(100vw - 32px);box-sizing:border-box}';

  /* ── 알림 한 개 ── */
  var toastT;
  function toast(t) {
    var e = document.getElementById('kaToast'); if (!e) { e = document.createElement('div'); e.id = 'kaToast'; e.className = 'ka-toast'; e.setAttribute('role', 'status'); document.body.appendChild(e); }
    e.textContent = t; clearTimeout(toastT); toastT = setTimeout(function () { e.remove(); }, 2600);
  }
  /* ── 창: 배경에서 누르고 뗐을 때만 닫힘 · 맨 위 창만 Esc · 배경 스크롤 잠금 · 초점 가두기와 되돌리기 ── */
  var stack = [], keep = ['', ''];
  function dialog(title, html, opt) {
    opt = opt || {};
    var from = document.activeElement, ov = document.createElement('div'), down = false, d = { busy: false, dirty: function () { return false; } };
    ov.className = 'ka-ov';
    ov.innerHTML = '<div class="ka-dlg' + (opt.wide ? ' ka-wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" tabindex="-1"><div class="ka-dh"><h3>' + esc(title) + '</h3><button type="button" class="ka-x" aria-label="닫기">×</button></div><div class="ka-body">' + html + '</div></div>';
    if (!stack.length) { var bs = document.body.style, bar = window.innerWidth - document.documentElement.clientWidth; keep = [bs.overflow, bs.paddingRight]; bs.overflow = 'hidden'; if (bar > 0 && bar < 40) bs.paddingRight = bar + 'px'; }
    document.body.appendChild(ov); stack.push(d);
    d.el = ov.firstChild; d.body = ov.querySelector('.ka-body');
    d.close = function (v) {
      if (stack.indexOf(d) < 0) return; stack.splice(stack.indexOf(d), 1); ov.remove(); document.removeEventListener('keydown', key, true);
      if (!stack.length) { document.body.style.overflow = keep[0]; document.body.style.paddingRight = keep[1]; }
      if (from && from.isConnected && from.focus) from.focus(); if (opt.onClose) opt.onClose(v);
    };
    d.ask = function () {
      if (d.busy || stack[stack.length - 1] !== d) return;
      if (d.dirty()) confirmBox('적던 내용을 버릴까요', '버리기', function (c) { c.close(); d.close(); }); else d.close();
    };
    function key(e) {
      if (stack[stack.length - 1] !== d) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); d.ask(); return; }
      if (e.key !== 'Tab') return;
      var f = Array.prototype.filter.call(d.el.querySelectorAll('button,input,select'), function (x) { return !x.disabled && !(x.closest && x.closest('[hidden]')); }), a = document.activeElement;
      if (!f.length) return;
      if (e.shiftKey && (a === f[0] || a === d.el)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } else if (!d.el.contains(a)) { e.preventDefault(); f[0].focus(); }
    }
    document.addEventListener('keydown', key, true);
    ov.addEventListener('mousedown', function (e) { down = e.target === ov; });
    ov.addEventListener('click', function (e) { if (down && e.target === ov) d.ask(); down = false; });
    ov.querySelector('.ka-x').onclick = d.ask;
    /* 보내는 동안 단추를 막아 두 번 보내지 않는다 */
    d.send = function (btn, label, work) {
      if (d.busy) return Promise.resolve(); d.busy = true; var was = btn.textContent, err = d.body.querySelector('.ka-err'); btn.disabled = true; btn.textContent = label; if (err) err.textContent = '';
      return work().then(function (v) { d.busy = false; return v; }, function (e) { d.busy = false; btn.disabled = false; btn.textContent = was; if (err) err.textContent = e.message; else toast(e.message); });
    };
    (d.body.querySelector('input:not([type=hidden]),select') || d.el).focus();
    return d;
  }
  function confirmBox(title, yes, run) {
    var c = dialog(title, '<p class="ka-err" role="alert"></p><div class="ka-foot"><button type="button" class="btn btn-line ka-no">그만두기</button><button type="button" class="btn btn-solid ka-yes">' + esc(yes) + '</button></div>');
    c.body.querySelector('.ka-no').onclick = function () { c.close(); }; c.body.querySelector('.ka-yes').onclick = function () { run(c, this); }; c.body.querySelector('.ka-no').focus();
  }
  /* ── 이름으로 찾기(↑ ↓ Enter). multi = { has, locked } 이면 여러 명을 체크하는 목록 ── */
  var pid = 0;
  function picker(box, list, onPick, pop, multi) {
    var id = 'kaL' + (++pid), hit = [], at = -1, inp = box.querySelector('input'), ul = document.createElement('ul');
    ul.id = id; ul.className = 'ka-list' + (pop ? ' ka-pop' : ''); ul.setAttribute('role', 'listbox'); ul.hidden = true; if (multi) ul.setAttribute('aria-multiselectable', 'true'); box.appendChild(ul);
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-expanded', 'false'); inp.setAttribute('aria-controls', id); inp.setAttribute('autocomplete', 'off');
    function show(on) { ul.hidden = !on; inp.setAttribute('aria-expanded', String(on)); if (!on) inp.removeAttribute('aria-activedescendant'); }
    function mark() { Array.prototype.forEach.call(ul.children, function (li, i) { li.setAttribute('aria-selected', String(i === at)); if (i === at) { inp.setAttribute('aria-activedescendant', li.id); if (li.scrollIntoView) li.scrollIntoView({ block: 'nearest' }); } }); }
    function draw() {
      var q = inp.value.trim().toLowerCase(); if (!q) { show(false); return; }
      hit = list().filter(function (p) { return p.name.toLowerCase().indexOf(q) >= 0; }).slice(0, 40); at = hit.length ? 0 : -1;
      ul.innerHTML = hit.length ? hit.map(function (p, i) {
        if (multi) { var lock = multi.locked(p); return '<li role="option" id="' + id + '-' + i + '" aria-checked="' + (lock || multi.has(p)) + '"' + (lock ? ' aria-disabled="true"' : '') + '><span>' + esc(p.name) + '<span class="ka-sub">' + esc(p.sub) + (lock ? ' · 이어짐' : '') + '</span></span><span class="ka-box"></span></li>'; }
        return '<li role="option" id="' + id + '-' + i + '">' + esc(p.name) + '<span class="ka-sub">' + esc(p.sub) + '</span></li>'; }).join('') : '<li class="ka-none">찾는 이름이 없습니다.</li>';
      show(true); mark();
    }
    function pick(i) {
      if (!hit[i]) return;
      if (!multi) { show(false); onPick(hit[i]); return; }
      if (multi.locked(hit[i])) return; at = i; onPick(hit[i]); recheck(); mark();
    }
    function recheck() { Array.prototype.forEach.call(ul.children, function (li, i) { if (hit[i] && li.hasAttribute('aria-checked')) li.setAttribute('aria-checked', String(multi.locked(hit[i]) || multi.has(hit[i]))); }); }
    inp.addEventListener('input', draw); inp.addEventListener('focus', function () { if (inp.value.trim() && !inp.readOnly) draw(); });
    inp.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (ul.hidden) draw(); else if (hit.length) { at = (at + (e.key === 'ArrowDown' ? 1 : hit.length - 1)) % hit.length; mark(); } e.preventDefault(); }
      else if (e.key === 'Enter') { if (!ul.hidden) { e.preventDefault(); pick(at); } }
      else if (e.key === 'Escape' && !ul.hidden) { e.preventDefault(); e.stopPropagation(); show(false); }
    });
    ul.addEventListener('mousedown', function (e) { e.preventDefault(); });
    ul.addEventListener('click', function (e) { var li = e.target.closest('li'); if (li) pick(Array.prototype.indexOf.call(ul.children, li)); });
    if (!multi) inp.addEventListener('blur', function () { show(false); });   // 체크 목록은 아래 단추를 누르는 사이 닫히면 단추가 밀려 눌리지 않으므로 열어 둔다
    return { recheck: recheck };
  }

  function css() { if (!document.getElementById('ka-css')) { var st = document.createElement('style'); st.id = 'ka-css'; st.textContent = CSS; document.head.appendChild(st); } }
  var want = null;
  function openTab(ref, name) { want = { ref: ref, name: name }; if (window.GJX && GJX.go) GJX.go('kin'); }
  /* 그림만. 같은 칸에 다시 부르면 앞 그림을 치우고, 늦게 온 앞 답은 버린다 */
  function show(box, ref, name) {
    css(); var my = box._kaTurn = (box._kaTurn || 0) + 1; if (box._kaTree) { box._kaTree.destroy(); box._kaTree = null; }
    box.innerHTML = '<div class="ka"><div class="ka-row" style="margin-bottom:8px"><b style="flex:1 1 0;min-width:0;overflow-wrap:anywhere">' + esc(name) + '님 가계도</b><button type="button" class="btn btn-line ka-go2">가계도 고치기</button></div><div class="ka-tree"><p class="ka-sub" style="margin:0">불러오는 중…</p></div></div>';
    function line(t) { box.querySelector('.ka-tree').innerHTML = '<p class="ka-sub" style="margin:0">' + esc(t) + '</p>'; }
    return rpc('kin_person', { p_ref: ref }).then(function (p) {
      if (my !== box._kaTurn) return;
      if (!(p.tree && p.tree.people.length > 1 && window.WPKinTree)) { line('아직 이어진 가족이 없습니다.'); return; }
      var d = WPKin.fromServer(p.tree), t = box.querySelector('.ka-tree'); t.innerHTML = ''; box._kaTree = WPKinTree.mount(t, d, { me: d.me });
    }, function (e) { if (my === box._kaTurn) line(e.message); });
  }
  function follow(ids) {
    var on = {}; ids.forEach(function (i) { on[String(i)] = 1; });
    return rpc('kin_fill_preview').then(function (r) {
      var list = r.sure.filter(function (x) { return on[String(x.a)] || on[String(x.b)]; }), n = 0, last = null;
      return list.reduce(function (p, x) {
        return p.then(function () { return rpc('kin_link', { p_a: 'g' + x.a, p_role: x.what === 'couple' ? 'spouse' : 'child', p_b: 'g' + x.b, p_kind: x.what === 'couple' ? 'married' : 'birth', p_year: null }).then(function () { n++; }, function (e) { last = e; }); });   // 하나가 막혀도 나머지는 잇는다
      }, Promise.resolve()).then(function () { if (!n && last) throw last; return n; });
    });
  }

  function mount(panel) {
    css();
    var people = [], others = [], cur = null, tree = null, turn = 0;
    panel.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
    function gone() { return !panel.isConnected || !panel.querySelector('.ka'); }
    function all() { return people.concat(others); }
    function loadOthers() { return rpc('kin_others').then(function (r) { others = (r || []).map(function (o) { return { ref: o.ref, name: o.name, sub: '교인 아님' }; }); }); }
    Promise.all([WPF.call('listGyojeok'), loadOthers()]).then(function (r) {
      people = (r[0].members || []).filter(function (m) { return m['이름'] && m['교적ID'] != null; }).map(function (m) {
        var b = (String(m['매칭키'] || '').split('|')[1] || String(m['생년월일'] || '')).slice(0, 4), h = m['세대주'] || m['이름'];
        return { ref: 'g' + m['교적ID'], name: String(m['이름']), sub: [b, h === m['이름'] ? '세대주' : h + ' 세대'].filter(Boolean).join(' · ') };
      }).sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
      if (panel.isConnected) frame();
    }).catch(function (e) { panel.innerHTML = '<div class="fin-card" role="alert">' + esc(e.missing ? '가계도는 아직 준비되지 않았습니다.' : e.message) + '</div>'; });

    function frame() {
      panel.innerHTML = '<div class="ka"><div class="fin-card"><div class="ka-row"><div class="ka-grow ka-find"><input class="ka-in" type="text" aria-label="이름 찾기" placeholder="이름 찾기"></div>' +
        '<button type="button" class="btn btn-line ka-new">교인 아닌 분 더하기</button><button type="button" class="btn btn-line ka-fill">교적에서 채우기</button></div></div><div class="ka-one"></div></div>';
      picker(panel.querySelector('.ka-find'), all, function (p) { panel.querySelector('.ka-find input').value = p.name; open(p.ref); }, true);
      panel.querySelector('.ka-new').onclick = function () { info(null); };
      panel.querySelector('.ka-fill').onclick = fill;
      if (want) { var w = want; want = null; panel.querySelector('.ka-find input').value = w.name; open(w.ref); }
    }
    function open(ref) {
      var my = ++turn, box = panel.querySelector('.ka-one');
      return rpc('kin_person', { p_ref: ref }).then(function (p) { if (my !== turn || gone()) return; cur = p; paint(); }, function (e) { if (my !== turn || gone()) return; if (tree) { tree.destroy(); tree = null; } cur = null; box.innerHTML = '<div class="fin-card" role="alert">' + esc(e.message) + '</div>'; });
    }
    function nameOf(x) { return x.gone ? '교적에서 지운 분' : x.name; }
    function rows(role, list) {
      return '<div class="ka-col"><div class="ka-colh"><h4>' + ROLE[role] + '</h4><button type="button" class="ka-t ka-add" data-role="' + role + '" aria-label="' + ROLE[role] + ' 더하기">더하기</button></div>' + (list.length ? list.map(function (x) {
        var sub = [x.born, role === 'spouse' ? CK[x.kind] + (x.year ? ' ' + x.year : '') : x.kind === 'birth' ? '' : PK[x.kind] + (role === 'parent' ? '부모' : '자녀'), x.outside ? '교인 아님' : ''].filter(Boolean).join(' · ');
        return '<div class="ka-p"><button type="button" class="ka-t ka-name" data-ref="' + esc(x.ref) + '">' + esc(nameOf(x)) + (sub ? '<span class="ka-sub">' + esc(sub) + '</span>' : '') + '</button><button type="button" class="ka-t ka-un ka-edit" data-role="' + role + '" data-link="' + x.link + '" aria-label="' + esc(nameOf(x)) + ' 고치기">고치기</button><button type="button" class="ka-t ka-un ka-cut" data-role="' + role + '" data-link="' + x.link + '" aria-label="' + esc(nameOf(x)) + ' 끊기">끊기</button></div>';
      }).join('') : '<p class="ka-sub" style="margin:10px 0">없음</p>') + '</div>';
    }
    function listOf(role) { return role === 'parent' ? cur.parents : role === 'child' ? cur.kids : cur.couples; }
    function paint() {
      var box = panel.querySelector('.ka-one'), p = cur, sub = [p.born, p.ord ? '형제 순서 ' + p.ord : '', p.dead ? '돌아가심' : '', p.hide ? '이름 가림' : '', p.outside ? '교인 아님' : ''].filter(Boolean).join(' · ');
      if (tree) { tree.destroy(); tree = null; }
      box.innerHTML = '<div class="fin-card"><div class="ka-row"><h3 style="margin:0;flex:1 1 0;min-width:0;overflow-wrap:anywhere">' + esc(nameOf(p)) + (sub ? '<span class="ka-sub" style="font-weight:400">' + esc(sub) + '</span>' : '') + '</h3><button type="button" class="btn btn-line ka-info">정보</button></div>' +
        '<div class="ka-cols">' + rows('parent', p.parents) + rows('spouse', p.couples) + rows('child', p.kids) + '</div></div><div class="ka-tree"></div>';
      box.querySelector('.ka-info').onclick = function () { info(cur); };
      each(box, '.ka-add', function (b) { b.onclick = function () { link(b.dataset.role, null); }; });
      function item(b) { return listOf(b.dataset.role).filter(function (x) { return String(x.link) === b.dataset.link; })[0]; }
      each(box, '.ka-name', function (b) { b.onclick = function () { open(b.dataset.ref); }; });
      each(box, '.ka-edit', function (b) { b.onclick = function () { link(b.dataset.role, item(b)); }; });
      each(box, '.ka-cut', function (b) {
        b.onclick = function () {
          var x = item(b), ref = cur.ref;
          confirmBox(nameOf(cur) + ' · ' + nameOf(x) + ' 연결을 끊을까요', '끊기', function (c, btn) { c.send(btn, '끊는 중…', function () { return rpc('kin_cut', { p_what: b.dataset.role === 'spouse' ? 'couple' : 'parent', p_link: x.link }); }).then(function (v) { if (v === undefined) return; c.close(); toast('끊었습니다.'); open(ref); }); });
        };
      });
      if (p.tree && p.tree.people.length > 1 && window.WPKinTree) { var d = WPKin.fromServer(p.tree); tree = WPKinTree.mount(box.querySelector('.ka-tree'), d, { me: d.me }); }
    }
    function each(el, sel, f) { Array.prototype.forEach.call(el.querySelectorAll(sel), f); }
    function options(o, v) { return Object.keys(o).map(function (k) { return '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + o[k] + '</option>'; }).join(''); }

    /* 부모 · 부부 · 자녀 더하기와 고치기. 자녀는 여러 명을 체크해 한 번에 잇는다 */
    function link(role, old) {
      var me = cur, mates = role === 'child' && !old ? me.couples.filter(function (c) { return c.kind === 'married'; }) : [], mate = mates.length === 1 ? mates[0] : null, got = old ? { ref: old.ref, name: nameOf(old) } : null, first, many = role === 'child' && !old, picked = [], done = 0, find = null;
      var d = dialog(ROLE[role] + (old ? ' 고치기' : ' 더하기'), '<form><div class="ka-f ka-who">이름<input class="ka-in ka-nm" type="text" maxlength="40" aria-label="이름"' + (old ? ' readonly value="' + esc(got.name) + '"' : '') + '></div>' +
        '<label class="ka-ck ka-outl" hidden><input type="checkbox" class="ka-out"> 교인이 아닌 분으로 더하기</label><label class="ka-f ka-sexl" hidden>성별<select class="ka-in ka-sex"><option value="">고르기</option><option value="M">남</option><option value="F">여</option></select></label>' +
        (many ? '<button type="button" class="btn btn-line ka-more" style="margin-bottom:12px" hidden>담기</button><ul class="ka-got" aria-label="이을 자녀" hidden></ul>' : '') +
        '<label class="ka-f">' + (role === 'spouse' ? '상태' : '갈래') + '<select class="ka-in ka-kind">' + options(role === 'spouse' ? CK : PK, old ? old.kind : '') + '</select></label>' +
        (role === 'spouse' ? '<label class="ka-f">혼인 연도<input class="ka-in ka-year" type="text" inputmode="numeric" maxlength="4" value="' + esc(old && old.year || '') + '"></label>' : '') +
        (mate ? '<label class="ka-ck"><input type="checkbox" class="ka-both" checked> ' + esc(nameOf(mate)) + '의 자녀로도 잇기</label>' : '') +
        '<p class="ka-err" role="alert"></p><div class="ka-foot"><button type="submit" class="btn btn-solid ka-ok">' + (old ? '저장' : '잇기') + '</button></div></form>', { onClose: function () { if (done) open(me.ref); } });
      var q = function (s) { return d.body.querySelector(s); }, nm = q('.ka-nm'), out = q('.ka-out');
      function outside() { var on = !old && !got && !!nm.value.trim(); q('.ka-outl').hidden = !on; if (!on) out.checked = false; q('.ka-sexl').hidden = !out.checked; if (many) q('.ka-more').hidden = !out.checked; }
      first = state();
      function state() { return [nm.value, q('.ka-kind').value, q('.ka-year') ? q('.ka-year').value : '', picked.length].join('|'); }
      d.dirty = function () { return state() !== first; };
      if (!old) { find = picker(q('.ka-who'), function () { return all().filter(function (p) { return p.ref !== me.ref; }); }, function (p) { if (many) { toggle(p); return; } got = p; nm.value = p.name; outside(); }, false, many ? { has: has, locked: function (p) { return me.kids.some(function (k) { return k.ref === p.ref; }); } } : null); nm.addEventListener('input', function () { got = null; outside(); }); out.onchange = outside; }
      /* 체크한 자녀 */
      function has(p) { return picked.some(function (x) { return x.ref === p.ref; }); }
      function toggle(p) { if (d.busy) return; if (has(p)) picked = picked.filter(function (x) { return x.ref !== p.ref; }); else picked.push(p); q('.ka-err').textContent = ''; drawGot(); }
      function typed() { return { ref: null, name: nm.value.trim(), sex: q('.ka-sex').value, sub: '교인 아님' }; }
      function putTyped() { picked.push(typed()); nm.value = ''; q('.ka-sex').value = ''; q('.ka-err').textContent = ''; nm.dispatchEvent(new Event('input')); drawGot(); nm.focus(); }
      function drawGot() {
        var box = q('.ka-got'); box.hidden = !picked.length;
        box.innerHTML = picked.map(function (p, i) { return '<li><span>' + esc(p.name) + '<span class="ka-sub">' + esc(p.sub) + '</span></span><button type="button" class="ka-t ka-un" data-i="' + i + '" aria-label="' + esc(p.name) + ' 빼기">빼기</button></li>'; }).join('');
        each(box, 'button', function (b) { b.onclick = function () { if (d.busy) return; picked.splice(+b.dataset.i, 1); drawGot(); find.recheck(); nm.focus(); }; });
        if (!d.busy) q('.ka-ok').textContent = picked.length > 1 ? picked.length + '명 잇기' : '잇기';
      }
      if (many) {
        q('.ka-more').onclick = function () { if (!d.busy) putTyped(); };
        nm.addEventListener('keydown', function (e) { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); if (out.checked && nm.value.trim()) { e.stopImmediatePropagation(); if (!d.busy) putTyped(); } }, true);   // 이름 칸의 Enter 는 담기만 한다
      }
      function tie(p) {
        var kind = q('.ka-kind').value, y = q('.ka-year') ? q('.ka-year').value.trim() : '';
        return (p.ref ? Promise.resolve() : rpc('kin_save_person', { p_ref: null, p: { name: p.name, sex: p.sex } }).then(function (ref) { p.ref = ref; others.push(p); }))
          .then(function () { return rpc('kin_link', { p_a: me.ref, p_role: role, p_b: p.ref, p_kind: kind, p_year: y ? +y : null }); })
          .then(function () { done++; if (mate && q('.ka-both').checked) return rpc('kin_link', { p_a: mate.ref, p_role: 'child', p_b: p.ref, p_kind: kind, p_year: null }); });
      }
      q('form').onsubmit = function (e) {
        e.preventDefault(); if (d.busy) return; var err = q('.ka-err'), y = q('.ka-year') ? q('.ka-year').value.trim() : '', name = nm.value.trim(), extra = out.checked && !!name;
        if (!got && !extra && !picked.length) { err.textContent = name ? '목록에서 고르거나 교인이 아닌 분으로 더해 주세요.' : '이름을 적어 주세요.'; nm.focus(); return; }
        if (y && !/^(18|19|20)\d\d$/.test(y)) { err.textContent = '혼인 연도를 확인해 주세요.'; q('.ka-year').focus(); return; }
        if (many && extra) putTyped(); else if (!many && !got) got = typed();
        d.send(q('.ka-ok'), '저장 중…', function () {
          if (!many) return tie(got).then(function () { return true; });
          var n = picked.length;   // 한 분씩 잇고, 이은 분은 목록에서 뺀다. 막히면 거기서 멈추고 남은 분은 그대로 둔다
          return (function next() {
            if (!picked.length) return Promise.resolve(n);
            var p = picked[0]; return tie(p).then(function () { me.kids.push({ ref: p.ref }); picked.shift(); drawGot(); find.recheck(); return next(); }, function (x) { throw new Error(n > 1 ? p.name + ': ' + x.message : x.message); });
          })();
        }).then(function (v) { if (!v) { if (many) drawGot(); return; } d.close(); toast(v > 1 ? v + '명을 이었습니다.' : '저장했습니다.'); });
      };
    }
    /* 한 분의 정보. p 가 없으면 교인이 아닌 분 더하기 */
    function info(p) {
      var isOut = !p || p.outside, link = null, first;
      var d = dialog(p ? nameOf(p) : '교인 아닌 분 더하기', '<form>' + (isOut ? '<label class="ka-f">이름<input class="ka-in ka-nm" type="text" maxlength="40" value="' + esc(p ? p.name : '') + '"></label>' : '') +
        '<label class="ka-f">성별<select class="ka-in ka-sex"><option value="">고르기</option><option value="M">남</option><option value="F">여</option></select></label>' +
        '<label class="ka-f">형제 순서<input class="ka-in ka-ord" type="text" inputmode="numeric" maxlength="2" value="' + esc(p && p.ord || '') + '"></label>' +
        '<label class="ka-ck"><input type="checkbox" class="ka-dead"' + (p && p.dead ? ' checked' : '') + '> 돌아가심</label><label class="ka-ck"><input type="checkbox" class="ka-hide"' + (p && p.hide ? ' checked' : '') + '> 가계도에서 이름 가리기</label>' +
        (p && p.outside ? '<div class="ka-f ka-gj">교적과 잇기<input class="ka-in" type="text" aria-label="교적과 잇기"></div>' : '') + '<p class="ka-err" role="alert"></p><div class="ka-foot"><button type="submit" class="btn btn-solid ka-ok">저장</button></div></form>');
      var q = function (s) { return d.body.querySelector(s); }; q('.ka-sex').value = p && p.sex || '';
      if (q('.ka-gj')) { var gi = q('.ka-gj input'); picker(q('.ka-gj'), function () { return people; }, function (x) { link = x; gi.value = x.name + ' (' + x.sub + ')'; }); gi.addEventListener('input', function () { link = null; }); }
      function state() { return Array.prototype.map.call(d.body.querySelectorAll('input,select'), function (x) { return x.type === 'checkbox' ? x.checked : x.value; }).join('|'); }
      first = state(); d.dirty = function () { return state() !== first; };
      q('form').onsubmit = function (e) {
        e.preventDefault(); var err = q('.ka-err'), o = q('.ka-ord').value.trim(), b = { sex: q('.ka-sex').value, ord: o, dead: q('.ka-dead').checked, hide: q('.ka-hide').checked };
        if (isOut) { b.name = q('.ka-nm').value.trim(); if (!b.name) { err.textContent = '이름을 적어 주세요.'; q('.ka-nm').focus(); return; } }
        if (o && !(/^\d+$/.test(o) && +o >= 1 && +o <= 30)) { err.textContent = '형제 순서는 숫자로 적어 주세요.'; q('.ka-ord').focus(); return; }
        if (q('.ka-gj') && q('.ka-gj input').value.trim() && !link) { err.textContent = '교적은 목록에서 골라 주세요.'; q('.ka-gj input').focus(); return; }
        if (link) b.g = link.ref.slice(1);
        d.send(q('.ka-ok'), '저장 중…', function () { return rpc('kin_save_person', { p_ref: p ? p.ref : null, p: b }); }).then(function (ref) { if (!ref) return; d.close(); toast('저장했습니다.'); open(ref); loadOthers().catch(function () { }); });
      };
    }
    /* 교적에서 채우기: 미리 보기 → 채우기, 확인할 것은 하나씩 */
    function fill() {
      var d = dialog('교적에서 채우기', '<p class="qt-loading">불러오는 중…</p>', { wide: true, onClose: function () { if (cur) open(cur.ref); } });
      function say(x) { return x.what === 'couple' ? esc(x.an) + ' · ' + esc(x.bn) + '<span class="ka-sub">부부</span>' : x.what === 'parent' ? esc(x.an) + ' → ' + esc(x.bn) + '<span class="ka-sub">부모와 자녀</span>' : esc(x.an) + (x.bn ? '<span class="ka-sub">' + esc(x.bn) + ' 세대</span>' : ''); }
      function look() {
        return rpc('kin_fill_preview').then(function (r) {
          if (stack.indexOf(d) < 0) return;
          d.body.innerHTML = '<div class="ka-row"><b style="flex:1 1 0">채울 것 ' + r.sure.length + '</b><button type="button" class="btn btn-solid ka-go"' + (r.sure.length ? '' : ' disabled') + '>' + (r.sure.length ? r.sure.length + '건 채우기' : '채울 것 없음') + '</button></div><p class="ka-err" role="alert"></p>' +
            (r.sure.length ? '<div class="ka-sure" tabindex="0" role="region" aria-label="채울 것">' + r.sure.map(function (x) { return '<div class="ka-item"><span>' + say(x) + '</span></div>'; }).join('') + '</div>' : '') +
            '<h4 class="ka-h">확인할 것 ' + r.ask.length + '</h4>' + (r.ask.length ? r.ask.map(function (x, i) { return '<div class="ka-item" data-i="' + i + '"><span>' + say(x) + '<br><span class="ka-sub" style="margin:0">' + esc(x.why) + '</span></span>' + (x.what === 'person' ? '<button type="button" class="btn btn-line ka-see">열기</button>' : '<button type="button" class="btn btn-line ka-join">잇기</button>') + '<button type="button" class="ka-t ka-un ka-skip">넘기기</button></div>'; }).join('') : '<p class="ka-sub" style="margin:8px 0">없음</p>');
          var err = d.body.querySelector('.ka-err');
          d.body.querySelector('.ka-go').onclick = function () {
            d.send(this, '채우는 중…', function () { return rpc('kin_fill', { p_stamp: r.stamp }); }).then(function (v) { if (!v) return; toast(v.done + '건을 채웠습니다.' + (v.refused ? ' ' + v.refused + '건은 앞뒤가 맞지 않아 남겼습니다.' : '')); return look(); });
          };
          each(d.body, '.ka-item[data-i]', function (row) {
            var x = r.ask[+row.dataset.i], b = row.querySelector('.ka-see');
            if (b) b.onclick = function () { cur = null; d.close(); panel.querySelector('.ka-find input').value = x.an; open('g' + x.a); };
            b = row.querySelector('.ka-join'); if (b) b.onclick = function () { d.send(b, '잇는 중…', function () { return rpc('kin_link', { p_a: 'g' + x.a, p_role: x.what === 'couple' ? 'spouse' : 'child', p_b: 'g' + x.b, p_kind: x.what === 'couple' ? 'married' : 'birth', p_year: null }); }).then(function (v) { if (v) return look(); }); };
            row.querySelector('.ka-skip').onclick = function () { d.send(this, '넘기는 중…', function () { return rpc('kin_skip', { p_key: x.key }).then(function () { return true; }); }).then(function (v) { if (v) return look(); }); };
          });
          if (!d.el.contains(document.activeElement)) d.el.focus({ preventScroll: true });
        }).catch(function (e) { var er = d.body.querySelector('.ka-err'); if (er) er.textContent = e.message; else d.body.innerHTML = '<p class="ka-err" role="alert">' + esc(e.message) + '</p>'; });
      }
      look();
    }
  }
  window.WPKinAdmin = { mount: mount, show: show, open: openTab, follow: follow };
})();
