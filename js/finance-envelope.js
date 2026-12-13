/* finance-envelope.js — 재정관리 ▸ 전표입력 ▸ 봉투 스캔 입력 · 설정 ▸ AI 키 (2026-12-06)
   담임목사: "스캔을 하면 pdf 로 만들어 저장하면 자동으로 분류해서 항목별로 입력하는 시스템을 홈페이지에 구축해 주세요"
             "api 입력할 수 있도록 하세요"
   · 엡손 ES-580W 로 헌금봉투(헌금봉투_시안_봉투 — 공용 봉투) 묶음을 스캔한 PDF(또는 JPG · PNG)를 올린다.
   · 쪽마다 그림(JPEG)으로 바꿔 서버의 봉투 읽기 기능(Edge Function envelope-ocr)에 보내면
     AI 가 손글씨 이름 · 배우자 · 드린 방법 · 항목별 금액 · 합계를 읽어 돌려준다. 그림은 서버에 저장하지 않는다.
   · 봉투마다 카드로 보여 주고(그림 옆에 읽은 값), 재정부가 확인 · 고친 뒤 「넣기」를 누르면 헌금 전표로 들어간다.
     봉투 한 장에 항목이 여럿이면 항목마다 전표 한 줄. 수단: 현금 / 온라인 → 통장. 적요: 봉투 스캔.
   · 빈 쪽(봉투 뒷면 등)은 건너뛴다. 합계가 항목 합과 다르거나 AI 가 확실하지 않다고 한 곳은 붉게 표시한다.
   · 글씨 학습(2026-12-06 담임목사: "사람의 글씨체가 다 다릅니다. 이를 학습해서 매칭하도록. 반복되는 매칭으로 일치율을 높여 가는 시스템"):
     넣을 때마다 「AI 가 읽은 글자 → 재정부가 확정한 글자」 짝을 fin_env_learn 에 쌓는다(이름 · 봉투 항목 → 계정).
     다음 스캔에서 같은 글자로 읽히면 가장 많이 확정된 짝으로 바로 맞추고(「학습으로 맞춤」),
     처음 보는 글자는 AI 의 다른 읽기 후보(name_alts)와 자모 단위로 비슷한 교적 이름을 찾아 맞추거나 「혹시: …」로 보인다.
     봉투마다 맞았는지를 fin_env_log 에 남겨 일치율(처음 50장 → 최근 50장)을 화면 위에 보인다. 교적 이름은 AI 에 보내지 않는다.
   · AI 키: 설정 ▸ AI 키 에서 넣는다(fin_ai_keys — 화면에서는 다시 읽을 수 없고 끝 4자리만 보인다).
     넣지 않으면 서버에 이미 있는 AI 키(상담 AI 와 같은 키)를 쓴다.
   · 월정 봉투의 이름 · QR 스티커(봉투 스티커 화면에서 뽑음 — finance-sticker.js): 그림에서 QR 을 찾으면 이름 · 배우자를
     글씨 대신 QR 로 맞춘다(동명이인도 정확히). QR 을 못 읽으면 지금처럼 글씨로 맞춘다.
   · 재정부 확인 칸(2026-12-07 담임목사: "이 박스에 체크 되어 있는 것을 수입으로" · "o 또는 v"): 감사 · 절기 · 세례교인 봉투는
     칸에 O · V 가 있는 봉투만, 특별헌금 · 월정 봉투는 확인 칸에 표시가 있는 줄 · 주만 「넣기」가 켜진다(재정부가 화면에서 켤 수는 있다).
     확인 칸이 없는 예전 봉투(checked = null)는 지금까지처럼 넣는다.
   · 주일학교 헌금봉투(2026-12-07 담임목사: "개별 헌금 내역이 들어가게 해야 합니다"): 학생마다 전표 한 줄.
     계정은 학생의 부서에 따라 「유년부」 · 「중고등부」. 재정부 확인 표시가 있어야 「넣기」가 켜진다.
*/
window.FinEnvelope = (function () {
  'use strict';
  // 봉투에 인쇄된 항목 → 장부 계정(앞에 있는 이름부터 찾는다). 계정이 없으면 빈칸(직접 고름).
  var LABEL_MAP = [
    ['십일조', ['십일조']], ['감사헌금', ['감사헌금']], ['생일감사헌금', ['생일감사헌금', '생일감사']], ['선교헌금', ['선교헌금']], ['건축헌금', ['건축헌금']],
    ['일천번예물', ['일천번예물', '일천번기도']], ['차량헌금', ['차량헌금']], ['부활절 감사헌금', ['부활절 감사헌금', '부활절']],
    ['맥추절 감사헌금', ['맥추절 감사헌금', '맥추절']], ['추수감사주일 감사 헌금', ['추수감사주일 감사 헌금', '추수감사절']],
    ['성탄절 감사헌금', ['성탄절 감사헌금', '성탄절']], ['신년감사헌금', ['신년감사헌금', '신년감사']],
    ['송구영신 감사 헌금', ['송구영신 감사 헌금', '송구영신']], ['명절 가정예배 헌금', ['명절 가정예배 헌금', '명절 가정 감사']],
    // 2026-12-07 새 절기 봉투는 절기 이름만 인쇄한다
    ['부활절', ['부활절 감사헌금', '부활절']], ['맥추절', ['맥추절 감사헌금', '맥추절']], ['추수감사주일', ['추수감사주일 감사 헌금', '추수감사절']],
    ['성탄절', ['성탄절 감사헌금', '성탄절']], ['신년', ['신년감사헌금', '신년감사']], ['송구영신', ['송구영신 감사 헌금', '송구영신']], ['명절 가정예배', ['명절 가정예배 헌금', '명절 가정 감사']],
    ['특별헌금', ['특별헌금']], ['세례교인 의무금', ['총회세례금', '세례교인 의무금', '세례의무금']]
  ];
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  var PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  var st = { envs: [], date: '', svc: null, busy: false, stop: false };   // 화면을 닫았다 열어도 읽은 봉투는 남는다

  function norm(s) { return String(s || '').replace(/\s+/g, ''); }
  function accFor(label, other, incAccs) {
    var has = {}; incAccs.forEach(function (a) { has[norm(a)] = a; });
    var lf = learned('label', labelKey(label, other)); if (lf && has[norm(lf.final)]) return has[norm(lf.final)];   // 학습한 짝
    var L = norm(label), hit = '';
    LABEL_MAP.some(function (p) { if (norm(p[0]) === L) { p[1].some(function (c) { if (has[norm(c)]) { hit = has[norm(c)]; return true; } return false; }); return true; } return false; });
    if (hit) return hit;
    if (has[L]) return has[L];
    var o = norm(other);   // 「기타 ( )」 괄호 안 글자로 계정 찾기
    if (o) { var k = Object.keys(has).filter(function (a) { return a.indexOf(o) >= 0 || o.indexOf(a) >= 0; }); if (k.length === 1) return has[k[0]]; }
    return '';
  }
  function findMem(C, name) {
    var hits = (C.M.members || []).filter(function (x) { return x.name === name; });
    return { mem: hits.length === 1 ? hits[0] : null, many: hits.length > 1 };
  }
  // ── 글씨 학습 · 비슷한 이름 ──
  function jamo(str) {   // 한글 음절 → 초 · 중 · 종성 (비슷한 글씨 비교용)
    var out = [];
    String(str || '').split('').forEach(function (ch) {
      var c = ch.charCodeAt(0) - 0xAC00;
      if (c >= 0 && c < 11172) { out.push('c' + Math.floor(c / 588), 'v' + Math.floor((c % 588) / 28), 't' + (c % 28)); } else out.push(ch);
    });
    return out;
  }
  function simName(a, b) {
    var x = jamo(a), y = jamo(b); if (!x.length || !y.length) return 0;
    var d = [], i, j;
    for (i = 0; i <= x.length; i++) { d[i] = [i]; }
    for (j = 0; j <= y.length; j++) d[0][j] = j;
    for (i = 1; i <= x.length; i++) for (j = 1; j <= y.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    return 1 - d[x.length][y.length] / Math.max(x.length, y.length);
  }
  function learned(kind, raw) {   // 같은 글자로 읽혔을 때 가장 많이 확정된 짝
    var m = (st.learn && st.learn[kind]) || {}, a = m[raw];
    return a && a.length ? a[0] : null;
  }
  // 읽은 이름(+ 다른 후보) → { name, how: read|alt|learn|similar|none, sugg: [이름…] }
  function resolveName(C, raw, alts) {
    raw = String(raw || '').replace(/\s/g, ''); if (!raw) return { name: '', how: 'none', sugg: [] };
    var cands = [raw].concat((alts || []).map(function (a) { return String(a || '').replace(/\s/g, ''); }).filter(Boolean));
    var mems = C.M.members || [], i, f;
    if (findMem(C, raw).mem) return { name: raw, how: 'read', sugg: [] };
    for (i = 0; i < cands.length; i++) { f = learned('name', cands[i]); if (f && (findMem(C, f.final).mem || f.hits >= 2)) return { name: f.final, how: 'learn', sugg: [], hits: f.hits }; }
    for (i = 1; i < cands.length; i++) if (findMem(C, cands[i]).mem) return { name: cands[i], how: 'alt', sugg: [] };
    var seen = {}, sc = [];
    mems.forEach(function (m) { if (!m.name || seen[m.name]) return; seen[m.name] = 1; var b = 0; cands.forEach(function (c) { b = Math.max(b, simName(c, m.name)); }); if (b >= 0.6) sc.push({ n: m.name, s: b }); });
    sc.sort(function (a, b) { return b.s - a.s; });
    if (sc.length && sc[0].s >= 0.75 && (sc.length === 1 || sc[0].s - sc[1].s >= 0.1)) return { name: sc[0].n, how: 'similar', sugg: sc.slice(1, 3).map(function (x) { return x.n; }) };
    return { name: raw, how: 'none', sugg: sc.slice(0, 3).map(function (x) { return x.n; }) };
  }
  function labelKey(label, other) { return norm(label) + (other ? '|' + norm(other) : ''); }
  // 주일학교 헌금봉투 — 학생 줄의 계정(부서마다)과 이름 맞추기
  function isMid(role, groups) { return role === '중학생' || role === '고등학생' || /중등부|고등부|중고등/.test(groups); }
  function ssAcc(mem, dept, incAccs) {
    var mid = mem ? isMid(String(mem.ss || ''), String(mem.group || '') + ' ' + String(mem.belong || '')) : /중|고/.test(String(dept || '').replace('유초등', ''));
    if (!mem && !mid && !/유|초|년/.test(String(dept || ''))) return '';   // 부서를 알 수 없으면 직접 고른다
    var want = mid ? ['중고등부'] : ['유년부', '유초등부'];
    return want.filter(function (w) { return incAccs.indexOf(w) >= 0; })[0] || '';
  }
  function ssKids(C) {
    return (C.M.members || []).filter(function (m) {
      var g = String(m.group || '') + ' ' + String(m.belong || ''), r = String(m.ss || '');
      return r !== '교사' && r !== '부장' && r !== '서기' && (r === '어린이' || isMid(r, g) || /유초등부/.test(g));
    });
  }
  // 같은 이름이 학생 가운데 하나면 그 학생(어른 동명이인이 있어도), 아니면 교적에서 하나일 때만
  function ssMem(C, name) {
    var k = ssKids(C).filter(function (m) { return m.name === name; });
    return k.length === 1 ? k[0] : (k.length ? null : findMem(C, name).mem);
  }
  function pad(n) { return ('0' + n).slice(-2); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function thisSunday() { var d = new Date(); d.setDate(d.getDate() - d.getDay()); return ymd(d); }

  // ── AI 키 화면(설정 ▸ AI 키) ──
  function renderKey(panel, C) {
    var esc = C.esc;
    panel.innerHTML = '<div class="fin-card" style="max-width:720px"><h3 style="margin:0 0 6px">AI 키 — 봉투 스캔 입력에 쓰는 AI</h3>' +
      '<p style="margin:0 0 12px;font-size:.88rem;color:#565552;line-height:1.7">헌금봉투 손글씨를 읽는 AI 의 키를 넣습니다. 넣은 키는 서버에만 두고, 이 화면에서도 다시 볼 수 없습니다(끝 4자리만 보임).<br>' +
      '<span style="color:#898885">넣지 않으면 서버에 이미 있는 AI 키(상담 AI 와 같은 키)를 씁니다.</span></p>' +
      '<div id="ak_stat" style="padding:10px 12px;background:#F4F4F2;border:1px solid #E5E4E1;font-size:.9rem;margin-bottom:14px">상태를 읽는 중…</div>' +
      '<div style="display:grid;grid-template-columns:110px 1fr;gap:10px 12px;align-items:center;font-size:.9rem">' +
      '<label for="ak_prov"><b>AI</b></label><select id="ak_prov" style="padding:6px 8px;max-width:320px"><option value="anthropic">Claude (Anthropic)</option><option value="gemini">Gemini (Google)</option></select>' +
      '<label for="ak_key"><b>API 키</b></label><input id="ak_key" type="password" autocomplete="off" placeholder="sk-ant-… 또는 AIza…" style="padding:7px 9px">' +
      '<label for="ak_model"><b>모델</b> <small style="font-weight:400;color:#898885">(선택)</small></label><input id="ak_model" placeholder="비우면 기본: claude-haiku-5-5 / gemini-2.5-flash" style="padding:7px 9px">' +
      '</div><div style="display:flex;gap:8px;align-items:center;margin-top:14px"><button class="btn btn-solid" id="ak_save">저장</button><button class="btn" id="ak_clear">키 지우기</button><span class="fin-msg" id="ak_msg"></span></div></div>';
    var stat = panel.querySelector('#ak_stat'), msg = panel.querySelector('#ak_msg');
    function load() {
      C.call('aiKeyStatus').then(function (r) {
        if (r && r.saved) {
          stat.innerHTML = '✓ 저장된 키: <b>' + (r.provider === 'gemini' ? 'Gemini' : 'Claude') + '</b> · 끝 4자리 <b>…' + esc(r.last4 || '') + '</b>' + (r.model ? ' · 모델 ' + esc(r.model) : '') +
            (r.updated_at ? ' <span style="color:#898885">(' + esc(String(r.updated_at).slice(0, 10)) + ')</span>' : '');
          panel.querySelector('#ak_prov').value = r.provider || 'anthropic';
          panel.querySelector('#ak_model').value = r.model || '';
        } else stat.innerHTML = '저장된 키가 없습니다 — 서버에 있는 AI 키를 씁니다.';
      }).catch(function (e) {
        stat.innerHTML = /fin_ai_key|schema cache|404|Could not find/.test(e.message) ? 'AI 키 표가 아직 없습니다(SQL 20261206_2100 실행 전).' : '<span style="color:#A33A2A">' + esc(e.message) + '</span>';
      });
    }
    function save(clear) {
      var key = clear ? '' : panel.querySelector('#ak_key').value.trim();
      if (!clear && key.length < 20) { msg.style.color = '#A33A2A'; msg.textContent = '키를 끝까지 붙여 넣어 주세요.'; return; }
      if (clear && !confirm('저장된 AI 키를 지울까요? 지우면 서버에 있는 AI 키를 씁니다.')) return;
      msg.style.color = '#898885'; msg.textContent = '저장 중…';
      C.call('aiKeySet', { provider: panel.querySelector('#ak_prov').value, key: key, model: clear ? '' : panel.querySelector('#ak_model').value.trim() }).then(function () {
        panel.querySelector('#ak_key').value = ''; msg.style.color = 'green'; msg.textContent = clear ? '✓ 지웠습니다.' : '✓ 저장했습니다.'; load();
      }).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = '저장하지 못했습니다: ' + e.message; });
    }
    panel.querySelector('#ak_save').onclick = function () { save(false); };
    panel.querySelector('#ak_clear').onclick = function () { save(true); };
    load();
  }

  // ── 봉투 스캔 입력 화면 ──
  function render(panel, C) {
    var esc = C.esc, won = C.won;
    var incAccs = (C.M.accounts || []).filter(function (a) { return String(a['구분']) === '수입'; }).map(function (a) { return a['계정명']; });
    var svcs = (C.M.services || []).map(function (s) { return s['예배명']; });
    if (!st.date) st.date = thisSunday();
    if (st.svc == null) st.svc = svcs[0] || '';
    panel.innerHTML =
      '<div class="fin-card"><h3 style="margin:0 0 6px">봉투 스캔 입력 — 헌금봉투를 AI 로 읽어 전표 넣기</h3>' +
      '<p style="margin:0 0 10px;font-size:.88rem;color:#565552;line-height:1.7">엡손 스캐너로 헌금봉투를 한꺼번에 스캔해 <b>PDF</b>(또는 JPG · PNG)로 저장한 뒤 올리세요. 봉투 한 장마다 이름 · 항목 · 금액을 읽어 아래에 보여 드립니다. ' +
      '그림과 비교해 확인 · 고친 뒤 「넣기」를 누르면 헌금 전표로 들어갑니다.<br><span style="color:#898885">빈 쪽(봉투 뒷면)은 건너뜁니다. AI 키는 설정 ▸ AI 키 에서 넣습니다.</span></p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:.88rem;margin-bottom:10px">' +
      '<label>헌금 일자 <input type="date" id="ev_date" value="' + esc(st.date) + '" style="padding:5px 7px"></label>' +
      '<label>예배 <select id="ev_svc" style="padding:5px 7px"><option value="">(없음)</option>' + svcs.map(function (s) { return '<option' + (s === st.svc ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select></label>' +
      '<span style="color:#A7A6A3">봉투에 적힌 날짜와 다르면 카드에 표시합니다</span></div>' +
      '<div id="ev_drop" style="border:2px dashed #D9D8D5;border-radius:2px;padding:22px 16px;text-align:center;background:#FDFCF9">' +
      '<div style="font-size:.95rem;margin-bottom:10px">스캔한 봉투 파일을 <b>여기로 끌어다 놓거나</b></div>' +
      '<label class="btn btn-solid" style="cursor:pointer">📂 스캔 파일 고르기<input type="file" id="ev_file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/*" multiple hidden></label>' +
      '<div style="font-size:.8rem;color:#A7A6A3;margin-top:8px">.pdf · .jpg · .png — 여러 파일도 됩니다</div></div>' +
      '<div style="margin-top:8px;display:flex;gap:10px;align-items:center"><span class="fin-msg" id="ev_msg"></span><button class="btn" id="ev_stop" style="display:none">멈추기</button></div></div>' +
      '<div id="ev_body"></div>';
    var msg = panel.querySelector('#ev_msg'), body = panel.querySelector('#ev_body');
    panel.querySelector('#ev_date').onchange = function (e) { st.date = e.target.value; draw(); };
    panel.querySelector('#ev_svc').onchange = function (e) { st.svc = e.target.value; };
    panel.querySelector('#ev_stop').onclick = function () { st.stop = true; };
    panel.querySelector('#ev_file').onchange = function (e) { take(e.target.files); e.target.value = ''; };
    var dz = panel.querySelector('#ev_drop');
    function on(v) { dz.style.background = v ? '#FBEDEA' : '#FDFCF9'; dz.style.borderColor = v ? '#C62828' : '#D9D8D5'; }
    ['dragenter', 'dragover'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; on(true); }); });
    dz.addEventListener('dragleave', function (e) { if (!dz.contains(e.relatedTarget)) on(false); });
    dz.addEventListener('drop', function (e) { e.preventDefault(); on(false); take(e.dataTransfer.files); });
    if (!window.__evNoNav) { window.__evNoNav = true; ['dragover', 'drop'].forEach(function (ev) { window.addEventListener(ev, function (e) { if (document.getElementById('ev_drop') && !(e.target.closest && e.target.closest('#ev_drop'))) e.preventDefault(); }); }); }

    function say(t, color) { msg.style.color = color || '#898885'; msg.textContent = t; }
    function take(files) {
      files = Array.prototype.slice.call(files || []);
      if (!files.length) return;
      if (st.busy) { alert('앞 파일을 읽는 중입니다. 끝난 뒤 올려 주세요.'); return; }
      st.busy = true; st.stop = false; panel.querySelector('#ev_stop').style.display = '';
      say('쪽을 그림으로 바꾸는 중…');
      var pages = [];
      files.reduce(function (p, f) { return p.then(function () { return toImages(f).then(function (imgs) { imgs.forEach(function (im, i) { pages.push({ file: f.name, page: i + 1, img: im.big, thumb: im.small }); }); }); }); }, Promise.resolve())
        .then(function () {
          if (!pages.length) throw new Error('읽을 쪽이 없습니다.');
          var start = st.envs.length;
          pages.forEach(function (p) { st.envs.push({ file: p.file, page: p.page, img: p.img, thumb: p.thumb, state: 'wait', on: true }); });
          draw();
          return readAll(st.envs.slice(start));
        })
        .then(function () { say(st.stop ? '멈췄습니다. 남은 봉투는 카드의 「읽기」로 다시 읽을 수 있습니다.' : '✓ 다 읽었습니다. 그림과 비교해 확인한 뒤 「넣기」를 누르세요.', st.stop ? '#B26A00' : 'green'); })
        .catch(function (e) { say(e.message, '#A33A2A'); })
        .then(function () { st.busy = false; panel.querySelector('#ev_stop').style.display = 'none'; draw(); });
    }
    function readAll(list) {
      var i = 0, done = 0;
      function next() {
        if (st.stop || i >= list.length) return Promise.resolve();
        var env = list[i++];
        return readOne(env).then(function () { done++; say('읽는 중… ' + done + ' / ' + list.length); return next(); });
      }
      return Promise.all([next(), next()]);   // 두 장씩 함께
    }
    function readOne(env) {
      env.state = 'read'; env.err = ''; drawCard(env);
      var qr = window.FinSticker ? window.FinSticker.read(env.img, C.M.members) : Promise.resolve(null);
      return Promise.all([C.call('readEnvelope', { image: env.img.replace(/^data:image\/\w+;base64,/, '') }), qr]).then(function (a) {
        fill(env, (a[0] && a[0].result) || {}, a[1]);
      }).catch(function (e) {
        env.state = 'err'; env.err = e.message || String(e);
        if (e.needKey || /AI 키가 없습니다/.test(env.err)) { st.stop = true; say('AI 키가 없습니다. 설정 ▸ AI 키 에서 넣어 주세요.', '#A33A2A'); }
      }).then(function () { drawCard(env); sum(); });
    }
    function fill(env, r, qr) {
      env.qrMem = null; env.qrSp = null;
      if (r.blank && !qr) { env.state = 'blank'; env.on = false; return; }
      env.state = 'ok';
      env.rawName = String(r.name || '').replace(/\s/g, ''); env.rawSpouse = String(r.spouse || '').replace(/\s/g, '');
      var rn = resolveName(C, env.rawName, r.name_alts), rs = resolveName(C, env.rawSpouse, r.spouse_alts);
      env.name = rn.name; env.nameHow = rn.how; env.nameSugg = rn.sugg; env.autoName = rn.name;
      env.spouse = rs.name; env.spouseHow = rs.how; env.spouseSugg = rs.sugg; env.autoSpouse = rs.name;
      if (qr && qr.mem) {   // 스티커 QR — 글씨보다 앞선다
        env.qrMem = qr.mem; env.name = qr.mem.name; env.nameHow = 'qr'; env.nameSugg = []; env.autoName = env.name;
        if (qr.spouse) { env.qrSp = qr.spouse; env.spouse = qr.spouse.name; env.spouseHow = 'qr'; env.spouseSugg = []; env.autoSpouse = env.spouse; }
      }
      env.method = r.method === 'online' ? 'online' : (r.method === 'cash' ? 'cash' : '');
      env.kind = ['yearly', 'weekly', 'special', 'baptism', 'sschool'].indexOf(r.kind) >= 0 ? r.kind : 'common';   // 월정(1년용 · 항목마다 한 장) · 매주(1년용 · 달마다 1~5주 칸) · 특별(줄마다) · 세례교인
      env.chk = (env.kind === 'common' || env.kind === 'baptism' || env.kind === 'sschool') && typeof r.checked === 'boolean' ? r.checked : null;   // 재정부 확인 칸. null = 칸이 없는 봉투
      env.on = true;   // 「수기로 금액이 적혀 있다면 재정부 확인이 없어도 상관 없습니다」(2026-12-09 담임목사) — 금액이 있는 줄은 확인 표시와 상관없이 넣는다
      env.month = r.month; env.day = r.day; env.total = r.total == null ? null : Number(r.total);
      env.unclear = Array.isArray(r.unclear) ? r.unclear : [];
      env.items = (Array.isArray(r.items) ? r.items : []).map(function (it) {
        var a0 = it.amount == null ? 0 : Math.round(Number(it.amount) || 0), c0 = accFor(it.label, it.other, incAccs);
        return { label: String(it.label || ''), other: String(it.other || ''), amt: a0, amt0: a0, acc: c0, acc0: c0 };
      });
      if (env.kind === 'yearly') {   // 1월~12월 줄 → 달마다 한 줄. 확인 표시가 있고 아직 넣지 않은 달만 켠다(drawCard)
        var acc = accFor(r.item, '', incAccs);
        env.items = (Array.isArray(r.months) ? r.months : []).filter(function (m) { return Number(m.month) >= 1 && Number(m.month) <= 12; }).map(function (m) {
          var a0 = m.amount == null ? 0 : Math.round(Number(m.amount) || 0);
          return { label: String(r.item || ''), other: '', fm: Number(m.month), amt: a0, amt0: a0, acc: acc, acc0: acc, confirmed: !!m.confirmed,
            pd: (m.paid_month && m.paid_day) ? m.paid_month + '/' + m.paid_day : '' };
        });
        env.total = null;
      }
      if (env.kind === 'weekly') {   // 매주 헌금 봉투: 달 × 1~5주 칸 → 칸마다 한 줄(it.fm 달, it.wk 주)
        var accW = accFor(r.item, '', incAccs);
        env.items = (Array.isArray(r.weeks) ? r.weeks : []).filter(function (w) { return Number(w.month) >= 1 && Number(w.month) <= 12 && Number(w.week) >= 1 && Number(w.week) <= 5; }).map(function (w) {
          var a0 = w.amount == null ? 0 : Math.round(Number(w.amount) || 0);
          return { label: String(r.item || ''), other: '', fm: Number(w.month), wk: Number(w.week), amt: a0, amt0: a0, acc: accW, acc0: accW, confirmed: !!w.confirmed, pd: '' };
        });
        env.total = null;
      }
      if (env.kind === 'special') {   // 특별헌금: 나누어 드린 줄마다 한 줄(it.rw 몇째 줄). 확인 칸에 표시된 줄만 켠다(drawCard)
        var title = String(r.item || '').trim(), accS = accFor('특별헌금', title, incAccs);
        env.items = (Array.isArray(r.rows) ? r.rows : []).filter(function (w) { return Number(w.row) >= 1; }).map(function (w) {
          var a0 = w.amount == null ? 0 : Math.round(Number(w.amount) || 0);
          return { label: '특별헌금', other: title, rw: Number(w.row), amt: a0, amt0: a0, acc: accS, acc0: accS, confirmed: !!w.confirmed,
            pd: (w.month && w.day) ? w.month + '/' + w.day : '' };
        });
        env.total = null;
      }
      if (env.kind === 'sschool') {   // 주일학교: 학생 줄마다(it.ss 번호, it.who 이름)
        env.dept = String(r.dept || '').trim();
        env.qrMem = null; env.name = ''; env.spouse = ''; env.rawName = ''; env.rawSpouse = '';
        var kids = { M: { members: ssKids(C) } };
        env.items = (Array.isArray(r.rows) ? r.rows : []).filter(function (w) { return Number(w.row) >= 1 && (w.amount != null || w.name); }).map(function (w) {
          var raw = String(w.name || '').replace(/\s/g, ''), who = raw && !ssMem(C, raw) ? resolveName(kids, raw, []).name : raw;
          var a0 = w.amount == null ? 0 : Math.round(Number(w.amount) || 0), ac = ssAcc(ssMem(C, who), env.dept, incAccs);
          return { label: '주일학교', other: '', ss: Number(w.row), who: who, auto: who, raw: raw, amt: a0, amt0: a0, acc: ac, acc0: ac };
        });
        if (!env.items.length) env.items.push(ssBlank(env));
        return;
      }
      if (!env.items.length) env.items.push({ label: '', other: '', amt: 0, acc: '' });
    }
    function ssBlank(env) {
      var n = env.items.reduce(function (a, it) { return Math.max(a, it.ss || 0); }, 0) + 1;
      return { label: '주일학교', other: '', ss: n, who: '', raw: '', amt: 0, acc: ssAcc(null, env.dept, incAccs), on: true };
    }
    function ssDup(it) {   // 같은 날 · 같은 학생 · 금액의 주일학교 봉투 전표가 이미 있으면
      return (C.M.vouchers || []).some(function (x) {
        return String(x['종류']) === '헌금' && C.fmtD(x['일자']) === st.date && String(x['헌금자'] || '').trim() === it.who && Number(x['금액']) === it.amt && /^봉투 스캔\(주일학교/.test(String(x['적요'] || ''));
      });
    }

    function draw() {
      if (!st.envs.length) { body.innerHTML = ''; return; }
      body.innerHTML = '<div class="fin-card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px">' +
        '<b>봉투 ' + st.envs.length + '장</b><span id="ev_cnt" style="font-size:.86rem;color:#565552"></span>' + statHtml() +
        '<span style="margin-left:auto"></span><button class="btn" id="ev_reset">목록 비우기</button></div>' +
        '<div id="ev_list" style="display:grid;gap:12px"></div>' +
        '<div style="display:flex;gap:10px;align-items:center;justify-content:flex-end;margin-top:14px;position:sticky;bottom:0;background:#fff;padding:10px 0;border-top:1px solid #EEEDEA">' +
        '<span class="fin-msg" id="ev_m2"></span><b id="ev_sum"></b><button class="btn btn-solid" id="ev_go">넣기</button></div></div>';
      var list = body.querySelector('#ev_list');
      st.envs.forEach(function (env, i) { env.i = i; var d = document.createElement('div'); d.setAttribute('data-env', i); list.appendChild(d); drawCard(env); });
      body.querySelector('#ev_reset').onclick = function () { if (st.busy) return; if (confirm('읽은 봉투 목록을 비울까요? (넣은 전표는 그대로입니다)')) { st.envs = []; draw(); } };
      body.querySelector('#ev_go').onclick = put;
      sum();
    }
    function statHtml() {
      var t = st.stat; if (!t) return '';
      var nl = st.learnN || 0;
      if (!t.total) return '<span style="font-size:.82rem;color:#898885">· 글씨 학습: 아직 없음(넣을 때마다 배웁니다)</span>';
      var f = t.first || {}, r = t.recent || {};
      return '<span style="font-size:.82rem;color:#3E6FB0">· 글씨 학습 ' + nl + '건 · 이름 일치율 ' + (t.total > 50 ? '처음 ' + (f.auto || 0) + '% → 최근 ' : '') + (r.auto || 0) + '% (봉투 ' + t.total + '장)</span>';
    }
    function loadLearn() {
      return C.call('envLearnList').then(function (r) {
        var L = { name: {}, label: {} };
        (r.rows || []).forEach(function (x) { var m = L[x.kind]; if (!m) return; (m[x.raw] = m[x.raw] || []).push(x); });
        Object.keys(L).forEach(function (k) { Object.keys(L[k]).forEach(function (raw) { L[k][raw].sort(function (a, b) { return b.hits - a.hits; }); }); });
        st.learn = L; st.learnN = (r.rows || []).length; st.stat = r.stat || null;
      }).catch(function () { st.learn = st.learn || { name: {}, label: {} }; });
    }
    function teach(p) {   // 넣은 봉투에서 배운다
      var L = [], G = [];
      p.forEach(function (e) {
        if (e.kind === 'sschool') { e.items.forEach(function (it) { if (it.raw && it.who && it.raw !== it.who) { var k = ssMem(C, it.who); L.push({ kind: 'name', raw: it.raw, final: it.who, member_key: k ? (k.key || '') : '' }); } }); return; }
        var m = findMem(C, e.name).mem, ms = e.spouse ? findMem(C, e.spouse).mem : null;
        if (e.rawName && e.name && e.rawName !== e.name) L.push({ kind: 'name', raw: e.rawName, final: e.name, member_key: m ? (m.key || '') : '' });
        if (e.rawSpouse && e.spouse && e.rawSpouse !== e.spouse) L.push({ kind: 'name', raw: e.rawSpouse, final: e.spouse, member_key: ms ? (ms.key || '') : '' });
        e.items.forEach(function (it) { if (it.label && it.acc && (it.acc !== it.acc0 || learned('label', labelKey(it.label, it.other)))) L.push({ kind: 'label', raw: labelKey(it.label, it.other), final: it.acc }); });
        var a0 = e.items.map(function (it) { return it.amt0 || 0; }).filter(Boolean).sort().join(','), a1 = e.items.map(function (it) { return it.amt || 0; }).filter(Boolean).sort().join(',');
        G.push({ raw_name: e.rawName || '', final_name: e.name, name_ok: e.rawName === e.name, auto_ok: e.autoName === e.name, amount_ok: a0 === a1 });
      });
      return C.call('envLearnSave', { learn: L, log: G }).then(loadLearn).catch(function () { /* 학습 표가 없어도 넣기는 된다 */ });
    }
    function cardEl(env) { return body.querySelector('[data-env="' + env.i + '"]'); }
    function drawCard(env) {
      var el = cardEl(env); if (!el) return;
      var head = '<div style="font-size:.78rem;color:#898885;margin-top:6px;word-break:break-all">' + esc(env.file) + ' · ' + env.page + '쪽</div>';
      var pic = '<div style="flex:none;width:170px"><img src="' + env.thumb + '" alt="봉투 그림" data-big style="width:170px;border:1px solid #D9D8D5;cursor:zoom-in;display:block">' + head + '</div>';
      var box = 'display:flex;gap:16px;align-items:flex-start;border:1px solid #E5E4E1;padding:12px;background:#fff';
      if (env.state === 'wait' || env.state === 'read') { el.innerHTML = '<div style="' + box + '">' + pic + '<div style="color:#898885;padding-top:8px">' + (env.state === 'read' ? 'AI 가 읽는 중…' : '기다리는 중') + '</div></div>'; wireCard(env, el); return; }
      if (env.state === 'err') { el.innerHTML = '<div style="' + box + ';border-color:#E8B4AC">' + pic + '<div style="padding-top:6px"><div style="color:#A33A2A;margin-bottom:8px">읽지 못했습니다: ' + esc(env.err) + '</div><button class="btn" data-reread>다시 읽기</button></div></div>'; wireCard(env, el); return; }
      if (env.state === 'blank') { el.innerHTML = '<div style="' + box + ';opacity:.6">' + pic + '<div style="padding-top:6px;color:#898885">빈 쪽(봉투가 아니거나 뒷면) — 건너뜁니다. <button class="btn" data-reread style="margin-left:6px">다시 읽기</button></div></div>'; wireCard(env, el); return; }
      var nm = memOf(env), sp = env.spouse ? (env.qrSp && env.qrSp.name === env.spouse ? { mem: env.qrSp } : findMem(C, env.spouse)) : null;
      env.mem = nm.mem;
      var nflag = nm.mem ? '<span style="color:#2E7D32">교적 ✓</span>' : (nm.many ? '<span style="color:#C62828">동명이인</span>' : '<span style="color:#B26A00">교적 없음</span>');
      nflag += howTag(env.nameHow, env.rawName, env.name) + suggTag(env.nameSugg, 'name', env.name);
      var sum1 = env.items.reduce(function (a, it) { return a + (Number(it.amt) || 0); }, 0);
      var bad = [];
      if (env.total != null && env.total !== sum1) bad.push('봉투의 합계 ' + won(env.total) + '원 ≠ 항목 합 ' + won(sum1) + '원');
      if (env.items.some(function (it) { return act(it) && !it.acc; })) bad.push('항목(계정)을 골라 주세요');
      if (env.items.some(function (it) { return act(it) && !(it.amt > 0); })) bad.push('금액이 없는 줄이 있습니다');
      var ssk = env.kind === 'sschool';
      if (ssk) {
        env.items.forEach(function (it) { if (it.on == null) { it.dup = ssDup(it); it.on = !it.dup; } });
        if (env.items.some(function (it) { return act(it) && !it.who; })) bad.push('이름이 없는 줄이 있습니다');
        if (env.items.some(function (it) { return act(it) && it.who && !ssMem(C, it.who); })) bad.push('교적에서 찾지 못한 이름이 있습니다 — 그림과 비교해 주세요');
        if (env.items.some(function (it) { return act(it) && it.raw && it.who === it.auto && it.raw !== it.who; })) bad.push('비슷한 이름으로 맞춘 줄이 있습니다 — 그림과 비교해 주세요');
        if (!env.items.some(act)) bad.push('새로 넣을 줄이 없습니다(이미 넣음)');
      }
      if (!ssk && !env.name) bad.push('이름을 적어 주세요');
      if (env.nameHow === 'similar' && env.name === env.autoName) bad.push('비슷한 이름으로 맞췄습니다 — 그림과 비교해 주세요');
      if (!env.method && !ssk) bad.push('드린 방법 표시 없음(현금으로 넣음)');
      if (env.kind === 'yearly' || env.kind === 'weekly') {
        env.items.forEach(function (it) { if (it.fm && it.on == null) { it.dup = yearDup(env, it); it.on = !it.dup; } });
        if (!env.items.some(function (it) { return it.on; })) bad.push('새로 적은 ' + (env.kind === 'weekly' ? '주' : '달') + '이 없습니다(재정부 확인 표시가 없거나 이미 넣음)');
      }
      if (env.chk === false && !env.on) bad.push('재정부 확인 칸에 표시가 없어 넣지 않습니다(금액을 확인했으면 「넣기」를 켜세요)');
      if (env.kind === 'special') {
        env.items.forEach(function (it) { if (it.rw && it.on == null) { it.dup = spDup(env, it); it.on = !it.dup; } });
        if (!env.items.some(act)) bad.push('새로 넣을 줄이 없습니다(재정부 확인 표시가 없거나 이미 넣음)');
      }
      if (env.month && env.day && st.date) { var sm = Number(st.date.slice(5, 7)), sd = Number(st.date.slice(8, 10)); if (Number(env.month) !== sm || Number(env.day) !== sd) bad.push('봉투 날짜 ' + env.month + '월 ' + env.day + '일'); }
      env.dup = (env.kind === 'yearly' || env.kind === 'weekly' || env.kind === 'special' || ssk) ? false : isDup(C, env);
      el.innerHTML = '<div style="' + box + (bad.length || (env.unclear && env.unclear.length) ? ';border-left:4px solid #C62828' : ';border-left:4px solid #2E7D32') + (env.on ? '' : ';opacity:.6') + '">' + pic +
        '<div style="flex:1;min-width:0;font-size:.88rem">' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-bottom:8px">' +
        '<label style="font-weight:700"><input type="checkbox" data-on' + (env.on ? ' checked' : '') + '> 넣기</label>' +
        (env.kind === 'yearly' ? '<span style="background:#111;color:#fff;padding:1px 7px;font-size:.78rem">월정 · 1년용</span>' : '') +
        (env.kind === 'weekly' ? '<span style="background:#111;color:#fff;padding:1px 7px;font-size:.78rem">월정 · 주마다</span>' : '') +
        (env.kind === 'special' ? '<span style="background:#111;color:#fff;padding:1px 7px;font-size:.78rem">특별헌금</span>' : '') +
        (env.kind === 'baptism' ? '<span style="background:#111;color:#fff;padding:1px 7px;font-size:.78rem">세례교인 의무금</span>' : '') +
        (env.chk === true ? '<span style="color:#2E7D32;font-weight:700">재정부 확인 ✓</span>' : (env.chk === false ? '<span style="color:#898885">재정부 확인 표시 없음</span>' : '')) +
        (ssk ? '<span style="background:#111;color:#fff;padding:1px 7px;font-size:.78rem">주일학교 헌금</span><span>' + esc(env.dept || '부서 안 적힘') + ' · 학생마다 한 줄씩 넣습니다</span>' :
        '<label>이름 <input data-f="name" value="' + esc(env.name) + '" style="width:96px;padding:4px 6px"></label>' + nflag +
        '<label>배우자 <input data-f="spouse" value="' + esc(env.spouse) + '" style="width:96px;padding:4px 6px" placeholder="(없음)"></label>' +
        (sp ? (sp.mem ? '<span style="color:#2E7D32">교적 ✓</span>' : '<span style="color:#B26A00">교적 없음</span>') : '') + howTag(env.spouseHow, env.rawSpouse, env.spouse) + suggTag(env.spouseSugg, 'spouse', env.spouse)) +
        '<label>드린 방법 <select data-f="method" style="padding:4px 6px"><option value="cash"' + (env.method !== 'online' ? ' selected' : '') + '>현금</option><option value="online"' + (env.method === 'online' ? ' selected' : '') + '>온라인(통장)</option></select></label>' +
        '<button class="btn" data-reread style="margin-left:auto;padding:4px 10px;font-size:.8rem">다시 읽기</button></div>' +
        '<table class="fin-table" style="font-size:.86rem"><thead><tr><th>봉투 항목</th><th>장부 계정</th><th class="num">금액</th><th></th></tr></thead><tbody>' +
        env.items.map(function (it, k) {
          var lab = it.fm ? '<label><input type="checkbox" data-f="yon"' + (it.on ? ' checked' : '') + '> <b>' + it.fm + '월' + (it.wk ? ' ' + it.wk + '주' : '') + '</b> ' + esc(it.label || '') + '</label>' + (it.pd ? ' <small style="color:#898885">드린 날 ' + esc(it.pd) + '</small>' : '') +
            (it.dup ? ' <small style="color:#898885">이미 넣음</small>' : (it.confirmed ? ' <small style="color:#2E7D32">재정부 확인 ✓</small>' : ' <small style="color:#898885">확인 표시 없음</small>')) : esc(it.label || '') + (it.other ? ' <small style="color:#565552">(' + esc(it.other) + ')</small>' : '');
          if (it.rw) lab = '<label><input type="checkbox" data-f="yon"' + (it.on ? ' checked' : '') + '> <b>' + it.rw + '째 줄</b> ' + esc(it.pd) + ' ' + esc(it.other || it.label) + '</label>' +
            (it.dup ? ' <small style="color:#898885">이미 넣음</small>' : (it.confirmed ? ' <small style="color:#2E7D32">재정부 확인 ✓</small>' : ' <small style="color:#898885">확인 표시 없음</small>'));
          if (it.ss) lab = '<label><input type="checkbox" data-f="yon"' + (it.on ? ' checked' : '') + '> <b>' + it.ss + '번</b></label> <input data-f="who" value="' + esc(it.who) + '" placeholder="이름" style="width:96px;padding:4px 6px"> ' +
            (it.dup ? '<small style="color:#898885">이미 넣음</small>' : (it.who && ssMem(C, it.who) ? '<small style="color:#2E7D32">교적 ✓</small>' : '<small style="color:#B26A00">교적 없음</small>')) + howTag(it.who === it.auto ? 'similar' : '', it.raw, it.who);
          return '<tr data-k="' + k + '"' + (act(it) ? '' : ' style="opacity:.5"') + '><td>' + lab + '</td>' +
            '<td><select data-f="acc" style="padding:4px 6px' + (it.acc ? '' : ';border-color:#C62828') + '"><option value="">(고르기)</option>' + incAccs.map(function (a) { return '<option' + (a === it.acc ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select></td>' +
            '<td class="num"><input data-f="amt" inputmode="numeric" value="' + (it.amt ? won(it.amt) : '') + '" style="width:110px;text-align:right;padding:4px 6px"></td>' +
            '<td><button class="btn" data-del style="padding:2px 8px;font-size:.78rem" title="이 줄 빼기">×</button></td></tr>';
        }).join('') +
        '<tr><td><button class="btn" data-add style="padding:2px 10px;font-size:.78rem">+ 줄 더하기</button></td><td style="text-align:right;font-weight:700">항목 합</td><td class="num"><b>' + won(sum1) + '</b></td><td></td></tr></tbody></table>' +
        (env.unclear && env.unclear.length ? '<div style="color:#C62828;margin-top:6px">AI 가 확실하지 않다고 한 곳: ' + env.unclear.map(esc).join(' · ') + '</div>' : '') +
        (bad.length ? '<div style="color:#C62828;margin-top:4px">' + bad.map(esc).join(' · ') + '</div>' : '') +
        (env.dup ? '<div style="color:#898885;margin-top:4px">같은 날 · 같은 이름 · 같은 금액 전표가 이미 있습니다(이미 넣었을 수 있음).</div>' : '') +
        '</div></div>';
      wireCard(env, el);
    }
    function howTag(how, raw, now) {
      if (how === 'qr') return '<small style="color:#2E7D32;background:#EAF4EA;padding:1px 6px;border-radius:2px">스티커 QR' + (raw && raw !== now ? ' · 글씨 「' + esc(raw) + '」' : '') + '</small>';
      if (!raw || raw === now) return '';
      var t = { learn: '학습으로 맞춤', alt: 'AI 다른 읽기', similar: '비슷한 이름' }[how] || '고침';
      return '<small style="color:#3E6FB0;background:#EEF3FA;padding:1px 6px;border-radius:2px">' + t + ' · 읽음 「' + esc(raw) + '」</small>';
    }
    function suggTag(list, f, now) {
      list = (list || []).filter(function (n) { return n !== now; }); if (!list.length) return '';
      return '<small style="color:#565552">혹시: ' + list.map(function (n) { return '<a href="#" data-sugg="' + f + '" data-v="' + esc(n) + '" style="color:#C62828">' + esc(n) + '</a>'; }).join(' · ') + '</small>';
    }
    function wireCard(env, el) {
      Array.prototype.forEach.call(el.querySelectorAll('[data-sugg]'), function (a) { a.onclick = function (e) { e.preventDefault(); env[a.getAttribute('data-sugg')] = a.getAttribute('data-v'); drawCard(env); sum(); }; });
      var img = el.querySelector('[data-big]'); if (img) img.onclick = function () { zoom(env); };
      var rr = el.querySelector('[data-reread]'); if (rr) rr.onclick = function () { if (st.busy && env.state === 'read') return; readOne(env); };
      var on = el.querySelector('[data-on]'); if (on) on.onchange = function () { env.on = on.checked; drawCard(env); sum(); };
      var add = el.querySelector('[data-add]'); if (add) add.onclick = function () { env.items.push(env.kind === 'sschool' ? ssBlank(env) : { label: '', other: '', amt: 0, acc: '' }); drawCard(env); sum(); };
      Array.prototype.forEach.call(el.querySelectorAll('[data-del]'), function (b) { b.onclick = function () { env.items.splice(Number(b.closest('tr').getAttribute('data-k')), 1); if (!env.items.length) env.items.push(env.kind === 'sschool' ? ssBlank(env) : { label: '', other: '', amt: 0, acc: '' }); drawCard(env); sum(); }; });
      Array.prototype.forEach.call(el.querySelectorAll('[data-f]'), function (inp) {
        inp.onchange = function () {
          var f = inp.getAttribute('data-f'), tr = inp.closest('tr[data-k]'), it = tr ? env.items[Number(tr.getAttribute('data-k'))] : null;
          if (f === 'name') env.name = inp.value.replace(/\s/g, '');
          else if (f === 'spouse') env.spouse = inp.value.replace(/\s/g, '');
          else if (f === 'method') env.method = inp.value;
          else if (f === 'yon' && it) it.on = inp.checked;
          else if (f === 'who' && it) { it.who = inp.value.replace(/\s/g, ''); var ac = ssAcc(ssMem(C, it.who), env.dept, incAccs); if (ac) it.acc = ac; }
          else if (f === 'acc' && it) it.acc = inp.value;
          else if (f === 'amt' && it) it.amt = Math.round(Number(String(inp.value).replace(/[^0-9]/g, '')) || 0);
          drawCard(env); sum();
        };
      });
    }
    function zoom(env) {
      var ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:9999;display:flex;align-items:center;justify-content:center;cursor:zoom-out';
      ov.innerHTML = '<img src="' + env.img + '" alt="봉투 그림" style="max-width:94vw;max-height:94vh;background:#fff">';
      ov.onclick = function () { ov.remove(); };
      document.body.appendChild(ov);
    }
    function ready() { return st.envs.filter(function (e) { return e.state === 'ok' && e.on && e.items.some(act); }); }   // 넣을 줄이 없는 봉투는 목록에 남긴다
    function sum() {
      var s = body.querySelector('#ev_sum'); if (!s) return;
      var p = ready(), lines = 0, tot = 0;
      p.forEach(function (e) { e.items.forEach(function (it) { if (act(it) && it.amt > 0) { lines++; tot += it.amt; } }); });
      var cnt = { ok: 0, blank: 0, err: 0, wait: 0 };
      st.envs.forEach(function (e) { if (e.state === 'ok') cnt.ok++; else if (e.state === 'blank') cnt.blank++; else if (e.state === 'err') cnt.err++; else cnt.wait++; });
      var noChk = st.envs.filter(function (e) { return e.state === 'ok' && e.chk === false && !e.on; }).length;
      body.querySelector('#ev_cnt').textContent = (noChk ? '확인 없어 뺀 봉투 ' + noChk + ' · ' : '') + '읽음 ' + cnt.ok + (cnt.blank ? ' · 빈 쪽 ' + cnt.blank : '') + (cnt.err ? ' · 못 읽음 ' + cnt.err : '') + (cnt.wait ? ' · 남음 ' + cnt.wait : '');
      s.textContent = p.length + '봉투 · ' + lines + '줄 · ' + won(tot) + '원';
      body.querySelector('#ev_go').disabled = !lines || st.busy;
    }
    function put() {
      var p = ready(), m2 = body.querySelector('#ev_m2');
      var noName = p.filter(function (e) { return e.kind === 'sschool' ? e.items.some(function (it) { return act(it) && it.amt > 0 && !it.who; }) : !e.name; }).length;
      var noAcc = p.filter(function (e) { return e.items.some(function (it) { return act(it) && it.amt > 0 && !it.acc; }); }).length;
      if (noName || noAcc) { alert((noName ? '이름이 없는 봉투 ' + noName + '장\n' : '') + (noAcc ? '계정을 고르지 않은 봉투 ' + noAcc + '장\n' : '') + '을 고친 뒤 넣어 주세요(넣지 않을 봉투는 「넣기」 칸을 끄세요).'); return; }
      var date = st.date, svc = st.svc || '';
      if (!/^\d{4}-\d\d-\d\d$/.test(date)) { alert('헌금 일자를 골라 주세요.'); return; }
      var vs = [];
      p.forEach(function (e) {
        var m = memOf(e).mem;
        e.items.forEach(function (it) {
          if (!act(it) || !(it.amt > 0)) return;
          if (it.ss) {
            var kid = ssMem(C, it.who);
            vs.push({ date: date, type: '수입', kind: '헌금', account: it.acc, service: svc, payer: it.who, memberKey: kid ? (kid.key || '') : '', amount: it.amt, method: e.method === 'online' ? '통장' : '현금', memo: '봉투 스캔(주일학교' + (e.dept ? ' ' + e.dept : '') + ')' });
            return;
          }
          vs.push({ date: date, type: '수입', kind: '헌금', account: it.acc, service: svc, payer: e.name + (e.spouse ? ' (' + e.spouse + ')' : ''), memberKey: m ? (m.key || '') : '',
            amount: it.amt, method: e.method === 'online' ? '통장' : '현금', memo: '봉투 스캔' + (it.rw ? '(특별 ' + (it.other ? '「' + it.other + '」 ' : '') + it.rw + '째 줄' + (it.pd ? ' ' + it.pd : '') + ')' : '') + (it.fm ? (it.wk ? '(월정 ' + it.fm + '월 ' + it.wk + '주분)' : '(월정 ' + it.fm + '월분)') : '') + (it.other && !it.rw ? ': ' + it.other : '') });
        });
      });
      vs.forEach(function (v) { v.source = 'envelope'; });   // 어디서 넣었는지(2026-12-13) — 헌금전표입력 목록에 「봉투」
      var dups = p.filter(function (e) { return e.dup; }).length;
      if (!confirm(date + ' ' + (svc || '') + '\n' + p.length + '봉투 · ' + vs.length + '줄 · ' + won(vs.reduce(function (a, v) { return a + v.amount; }, 0)) + '원을 헌금 전표로 넣을까요?' + (dups ? '\n\n※ 이미 있는 것 같은 봉투가 ' + dups + '장 있습니다.' : ''))) return;
      var go = body.querySelector('#ev_go'); go.disabled = true; m2.style.color = '#898885'; m2.textContent = '넣는 중…';
      C.call('addVouchersBulk', { vouchers: vs }).then(function (r) {
        C.afterBulk();
        var n = r && r.count || vs.length, t = vs.reduce(function (a, v) { return a + v.amount; }, 0);
        p.forEach(function (e) { e.on = false; e.state = 'done'; });
        st.envs = st.envs.filter(function (e) { return e.state !== 'done'; });
        return Promise.all([C.reload(), teach(p)]).then(function () { draw(); say('✓ ' + n + '줄 · ' + won(t) + '원을 헌금 전표로 넣었습니다(' + date + '). 고친 글씨는 학습했습니다.', 'green'); });
      }).catch(function (er) { go.disabled = false; m2.style.color = '#A33A2A'; m2.textContent = '넣지 못했습니다: ' + er.message; });
    }
    function memOf(env) {   // 스티커 QR 로 맞춘 사람이면 그 사람(동명이인이어도), 아니면 이름으로
      if (env.qrMem && env.qrMem.name === env.name) return { mem: env.qrMem, many: false };
      return findMem(C, env.name);
    }
    function act(it) { return !((it.fm || it.rw || it.ss) && !it.on); }   // 월정 봉투에서 끈 달 · 특별 봉투에서 끈 줄은 넣지 않는다
    function spDup(env, it) {   // 같은 사람 · 금액의 「특별 N째 줄 (날짜)」 전표가 이미 있으면
      var re = new RegExp('^봉투 스캔\\(특별 (?:「[^」]*」 )?' + it.rw + '째 줄' + (it.pd ? ' ' + it.pd + '\\)' : ''));
      return (C.M.vouchers || []).some(function (x) {
        return String(x['종류']) === '헌금' && Number(x['금액']) === it.amt && String(x['헌금자'] || '').replace(/\s*\(.*\)$/, '').trim() === env.name && re.test(String(x['적요'] || ''));
      });
    }
    function yearDup(env, it) {   // 같은 사람 · 계정 · 「N월분」 전표가 이미 있으면
      return (C.M.vouchers || []).some(function (x) {
        return String(x['종류']) === '헌금' && String(x['계정']) === it.acc && String(x['헌금자'] || '').replace(/\s*\(.*\)$/, '').trim() === env.name &&
          new RegExp(it.wk ? '(월정|매주) ' + it.fm + '월 ' + it.wk + '주분' : '월정 ' + it.fm + '월분').test(String(x['적요'] || ''));
      });
    }
    function isDup(C2, env) {
      var tot = env.items.reduce(function (a, it) { return a + (Number(it.amt) || 0); }, 0);
      return (C2.M.vouchers || []).some(function (x) {
        if (String(x['종류']) !== '헌금' || C2.fmtD(x['일자']) !== st.date) return false;
        if (String(x['헌금자'] || '').replace(/\s*\(.*\)$/, '').trim() !== env.name) return false;
        return env.items.some(function (it) { return Number(x['금액']) === it.amt && String(x['계정']) === it.acc; }) || Number(x['금액']) === tot;
      });
    }
    loadLearn().then(draw);
    draw();
  }

  // ── 파일 → 쪽 그림(JPEG). 큰 그림은 AI 에 보내고, 작은 그림은 카드에 보인다 ──
  // 파일 읽기 — 스캐너가 아직 쓰는 중이거나 OneDrive 가 올리는 중이면 브라우저가 못 읽는다(2026-12-09 「봉투가 안 올라갑니다」).
  //   잠깐 기다려 세 번까지 다시 읽고, 그래도 안 되면 무엇을 하면 되는지 우리말로 알린다.
  function readBuf(f, n) {
    return f.arrayBuffer().catch(function (e) {
      if ((n || 0) < 3) return new Promise(function (r) { setTimeout(r, 900); }).then(function () { return readBuf(f, (n || 0) + 1); });
      throw new Error('「' + f.name + '」 파일을 읽지 못했습니다. 스캐너가 저장하는 중이거나 OneDrive가 올리는 중이면 이렇게 됩니다. 잠시 뒤 파일을 다시 골라 주세요. 계속 안 되면 파일을 다른 폴더(예: 문서 · 다운로드)로 복사해서 올려 주세요.');
    });
  }
  function toImages(f) {
    var isPdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
    if (isPdf) return readBuf(f).then(function (buf) { return pdfjs().then(function (lib) { return lib.getDocument({ data: buf }).promise; }); }).then(function (pdf) {
      var out = [], n = pdf.numPages;
      function page(i) {
        if (i > n) return Promise.resolve(out);
        return pdf.getPage(i).then(function (pg) {
          var v0 = pg.getViewport({ scale: 1 }), sc = Math.min(1600 / v0.width, 2200 / v0.height), v = pg.getViewport({ scale: sc });
          var cv = document.createElement('canvas'); cv.width = Math.round(v.width); cv.height = Math.round(v.height);
          var ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
          return pg.render({ canvasContext: ctx, viewport: v }).promise.then(function () { out.push(shots(cv)); return page(i + 1); });
        });
      }
      return page(1);
    });
    if (/^image\//.test(f.type) || /\.(jpe?g|png)$/i.test(f.name)) return new Promise(function (res, rej) {
      var url = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        var sc = Math.min(1, 1600 / im.naturalWidth, 2200 / im.naturalHeight), cv = document.createElement('canvas');
        cv.width = Math.round(im.naturalWidth * sc); cv.height = Math.round(im.naturalHeight * sc);
        var ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(im, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url); res([shots(cv)]);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error(f.name + ' 그림을 열지 못했습니다.')); };
      im.src = url;
    });
    return Promise.reject(new Error(f.name + ': PDF · JPG · PNG 만 올릴 수 있습니다.'));
  }
  function shots(cv) {
    var sm = document.createElement('canvas'), k = 340 / cv.width; sm.width = 340; sm.height = Math.round(cv.height * k);
    sm.getContext('2d').drawImage(cv, 0, 0, sm.width, sm.height);
    return { big: cv.toDataURL('image/jpeg', 0.85), small: sm.toDataURL('image/jpeg', 0.75) };
  }
  var pdfP = null;
  function pdfjs() {
    if (window.pdfjsLib) { try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; } catch (e) { /* 그대로 */ } return Promise.resolve(window.pdfjsLib); }
    if (pdfP) return pdfP;
    pdfP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = PDFJS;
      s.onload = function () { if (window.pdfjsLib) { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; res(window.pdfjsLib); } else rej(new Error('PDF 읽기 부품을 불러오지 못했습니다.')); };
      s.onerror = function () { pdfP = null; rej(new Error('PDF 읽기 부품을 불러오지 못했습니다(인터넷 연결 확인).')); };
      document.head.appendChild(s);
    });
    return pdfP;
  }

  return { render: render, renderKey: renderKey, _t: { accFor: accFor, LABEL_MAP: LABEL_MAP, simName: simName, resolveName: resolveName, jamo: jamo, st: st } };
})();
