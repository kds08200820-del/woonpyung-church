/* 2026 모두의 성경 — 예배 안내 띠 (홈페이지 히어로의 '오늘의 예배' 흐름을 본문 화면 위에 작은 띠로)
   · 주일 1부: 오전 6시부터 '오늘은 주일입니다', 1시간 전부터 '곧 1부 예배가 시작됩니다' + 남은 시간 / 2부: 10:30부터 (1부에 들어간 기기는 제외)
   · 수요기도회는 1시간 전, 새벽기도회(오전 5시)는 30분 전(4:30)부터 '곧 예배가 시작됩니다' + 남은 시간 — 그날 예배가 있을 때만(달력 worship_schedule)
   · 특별예배(성탄절 등)와 그 때문에 쉬는 예배: ../js/bulletins.js 의 SPECIAL_SERVICES · SERVICES_OFF (2026-12-20) — 오전 6시부터 인사, 1시간 전부터 카운트
   · 예배 10분 전 ~ 끝난 뒤 10분: '오늘의 예배 열기' → 홈페이지 첫 화면(정회원은 거기서 순서대로 본다)
   미리 보기: ?worship=countdown | countdown-wed | countdown-dawn */
(function(){
  'use strict';
  var M = window.MODU || {};
  var PAD = 10;
  var SCHED = [
    { kind:'dawn',   label:'새벽기도회', time:'오전 5:00',  days:[1,2,3,4,5,6], from:5*60,    to:6*60,     lead:30,  cal:'새벽기도' },   /* 2026-11-11: 시작 5시(예전 4:30), 4:30 부터 카운트 — 홈페이지 js/worship.js 와 같게 */
    { kind:'wed',    label:'수요기도회', time:'오전 11:00', days:[3],           from:11*60,   to:12*60,    lead:60,  cal:'수요기도회' },   /* 1시간 전부터 */
    { kind:'sunday', part:1, label:'주일 1부 예배', time:'오전 9:20',  days:[0], from:9*60+20, to:10*60+40, lead:200, cal:'' },   /* 주일은 6:00 부터(=200분 전) */
    { kind:'sunday', part:2, label:'주일 2부 예배', time:'오전 11:00', days:[0], from:11*60,   to:12*60+30, lead:30,  cal:'' }    /* 1부에 들어간 사람에겐 2부 카운트 없음 */
  ];
  function kst(){ return new Date(Date.now() + 9*3600000); }   /* getUTC* 가 한국 시각이 되도록 9시간을 더한다 */
  function ymd(d){ return d.toISOString().slice(0,10); }
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function hasSermon(date, service){
    if(!service) return Promise.resolve(true);
    if(!(M.supabaseUrl && M.anonKey)) return Promise.resolve(false);
    var u = M.supabaseUrl.replace(/\/$/, '') + '/rest/v1/worship_schedule?select=sermon_date&sermon_date=eq.' + date + '&service=eq.' + encodeURIComponent(service) + '&limit=1';
    return fetch(u, { headers:{ apikey:M.anonKey, Authorization:'Bearer ' + M.anonKey } })
      .then(function(r){ return r.ok ? r.json() : []; }).then(function(rows){ return !!(rows && rows.length); }).catch(function(){ return false; });
  }
  var fm = location.search.match(/[?&]worship=(countdown(?:-wed|-dawn|-2)?)/);
  var preview = fm ? (fm[1] === 'countdown-wed' ? 'wed' : fm[1] === 'countdown-dawn' ? 'dawn' : fm[1] === 'countdown-2' ? 'sunday2' : 'sunday1') : '';
  function joined(date){ try { return localStorage.getItem('ws_joined_' + date); } catch(e){ return null; } }   /* 홈페이지와 같은 열쇠(같은 도메인) */
  var okCache = {};
  var comb = null;                                             /* 이번 주일 통합예배(1부 없음)? null = 아직 모름 — 주일에만 주보(../js/bulletins.js)를 읽어 판단 */
  function loadCombined(date){
    if(comb !== null) return;
    comb = false;                                              /* 읽는 동안 기본값 */
    fetch('../js/bulletins.js?d=' + date).then(function(r){ return r.ok ? r.text() : ''; }).then(function(t){
      var i = t.indexOf('date: "' + date + '"'); if(i < 0) return;
      var j = t.indexOf('\n    date: "', i + 10); var blk = t.slice(i, j > 0 ? j : i + 20000);
      var m = blk.match(/combined:\s*(true|false)/);
      comb = m ? m[1] === 'true' : /통합\s*예배/.test(blk);
      apply(); tick();
    }).catch(function(){});
  }
  function apply(){
    var p1 = SCHED[2], p2 = SCHED[3];
    p1.days = comb ? [] : [0];
    p2.single = !!comb; p2.label = comb ? '주일 예배' : '주일 2부 예배'; p2.lead = comb ? 200 : 30;
  }
  /* 특별예배 자료는 주보 파일에 있다 — 하루 한 번 읽고, 읽기 전에는 띠를 띄우지 않는다(쉬는 예배를 잘못 알리지 않게). 못 읽으면 평소 시간표대로 */
  var spc = null, spcReady = false;
  function loadSpecial(){
    function done(){ try { spc = typeof WPC_SPECIAL !== 'undefined' ? WPC_SPECIAL : null; } catch(e){ spc = null; } spcReady = true; tick(); }
    loadBulletins().then(done, done);
  }
  function specialSched(sp){ var a = spc.min(sp.start); return { kind:'special', label:sp.name, time:spc.time(sp), from:a, to:spc.min(sp.end), lead:sp.lead || Math.max(60, a - 360), cal:'', greeting:sp.greeting }; }
  function pname(sc){ return sc.kind === 'sunday' && !sc.single && sc.part ? sc.part + '부 ' : ''; }                                            /* '날짜|예배' → true/false (달력 확인은 하루 한 번) */

  var bar = null;
  function ensure(){
    if(bar) return bar;
    var view = document.getElementById('v-read'), head = view && view.querySelector('.vhead');
    if(!head) return null;
    bar = document.createElement('a'); bar.id = 'moWorship'; bar.className = 'mo-worship'; bar.hidden = true;
    bar.innerHTML = '<span class="mw-t"></span><span class="mw-c"></span><span class="mw-go">›</span>';
    bar.addEventListener('click', function(){
      var st = bar.dataset.state, pt = bar.dataset.part;
      if(st === 'live' && pt) try { localStorage.setItem('ws_joined_' + ymd(kst()), pt); } catch(e){}
      if(st === 'live') attend(bar.dataset.svc);
    });
    head.parentNode.insertBefore(bar, head.nextSibling);
    return bar;
  }
  /* 출석 (2026-09-27) — 홈페이지 히어로와 같은 rpc attend_hero. 로그인 세션은 같은 도메인이라 그대로 쓴다 */
  function session(){
    try { var ref = new URL(M.supabaseUrl).hostname.split('.')[0], raw = localStorage.getItem('sb-' + ref + '-auth-token'); if(!raw) return null;
      var s0 = JSON.parse(raw), s = s0 && s0.currentSession ? s0.currentSession : s0; return s && s.access_token ? s.access_token : null; } catch(e){ return null; }
  }
  function tell(m){ try { if(window.APP && APP.toast) APP.toast(m); } catch(e){} }
  function attend(svc){
    if(!svc || preview || !M.supabaseUrl) return;
    var tk = session(); if(!tk){ tell('로그인하면 출석이 기록됩니다'); return; }
    fetch(M.supabaseUrl.replace(/\/$/, '') + '/rest/v1/rpc/attend_hero', { method:'POST', keepalive:true,
      headers:{ apikey:M.anonKey, Authorization:'Bearer ' + tk, 'Content-Type':'application/json' }, body:JSON.stringify({ p_service:svc }) })
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(j){
        if(!j) return;
        if(j.ok && !j.already) tell('출석했습니다 — ' + svc + (j.late ? ' · ' + j.late_min + '분 늦음' : ' · 정시'));
        else if(j.ok && j.already) tell('오늘 ' + svc + ' 출석은 이미 되어 있습니다');
        else if(j.why === 'member') tell('내 정보에서 교적을 연결하면 출석이 기록됩니다');
      }).catch(function(){});
  }
  function svcName(sc){ return sc.kind === 'sunday' ? (sc.single ? '주일 예배' : '주일 ' + sc.part + '부') : sc.kind === 'wed' ? '수요기도회' : sc.kind === 'dawn' ? '새벽기도회' : sc.kind === 'special' ? sc.label : ''; }
  function show(title, count, href, state){
    if(!bar || bar.dataset.state !== state) ensure();
    var b = ensure(); if(!b) return;
    b.querySelector('.mw-t').textContent = title;
    b.querySelector('.mw-c').textContent = count || '';
    b.href = href; b.hidden = false; b.dataset.state = state; b.dataset.part = curPart; b.dataset.svc = curSvc;
  }
  function hide(){ if(bar) bar.hidden = true; }

  var curPart = '', curSvc = '';
  function tick(){
    var n = kst(), dow = n.getUTCDay(), date = ymd(n), sec = n.getUTCHours()*3600 + n.getUTCMinutes()*60 + n.getUTCSeconds();
    var pick = null, sc, i;
    if(dow === 0 && !preview) loadCombined(date);
    if(!preview && !spcReady){ hide(); return; }
    var jn = joined(date), sp = !preview && spc ? spc.on(date) : null;
    if(sp){
      var ss = specialSched(sp), sl = ss.from*60 - sec;
      if(sec >= (ss.from - PAD)*60 && sec <= (ss.to + PAD)*60) pick = { sc:ss, left:sl, live:true };
      else if(sl > PAD*60 && sl <= ss.lead*60) pick = { sc:ss, left:sl, live:false };
    }
    for(i = 0; i < SCHED.length && !pick; i++){
      sc = SCHED[i];
      if(!preview && spc && spc.off(date, sc.kind)) continue;
      if(preview){ if((sc.kind + (sc.part || '')) === preview){ pick = { sc:sc, left: 25*60, live:false }; break; } continue; }
      if(sc.days.indexOf(dow) < 0) continue;
      var left = sc.from*60 - sec;
      /* 주일 2부 카운트(10:30~10:50)는 1부 진행 중과 겹친다 — 1부에 들어가지 않은 사람에겐 2부 카운트가 먼저 */
      if(sc.kind === 'sunday' && sc.part === 1 && !jn && sc.days.length){ var p2 = SCHED[i+1]; var l2 = p2.from*60 - sec; if(l2 > PAD*60 && l2 <= p2.lead*60){ pick = { sc:p2, left:l2, live:false }; break; } }
      if(sec >= (sc.from - PAD)*60 && sec <= (sc.to + PAD)*60){ pick = { sc:sc, left:left, live:true }; break; }
      if(sc.kind === 'sunday' && sc.part === 2 && !sc.single && jn) continue;
      if(left > PAD*60 && left <= sc.lead*60){ pick = { sc:sc, left:left, live:false }; break; }
    }
    if(!pick){ hide(); return; }
    sc = pick.sc; curPart = sc.part ? String(sc.part) : ''; curSvc = svcName(sc);
    var key = date + '|' + sc.cal;
    if(!preview && sc.cal){
      if(okCache[key] === undefined){ okCache[key] = null; hasSermon(date, sc.cal).then(function(ok){ okCache[key] = ok; tick(); }); }
      if(!okCache[key]){ hide(); return; }
    }
    var href = preview ? '../index.html?worship=' + sc.kind : '../index.html';
    if(pick.live){ show(sc.kind === 'sunday' ? pname(sc) + '예배가 진행 중입니다' : '오늘의 예배 · ' + sc.label, sc.kind === 'sunday' ? pname(sc) + '예배 참여하기' : '열기', href, 'live'); return; }
    var l = pick.left, soon = !(sc.kind === 'special' || sc.kind === 'sunday' && (sc.part === 1 || sc.single)) || l <= 3600;
    if(!soon){ show(sc.greeting || '오늘은 주일입니다', sc.label + ' ' + sc.time, href, 'day'); return; }
    var h = Math.floor(l/3600), m = Math.floor(l%3600/60), s = l%60;
    show('곧 ' + (sc.kind === 'sunday' ? pname(sc) + '예배' : sc.label) + '가 시작됩니다', (h ? h + ':' : '') + pad(m) + ':' + pad(s), href, 'soon');
  }
  /* ── 이번 주 예배순서 시트 (더보기 → 예배순서) — 홈페이지 주보(../js/bulletins.js)의 순서 ── */
  var bulP = null;
  function loadBulletins(){
    if(bulP) return bulP;
    bulP = new Promise(function(res){   /* 특별예배 확인에도 쓴다 */
      try { if(typeof BULLETINS !== 'undefined') return res(BULLETINS); } catch(e){}
      var sc = document.createElement('script'); sc.src = '../js/bulletins.js?d=' + ymd(kst());
      sc.onload = function(){ try { res(typeof BULLETINS !== 'undefined' ? BULLETINS : []); } catch(e){ res([]); } };
      sc.onerror = function(){ bulP = null; res([]); };
      document.head.appendChild(sc);
    });
    return bulP;
  }
  function escH(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
  var sheet = null;
  function closeOrder(){ if(sheet) sheet.hidden = true; }
  function openOrder(){
    if(!sheet){
      sheet = document.createElement('div'); sheet.id = 'moOrder'; sheet.className = 'mo-order'; sheet.hidden = true;
      sheet.innerHTML = '<div class="mm-sheet"><div class="mm-head"><b>예배순서</b><button type="button" class="mp-x" id="moOrderX" aria-label="닫기">✕</button></div><div id="moOrderBody"><p class="mo-o-empty">불러오는 중…</p></div></div>';
      document.body.appendChild(sheet);
      sheet.addEventListener('click', function(e){ if(e.target === sheet) closeOrder(); });
      document.getElementById('moOrderX').onclick = closeOrder;
    }
    sheet.hidden = false;
    var body = document.getElementById('moOrderBody');
    loadBulletins().then(function(L){
      var lim = ymd(new Date(kst().getTime() + 864e5)), b = null;
      for(var i = 0; i < (L || []).length; i++) if(L[i].date <= lim){ b = L[i]; break; }
      if(!b || !(b.order || []).length){ body.innerHTML = '<p class="mo-o-empty">이번 주 주보가 아직 없습니다.</p>'; return; }
      var rows = b.order.map(function(l){ var p = String(l).split(/\s*·\s*/); return '<li><span class="mo-o-h">' + escH(p[0]) + '</span><span class="mo-o-r">' + escH(p.slice(1).join(' · ')) + '</span></li>'; }).join('');
      body.innerHTML = '<div class="mo-o-top">' + escH(b.dateLabel || b.date) + ' · 주일 낮 예배</div>' +
        '<div class="mo-o-t">«' + escH(b.title) + '»' + (b.scripture ? ' · ' + escH(b.scripture) : '') + '</div>' +
        '<ol class="mo-o-list">' + rows + '</ol>' +
        (b.wed ? '<div class="mo-o-side"><b>수요기도회</b> ' + escH(String(b.wed).replace(/^수요기도회 · /, '')) + '</div>' : '') +
        (b.dawn ? '<div class="mo-o-side"><b>새벽기도회</b> ' + escH(String(b.dawn).replace(/^새벽기도회 · /, '')) + '</div>' : '') +
        (typeof WPC_SPECIAL !== 'undefined' ? WPC_SPECIAL.week(b.date) : []).map(function(s){ return '<div class="mo-o-side"><b>' + escH(s.name) + '</b> ' + escH(WPC_SPECIAL.line(s)) + '</div>'; }).join('') +
        '<a class="mo-o-go" href="../word.html?open=sunday#sermon">순서대로 보기 ›</a>';
    });
  }
  window.MODU_WORSHIP = { openOrder: openOrder, closeOrder: closeOrder };

  function start(){ if(!ensure()){ setTimeout(start, 500); return; } tick(); setInterval(tick, 1000); loadSpecial(); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
