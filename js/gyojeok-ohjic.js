/* gyojeok-ohjic.js — 교적관리를 '오직 교적'처럼 (2026-12-01, 담임목사 지시)
 *  · 홈: 이번주 생일자 · 새등록자 · 새 환영자 · 장기 결석자 · 중요기도제목(중요/긴급) · 그룹별 심방현황 · 교적 요약
 *  · 성도관리: 왼쪽 그룹 막대 · 교인/미분류/비교인/소천 탭 · N명/N세대 · 보기옵션(칸 고르기) · 정렬 · 인쇄 · 엑셀(CSV)
 *  · 출석: 그룹·예배·달을 고르면 주간 출석 체크표(attendance 표)
 *  · 심방: 심방입력 · 심방현황 · 심방 안 한 세대 · 심방 안 한 인원 · 그룹별 심방통계(visitations 표)
 *  · 구역: 「2027년 구역 편성표」 — church_settings 'districts'(supabase/20261228_0030_districts_2027.sql, 관리자만). 저장소가 공개라 표에는 교적 번호만 있고 이름은 교적에서 읽는다
 *  · 교적카드(상세창) 아래 탭: 상세정보 · 세대심방 · 기도/특이사항(gyojeok_notes) · 출석현황 · 교적카드 인쇄
 * gyojeok.js 보다 먼저 읽힌다. 공용 도구(GJX.esc 등)는 gyojeok.js 가 채우고, 여기서는 부를 때 쓴다.
 * 새 칸·gyojeok_notes 는 supabase/20261201_0900_gyojeok_ohjic.sql 실행 뒤에 보인다(그 전에는 조용히 숨긴다).
 */
console.log('[gyojeok-ohjic.js] v20261228d1 (구역 편성표)');

(function () {
  window.GJX = window.GJX || {};
  var G = window.GJX;
  function esc(s) { return G.esc(s); }

  /* ── 공용: Supabase REST(관리자 세션) ── */
  function api(method, path, body) {
    var tok = G.token();
    if (!tok || !window.SUPABASE_URL) return Promise.reject(new Error('로그인이 필요합니다.'));
    return fetch(window.SUPABASE_URL + '/rest/v1/' + path, {
      method: method,
      headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (r.ok) return r.status === 204 ? [] : r.text().then(function (t) { return t ? JSON.parse(t) : []; });
      return r.text().then(function (t) { var m = t; try { m = JSON.parse(t).message || t; } catch (e) {} throw new Error(m); });
    });
  }
  function soft(p) { return p.catch(function () { return null; }); }   // 표가 아직 없으면(SQL 실행 전) null

  /* ── 공용: 날짜 ── */
  function pad(n) { return ('0' + n).slice(-2); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function weekRange(base) {   // 주일(일)~토
    var d = base ? new Date(base) : new Date(); d.setHours(0, 0, 0, 0);
    var s = new Date(d); s.setDate(d.getDate() - d.getDay());
    var e = new Date(s); e.setDate(s.getDate() + 6);
    return { s: s, e: e, ss: ymd(s), es: ymd(e) };
  }
  function inRange(iso, r) { iso = String(iso || '').slice(0, 10); return !!iso && iso >= r.ss && iso <= r.es; }
  function birthThisWeek(m, r) {
    var b = G.birthOf(m); if (b.length !== 10) return false;
    for (var d = new Date(r.s); d <= r.e; d.setDate(d.getDate() + 1)) { if (pad(d.getMonth() + 1) + '-' + pad(d.getDate()) === b.slice(5)) return true; }
    return false;
  }
  function ageOf(m) { var b = G.birthOf(m); var y = Number(b.slice(0, 4)); if (!y) return ''; var t = new Date(), a = t.getFullYear() - y; if (pad(t.getMonth() + 1) + '-' + pad(t.getDate()) < b.slice(5)) a--; return a; }

  /* ── 공용: 명단·세대·그룹 ── */
  function mtype(m) { return m['교인구분'] || '교인'; }
  function headOf(m) { return m['세대주'] || m['이름']; }
  function load() {
    return WPF.call('listGyojeok').then(function (r) {
      var ms = (r.members || []).filter(function (m) { return m['이름']; });
      ms.sort(function (a, b) { var ha = headOf(a), hb = headOf(b); if (ha !== hb) return ha.localeCompare(hb, 'ko'); return (a['이름'] === ha ? -1 : 1) - (b['이름'] === hb ? -1 : 1); });
      G.tagRids(ms); G.setAll(ms); return ms;
    });
  }
  function hasOj(ms) { return ms.some(function (m) { return '교인구분' in m; }); }
  function groupList(ms) {
    var c = {};
    ms.forEach(function (m) { var g = String(m['그룹'] || '').trim(); if (g) c[g] = (c[g] || 0) + 1; G.groupsOf(m).forEach(function (x) { c[x] = (c[x] || 0) + 1; }); });
    return Object.keys(c).sort(function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); }).map(function (g) { return { g: g, n: c[g] }; });
  }
  // 주일학생(2026-12-07 담임목사: "교적에서 주일학생 명단이 안보입니다") — 가족 사이에 흩어져 있어 한 번에 모아 본다.
  //   주일학교 칸이 학생이거나 유초등·중등·고등부 그룹인 사람. 칸이 빈 학생도 여기서 보여 고칠 수 있다.
  var SS = '__ss';
  function isStudent(m) { return ['어린이', '중학생', '고등학생'].indexOf(String(m['주일학교'] || '').trim()) >= 0 || ['유초등부', '중등부', '고등부'].some(function (g) { return inGroup(m, g); }); }
  function gLabel(g) { return g === SS ? '주일학생' : g; }
  function inGroup(m, g) { if (g === SS) return isStudent(m); return !g || String(m['그룹'] || '').trim() === g || G.groupsOf(m).indexOf(g) >= 0; }
  function nameLink(m, extra) { return '<a href="#" class="oj-nm" data-rid="' + esc(m._rid) + '">' + esc(m['이름']) + '</a>' + (extra || ''); }
  function bindNames(el, ms) {
    Array.prototype.forEach.call(el.querySelectorAll('.oj-nm'), function (a) { a.onclick = function (e) { e.preventDefault(); var m = G.byRid(ms, a.dataset.rid); if (m) G.showDetail(m); }; });
  }
  function emptyLine() { return '<p class="oj-empty">표시할 내용이 없습니다</p>'; }
  function groupBar(ms, cur, onPick) {
    var gl = groupList(ms);
    var html = '<div class="oj-gbar"><button data-g=""' + (!cur ? ' class="on"' : '') + '>전체 <small>' + ms.length + '</small></button>' +
      (ms.some(isStudent) ? '<button data-g="' + SS + '"' + (cur === SS ? ' class="on"' : '') + '>주일학생 <small>' + ms.filter(isStudent).length + '</small></button>' : '') +
      gl.map(function (x) { return '<button data-g="' + esc(x.g) + '"' + (cur === x.g ? ' class="on"' : '') + '>' + esc(x.g) + ' <small>' + x.n + '</small></button>'; }).join('') + '</div>';
    return { html: html, bind: function (el) { Array.prototype.forEach.call(el.querySelectorAll('.oj-gbar button'), function (b) { b.onclick = function () { onPick(b.dataset.g); }; }); } };
  }
  function csvDownload(name, rows) {
    var body = rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function printHtml(title, inner) {
    var w = window.open('', '_blank'); if (!w) { alert('팝업이 막혀 있습니다. 팝업을 허용해 주세요.'); return; }
    // 교적 사진은 지키는 폴더라 새 창에서는 서명 주소로 바꿔 써야 보인다(upload.js signHtml)
    var signer = window.ChurchUpload && typeof ChurchUpload.signHtml === 'function' ? ChurchUpload.signHtml(inner).catch(function () { return inner; }) : Promise.resolve(inner);
    signer.then(function (html) { writePrint(w, title, html); });
  }
  function writePrint(w, title, inner) {
    w.document.write('<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><title>' + esc(title) + '</title><style>body{font-family:"Noto Sans KR",sans-serif;margin:18px;color:#111}h2{margin:0 0 10px;font-size:18px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #bbb;padding:4px 5px;text-align:left;vertical-align:top}th{background:#f2f2f2}.card td.l{width:90px;background:#fafafa;color:#555}img{object-fit:cover}@page{size:A4;margin:12mm}</style></head><body>' + inner + '<script>setTimeout(function(){print()},300)<\/script></body></html>');
    w.document.close();
  }

  /* ════════════ 홈(대시보드) ════════════ */
  function home(panel) {
    G.loading(panel);
    var wk = weekRange(), y0 = new Date().getFullYear() + '-01-01';
    var since = new Date(); since.setDate(since.getDate() - 84);
    Promise.all([
      load(),
      soft(api('GET', 'attendance?select=member_key,att_date,service&att_date=gte.' + ymd(since) + '&limit=20000')),
      soft(api('GET', 'visitations?select=member_key,member_name,visit_date&visit_date=gte.' + y0 + '&limit=5000')),
      soft(api('GET', 'gyojeok_notes?select=id,gyojeok_ref,member_name,level,note_date,body&kind=eq.prayer&level=neq.%EC%9D%BC%EB%B0%98&order=note_date.desc&limit=40'))
    ]).then(function (res) {
      var ms = res[0], att = res[1] || [], vis = res[2] || [], pray = res[3];
      var members = ms.filter(function (m) { return mtype(m) === '교인'; });
      var heads = {}; members.forEach(function (m) { heads[headOf(m)] = 1; });
      function list(arr, fn) { return arr.length ? '<ul class="oj-list">' + arr.map(fn).join('') + '</ul>' : emptyLine(); }
      var birth = members.filter(function (m) { return birthThisWeek(m, wk); }).sort(function (a, b) { return G.birthOf(a).slice(5).localeCompare(G.birthOf(b).slice(5)); });
      var newReg = members.filter(function (m) { return inRange(m['등록일'], wk); });
      var newWel = ms.filter(function (m) { return inRange(m['환영일'], wk); });
      // 장기 결석자: 지난 12주 안에 출석 기록이 있는데 최근 4주에는 없는 교인
      var last = {}; att.forEach(function (a) { if (!last[a.member_key] || a.att_date > last[a.member_key]) last[a.member_key] = a.att_date; });
      var cut = new Date(); cut.setDate(cut.getDate() - 28); var cutS = ymd(cut);
      var absent = members.filter(function (m) { var l = last[m['매칭키']]; return l && l < cutS; }).sort(function (a, b) { return last[a['매칭키']].localeCompare(last[b['매칭키']]); });
      // 그룹별 심방현황: 그룹마다 세대 수와 올해 심방한 세대 수
      var visitedKeys = {}, visitedNames = {};
      vis.forEach(function (v) { if (v.member_key) visitedKeys[v.member_key] = 1; if (v.member_name) visitedNames[v.member_name] = 1; });
      var famVisited = {}; members.forEach(function (m) { if (visitedKeys[m['매칭키']] || visitedNames[m['이름']]) famVisited[headOf(m)] = 1; });
      var byG = {}; members.forEach(function (m) { if (headOf(m) !== m['이름']) return; var g = String(m['그룹'] || '미지정').trim() || '미지정'; byG[g] = byG[g] || { all: 0, done: 0 }; byG[g].all++; if (famVisited[m['이름']]) byG[g].done++; });
      var gks = Object.keys(byG).sort(function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); });
      var cnt = { 교인: 0, 미분류: 0, 비교인: 0, 소천: 0 }; ms.forEach(function (m) { cnt[mtype(m)] = (cnt[mtype(m)] || 0) + 1; });

      function widget(title, body, extra) { return '<div class="oj-w"><div class="oj-wh"><b>' + title + '</b>' + (extra || '') + '</div><div class="oj-wb">' + body + '</div></div>'; }
      var prayHtml = pray === null ? '<p class="oj-empty">기도제목 표가 아직 없습니다(SQL 실행 필요)</p>' : '<div id="oj_pray"></div>';
      panel.innerHTML =
        '<p class="oj-sub">이번 주 ' + wk.ss.slice(5).replace('-', '.') + ' ~ ' + wk.es.slice(5).replace('-', '.') + '</p>' +
        '<div class="oj-grid">' +
        widget('교적 요약', '<div class="oj-stat"><div><b>' + cnt['교인'] + '</b><span>교인</span></div><div><b>' + Object.keys(heads).length + '</b><span>세대</span></div><div><b>' + (cnt['미분류'] || 0) + '</b><span>미분류</span></div><div><b>' + (cnt['비교인'] || 0) + '</b><span>비교인</span></div></div>' + (hasOj(ms) ? '' : '<p class="oj-note">교인구분·환영일 등 새 칸은 SQL 실행 뒤에 쓸 수 있습니다.</p>')) +
        widget('이번주 새등록자', list(newReg, function (m) { return '<li>' + nameLink(m) + '<span>' + esc(String(m['등록일']).slice(5)) + '</span></li>'; })) +
        widget('이번주 생일자', list(birth, function (m) { var b = G.birthOf(m); return '<li>' + nameLink(m) + '<span>' + esc(b.slice(2, 4) + '/' + b.slice(5).replace('-', '.')) + (ageOf(m) !== '' ? ' · ' + (ageOf(m) + 1) + '세' : '') + '</span></li>'; })) +
        widget('이번주 새 환영자', hasOj(ms) ? list(newWel, function (m) { return '<li>' + nameLink(m) + '<span>' + esc(String(m['환영일']).slice(5)) + '</span></li>'; }) : '<p class="oj-empty">SQL 실행 뒤 환영일로 보입니다</p>') +
        widget('장기 결석자 <small>(최근 4주 출석 없음)</small>', list(absent.slice(0, 30), function (m) { return '<li>' + nameLink(m) + '<span>마지막 ' + esc(last[m['매칭키']].slice(5)) + '</span></li>'; })) +
        widget('중요기도제목', prayHtml, pray === null ? '' : '<span class="oj-seg"><button data-l="중요" class="on">중요</button><button data-l="긴급">긴급</button></span>') +
        widget('그룹별 심방현황 <small>(올해 · 세대)</small>', gks.length ? '<div class="oj-bars">' + gks.map(function (g) { var x = byG[g], p = x.all ? Math.round(x.done / x.all * 100) : 0; return '<div class="oj-bar"><span class="t">' + esc(g) + '</span><span class="b"><i style="width:' + p + '%"></i></span><span class="n">' + x.done + '/' + x.all + '</span></div>'; }).join('') + '</div><p class="oj-note">■ 심방한 세대 / 전체 세대</p>' : emptyLine()) +
        '</div>';
      bindNames(panel, ms);
      if (pray) {
        var box = panel.querySelector('#oj_pray');
        var drawP = function (lv) {
          var rows = pray.filter(function (p) { return p.level === lv; });
          box.innerHTML = rows.length ? '<ul class="oj-list">' + rows.map(function (p) { var m = ms.filter(function (x) { return String(x['교적ID']) === String(p.gyojeok_ref); })[0]; return '<li>' + (m ? nameLink(m) : esc(p.member_name)) + '<span>' + esc(String(p.note_date).slice(5)) + '</span><div class="oj-body">' + esc(p.body) + '</div></li>'; }).join('') + '</ul>' : emptyLine();
          bindNames(box, ms);
        };
        drawP('중요');
        Array.prototype.forEach.call(panel.querySelectorAll('.oj-seg button'), function (b) { b.onclick = function () { Array.prototype.forEach.call(panel.querySelectorAll('.oj-seg button'), function (x) { x.classList.toggle('on', x === b); }); drawP(b.dataset.l); }; });
      }
    }).catch(function (e) { panel.innerHTML = G.msgCard('조회 실패', e.message); });
  }

  /* ════════════ 성도관리 ════════════ */
  var COLS = [
    ['사진', '사진'], ['이름', '이름'], ['생년월일', '생년월일'], ['나이', '나이'], ['성별', '성별'], ['세대주', '신앙세대주'], ['관계', '세대주와의관계'],
    ['배우자', '배우자'], ['그룹', '그룹'], ['직책', '직분'], ['신급', '신급'], ['주일학교', '주일학교'], ['휴대폰', '핸드폰'],
    ['전화번호', '전화번호'], ['주소', '주소'], ['이메일', '이메일'], ['소속그룹', '소속그룹'], ['회원상태', '회원상태'], ['교인구분', '교인구분'],
    ['등록일', '등록일'], ['환영일', '환영일'], ['세례일', '세례일'], ['임직일', '임직일'], ['인도자', '인도자'], ['결혼상태', '결혼상태'],
    ['직장', '직장'], ['학교', '학교'], ['최초입력일', '최초입력일']
  ];
  var DEF_COLS = ['사진', '이름', '생년월일', '나이', '성별', '세대주', '관계', '배우자', '그룹', '직책', '신급', '주일학교', '휴대폰'];
  var ST = { g: '', t: '교인', q: '', sort: '', dir: 1 };
  function shownCols(ms) {
    var saved = null; try { saved = JSON.parse(localStorage.getItem('gj_cols') || 'null'); } catch (e) {}
    var want = Array.isArray(saved) && saved.length ? saved : DEF_COLS;
    var sample = ms[0] || {};
    return COLS.filter(function (c) { return want.indexOf(c[0]) >= 0 && (c[0] === '사진' || c[0] === '나이' || c[0] === '생년월일' || c[0] in sample || DEF_COLS.indexOf(c[0]) >= 0); });
  }
  function cellText(m, k) {
    if (k === '생년월일') return G.birthOf(m);
    if (k === '나이') return ageOf(m);
    if (k === '휴대폰' || k === '전화번호') return G.fmtPhone(m[k]);
    if (k === '교인구분') return mtype(m);
    var v = m[k]; return v == null ? '' : String(v).slice(0, k === '주소' ? 200 : 60);
  }
  function members(panel) {
    G.loading(panel);
    load().then(function (ms) {
      var oj = hasOj(ms);
      if (!oj) ST.t = '';
      var tcount = { 교인: 0, 미분류: 0, 비교인: 0, 소천: 0 }; ms.forEach(function (m) { tcount[mtype(m)] = (tcount[mtype(m)] || 0) + 1; });
      var pool = ST.t ? ms.filter(function (m) { return mtype(m) === ST.t; }) : ms;
      var gb = groupBar(pool, ST.g, function (g) { ST.g = g; members(panel); });
      var couples = Math.round(ms.filter(function (m) { return m['배우자']; }).length / 2);
      panel.innerHTML =
        '<div class="oj-split">' + gb.html +
        '<div class="oj-main fin-card">' +
        (oj ? '<div class="oj-ttabs">' + ['교인', '미분류', '비교인', '소천'].map(function (t) { return '<button data-t="' + t + '"' + (ST.t === t ? ' class="on"' : '') + '>' + t + (t === '미분류' || t === '비교인' ? '' : '') + ' <small>' + (tcount[t] || 0) + '</small></button>'; }).join('') + '</div>' : '') +
        '<div class="oj-tool"><span class="oj-cnt" id="oj_cnt"></span>' +
        '<input type="text" id="oj_q" placeholder="🔍 이름 검색" value="' + esc(ST.q) + '">' +
        '<span class="oj-btns"><span class="oj-muted">부부 ' + couples + '쌍</span>' +
        '<button class="btn btn-line" id="oj_cols">👁 보기옵션</button><button class="btn btn-line" id="oj_print">🖨 인쇄</button><button class="btn btn-line" id="oj_csv">⬇ 엑셀</button>' +
        '<button class="btn btn-line" id="oj_visit">심방입력</button><button class="btn btn-line" id="oj_trash">🗑 삭제 보관함</button><button class="btn btn-solid" id="oj_add">＋ 교적 추가</button></span></div>' +
        '<div id="oj_colbox" class="oj-colbox" hidden></div>' +
        '<div id="gj_linkcheck"></div>' +
        '<div class="oj-tablewrap"><table class="fin-table oj-table"><thead id="oj_thead"></thead><tbody id="oj_tbody"></tbody></table></div>' +
        '<p class="oj-note">이름을 누르면 교적카드가 열립니다. 칸 이름을 누르면 정렬합니다.</p>' +
        '</div></div>';
      gb.bind(panel);
      Array.prototype.forEach.call(panel.querySelectorAll('.oj-ttabs button'), function (b) { b.onclick = function () { ST.t = b.dataset.t; ST.g = ''; members(panel); }; });
      var thead = panel.querySelector('#oj_thead'), tbody = panel.querySelector('#oj_tbody'), cntEl = panel.querySelector('#oj_cnt');
      var rowsNow = [];
      function draw() {
        var cols = shownCols(ms);
        var q = ST.q.trim();
        rowsNow = pool.filter(function (m) { return inGroup(m, ST.g) && (!q || String(m['이름']).indexOf(q) >= 0); });
        if (ST.sort) rowsNow = rowsNow.slice().sort(function (a, b) { var x = cellText(a, ST.sort), y = cellText(b, ST.sort); if (typeof x === 'number' && typeof y === 'number') return (x - y) * ST.dir; return String(x).localeCompare(String(y), 'ko', { numeric: true }) * ST.dir; });
        var hs = {}; rowsNow.forEach(function (m) { hs[headOf(m)] = 1; });
        cntEl.innerHTML = '<b>' + rowsNow.length + '명</b> · ' + Object.keys(hs).length + '세대' + (ST.g ? ' · ' + esc(gLabel(ST.g)) : '');
        thead.innerHTML = '<tr>' + cols.map(function (c) { return '<th data-k="' + c[0] + '">' + esc(c[1]) + (ST.sort === c[0] ? (ST.dir > 0 ? ' ▲' : ' ▼') : '') + '</th>'; }).join('') + '</tr>';
        tbody.innerHTML = rowsNow.map(function (m) {
          var isHead = headOf(m) === m['이름'];
          return '<tr' + (isHead ? ' class="oj-head"' : '') + '>' + cols.map(function (c) {
            if (c[0] === '사진') return '<td class="oj-ph">' + (m['사진'] ? '<img src="' + esc(m['사진']) + '" alt="" loading="lazy">' : '<span>👤</span>') + '</td>';
            if (c[0] === '이름') return '<td>' + nameLink(m) + '</td>';
            if (c[0] === '배우자') return '<td>' + (m['배우자'] ? '💑 ' + esc(m['배우자']) : '') + '</td>';
            if (c[0] === '주일학교') return '<td>' + (m['주일학교'] ? '<span class="fin-pill" style="background:#fff3d6;color:#555451">' + esc(m['주일학교']) + '</span>' : '') + '</td>';
            return '<td>' + esc(cellText(m, c[0])) + '</td>';
          }).join('') + '</tr>';
        }).join('') || '<tr><td colspan="' + cols.length + '">' + emptyLine() + '</td></tr>';
        bindNames(tbody, ms);
        Array.prototype.forEach.call(thead.querySelectorAll('th'), function (th) { th.onclick = function () { var k = th.dataset.k; if (k === '사진') return; if (ST.sort === k) ST.dir = -ST.dir; else { ST.sort = k; ST.dir = 1; } draw(); }; });
      }
      draw();
      G.linkCheck(panel, ms);
      panel.querySelector('#oj_q').addEventListener('input', function () { ST.q = this.value; draw(); });
      panel.querySelector('#oj_add').onclick = function () { G.showAdd(panel); };
      panel.querySelector('#oj_trash').onclick = function () { G.showTrash(panel); };
      panel.querySelector('#oj_visit').onclick = function () { visitForm(null, function () {}); };
      var colbox = panel.querySelector('#oj_colbox');
      panel.querySelector('#oj_cols').onclick = function () {
        if (!colbox.hidden) { colbox.hidden = true; return; }
        var cur = shownCols(ms).map(function (c) { return c[0]; }), sample = ms[0] || {};
        var avail = COLS.filter(function (c) { return c[0] === '사진' || c[0] === '나이' || c[0] === '생년월일' || c[0] in sample || DEF_COLS.indexOf(c[0]) >= 0; });
        colbox.innerHTML = '<b>보이는 칸 고르기</b><div class="oj-colgrid">' + avail.map(function (c) { return '<label class="sw"><input type="checkbox" value="' + c[0] + '"' + (cur.indexOf(c[0]) >= 0 ? ' checked' : '') + '> ' + esc(c[1]) + '</label>'; }).join('') + '</div><button class="btn btn-solid" id="oj_colok">적용</button> <button class="btn btn-line" id="oj_coldef">기본뷰</button>';
        colbox.hidden = false;
        colbox.querySelector('#oj_colok').onclick = function () { var v = Array.prototype.map.call(colbox.querySelectorAll('input:checked'), function (i) { return i.value; }); localStorage.setItem('gj_cols', JSON.stringify(v)); colbox.hidden = true; draw(); };
        colbox.querySelector('#oj_coldef').onclick = function () { localStorage.removeItem('gj_cols'); colbox.hidden = true; draw(); };
      };
      function tableRows() { var cols = shownCols(ms).filter(function (c) { return c[0] !== '사진'; }); return [cols.map(function (c) { return c[1]; })].concat(rowsNow.map(function (m) { return cols.map(function (c) { return cellText(m, c[0]); }); })); }
      panel.querySelector('#oj_csv').onclick = function () { csvDownload('교적명단_' + ymd(new Date()) + '.csv', tableRows()); };
      panel.querySelector('#oj_print').onclick = function () {
        var t = tableRows();
        printHtml('교적 명단', '<h2>운평장로교회 교적 명단' + (ST.g ? ' — ' + esc(gLabel(ST.g)) : '') + ' <small style="font-weight:400;font-size:12px">(' + (t.length - 1) + '명 · ' + ymd(new Date()) + ')</small></h2><table><thead><tr>' + t[0].map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + t.slice(1).map(function (r) { return '<tr>' + r.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>');
      };
    }).catch(function (e) { panel.innerHTML = G.msgCard('조회 실패', e.message); });
  }

  /* ════════════ 출석 ════════════ */
  var AT = { g: '', svc: '주일 예배', month: '' };
  var SVC_DEF = ['주일 예배', '주일 1부', '주일 2부', '수요기도회', '금요기도회', '새벽기도회', '성탄 감사예배', '송구영신예배', '주일학교'];
  function svcDays(svc, y, mo) {   // 그 달에서 예배 요일인 날
    if (/성탄|송구영신/.test(svc)) return mo === 12 ? [y + (/성탄/.test(svc) ? '-12-25' : '-12-31')] : [];
    var wd = /수요/.test(svc) ? 3 : /금요/.test(svc) ? 5 : /새벽/.test(svc) ? -1 : 0, out = [];
    for (var d = new Date(y, mo - 1, 1); d.getMonth() === mo - 1; d.setDate(d.getDate() + 1)) if (wd < 0 || d.getDay() === wd) out.push(ymd(d));
    return out;
  }
  function attend(panel) {
    G.loading(panel);
    if (!AT.month) AT.month = ymd(new Date()).slice(0, 7);
    var y = Number(AT.month.slice(0, 4)), mo = Number(AT.month.slice(5, 7));
    var from = AT.month + '-01', to = ymd(new Date(y, mo, 0));
    Promise.all([load(), api('GET', 'attendance?select=id,member_key,att_date,service,late&att_date=gte.' + from + '&att_date=lte.' + to + '&limit=20000'), soft(api('GET', 'attendance?select=service&limit=2000&order=att_date.desc'))]).then(function (res) {
      var ms = res[0].filter(function (m) { return mtype(m) === '교인'; }), att = res[1] || [];
      var svcs = SVC_DEF.slice(); (res[2] || []).forEach(function (r) { if (r.service && svcs.indexOf(r.service) < 0) svcs.push(r.service); });
      var days = svcDays(AT.svc, y, mo);
      var mark = {}; att.forEach(function (a) { if (a.service === AT.svc) mark[a.member_key + '|' + a.att_date] = a; });
      var gb = groupBar(ms, AT.g, function (g) { AT.g = g; attend(panel); });
      var rows = ms.filter(function (m) { return inGroup(m, AT.g); });
      panel.innerHTML = '<div class="oj-split">' + gb.html + '<div class="oj-main fin-card">' +
        '<div class="oj-tool"><b>출석 체크</b><select id="at_svc">' + svcs.map(function (s) { return '<option' + (s === AT.svc ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>' +
        '<input type="month" id="at_month" value="' + AT.month + '"><span class="oj-btns"><button class="btn btn-line" id="at_print">🖨 인쇄</button><button class="btn btn-line" id="at_csv">⬇ 엑셀</button></span></div>' +
        '<p class="oj-note">칸을 누르면 출석(●)이 들어가고, 다시 누르면 지웁니다. 홈페이지 출석 단추·주일학교 달란트로 들어온 출석도 함께 보입니다.</p>' +
        '<div class="oj-tablewrap"><table class="fin-table oj-att"><thead><tr><th>이름</th><th>그룹</th>' + days.map(function (d) { return '<th class="c">' + Number(d.slice(8)) + '일</th>'; }).join('') + '<th class="c">계</th></tr></thead><tbody>' +
        rows.map(function (m) { var n = 0; return '<tr><td>' + nameLink(m) + '</td><td>' + esc(m['그룹'] || '') + '</td>' + days.map(function (d) { var a = mark[m['매칭키'] + '|' + d]; if (a) n++; return '<td class="c at-cell' + (a ? ' on' : '') + '" data-k="' + esc(m['매칭키']) + '" data-n="' + esc(m['이름']) + '" data-d="' + d + '">' + (a ? (a.late ? '◐' : '●') : '') + '</td>'; }).join('') + '<td class="c"><b>' + n + '</b></td></tr>'; }).join('') +
        '</tbody><tfoot><tr><th colspan="2">출석 인원</th>' + days.map(function (d) { return '<th class="c">' + rows.filter(function (m) { return mark[m['매칭키'] + '|' + d]; }).length + '</th>'; }).join('') + '<th></th></tr></tfoot></table></div>' +
        '<p class="fin-msg" id="at_msg"></p></div></div>';
      gb.bind(panel); bindNames(panel, ms);
      panel.querySelector('#at_svc').onchange = function () { AT.svc = this.value; if (/성탄|송구영신/.test(AT.svc)) { var cy = +AT.month.slice(0, 4); if (cy + '-12' > ymd(new Date()).slice(0, 7)) cy--; AT.month = cy + '-12'; } attend(panel); };   /* 성탄 감사예배는 가장 가까운 지난(이번) 12월로 */
      panel.querySelector('#at_month').onchange = function () { if (this.value) { AT.month = this.value; attend(panel); } };
      var msg = panel.querySelector('#at_msg');
      Array.prototype.forEach.call(panel.querySelectorAll('.at-cell'), function (td) {
        td.onclick = function () {
          var k = td.dataset.k, d = td.dataset.d, a = mark[k + '|' + d];
          if (!k || k.slice(-1) === '|') { msg.style.color = '#A33A2A'; msg.textContent = '생년월일이 없는 교인은 출석을 넣을 수 없습니다(교적에 생년월일을 먼저 넣어 주세요).'; return; }
          td.style.opacity = '.4';
          var p = a ? (confirm(td.dataset.n + ' ' + d + ' ' + AT.svc + ' 출석을 지울까요?') ? api('DELETE', 'attendance?id=eq.' + a.id) : null)
            : api('POST', 'attendance', { att_date: d, service: AT.svc, member_key: k, member_name: td.dataset.n, method: 'admin', created_by: 'admin' });
          if (!p) { td.style.opacity = ''; return; }
          p.then(function (r) { if (a) { delete mark[k + '|' + d]; td.classList.remove('on'); td.textContent = ''; } else { mark[k + '|' + d] = (r && r[0]) || { id: 0 }; td.classList.add('on'); td.textContent = '●'; } td.style.opacity = ''; msg.textContent = ''; })
            .catch(function (e) { td.style.opacity = ''; msg.style.color = '#A33A2A'; msg.textContent = '저장 실패: ' + e.message; });
        };
      });
      function rowsOut() { return [['이름', '그룹'].concat(days).concat(['계'])].concat(rows.map(function (m) { var n = 0; return [m['이름'], m['그룹'] || ''].concat(days.map(function (d) { var a = mark[m['매칭키'] + '|' + d]; if (a) n++; return a ? 'O' : ''; })).concat([n]); })); }
      panel.querySelector('#at_csv').onclick = function () { csvDownload('출석_' + AT.svc + '_' + AT.month + '.csv', rowsOut()); };
      panel.querySelector('#at_print').onclick = function () { var t = rowsOut(); printHtml('출석부', '<h2>' + esc(AT.month + ' ' + AT.svc + ' 출석부' + (AT.g ? ' — ' + gLabel(AT.g) : '')) + '</h2><table><tr>' + t[0].map(function (h, i) { return '<th>' + esc(i >= 2 && i < t[0].length - 1 ? Number(String(h).slice(8)) + '일' : h) + '</th>'; }).join('') + '</tr>' + t.slice(1).map(function (r) { return '<tr>' + r.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>'); };
    }).catch(function (e) { panel.innerHTML = G.msgCard('조회 실패', e.message); });
  }

  /* ════════════ 심방 ════════════ */
  var VCAT = ['일반심방', '대심방', '병원심방', '구역심방', '새가족심방', '임종/장례', '경조사', '전화심방', '기타'];
  var VS = { sub: 'list', range: 'year', g: '' };
  function visitForm(member, done) {
    var ms = G.getAll();
    var ov = document.createElement('div'); ov.className = 'oj-ov';
    var heads = ms.filter(function (m) { return headOf(m) === m['이름'] && mtype(m) === '교인'; }).sort(function (a, b) { return a['이름'].localeCompare(b['이름'], 'ko'); });
    ov.innerHTML = '<div class="fin-card oj-modal"><div class="oj-mh"><h3>심방 입력</h3><button class="btn btn-line" id="vf_x">닫기</button></div>' +
      '<div class="oj-form"><div class="af-field"><label>날짜</label><input type="date" id="vf_d" value="' + ymd(new Date()) + '"></div>' +
      '<div class="af-field"><label>대상(성도)</label><select id="vf_m"><option value="">선택</option>' + ms.filter(function (m) { return mtype(m) !== '소천'; }).map(function (m) { return '<option value="' + esc(m._rid) + '"' + (member && member._rid === m._rid ? ' selected' : '') + '>' + esc(m['이름']) + ' (' + esc(headOf(m)) + ' 세대)</option>'; }).join('') + '</select></div>' +
      '<div class="af-field"><label>심방종류</label><select id="vf_c">' + VCAT.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select></div>' +
      '<div class="af-field"><label>장소</label><input type="text" id="vf_l" placeholder="예: 자택, ○○병원"></div>' +
      '<div class="af-field"><label>심방자(교역자)</label><input type="text" id="vf_p" placeholder="예: 김동석 목사"></div>' +
      '<div class="af-field" style="grid-column:1/-1"><label>내용</label><textarea id="vf_t" rows="5"></textarea></div></div>' +
      '<button class="btn btn-solid" id="vf_s">저장</button> <span class="fin-msg" id="vf_msg"></span></div>';
    document.body.appendChild(ov);
    void heads;
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    ov.querySelector('#vf_x').onclick = close;
    ov.querySelector('#vf_s').onclick = function () {
      var m = G.byRid(ms, ov.querySelector('#vf_m').value), msg = ov.querySelector('#vf_msg');
      if (!m) { msg.style.color = '#A33A2A'; msg.textContent = '대상을 고르세요.'; return; }
      msg.style.color = '#898885'; msg.textContent = '저장 중…';
      api('POST', 'visitations', { visit_date: ov.querySelector('#vf_d').value || null, member_name: m['이름'], member_key: m['매칭키'] || null, category: ov.querySelector('#vf_c').value, location: ov.querySelector('#vf_l').value.trim() || null, pastor: ov.querySelector('#vf_p').value.trim() || null, content: ov.querySelector('#vf_t').value.trim() || null })
        .then(function () { msg.style.color = 'green'; msg.textContent = '✓ 저장되었습니다'; setTimeout(function () { close(); done && done(); }, 400); })
        .catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '저장 실패: ' + e.message; });
    };
  }
  function visit(panel) {
    G.loading(panel);
    var now = new Date(), from = VS.range === 'week' ? weekRange().ss : VS.range === 'month' ? ymd(now).slice(0, 8) + '01' : now.getFullYear() + '-01-01';
    Promise.all([load(), api('GET', 'visitations?select=*&visit_date=gte.' + from + '&order=visit_date.desc&limit=5000')]).then(function (res) {
      var ms = res[0].filter(function (m) { return mtype(m) === '교인'; }), vis = res[1] || [];
      var byKey = {}, byName = {}; vis.forEach(function (v) { if (v.member_key) byKey[v.member_key] = 1; if (v.member_name) byName[v.member_name] = 1; });
      function visited(m) { return byKey[m['매칭키']] || byName[m['이름']]; }
      var famDone = {}; ms.forEach(function (m) { if (visited(m)) famDone[headOf(m)] = 1; });
      var SUBS = [['list', '심방현황'], ['nofam', '심방 안 한 세대'], ['noone', '심방 안 한 인원'], ['stat', '그룹별 심방통계']];
      var gb = groupBar(ms, VS.g, function (g) { VS.g = g; visit(panel); });
      var inG = ms.filter(function (m) { return inGroup(m, VS.g); });
      var body = '';
      if (VS.sub === 'list') {
        var names = {}; inG.forEach(function (m) { names[m['이름']] = 1; names[m['매칭키']] = 1; });
        var rows = vis.filter(function (v) { return !VS.g || names[v.member_key] || names[v.member_name]; });
        body = rows.length ? '<table class="fin-table oj-vis"><thead><tr><th>날짜</th><th>성도</th><th>심방종류</th><th>장소</th><th>교역자</th><th>내용</th></tr></thead><tbody>' + rows.map(function (v) { var m = ms.filter(function (x) { return (v.member_key && x['매칭키'] === v.member_key) || x['이름'] === v.member_name; })[0]; return '<tr><td>' + esc(v.visit_date || '') + '</td><td>' + (m ? nameLink(m) : esc(v.member_name || '')) + '</td><td>' + esc(v.category || '') + '</td><td>' + esc(v.location || '') + '</td><td>' + esc(v.pastor || '') + '</td><td class="wrap">' + esc(v.content || '') + '</td></tr>'; }).join('') + '</tbody></table>' : emptyLine();
      } else if (VS.sub === 'nofam') {
        var hs = inG.filter(function (m) { return headOf(m) === m['이름'] && !famDone[m['이름']]; });
        body = '<p class="oj-note">' + hs.length + '세대</p>' + (hs.length ? '<table class="fin-table"><thead><tr><th>세대주</th><th>그룹</th><th>가족</th><th>휴대폰</th><th></th></tr></thead><tbody>' + hs.map(function (h) { var fam = ms.filter(function (x) { return headOf(x) === h['이름']; }); return '<tr><td>' + nameLink(h) + '</td><td>' + esc(h['그룹'] || '') + '</td><td>' + fam.length + '명</td><td>' + esc(G.fmtPhone(h['휴대폰'])) + '</td><td><button class="btn btn-line vs-in" data-rid="' + esc(h._rid) + '" style="padding:2px 10px">심방입력</button></td></tr>'; }).join('') + '</tbody></table>' : emptyLine());
      } else if (VS.sub === 'noone') {
        var ps = inG.filter(function (m) { return !visited(m); });
        body = '<p class="oj-note">' + ps.length + '명</p>' + (ps.length ? '<table class="fin-table"><thead><tr><th>이름</th><th>그룹</th><th>세대주</th><th>나이</th><th></th></tr></thead><tbody>' + ps.map(function (m) { return '<tr><td>' + nameLink(m) + '</td><td>' + esc(m['그룹'] || '') + '</td><td>' + esc(headOf(m)) + '</td><td>' + esc(ageOf(m)) + '</td><td><button class="btn btn-line vs-in" data-rid="' + esc(m._rid) + '" style="padding:2px 10px">심방입력</button></td></tr>'; }).join('') + '</tbody></table>' : emptyLine());
      } else {
        var st = {}; ms.forEach(function (m) { var g = String(m['그룹'] || '미지정').trim() || '미지정'; st[g] = st[g] || { fam: 0, famDone: 0, ppl: 0, pplDone: 0 }; st[g].ppl++; if (visited(m)) st[g].pplDone++; if (headOf(m) === m['이름']) { st[g].fam++; if (famDone[m['이름']]) st[g].famDone++; } });
        var cat = {}; vis.forEach(function (v) { cat[v.category || '기타'] = (cat[v.category || '기타'] || 0) + 1; });
        body = '<table class="fin-table"><thead><tr><th>그룹</th><th class="num">세대</th><th class="num">심방한 세대</th><th class="num">인원</th><th class="num">심방한 인원</th><th class="num">비율(세대)</th></tr></thead><tbody>' + Object.keys(st).sort(function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); }).map(function (g) { var x = st[g]; return '<tr><td>' + esc(g) + '</td><td class="num">' + x.fam + '</td><td class="num">' + x.famDone + '</td><td class="num">' + x.ppl + '</td><td class="num">' + x.pplDone + '</td><td class="num">' + (x.fam ? Math.round(x.famDone / x.fam * 100) : 0) + '%</td></tr>'; }).join('') + '</tbody></table>' +
          '<p class="oj-note" style="margin-top:12px">심방종류별: ' + (Object.keys(cat).map(function (c) { return esc(c) + ' ' + cat[c] + '건'; }).join(' · ') || '없음') + ' (전체 ' + vis.length + '건)</p>';
      }
      panel.innerHTML = '<div class="oj-split">' + gb.html + '<div class="oj-main fin-card">' +
        '<div class="oj-tool"><span class="oj-seg">' + SUBS.map(function (s) { return '<button data-s="' + s[0] + '"' + (VS.sub === s[0] ? ' class="on"' : '') + '>' + s[1] + '</button>'; }).join('') + '</span>' +
        '<select id="vs_r"><option value="week"' + (VS.range === 'week' ? ' selected' : '') + '>이번 주</option><option value="month"' + (VS.range === 'month' ? ' selected' : '') + '>이번 달</option><option value="year"' + (VS.range === 'year' ? ' selected' : '') + '>올해</option></select>' +
        '<span class="oj-btns"><button class="btn btn-solid" id="vs_new">＋ 심방입력</button></span></div>' + body + '</div></div>';
      gb.bind(panel); bindNames(panel, ms);
      Array.prototype.forEach.call(panel.querySelectorAll('.oj-seg button'), function (b) { b.onclick = function () { VS.sub = b.dataset.s; visit(panel); }; });
      panel.querySelector('#vs_r').onchange = function () { VS.range = this.value; visit(panel); };
      panel.querySelector('#vs_new').onclick = function () { visitForm(null, function () { visit(panel); }); };
      Array.prototype.forEach.call(panel.querySelectorAll('.vs-in'), function (b) { b.onclick = function () { visitForm(G.byRid(ms, b.dataset.rid), function () { visit(panel); }); }; });
    }).catch(function (e) { panel.innerHTML = G.msgCard('조회 실패', /visitations/.test(e.message) ? '심방 표(visitations)를 읽지 못했습니다: ' + e.message : e.message); });
  }

  /* ════════════ 교적카드 아래 탭 ════════════ */
  var DETAIL_KEYS = [['교인구분', '교인구분'], ['이메일', '이메일'], ['영문이름', '영문이름'], ['혈액형', '혈액형'], ['전화번호', '집 전화'], ['결혼상태', '결혼상태'], ['결혼기념일', '결혼기념일'], ['환영일', '환영일'], ['인도자', '인도자'], ['임직교회', '임직교회'], ['집례교회', '집례교회'], ['집례자', '집례자'], ['이전교회', '이전교회'], ['직장', '직장'], ['학교', '학교'], ['차량', '차량'], ['특이사항', '개인 특이사항'], ['보안특이사항', '보안 특이사항']];
  function detailTabs(el, cur, closeModal) {
    if (!el) return;
    var T = [['info', '상세정보'], ['visit', '세대심방'], ['note', '기도/특이사항'], ['att', '출석현황']];
    var t = 'info';
    el.innerHTML = '<div class="oj-dtabs">' + T.map(function (x) { return '<button data-t="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '<button class="oj-dprint" title="교적카드 인쇄">🖨 교적카드</button></div><div class="oj-dbody"></div>';
    var bodyEl = el.querySelector('.oj-dbody');
    var ms = G.getAll(), fam = ms.filter(function (x) { return headOf(x) === headOf(cur); });
    function draw() {
      Array.prototype.forEach.call(el.querySelectorAll('.oj-dtabs button[data-t]'), function (b) { b.classList.toggle('on', b.dataset.t === t); });
      if (t === 'info') {
        if (!('교인구분' in cur)) { bodyEl.innerHTML = '<p class="oj-empty">상세정보 칸은 SQL(20261201_0900) 실행 뒤에 쓸 수 있습니다.</p>'; return; }
        var rows = DETAIL_KEYS.filter(function (k) { return cur[k[0]]; });
        bodyEl.innerHTML = rows.length ? rows.map(function (k) { return '<div class="oj-kv"><span>' + esc(k[1]) + '</span><div>' + esc(cur[k[0]]).replace(/\n/g, '<br>') + '</div></div>'; }).join('') : '<p class="oj-empty">입력된 상세정보가 없습니다. 위 「수정」에서 넣을 수 있습니다.</p>';
      } else if (t === 'visit') {
        bodyEl.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
        var keys = fam.map(function (f) { return f['매칭키']; }).filter(Boolean), names = fam.map(function (f) { return f['이름']; });
        var q = 'visitations?select=*&order=visit_date.desc&limit=200&or=(' + ['member_key.in.(' + keys.map(function (k) { return '"' + k.replace(/"/g, '') + '"'; }).join(',') + ')', 'member_name.in.(' + names.map(function (n) { return '"' + n.replace(/"/g, '') + '"'; }).join(',') + ')'].join(',') + ')';
        api('GET', encodeURI(q).replace(/\|/g, '%7C')).then(function (rows) {
          bodyEl.innerHTML = '<div style="text-align:right;margin-bottom:6px"><button class="btn btn-line" id="dv_new" style="padding:3px 12px;font-size:.8rem">＋ 심방등록</button></div>' +
            (rows.length ? '<table class="fin-table" style="font-size:.84rem"><thead><tr><th>날짜</th><th>성도</th><th>종류</th><th>교역자</th><th>내용</th></tr></thead><tbody>' + rows.map(function (v) { return '<tr><td>' + esc(v.visit_date || '') + '</td><td>' + esc(v.member_name || '') + '</td><td>' + esc(v.category || '') + '</td><td>' + esc(v.pastor || '') + '</td><td class="wrap">' + esc(v.content || '') + '</td></tr>'; }).join('') + '</tbody></table>' : emptyLine());
          bodyEl.querySelector('#dv_new').onclick = function () { visitForm(cur, draw); };
        }).catch(function (e) { bodyEl.innerHTML = '<p class="oj-empty">심방 기록을 읽지 못했습니다: ' + esc(e.message) + '</p>'; });
      } else if (t === 'note') {
        bodyEl.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
        api('GET', 'gyojeok_notes?select=*&gyojeok_ref=eq.' + encodeURIComponent(cur['교적ID']) + '&order=note_date.desc,id.desc&limit=300').then(function (rows) {
          var KIND = { prayer: '기도제목', note: '특이사항', yearly: '연간메모' };
          bodyEl.innerHTML = '<div class="oj-noteform"><select id="dn_k"><option value="prayer">기도제목</option><option value="note">특이사항</option><option value="yearly">연간메모</option></select><select id="dn_l"><option>일반</option><option>중요</option><option>긴급</option></select><input type="date" id="dn_d" value="' + ymd(new Date()) + '"><textarea id="dn_b" rows="2" placeholder="내용"></textarea><button class="btn btn-solid" id="dn_s">작성하기</button></div><p class="fin-msg" id="dn_msg"></p>' +
            (rows.length ? '<ul class="oj-list oj-notes">' + rows.map(function (n) { return '<li><span class="fin-pill ' + (n.level === '긴급' ? 'out' : n.level === '중요' ? 'in' : '') + '" style="background:' + (n.level === '일반' ? '#F9F8F5' : '') + '">' + esc(KIND[n.kind] || n.kind) + (n.level !== '일반' ? ' · ' + esc(n.level) : '') + '</span> <small>' + esc(n.note_date) + '</small><div class="oj-body">' + esc(n.body) + '</div></li>'; }).join('') + '</ul>' : emptyLine());
          bodyEl.querySelector('#dn_s').onclick = function () {
            var b = bodyEl.querySelector('#dn_b').value.trim(), msg = bodyEl.querySelector('#dn_msg');
            if (!b) { msg.style.color = '#A33A2A'; msg.textContent = '내용을 쓰세요.'; return; }
            api('POST', 'gyojeok_notes', { gyojeok_ref: Number(cur['교적ID']), member_key: cur['매칭키'] || '', member_name: cur['이름'], kind: bodyEl.querySelector('#dn_k').value, level: bodyEl.querySelector('#dn_l').value, note_date: bodyEl.querySelector('#dn_d').value || ymd(new Date()), body: b })
              .then(draw).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '저장 실패: ' + e.message; });
          };
        }).catch(function () { bodyEl.innerHTML = '<p class="oj-empty">기도/특이사항 표는 SQL(20261201_0900) 실행 뒤에 쓸 수 있습니다.</p>'; });
      } else if (t === 'att') {
        var yr = new Date().getFullYear();
        bodyEl.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
        if (!cur['매칭키'] || String(cur['매칭키']).slice(-1) === '|') { bodyEl.innerHTML = '<p class="oj-empty">생년월일이 없어 출석 기록과 이을 수 없습니다.</p>'; return; }
        api('GET', 'attendance?select=att_date,service,late&member_key=eq.' + encodeURIComponent(cur['매칭키']) + '&att_date=gte.' + (yr - 1) + '-01-01&order=att_date&limit=2000').then(function (rows) {
          var years = [yr, yr - 1];
          bodyEl.innerHTML = years.map(function (y) {
            var r = rows.filter(function (a) { return String(a.att_date).slice(0, 4) === String(y); });
            var svc = {}; r.forEach(function (a) { svc[a.service] = svc[a.service] || {}; var mo = Number(String(a.att_date).slice(5, 7)); svc[a.service][mo] = (svc[a.service][mo] || 0) + 1; });
            var ks = Object.keys(svc);
            return '<div style="margin-bottom:10px"><b>' + y + '년</b> <small>(' + r.length + '회)</small>' + (ks.length ? '<div style="overflow:auto"><table class="fin-table" style="font-size:.8rem"><thead><tr><th>예배</th>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return '<th class="c">' + m + '월</th>'; }).join('') + '<th class="c">계</th></tr></thead><tbody>' + ks.map(function (s) { var tot = 0; return '<tr><td>' + esc(s) + '</td>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { var n = svc[s][m] || 0; tot += n; return '<td class="c">' + (n || '') + '</td>'; }).join('') + '<td class="c"><b>' + tot + '</b></td></tr>'; }).join('') + '</tbody></table></div>' : emptyLine()) + '</div>';
          }).join('');
        }).catch(function (e) { bodyEl.innerHTML = '<p class="oj-empty">출석 기록을 읽지 못했습니다: ' + esc(e.message) + '</p>'; });
      }
    }
    Array.prototype.forEach.call(el.querySelectorAll('.oj-dtabs button[data-t]'), function (b) { b.onclick = function () { t = b.dataset.t; draw(); }; });
    el.querySelector('.oj-dprint').onclick = function () { printCard(cur, fam); };
    draw();
    void closeModal;
  }
  function printCard(m, fam) {
    function r(l, v) { return '<tr><td class="l">' + esc(l) + '</td><td>' + esc(v == null ? '' : v) + '</td></tr>'; }
    var left = [['이름', m['이름']], ['생년월일', G.birthOf(m)], ['성별', m['성별']], ['휴대폰', G.fmtPhone(m['휴대폰'])], ['집 전화', G.fmtPhone(m['전화번호'])], ['이메일', m['이메일']], ['주소', m['주소']]];
    var right = [['교인구분', m['교인구분'] || '교인'], ['직분', m['직책']], ['신급', m['신급']], ['그룹', m['그룹']], ['등록일', m['등록일']], ['환영일', m['환영일']], ['세례일', m['세례일']], ['임직일', m['임직일']], ['인도자', m['인도자']]];
    var more = DETAIL_KEYS.filter(function (k) { return k[0] !== '보안특이사항' && k[0] !== '교인구분' && k[0] !== '이메일' && k[0] !== '전화번호' && k[0] !== '인도자' && k[0] !== '환영일' && m[k[0]]; });
    printHtml('교적카드 ' + m['이름'],
      '<h2>운평장로교회 교적카드</h2><table class="card"><tr><td rowspan="7" style="width:110px;text-align:center">' + (m['사진'] ? '<img src="' + esc(m['사진']) + '" style="width:100px;height:120px">' : '') + '</td><td style="padding:0;border:0" rowspan="7"><table>' + left.map(function (x) { return r(x[0], x[1]); }).join('') + '</table></td><td style="padding:0;border:0" rowspan="7"><table>' + right.map(function (x) { return r(x[0], x[1]); }).join('') + '</table></td></tr></table>' +
      (more.length ? '<h3 style="font-size:13px;margin:14px 0 6px">상세정보</h3><table class="card">' + more.map(function (k) { return r(k[1], m[k[0]]); }).join('') + '</table>' : '') +
      '<h3 style="font-size:13px;margin:14px 0 6px">가족사항</h3><table><tr><th>관계</th><th>이름</th><th>생년월일</th><th>직분</th><th>신급</th><th>휴대폰</th></tr>' + fam.map(function (f) { return '<tr><td>' + esc(f['관계'] || '') + '</td><td>' + esc(f['이름']) + '</td><td>' + esc(G.birthOf(f)) + '</td><td>' + esc(f['직책'] || '') + '</td><td>' + esc(f['신급'] || '') + '</td><td>' + esc(G.fmtPhone(f['휴대폰'])) + '</td></tr>'; }).join('') + '</table>' +
      '<p style="font-size:10px;color:#888;margin-top:14px">출력일 ' + ymd(new Date()) + ' · 개인정보이므로 사용 뒤 파기해 주세요.</p>');
  }

  /* ════════════ 구역 편성표 ════════════ */
  function districts(panel) {
    G.loading(panel);
    Promise.all([load(), api('GET', 'church_settings?select=data&key=eq.districts')]).then(function (res) {
      var ms = res[0], d = res[1] && res[1][0] && res[1][0].data;
      if (!d || !d.list) { panel.innerHTML = '<div class="fin-card">' + emptyLine() + '</div>'; return; }
      var by = {}; ms.forEach(function (m) { by[m['교적ID']] = m; });
      function table(name) {      // name(교적) → 화면은 눌러 여는 이름, 인쇄는 글자만
        function one(id) { return by[id] ? name(by[id]) : '(교적에 없음)'; }
        var homes = 0, people = 0;
        return '<table class="fin-table"><thead><tr><th>구역</th><th>구역장</th><th>인도자</th><th class="num">가정</th><th class="num">인원</th><th>가정(가족)</th></tr></thead><tbody>' + d.list.map(function (z) {
          var n = z.homes.reduce(function (s, h) { return s + h.length; }, 0); homes += z.homes.length; people += n;
          return '<tr><td style="white-space:nowrap"><b>' + esc(z.name) + '</b></td><td style="white-space:nowrap">' + one(z.leader) + '</td><td style="white-space:nowrap">' + one(z.guide) + '</td><td class="num">' + z.homes.length + '</td><td class="num">' + n + '</td><td style="min-width:260px;line-height:1.8">' +
            z.homes.map(function (h) { return '<span style="white-space:nowrap">' + one(h[0]) + '</span>' + (h.length > 1 ? ' <small>(' + h.slice(1).map(one).join(', ') + ')</small>' : ''); }).join(' · ') + '</td></tr>';
        }).join('') + '<tr><td colspan="3"><b>합계</b></td><td class="num"><b>' + homes + '</b></td><td class="num"><b>' + people + '</b></td><td></td></tr></tbody></table>';
      }
      panel.innerHTML = '<div class="fin-card"><div style="display:flex;gap:10px;align-items:center;justify-content:space-between;margin-bottom:12px"><h3 style="margin:0">' + esc(d.title) + '</h3><button type="button" class="btn btn-line" data-print>인쇄</button></div><div style="overflow:auto">' + table(nameLink) + '</div></div>';
      bindNames(panel, ms);
      panel.querySelector('[data-print]').onclick = function () { printHtml(d.title, '<h2>' + esc(d.title) + '</h2>' + table(function (m) { return esc(m['이름']); })); };
    }).catch(function (e) { panel.innerHTML = '<div class="fin-card"><p class="oj-empty">구역 편성표를 읽지 못했습니다: ' + esc(e.message) + '</p></div>'; });
  }

  G.ext = { home: home, districts: districts, members: members, attend: attend, visit: visit, detailTabs: detailTabs };
})();
