/* gyojeok.js — 교적관리(관리자 전용): 권한관리 + 교적명단 + 교적추가
 * 콘솔: [gyojeok.js] v20260817gjdel
 *
 * [행 식별 규칙 — 중요]
 *  명단·가족표에서 사람을 가리킬 때 '매칭키'(이름|생년월일)를 쓰면 안 된다.
 *  생년월일이 비어 있으면 매칭키가 '이름|' 이 되어 동명이인끼리 똑같아지고,
 *  그러면 자녀를 클릭했는데 같은 이름의 세대주 상세가 열리거나(또는 매칭키가
 *  비어 있어 아무것도 안 열린다). 그래서 화면 안에서는 항상 rid(=교적ID,
 *  없으면 불러온 순번)로 사람을 찾는다.
 */
console.log('[gyojeok.js] v20270101pr2 (권한 관리에 인쇄실 · 성가곡 선정 · 식탁교제 담당 · 재정부장 · 교사 · 오직 교적처럼: 홈 · 성도관리 · 출석 · 심방 · 가족관계 · 가계도 · 권한 관리)');

(function () {
  var root = document.getElementById('gjRoot');
  if (!root) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // 생년월일: 매칭키(이름|YYYYMMDD)에서 정확히 추출, 없으면 ISO 앞 10자
  function birthOf(m) { var bd = (String(m['매칭키'] || '').split('|')[1]) || ''; if (bd.length === 8) return bd.slice(0, 4) + '-' + bd.slice(4, 6) + '-' + bd.slice(6, 8); return String(m['생년월일'] || '').slice(0, 10); }
  // 휴대폰: 앞 0 복원 + 010-XXXX-XXXX 형식
  function fmtPhone(p) { p = String(p == null ? '' : p).replace(/[^0-9]/g, ''); if (!p) return ''; if (p.length === 10 && p.charAt(0) !== '0') p = '0' + p; if (p.length === 11) return p.slice(0, 3) + '-' + p.slice(3, 7) + '-' + p.slice(7); if (p.length === 10) return p.slice(0, 3) + '-' + p.slice(3, 6) + '-' + p.slice(6); return p; }
  function msgCard(t, x) { return '<div class="fin-card" style="text-align:center;padding:40px 18px;"><h3 style="margin:0 0 8px;color:var(--accent,#111111);">' + esc(t) + '</h3><p style="color:var(--ink-soft,#898885);">' + esc(x) + '</p></div>'; }
  function loading(el) { el.innerHTML = '<p class="qt-loading">불러오는 중…</p>'; }
  var ROLES = [{ k: 'isAdmin', label: '관리자' }, { k: 'canFinance', label: '재정권한' }, { k: 'canBroadcast', label: '방송실 관리자' }, { k: 'canPastor', label: '목회자', role: 'pastor' }, { k: 'canAccompany', label: '반주자', role: 'accompany' }, { k: 'canTeach', label: '교사', role: 'teacher' }, { k: 'canSession', label: '당회원', role: 'session' }, { k: 'canPetition', label: '재정 청원', role: 'petition' }, { k: 'canTreasurer', label: '재정부장', role: 'treasurer' }, { k: 'canFellowship', label: '식탁교제 담당', role: 'fellowship' }, { k: 'canAnthem', label: '성가곡 선정', role: 'anthem' }, { k: 'canChoir', label: '성가대원', role: 'choir' }, { k: 'canPrint', label: '인쇄실', call: 'setPrintRoom' }];   /* 인쇄실(2027-01-01): 자료실 인쇄실 보기 · 인쇄. 담임목사에게만 이 권한이 보인다 — 20270101_2100 */   /* 성가대원(2026-12-24): 나의 봉사에서 그 주 성가곡 악보 · 듣기 · 이전 곡을 봄 — 20261224_1200 */   /* 성가곡 선정(2026-12-24): 나의 봉사에서 주일 성가곡을 정함 — 20261224_1100. 반주곡 변경은 「반주자」 */   /* 식탁교제 담당(2026-12-24): 식탁교제 날짜 · 신청서 · 종이 신청 — 20261224_1000 */   /* 재정부장(2026-12-13): 지급 완료 뒤 송금 안내를 대시보드에서 받음 — 20261213_1300 */   /* 교사(2026-12-12): 교사자료실 · 주일학교 관리 — 20261212_2125 */
  var SS_TEACHER = ['교사', '부장', '서기'];   /* 교적의 주일학교 직분이 이것이면 권한 없이도 교사(is_ss_teacher) */   /* 재정 청원(2026-11-24): 예산 계정으로 온라인 청원 — 20261124_0800 */   /* 당회원(2026-11-21): 회의자료실 당회록 열람 — 20261121_1500 */
  function stPill(st) { return '<span class="fin-pill ' + (st === '정회원' ? 'in' : 'out') + '">' + (st === '정회원' ? '정회원' : '준회원') + '</span>'; }
  // 화면 안에서 사람을 가리키는 열쇠(파일 머리말 참고). 교적ID가 있으면 그것, 없으면 순번.
  function tagRids(list) { list.forEach(function (m, i) { m._rid = String(m['교적ID'] != null && m['교적ID'] !== '' ? m['교적ID'] : 'i' + i); }); return list; }
  function byRid(list, rid) { for (var i = 0; i < list.length; i++) if (list[i]._rid === rid) return list[i]; return null; }

  var tries = 0, tab = location.hash === '#perm' ? 'access' : 'home';   // gyojeok.html#perm = 권한 관리로 바로
  function boot() {
    if (!window.FINANCE_API_URL) { root.innerHTML = msgCard('준비 중', '재정 API가 설정되지 않았습니다.'); return; }
    if (!(window.WPF && WPF.token())) {
      if (tries++ < 20) { setTimeout(boot, 400); return; }
      root.innerHTML = msgCard('로그인이 필요합니다', '상단에서 로그인 후 이용해 주세요.'); return;
    }
    render();
  }
  function goTab(t) {      // 뒤로 가면 직전 탭으로(js/back-guard.js)
    var prev = tab; tab = t; render();
    if (t !== prev && window.WPCBack) WPCBack.step(function () { tab = prev; render(); });
  }
  function render() {
    var X = window.GJX && GJX.ext;   // js/gyojeok-ohjic.js (오직 교적처럼) 가 있으면 홈·출석·심방 탭을 더한다
    if (!X && (tab === 'home' || tab === 'attend' || tab === 'visit' || tab === 'zone')) tab = 'members';
    root.innerHTML = '<div class="fin-tabs">' + (X ? '<button data-t="home">홈</button>' : '') + '<button data-t="members">성도관리</button>' + (X ? '<button data-t="zone">구역</button><button data-t="attend">출석</button><button data-t="visit">심방</button>' : '') + '<button data-t="family">가족관계</button><button data-t="kin">가계도</button><button data-t="access">권한 관리</button></div><div id="gjPanel"></div>';
    Array.prototype.forEach.call(root.querySelectorAll('.fin-tabs button'), function (b) {
      if (b.dataset.t === tab) b.classList.add('active');
      b.onclick = function () { goTab(b.dataset.t); };
    });
    var p = document.getElementById('gjPanel');
    if (tab === 'access') renderAccess(p); else if (tab === 'family') renderFamily(p);
    else if (tab === 'kin') { if (window.WPKinAdmin) WPKinAdmin.mount(p); else p.innerHTML = msgCard('가계도', '새로고침해 주세요.'); }   // js/kinship-admin.js
    else if (X && tab === 'home') X.home(p); else if (X && tab === 'attend') X.attend(p); else if (X && tab === 'visit') X.visit(p); else if (X && tab === 'zone') X.districts(p);
    else renderMembers(p);
  }

  /* ── 권한 관리: 정/준회원·교적연결 + 관리자/재정권한 ── */
  function renderAccess(panel) {
    loading(panel);
    Promise.all([WPF.call('listAccess'), WPF.call('listGyojeok'), WPF.call('printRoomAccess').catch(function () { return null; })]).then(function (res) {
      var pr = res[2] && res[2].owner ? res[2] : null;   // 인쇄실 주인일 때만 「인쇄실」 권한을 보인다(주인 자신은 늘 들어가므로 뺀다)
      if (pr) (res[0].users || []).forEach(function (u) { if (u.uid !== pr.me) u.canPrint = pr.uids.indexOf(u.uid) >= 0; });
      var users = (res[0].users || []).sort(function (a, b) { return (b.isAdmin - a.isAdmin) || (b.canFinance - a.canFinance) || String(a.name).localeCompare(String(b.name), 'ko'); });
      var gj = tagRids((res[1].members || []).filter(function (m) { return m['이름']; }));
      panel.innerHTML = '<div id="gjNew"></div><div id="gjReq"></div><div id="gjBulk"></div><div class="fin-card"><p style="color:var(--ink-soft);font-size:.88rem;margin-bottom:12px">홈페이지에 가입한 회원입니다. <b>회원</b> 칸에서 정/준회원을 바꿀 수 있고, <b>정회원</b>으로 바꾸면 교적과 연결됩니다(헌금조회·가정합산 연동). <b>권한</b> 칸에서 ‘+ 권한 추가’로 하나씩 줄 수 있고 여러 개를 함께 가질 수 있습니다(뺄 때는 ×). <b>관리자</b>는 교적관리·전체 기능, <b>재정권한</b>은 재정관리, <b>방송실 관리자</b>는 첫 화면의 예배 전 카운트를 전체 화면으로 띄웁니다. <b>목회자</b>는 오늘의 예배에서 설교 매니저에 적은 기도문(목회 기도·설교 전 기도·헌금 기도·축도)을, <b>반주자</b>는 반주용 악보(기도송·헌금송·폐회송)를 함께 봅니다. 다른 성도에게는 보이지 않습니다. <b>교사</b>는 자료실의 교사자료실(주일학교 · 중고등부)과 주일학교 현황 · 달란트를 봅니다. 교적의 주일학교 직분이 교사 · 부장 · 서기인 분은 따로 주지 않아도 교사이며 <b>교사(교적)</b>으로 보입니다. <b>재정부장</b>은 재정관리에서 「지급 완료로 적기」를 누른 결의서 줄의 받는 사람 · 금액 · 계좌를 대시보드에서 받아 토스로 보내고 「송금 완료」로 적습니다.' + (pr ? ' <b>인쇄실</b>은 자료실 인쇄실의 교재 · 기도문을 보고 인쇄합니다(올리기 · 삭제는 안 됨).' : '') + '</p>' +
        '<div style="overflow:auto"><table class="fin-table"><thead><tr><th>이름</th><th>이메일</th><th>회원</th><th>권한</th></tr></thead><tbody>' +
        users.map(function (u) {
          return '<tr data-uid="' + esc(u.uid) + '"><td><b>' + esc(u.name || '(이름없음)') + '</b></td><td style="color:var(--ink-soft)">' + esc(u.email) + '</td>' +
            '<td><span class="st-pill" style="margin-right:8px;display:inline-block;min-width:48px">' + stPill(u.status) + '</span><select class="ck-status" style="padding:5px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;background:#fff">' +
              '<option value="준회원"' + (u.status === '정회원' ? '' : ' selected') + '>준회원</option>' +
              '<option value="정회원"' + (u.status === '정회원' ? ' selected' : '') + '>정회원</option></select></td>' +
            '<td class="gj-roles"></td></tr>';
        }).join('') + '</tbody></table></div><p class="help" id="gj_msg" style="margin-top:10px"></p></div>';
      var msg = panel.querySelector('#gj_msg');
      function flash(ok, txt) { msg.style.color = ok ? 'green' : '#A33A2A'; msg.textContent = txt; }
      if (window.WPCNewcomers) WPCNewcomers.mount(panel.querySelector('#gjNew'));   // 새가족 등록 신청
      drawMatchRequests(panel.querySelector('#gjReq'));
      // set_access / admin_set_member 는 거부돼도 HTTP 200 + {ok:false,error} 로 돌아온다.
      // 그대로 두면 저장 실패인데도 '✓ 저장됨'이 떠서, 새로고침하면 원래 값으로 돌아간다.
      function assertOk(r) { if (r && r.ok === false) throw new Error(r.error || '저장이 거부되었습니다.'); return r; }
      Array.prototype.forEach.call(panel.querySelectorAll('tr[data-uid]'), function (tr) {
        var uid = tr.getAttribute('data-uid');
        var u = users.filter(function (x) { return x.uid === uid; })[0] || {};
        var sel = tr.querySelector('.ck-status'), rc = tr.querySelector('.gj-roles');
        var prevStatus = u.status === '정회원' ? '정회원' : '준회원';
        /* 권한: 가진 것은 배지(× 로 빼기), 아직 없는 것은 '+ 권한 추가' 선택 상자 — 하나 주면 남은 것으로 다시 선택 상자가 나온다 */
        function roles() { return ROLES.filter(function (r) { return !((r.k === 'canBroadcast' || r.role || r.call) && u[r.k] === undefined); }); }   /* 방송실·목회자·반주자: SQL 실행 전이면 목록에서 뺀다 */
        function drawRoles() {
          /* 교적 직분으로 이미 교사인 분: 뺄 수 없는 「교사(교적)」 표시를 앞에 두고, 「교사」는 따로 권하지 않는다 */
          var ssT = SS_TEACHER.indexOf(u.ssRole) >= 0;
          var have = roles().filter(function (r) { return u[r.k]; }), left = roles().filter(function (r) { return !u[r.k] && !(ssT && r.k === 'canTeach'); });
          rc.innerHTML = (ssT ? '<span class="fin-pill role ss-role" title="교적의 주일학교 직분으로 교사입니다 — 바꾸려면 교적에서 고칩니다">' + (u.ssRole === '교사' ? '교사(교적)' : '교사(교적 · ' + esc(u.ssRole) + ')') + '</span>' : '') +
            have.map(function (r) { return '<span class="fin-pill role" data-k="' + r.k + '">' + r.label + '<button type="button" class="role-x" title="' + r.label + ' 빼기" aria-label="' + r.label + ' 빼기">×</button></span>'; }).join('') +
            (left.length ? '<select class="role-add"><option value="">+ 권한 추가</option>' + left.map(function (r) { return '<option value="' + r.k + '">' + r.label + '</option>'; }).join('') + '</select>' : '');
        }
        function saveRole(k, val) {
          var r = ROLES.filter(function (x) { return x.k === k; })[0];
          msg.style.color = 'var(--ink-soft)'; msg.textContent = '저장 중…';
          var body = { targetUid: uid }, call;
          if (k === 'canBroadcast') { body.on = val; call = 'setBroadcast'; } else if (r.call) { body.on = val; call = r.call; } else if (r.role) { body.role = r.role; body.on = val; call = 'setWorshipRole'; } else { body[k] = val; call = 'setAccess'; }
          WPF.call(call, body).then(assertOk).then(function () { u[k] = val; drawRoles(); flash(true, '✓ ' + (u.name || '') + ' · ' + r.label + ' ' + (val ? '부여' : '해제') + '됨'); })
            .catch(function (e) { drawRoles(); flash(false, '오류: ' + e.message); });
        }
        rc.addEventListener('change', function (e) { if (e.target.classList.contains('role-add') && e.target.value) saveRole(e.target.value, true); });
        rc.addEventListener('click', function (e) {
          var x = e.target.closest('.role-x'); if (!x) return;
          var k = x.parentNode.dataset.k, r = ROLES.filter(function (y) { return y.k === k; })[0];
          if (confirm((u.name || '') + ' 님의 ‘' + r.label + '’ 권한을 뺄까요?')) saveRole(k, false);
        });
        u._draw = drawRoles;
        drawRoles();
        function setMember(status, key, name) {
          msg.style.color = 'var(--ink-soft)'; msg.textContent = '저장 중…';
          WPF.call('adminSetMember', { uid: uid, status: status, memberKey: key, memberName: name }).then(assertOk).then(function () {
            prevStatus = status; u.status = status; if (name) { u.name = name; tr.querySelector('td b').textContent = name; }
            var sp = tr.querySelector('.st-pill'); if (sp) sp.innerHTML = stPill(status);
            flash(true, '✓ ' + (name ? name + ' · ' : '') + status + ' 저장됨');
          }).catch(function (e) { flash(false, '저장 실패: ' + e.message + ' — 값을 되돌렸습니다.'); sel.value = prevStatus; });
        }
        sel.addEventListener('change', function () {
          if (sel.value === '정회원') {
            // 정회원은 교적과 연결해야 한다(헌금조회·가정합산). 가입 이름으로 미리 검색해 띄운다.
            pickGyojeok(gj, function (m) {
              if (!m) { sel.value = prevStatus; flash(false, '교적을 선택하지 않아 ‘' + prevStatus + '’ 그대로 두었습니다. 정회원은 교적 연결이 필요합니다.'); return; }
              if (!m['매칭키']) { sel.value = prevStatus; flash(false, '‘' + m['이름'] + '’ 님은 교적에 생년월일이 없어 연결할 수 없습니다. 교적 명단에서 생년월일을 먼저 입력해 주세요.'); return; }
              setMember('정회원', m['매칭키'], m['이름']);
            }, u.name || '');
          } else { setMember('준회원', '', u.name || ''); }
        });
      });
      drawBulk(panel.querySelector('#gjBulk'), users);
    }).catch(function (e) {
      if (/unknown action|admin_set_member|404/i.test(e.message)) root.innerHTML = msgCard('백엔드 업데이트 필요', 'Supabase에 admin_set_member.sql 을 실행해 주세요.');
      else if (e.message.indexOf('관리자') >= 0) root.innerHTML = msgCard('접근 권한이 없습니다', '교적관리는 관리자만 이용할 수 있습니다.');
      else root.innerHTML = msgCard('오류', e.message);
    });
  }

  /* ── 명단으로 권한 주기(2026-12-24 담임목사, 성가대원 명단) — 이름을 붙여 넣으면 가입한 회원과 맞춰 보고, 확인한 뒤 한꺼번에 준다.
       이름이 같은 회원이 둘 이상이면 주지 않고 알려 준다(아래 표에서 직접). 관리자 · 재정권한은 여기서 주지 않는다 */
  function drawBulk(box, users) {
    var rs = ROLES.filter(function (r) { return r.role && users.some(function (u) { return u[r.k] !== undefined; }); });
    if (!box || !rs.length) return;
    var F = 'font:inherit;padding:8px;border:1px solid #D9D8D5;border-radius:2px;background:#fff;box-sizing:border-box;';
    box.innerHTML = '<details class="fin-card" style="margin-bottom:14px"><summary style="cursor:pointer;font-weight:700">명단으로 권한 주기</summary>' +
      '<label style="display:block;margin-top:12px;font-size:.88rem">줄 권한<select id="gbRole" style="' + F + 'display:block;margin-top:4px">' + rs.map(function (r) { return '<option value="' + r.k + '"' + (r.k === 'canChoir' ? ' selected' : '') + '>' + r.label + '</option>'; }).join('') + '</select></label>' +
      '<label style="display:block;margin-top:10px;font-size:.88rem">이름 (쉼표나 줄바꿈으로 나눕니다)<textarea id="gbNames" rows="4" style="' + F + 'display:block;width:100%;margin-top:4px"></textarea></label>' +
      '<div id="gbList" style="margin-top:10px;font-size:.9rem;line-height:1.8"></div><button type="button" class="btn btn-solid" id="gbGo" disabled style="margin-top:8px;padding:6px 14px;font-size:.88rem">권한 주기</button> <span id="gbMsg" role="status" style="font-size:.88rem"></span></details>';
    function $(s) { return box.querySelector(s); }
    var give = [], busy = false;
    function check() {
      var k = $('#gbRole').value, seen = {}, g = { give: [], have: [], dup: [], none: [] };
      $('#gbNames').value.split(/[,，、;\s]+/).forEach(function (n) {
        if (!n || seen[n]) return; seen[n] = 1;
        var m = users.filter(function (u) { return String(u.name || '').replace(/\s+/g, '') === n; });
        if (!m.length) g.none.push(n); else if (m.length > 1) g.dup.push(n); else if (m[0][k]) g.have.push(n); else g.give.push(m[0]);
      });
      give = g.give;
      function line(t, a) { return a.length ? '<div>' + t + ' <b>' + a.length + '명</b>: ' + a.map(esc).join(', ') + '</div>' : ''; }
      $('#gbList').innerHTML = line('권한을 줄 분', give.map(function (u) { return u.name; })) + line('이미 있는 분', g.have) +
        line('이름이 같은 회원이 여럿이라 아래 표에서 직접 주실 분', g.dup) + line('가입한 회원에 없는 이름 (가입한 뒤 다시 넣어 주세요)', g.none);
      $('#gbGo').disabled = busy || !give.length; $('#gbGo').textContent = give.length ? give.length + '명에게 권한 주기' : '권한 주기';
    }
    $('#gbRole').onchange = $('#gbNames').oninput = function () { $('#gbMsg').textContent = ''; check(); };
    $('#gbGo').onclick = function () {
      var k = $('#gbRole').value, r = rs.filter(function (x) { return x.k === k; })[0], todo = give.slice(), done = 0, bad = [];
      busy = true; $('#gbGo').disabled = $('#gbRole').disabled = $('#gbNames').disabled = true; $('#gbMsg').textContent = '저장 중…';
      todo.reduce(function (p, u) {
        return p.then(function () { return WPF.call('setWorshipRole', { targetUid: u.uid, role: r.role, on: true }); })
          .then(function (x) { if (x && x.ok === false) throw new Error(x.error); u[k] = true; done++; if (u._draw) u._draw(); }).catch(function (e) { bad.push(u.name + (e && e.message ? '(' + e.message + ')' : '')); });
      }, Promise.resolve()).then(function () {
        busy = false; $('#gbRole').disabled = $('#gbNames').disabled = false; check();
        $('#gbMsg').style.color = bad.length ? '#A33A2A' : 'green';
        $('#gbMsg').textContent = r.label + ' 권한을 ' + done + '명에게 주었습니다.' + (bad.length ? ' 저장하지 못한 분: ' + bad.join(', ') : '');
      });
    };
  }

  /* ── 교적 인증 신청(2026-11-24): 회원이 내 정보에서 넣은 이름+생년월일은 신청으로만 남고, 여기서 승인해야 정회원이 된다 ──
       supabase/20261124_2330_member_match_approval.sql. SQL 실행 전이거나 기다리는 신청이 없으면 상자를 그리지 않는다 */
  function drawMatchRequests(box) {
    if (!box) return;
    WPF.call('listMatchRequests').then(function (r) {
      var list = (r && r.requests) || [];
      if (!list.length) { box.innerHTML = ''; return; }
      function bd(s) { s = String(s || ''); return s.length === 8 ? s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6) : s; }
      function day(iso) { var d = new Date(iso); return isNaN(d) ? '' : (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
      box.innerHTML = '<div class="fin-card" style="margin-bottom:14px"><h3 style="margin:0 0 6px;font-size:1rem">교적 인증 신청 ' + list.length + '건</h3>' +
        '<p style="color:var(--ink-soft);font-size:.88rem;margin-bottom:12px">회원이 내 정보 화면에서 넣은 이름과 생년월일입니다. 본인이 맞는지 확인하고 승인하면 정회원으로 연결됩니다. 교적에 없는 신청은 아래 표의 <b>회원</b> 칸에서 교적을 골라 연결해 주세요.</p>' +
        '<div style="overflow:auto"><table class="fin-table"><thead><tr><th>가입한 계정</th><th>신청한 이름 · 생년월일</th><th>교적</th><th>신청일</th><th></th></tr></thead><tbody>' +
        list.map(function (q) {
          var linked = Number(q.linked) || 0;
          return '<tr data-id="' + esc(q.id) + '"><td><b>' + esc(q.signupName || '(이름없음)') + '</b><br><span style="color:var(--ink-soft);font-size:.84rem">' + esc(q.email) + '</span></td>' +
            '<td><b>' + esc(q.name) + '</b> · ' + esc(bd(q.birth)) + '</td>' +
            '<td>' + (q.matched ? '<span class="fin-pill in">교적에 있음</span>' : '<span class="fin-pill out">교적에 없음</span>') +
              (linked ? '<br><span style="color:#A33A2A;font-size:.84rem">이미 연결된 계정 ' + linked + '개</span>' : '') + '</td>' +
            '<td style="white-space:nowrap">' + esc(day(q.at)) + '</td>' +
            '<td style="text-align:right;white-space:nowrap">' + (q.matched ? '<button type="button" class="btn btn-solid" data-ok="1" style="padding:5px 12px;font-size:.84rem">승인</button> ' : '') +
              '<button type="button" class="btn btn-line" data-ok="0" style="padding:5px 12px;font-size:.84rem">돌려보냄</button></td></tr>';
        }).join('') + '</tbody></table></div><p class="help" id="gjReqMsg" style="margin-top:8px"></p></div>';
      var note = box.querySelector('#gjReqMsg');
      Array.prototype.forEach.call(box.querySelectorAll('button[data-ok]'), function (b) {
        b.onclick = function () {
          var tr = b.closest('tr'), id = tr.getAttribute('data-id'), approve = b.getAttribute('data-ok') === '1';
          var q = list.filter(function (x) { return String(x.id) === id; })[0] || {};
          var ask = approve
            ? ((Number(q.linked) || 0) ? '이 교적에는 이미 다른 계정 ' + q.linked + '개가 연결돼 있습니다.\n' : '') + (q.signupName || q.email || '이 계정') + ' 을(를) 교적의 ' + q.name + ' 님으로 연결할까요?'
            : q.name + ' 이름으로 낸 신청을 돌려보낼까요?';
          if (!confirm(ask)) return;
          var btns = tr.querySelectorAll('button'); Array.prototype.forEach.call(btns, function (x) { x.disabled = true; });
          note.style.color = 'var(--ink-soft)'; note.textContent = '저장 중…';
          WPF.call('decideMatchRequest', { id: Number(id), approve: approve }).then(function (res) {
            if (res && res.ok === false) throw new Error(res.error || '저장이 거부되었습니다.');
            render();   // 승인하면 아래 표의 회원 칸도 바뀌므로 권한 관리 전체를 다시 그린다
          }).catch(function (e) {
            Array.prototype.forEach.call(btns, function (x) { x.disabled = false; });
            note.style.color = '#A33A2A'; note.textContent = '저장 실패: ' + e.message;
          });
        };
      });
    }).catch(function () { box.innerHTML = ''; });
  }

  // 교적에서 인물 선택 팝업(정회원 연결용). prefill = 가입 이름(미리 검색해 둔다)
  function pickGyojeok(gj, cb, prefill) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:40px 16px;overflow:auto';
    ov.innerHTML = '<div class="fin-card" style="max-width:460px;width:100%;background:#fff;margin:auto">' +
      '<h3 style="margin:0 0 8px;color:var(--accent,#111111)">교적 연결</h3>' +
      '<p style="color:var(--ink-soft);font-size:.86rem;margin-bottom:10px">정회원으로 연결할 교적 인물을 선택하세요. 본인 헌금 조회·가정 합산이 이 교적과 연동됩니다.</p>' +
      '<input type="text" id="pg_q" value="' + esc(prefill || '') + '" placeholder="🔍 이름 검색" style="width:100%;padding:9px 11px;border:1px solid #F4F3F0;border-radius:2px;font:inherit">' +
      '<div id="pg_list" style="max-height:320px;overflow:auto;margin-top:8px;border:1px solid #F9F8F5;border-radius:2px"></div>' +
      '<div style="margin-top:12px;text-align:right"><button class="btn btn-line" id="pg_cancel">취소</button></div></div>';
    document.body.appendChild(ov);
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) { close(); cb(null); } });
    ov.querySelector('#pg_cancel').onclick = function () { close(); cb(null); };
    var q = ov.querySelector('#pg_q'), listEl = ov.querySelector('#pg_list');
    // 가입 이름과 교적 이름은 띄어쓰기·대소문자가 다를 수 있어 공백을 지우고 비교한다
    function nkey(s) { return String(s == null ? '' : s).replace(/[\s ​]/g, '').toLowerCase(); }
    var LIMIT = 80;
    function draw() {
      var s = q.value.trim(), ns = nkey(s), fellBack = false;
      var hit = ns ? gj.filter(function (m) { return nkey(m['이름']).indexOf(ns) >= 0; }) : gj;
      // 못 찾아도 막다른 길이 되지 않도록 전체 명단으로 되돌린다(가입 이름이 교적과 다른 경우)
      if (ns && !hit.length) { hit = gj; fellBack = true; }
      var rows = hit.slice(0, LIMIT), note = '';
      if (fellBack) {
        note = '<div style="padding:10px 12px;background:#fff8e6;border-bottom:1px solid #D7D6D3;font-size:.84rem;line-height:1.7;color:#555451">' +
          '‘<b>' + esc(s) + '</b>’ 로는 찾지 못했습니다. 가입 이름과 교적 이름이 다를 수 있습니다.<br>' +
          '아래 <b>전체 교적 ' + gj.length + '명</b>에서 고르시거나, 검색창에 이름을 다시 입력해 주세요.<br>' +
          '교적에 정말 없다면 <b>교적 명단</b> 탭 → <b>＋ 교적 추가</b> 로 먼저 등록해 주세요.</div>';
      } else if (hit.length > rows.length) {
        note = '<div style="padding:8px 12px;background:#FDFCF9;border-bottom:1px solid #F7F6F3;font-size:.82rem;color:#898885">' +
          hit.length + '명 중 ' + rows.length + '명만 표시합니다. 검색창에 이름을 입력해 좁혀 주세요.</div>';
      }
      listEl.innerHTML = note + (rows.length ? rows.map(function (m) {
        return '<div class="pg-item" data-rid="' + esc(m._rid) + '" style="padding:9px 11px;border-bottom:1px solid #F8F7F4;cursor:pointer"><b>' + esc(m['이름']) + '</b> <span style="color:#A7A6A3;font-size:.8rem">' + esc(birthOf(m)) + (m['그룹'] ? ' · ' + esc(m['그룹']) : '') + (m['직책'] ? ' · ' + esc(m['직책']) : '') + (m['세대주'] && m['세대주'] !== m['이름'] ? ' · ' + esc(m['세대주']) + '의 가정' : '') + '</span></div>';
      }).join('') : '<p style="color:#A7A6A3;padding:12px">교적 명단이 비어 있습니다. 교적 명단 탭에서 먼저 등록해 주세요.</p>');
      Array.prototype.forEach.call(listEl.querySelectorAll('.pg-item'), function (d) { d.onclick = function () { var m = byRid(gj, d.dataset.rid); close(); cb(m || null); }; });
    }
    q.addEventListener('input', draw); draw(); setTimeout(function () { q.focus(); q.select(); }, 50);
  }

  /* ── 계정 연결 점검(2026-09-30, 10-03 보완) — supabase/20261003_2130_ss_link_repair.sql 의 ss_link_check()·rekey_member()
   * · orphan : 홈페이지 계정의 매칭키로 교적을 찾을 수 없다(교적의 이름·생년월일이 바뀌어 키가 달라짐,
   *            또는 교적 인증에서 생년월일을 잘못 넣어 준회원으로 남음).
   *            그러면 그 사람(특히 어린이)의 대시보드에서 QT·필사 인증 칸이 사라지고 달란트·출석·헌금이 따로 논다.
   *            같은 이름의 교적이 하나뿐이면 [연결 고치기]로 계정·달란트·인증·출석·헌금 연결을 새 키로 옮기고 정회원으로 올린다.
   * · stray  : 달란트·인증 기록의 키가 교적에도 계정에도 없다(생년월일을 고치면서 옛 키에 남음) → 같은 방법으로 옮긴다.
   * · no_role: 주일학교 칸이 비어 있는데 달란트·인증 기록이 있다 → 이름을 눌러 수정에서 학년을 고른다.
   * SQL 을 아직 안 돌렸으면(RPC 없음) 상자를 보이지 않는다. */
  function linkCheckBox(panel, ms) {
    var box = panel.querySelector('#gj_linkcheck'); if (!box) return;
    WPF.call('ssLinkCheck').then(function (r) {
      var rows = (r && r.rows) || [];
      if (!rows.length) { box.innerHTML = ''; return; }
      box.innerHTML = '<div style="background:#fff8e6;border:1px solid #D7D6D3;border-radius:2px;padding:8px 11px;font-size:.83rem;margin-bottom:8px">' +
        '<b style="color:#555451">⚠ 계정 연결 점검 — ' + rows.length + '건</b>' +
        '<p style="margin:4px 0 6px;color:#555451">홈페이지 계정이 교적과 이어지지 않으면 그 사람(특히 어린이)의 대시보드에서 QT·필사·미션 인증 칸이 사라지고, 달란트·출석·헌금이 따로 놀게 됩니다.</p>' +
        rows.map(function (x, i) {
          var cnt = '달란트 ' + (x.talents || 0) + ' · 인증 ' + (x.submissions || 0) + (x.offerings ? ' · 헌금 ' + x.offerings : '');
          if (x.kind === 'no_role') {
            return '<div style="padding:5px 0;border-top:1px dashed #D7D6D3"><a href="#" class="lc-name" data-key="' + esc(x.old_key) + '" style="color:var(--accent,#111111);font-weight:700">' + esc(x.name) + '</a> — 교적의 <b>주일학교</b> 칸이 비어 있습니다(' + cnt + '). 이름을 눌러 <b>수정</b>에서 어린이·중학생·고등학생 중 하나를 골라 주세요.</div>';
          }
          var what = x.kind === 'stray'
            ? '달란트·인증 기록이 옛 키 <code>' + esc(x.old_key) + '</code> 에 남아 있습니다(교적·계정 어디에도 없는 키, ' + cnt + '). '
            : '계정 키 <code>' + esc(x.old_key) + '</code> 로는 교적을 찾을 수 없습니다(' + cnt + (/정회원/.test(x.status || '') ? '' : ' · 준회원') + '). ';
          return '<div style="padding:5px 0;border-top:1px dashed #D7D6D3"><b>' + esc(x.name) + '</b> — ' + what +
            (x.new_key
              ? '교적 키 <code>' + esc(x.new_key) + '</code> 로 옮길 수 있어요' +
                (x.kind === 'orphan' && !/정회원/.test(x.status || '') ? '(옮기면 정회원이 됩니다)' : '') +
                (x.target_links ? ' — 이 교적에는 이미 계정 ' + x.target_links + '개가 이어져 있습니다(같은 사람의 다른 계정이면 괜찮습니다)' : '') +
                '. <button type="button" class="btn btn-solid lc-fix" data-i="' + i + '" style="padding:3px 11px;font-size:.78rem">연결 고치기</button>'
              : '같은 이름의 교적이 없거나 여러 명이라 자동으로 고를 수 없습니다. 교적을 확인한 뒤 SQL Editor 에서 <code>select public.ss_link_repair(\'이름\');</code> 을 실행하면 후보를 보여 줍니다.') +
            '</div>';
        }).join('') +
        '<p class="fin-msg" id="lc_msg" style="margin:6px 0 0"></p></div>';
      var msg = box.querySelector('#lc_msg');
      Array.prototype.forEach.call(box.querySelectorAll('.lc-name'), function (a) {
        a.onclick = function (e) { e.preventDefault(); var m = ms.filter(function (y) { return String(y['매칭키']) === a.dataset.key; })[0]; if (m) showDetail(m); };
      });
      Array.prototype.forEach.call(box.querySelectorAll('.lc-fix'), function (b) {
        b.onclick = function () {
          var x = rows[Number(b.dataset.i)]; if (!x) return;
          if (!confirm(x.name + ' 님의 계정·달란트·인증·출석·헌금 연결을\n' + x.old_key + ' → ' + x.new_key + '\n로 옮길까요?')) return;
          b.disabled = true; msg.style.color = '#898885'; msg.textContent = '옮기는 중…';
          WPF.call('rekeyMember', { oldKey: x.old_key, newKey: x.new_key }).then(function (r) {
            if (!r || !r.ok) throw new Error((r && r.error) || '실패');
            msg.style.color = 'green';
            msg.textContent = '✓ ' + x.name + ' 연결됨 — 계정 ' + r.links + ' · 달란트 ' + r.talents + ' · 인증 ' + r.submissions + ' · 출석 ' + r.attendance + ' · 헌금 ' + r.offerings + (r.upgraded ? ' · 정회원으로 올림' : '');
            setTimeout(function () { linkCheckBox(panel, ms); }, 1500);
          }).catch(function (e) { b.disabled = false; msg.style.color = '#A33A2A'; msg.textContent = '실패: ' + e.message; });
        };
      });
    }).catch(function () { box.innerHTML = ''; });   // RPC 가 없으면(마이그레이션 미실행) 조용히 숨긴다
  }

  /* ── 교적 명단 ── */
  var ALL = [];
  function renderMembers(panel) {
    if (window.GJX && GJX.ext && panel) { if (tab !== 'members') { render(); return; } return GJX.ext.members(panel); }   // 오직식 성도관리(그룹 막대·교인구분·보기옵션). 다른 탭에서 고쳤으면 그 탭을 다시 그린다
    loading(panel);
    WPF.call('listGyojeok').then(function (r) {
      var ms = (r.members || []).filter(function (m) { return m['이름']; });
      ms.sort(function (a, b) { var ha = a['세대주'] || a['이름'], hb = b['세대주'] || b['이름']; if (ha !== hb) return ha.localeCompare(hb, 'ko'); return (a['이름'] === ha ? -1 : 1) - (b['이름'] === hb ? -1 : 1); });
      ALL = tagRids(ms);
      // 이름+생년월일이 똑같은 행(중복 등록)은 표에서 눈에 띄게 표시해 정리할 수 있게 한다.
      var dupCount = {};
      ms.forEach(function (m) { var k = m['이름'] + '|' + birthOf(m); dupCount[k] = (dupCount[k] || 0) + 1; });
      function isDup(m) { return dupCount[m['이름'] + '|' + birthOf(m)] > 1; }
      var dupTotal = ms.filter(isDup).length;
      var couples = ms.filter(function (m) { return m['배우자']; }).length / 2;
      panel.innerHTML = '<div class="fin-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:10px;flex-wrap:wrap"><b>교적 명단 (' + ms.length + '명)</b><input type="text" id="gj_search" placeholder="🔍 이름 검색" style="padding:7px 11px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;flex:1;min-width:140px;max-width:260px"><span style="display:flex;gap:10px;align-items:center"><span style="color:var(--ink-soft);font-size:.85rem">부부 ' + Math.round(couples) + '쌍</span><button class="btn btn-line" id="gj_trash" style="padding:7px 12px;white-space:nowrap">🗑 삭제 보관함</button><button class="btn btn-solid" id="gj_add" style="padding:7px 14px;white-space:nowrap">＋ 교적 추가</button></span></div>' +
        '<p style="color:var(--ink-soft);font-size:.83rem;margin-bottom:8px">이름을 클릭하면 개인 신상을 볼 수 있습니다. 상세에서 <b>수정</b>·<b>삭제</b>할 수 있습니다.</p>' +
        (dupTotal ? '<p style="background:#fff8e6;border:1px solid #D7D6D3;color:#555451;border-radius:2px;padding:8px 11px;font-size:.83rem;margin-bottom:8px">⚠ 이름·생년월일이 똑같은 교적이 <b>' + dupTotal + '건</b> 있습니다(아래 ⚠ 표시). 같은 사람이 두 번 등록된 것이라면 하나를 삭제해 주세요.</p>' : '') +
        '<div id="gj_linkcheck"></div>' +
        '<div style="overflow:auto;max-height:640px"><table class="fin-table"><thead><tr><th>이름</th><th>생년월일</th><th>세대주</th><th>관계</th><th>배우자</th><th>그룹</th><th>직책</th><th>주일학교</th><th>휴대폰</th></tr></thead><tbody id="gj_tbody"></tbody></table></div></div>';
      var tbody = panel.querySelector('#gj_tbody');
      function draw(q) {
        q = (q || '').trim();
        var rows = q ? ms.filter(function (m) { return String(m['이름']).indexOf(q) >= 0; }) : ms;
        tbody.innerHTML = rows.map(function (m) { var isHead = (m['세대주'] || m['이름']) === m['이름']; return '<tr' + (isHead ? ' style="background:#FEFDFA"' : '') + '><td><a href="#" class="gj-name" data-rid="' + esc(m._rid) + '" style="color:var(--accent,#111111);font-weight:700;text-decoration:none;border-bottom:1px dashed #ABAAA7">' + esc(m['이름']) + '</a>' + (isDup(m) ? ' <span title="이름·생년월일이 같은 교적이 또 있습니다" style="color:#797875">⚠</span>' : '') + '</td><td>' + esc(birthOf(m)) + '</td><td>' + esc(m['세대주'] || '') + '</td><td>' + esc(m['관계'] || '') + '</td><td>' + (m['배우자'] ? '💑 ' + esc(m['배우자']) : '') + '</td><td>' + esc(m['그룹']) + '</td><td>' + esc(m['직책']) + '</td><td>' + (m['주일학교'] ? '<span class="fin-pill" style="background:#fff3d6;color:#555451">' + esc(m['주일학교']) + '</span>' : '') + '</td><td>' + esc(fmtPhone(m['휴대폰'])) + '</td></tr>'; }).join('');
        Array.prototype.forEach.call(tbody.querySelectorAll('.gj-name'), function (a) { a.onclick = function (e) { e.preventDefault(); var m = byRid(ms, a.dataset.rid); if (m) showDetail(m); }; });
      }
      draw('');
      linkCheckBox(panel, ms);   // 계정 연결 점검(끊긴 어린이 계정 등) — 문제 없으면 아무것도 안 보인다
      panel.querySelector('#gj_search').addEventListener('input', function () { draw(this.value); });
      panel.querySelector('#gj_add').onclick = function () { showAddMember(panel); };
      panel.querySelector('#gj_trash').onclick = function () { showTrash(panel); };
    }).catch(function (e) {
      panel.innerHTML = msgCard('조회 실패', e.message);
    });
  }

  /* ── 교적 추가(신규 등록 모달) ── */
  // 등록일·학습일(2026-10-25, 학습·세례 대상 기준) — 서버에 칼럼(20261025_1700)이 있을 때만 칸을 보인다(없을 때 보내면 저장이 실패하므로)
  function hasRegCols() { return ALL.some(function (m) { return '등록일' in m; }); }
  var REG_FIELDS = [['등록일', '등록일', 'date'], ['학습일', '학습일', 'date']];
  var ADD_FIELDS = [
    ['이름 *', '이름', 'text'], ['생년월일', '생년월일', 'birth'], ['성별', '성별', 'sex'],
    ['휴대폰', '휴대폰', 'tel'], ['신급', '신급', 'grade'], ['직책', '직책', 'role'],
    ['주일학교', '주일학교', 'ssrole'],
    ['세례일', '세례일', 'date'], ['임직일', '임직일', 'date'],
    ['구역/부서', '그룹', 'text'], ['회원상태', '회원상태', 'status'], ['주소', '주소', 'text']
  ];
  function showAddMember(panel) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:24px 16px;overflow:auto';
    ov.innerHTML = '<div class="fin-card" id="ga_box" style="max-width:580px;width:100%;background:#fff;margin:auto"></div>';
    document.body.appendChild(ov);
    var box = ov.querySelector('#ga_box');
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    function inp(label, col, type) {
      var ctrl;
      if (type === 'sex') ctrl = '<select data-col="' + col + '"><option value=""></option><option>남</option><option>여</option></select>';
      else if (type === 'grade') ctrl = '<select data-col="' + col + '">' + selOpts(GRADE_OPTS, '') + '</select>';
      else if (type === 'role') ctrl = '<select data-col="' + col + '">' + selOpts(ROLE_OPTS, '성도') + '</select>';
      else if (type === 'ssrole') ctrl = '<select data-col="' + col + '">' + selOpts(SS_OPTS, '') + '</select>';
      else if (type === 'status') ctrl = '<select data-col="' + col + '">' + selOpts(STATUS_OPTS, '정회원후보') + '</select>';
      else ctrl = '<input type="text" data-col="' + col + '"' + (type === 'tel' ? ' inputmode="numeric" placeholder="010-0000-0000"' : '') + (type === 'birth' ? ' placeholder="예: 1981-08-19"' : '') + (type === 'date' ? ' placeholder="예: 2010-03-21"' : '') + '>';
      return '<div class="af-field"><label>' + esc(label) + '</label>' + ctrl + '</div>';
    }
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><h3 style="margin:0;color:var(--accent,#111111)">＋ 교적 추가</h3><button class="btn btn-line" id="ga_cancel" style="padding:4px 12px">취소</button></div>' +
      '<div class="fin-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px">' +
      ADD_FIELDS.concat(hasRegCols() ? REG_FIELDS : []).map(function (f) { return inp(f[0], f[1], f[2]); }).join('') +
      '</div>' +
      '<div style="margin-bottom:12px;border-top:1px solid #F9F8F5;padding-top:12px;display:flex;gap:18px;flex-wrap:wrap;align-items:center">' +
      '<label class="sw"><input type="checkbox" id="ga_ishead" checked> ⌂ 세대주(본인이 세대주)</label>' +
      '<div class="af-field" id="ga_head_wrap" style="flex:1;min-width:150px;margin:0;display:none"><label>세대주 이름</label><input type="text" id="ga_head" placeholder="예: 김충현"></div>' +
      '<div class="af-field" id="ga_rel_wrap" style="flex:1;min-width:110px;margin:0;display:none"><label>세대주와 관계</label><input type="text" id="ga_rel" placeholder="예: 자녀"></div>' +
      '</div>' +
      '<div style="margin-bottom:12px;border-top:1px solid #F9F8F5;padding-top:12px"><label style="display:block;font-size:.8rem;color:#898885;margin-bottom:7px">소속 그룹 (여러 개 선택 가능)</label><div style="display:flex;flex-wrap:wrap;gap:8px 16px">' +
      GROUP_PRESET.map(function (g) { return '<label class="sw"><input type="checkbox" class="ga-grp" value="' + esc(g) + '"> ' + esc(g) + '</label>'; }).join('') +
      '</div><input type="text" id="ga_grp_extra" placeholder="기타 그룹 추가 (쉼표로 구분)" style="margin-top:9px;width:100%;padding:8px 10px;border:1px solid #F4F3F0;border-radius:2px;font:inherit"></div>' +
      '<div style="display:flex;gap:10px;align-items:center;margin-top:6px"><button class="btn btn-solid" id="ga_save">등록</button><span class="fin-msg" id="ga_msg"></span></div>' +
      '<p class="help" style="margin-top:8px">※ 사진은 등록 후 명단에서 이름을 클릭해 <b>수정</b>에서 올릴 수 있습니다.</p>';
    box.querySelector('#ga_cancel').onclick = close;
    (function () {   // 새로 등록하는 분의 등록일은 오늘로 미리 채운다(학습 대상: 등록 6개월 경과)
      var rd = box.querySelector('[data-col="등록일"]'); if (!rd || rd.value) return;
      var d = new Date(); rd.value = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    })();
    var ishead = box.querySelector('#ga_ishead'), headWrap = box.querySelector('#ga_head_wrap'), relWrap = box.querySelector('#ga_rel_wrap');
    ishead.onchange = function () { var d = ishead.checked ? 'none' : ''; headWrap.style.display = d; relWrap.style.display = d; };
    var msg = box.querySelector('#ga_msg');
    function fail(t) { msg.style.color = '#A33A2A'; msg.textContent = t; }
    box.querySelector('#ga_save').onclick = function () {
      var vals = {};
      Array.prototype.forEach.call(box.querySelectorAll('[data-col]'), function (el) { vals[el.dataset.col] = el.value.trim(); });
      var nm = vals['이름'];
      var bd = String(vals['생년월일'] || '').replace(/[^0-9]/g, '');
      if (!nm) { fail('이름은 필수입니다.'); return; }
      if (bd && bd.length !== 8) { fail('생년월일은 8자리(예: 1981-08-19)이거나 비워 두세요.'); return; }
      var key = nm + '|' + bd;
      if (ALL.some(function (m) { return String(m['매칭키']) === key; })) { fail('이미 같은 이름·생년월일의 교적이 있습니다.'); return; }
      var sameName = ALL.filter(function (m) { return m['이름'] === nm; });
      if (sameName.length && !confirm('「' + nm + '」 이름의 교적이 이미 ' + sameName.length + '건 있습니다. 동명이인으로 새로 등록할까요?')) return;
      var fields = {};
      Object.keys(vals).forEach(function (k) { if (k !== '이름' && k !== '생년월일' && vals[k]) fields[k] = vals[k]; });
      if (fields['휴대폰']) fields['휴대폰'] = fields['휴대폰'].replace(/[^0-9]/g, '');
      if (ishead.checked) { fields['세대주'] = nm; fields['관계'] = '세대주'; }
      else {
        var hd = box.querySelector('#ga_head').value.trim(), rl = box.querySelector('#ga_rel').value.trim();
        if (hd) { fields['세대주'] = hd; if (rl) fields['관계'] = rl; }
      }
      var gset = [];
      Array.prototype.forEach.call(box.querySelectorAll('.ga-grp:checked'), function (c) { if (gset.indexOf(c.value) < 0) gset.push(c.value); });
      (box.querySelector('#ga_grp_extra').value || '').split(/[,·]/).forEach(function (s) { s = s.trim(); if (s && gset.indexOf(s) < 0) gset.push(s); });
      if (gset.length) fields['소속그룹'] = gset.join(', ');
      msg.style.color = '#898885'; msg.textContent = '등록 중…';
      WPF.call('addGyojeok', { name: nm, birth: bd, fields: fields }).then(function () {
        msg.style.color = 'green'; msg.textContent = '✓ ' + nm + ' 님이 등록되었습니다';
        setTimeout(function () { close(); renderMembers(panel); }, 600);
      }).catch(function (e) { fail('등록 실패: ' + e.message); });
    };
    setTimeout(function () { var f = box.querySelector('[data-col="이름"]'); if (f) f.focus(); }, 50);
  }

  /* ── 개인 신상 상세(클릭 시 모달, 보기/수정/사진) ── */
  // 수정 가능한 항목(라벨 → 교적 열 이름)
  var EDIT_FIELDS = [
    ['이름', '이름', 'text'], ['생년월일', '생년월일', 'birth'], ['성별', '성별', 'sex'],
    ['휴대폰', '휴대폰', 'tel'], ['신급', '신급', 'grade'], ['직책', '직책', 'role'],
    ['주일학교', '주일학교', 'ssrole'],
    ['세례일', '세례일', 'date'], ['임직일', '임직일', 'date'],
    ['세대주', '세대주', 'text'], ['세대주와 관계', '관계', 'text'], ['배우자', '배우자', 'text'],
    ['구역/부서', '그룹', 'text'], ['회원상태', '회원상태', 'status'], ['주소', '주소', 'text']
  ];
  // 오직 교적카드 칸(20261201_0900) — SQL 실행 뒤에만 보인다('교인구분' 키가 있을 때)
  var MTYPE_OPTS = ['교인', '미분류', '비교인', '소천'];
  var OJ_FIELDS = [
    ['교인구분', '교인구분', 'mtype'], ['이메일', '이메일', 'text'], ['영문이름', '영문이름', 'text'], ['혈액형', '혈액형', 'text'],
    ['집 전화', '전화번호', 'tel'], ['결혼상태', '결혼상태', 'marry'], ['결혼기념일', '결혼기념일', 'date'], ['환영일', '환영일', 'date'],
    ['인도자', '인도자', 'text'], ['임직교회', '임직교회', 'text'], ['집례교회', '집례교회', 'text'], ['집례자', '집례자', 'text'],
    ['이전교회(교회·직분·봉사)', '이전교회', 'long'], ['직장(업종·직장명·직위)', '직장', 'long'], ['학교(학교명·학년·반)', '학교', 'long'],
    ['차량(차종·번호)', '차량', 'text'], ['개인 특이사항', '특이사항', 'long'], ['보안 특이사항(관리자만)', '보안특이사항', 'long']
  ];
  var GRADE_OPTS = ['원입', '학습', '세례', '입교', '유아세례', '안수'];
  var ROLE_OPTS = ['담임목사', '원로목사', '장로', '원로장로', '안수집사', '권사', '은퇴권사', '집사', '권찰', '성도'];
  // 주일학교 직분(대시보드 권한·학생 명단과 연동).
  // 학생 3종(어린이·중학생·고등학생)은 supabase ss_student_roles() 와 값이 같아야 한다.
  var SS_OPTS = ['부장', '서기', '교사', '어린이', '중학생', '고등학생'];
  var STATUS_OPTS = ['준회원', '정회원후보', '정회원'];
  var GROUP_PRESET = ['여전도회', '권사회', '남전도회', '구제선교위원회', '성가대', '찬양대'];
  function selOpts(opts, v) { var has = opts.indexOf(v) >= 0; return '<option value=""></option>' + (v && !has ? '<option selected>' + esc(v) + '</option>' : '') + opts.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join(''); }
  function groupsOf(m) { return String(m['소속그룹'] || '').split(/[,·]/).map(function (s) { return s.trim(); }).filter(Boolean); }
  function photoUrl(m) { return m['사진'] || ''; }
  function avatar(m, size) {
    var u = photoUrl(m); size = size || 84;
    if (u) return '<img src="' + esc(u) + '" alt="" style="width:' + size + 'px;height:' + size + 'px;border-radius:2px;object-fit:cover;border:1px solid #F5F4F1">';
    return '<div style="width:' + size + 'px;height:' + size + 'px;border-radius:2px;background:#FAF9F6;display:flex;align-items:center;justify-content:center;color:#A7A6A3;font-size:1.6rem;border:1px solid #F5F4F1">👤</div>';
  }
  /* ── 진행중인 교육 조회(Supabase edu_records, 관리자 세션으로 직접 조회) ── */
  function sbToken() {
    try {
      var ref = new URL(window.SUPABASE_URL).hostname.split('.')[0];
      var raw = localStorage.getItem('sb-' + ref + '-auth-token');
      if (!raw) return null;
      var s = JSON.parse(raw); s = s.currentSession || s;
      return s && s.access_token;
    } catch (e) { return null; }
  }
  function todayStr() { var d = new Date(); function p(n) { return ('0' + n).slice(-2); } return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  var EDU_CACHE = null;
  function loadOngoingEdu() {
    if (EDU_CACHE) return Promise.resolve(EDU_CACHE);
    if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) return Promise.resolve([]);
    var tok = sbToken(); if (!tok) return Promise.resolve([]);
    var t = todayStr();
    return fetch(window.SUPABASE_URL + '/rest/v1/edu_records?select=id,title,cohort,class_name,edu_date,end_date,participants&edu_date=lte.' + t, {
      headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + tok }
    }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
      EDU_CACHE = (rows || []).filter(function (r) { return !r.end_date || r.end_date >= t; });
      return EDU_CACHE;
    }).catch(function () { return []; });
  }
  /* ── 교육 이수(강의실, 2026-10-25) — 학습·세례(입교) 과정 이수 시험 통과 기록과 교인 증명서. 표가 없으면 조용히 비운다 ── */
  function loadClassroom(matchKey) {
    if (!matchKey || !window.SUPABASE_URL) return Promise.resolve(null);
    var tok = sbToken(); if (!tok) return Promise.resolve(null);
    var h = { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + tok }, k = encodeURIComponent(matchKey);
    function get(path) { return fetch(window.SUPABASE_URL + '/rest/v1/' + path, { headers: h }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }); }
    return Promise.all([
      get('edu_exam_results?member_key=eq.' + k + '&passed=eq.true&select=id,course,score,created_at&order=created_at.desc'),
      get('edu_certificates?member_key=eq.' + k + '&select=id,cert_no,kind,issued_on,voided_at&order=issued_on.desc')
    ]).then(function (res) { return { done: res[0] || [], certs: (res[1] || []).filter(function (c) { return !c.voided_at; }) }; });
  }
  function eduOf(matchKey) {
    if (!EDU_CACHE || !matchKey) return [];
    return EDU_CACHE.filter(function (r) {
      var parts = []; try { parts = JSON.parse(r.participants || '[]'); } catch (e) {}
      return parts.some(function (p) { return p.key && p.key === matchKey; });
    });
  }
  function eduLabel(r) { return esc(r.title) + (r.cohort ? ' · ' + esc(r.cohort) : '') + (r.class_name ? ' · ' + esc(r.class_name) : ''); }

  // 헌금봉투 QR — 교적에 정해 둔 고유번호(2026-12-07 담임목사: "개인 또는 부부의 qr은 고유 데이터로 교적에서 관리")
  function showQr(el, cur) {
    if (!el || !cur['QR번호'] || !window.FinSticker) return;
    function mem(x) { return { name: x['이름'], key: x['매칭키'], qr: x['QR번호'], spouse: x['배우자'], spouseKey: x['배우자매칭키'], head: x['세대주'], rel: x['관계'] }; }
    var me = mem(cur), sp = FinSticker._t.spouseOf(ALL.map(mem), me);
    var list = [['개인', me, null]]; if (sp && sp.qr) list.push(['부부', me, sp]);
    var lib = window.qrcode ? Promise.resolve() : new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    lib.then(function () { return Promise.all(list.map(function (x) { return FinSticker._t.payload(x[1], x[2]); })); }).then(function (codes) {
      el.innerHTML = '<div style="color:#898885;font-size:.85rem;margin-bottom:5px">헌금봉투 QR (교적 고유번호 — 이름 · 생년월일을 고쳐도 바뀌지 않습니다)</div><div style="display:flex;gap:22px;flex-wrap:wrap">' + codes.map(function (c, i) {
        var q = window.qrcode(0, 'M'); q.addData(c); q.make();
        var who = list[i][2] ? list[i][1].name + ' · ' + list[i][2].name : list[i][1].name;
        return '<div style="text-align:center"><div style="width:92px;height:92px;margin:auto">' + q.createSvgTag({ cellSize: 2, margin: 0, scalable: true }) + '</div><div style="font-size:.82rem;margin-top:4px"><b>' + list[i][0] + '</b> ' + esc(who) + '</div><div style="font-size:.7rem;color:#898885;font-family:monospace">' + esc(c.slice(5)) + '</div></div>';
      }).join('') + '</div>';
    }).catch(function () { el.innerHTML = '<small style="color:#898885">QR 을 만들지 못했습니다(인터넷 연결 확인).</small>'; });
  }

  function showDetail(m) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:24px 16px;overflow:auto';
    ov.innerHTML = '<div class="fin-card" id="gd_box" style="max-width:760px;width:100%;background:#fff;margin:auto"></div>';
    document.body.appendChild(ov);
    var box = ov.querySelector('#gd_box');
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });

    function viewMode(cur) {
      var head = cur['세대주'] || cur['이름'];
      var family = ALL.filter(function (x) { return (x['세대주'] || x['이름']) === head; });
      function row(label, val) { return val ? '<div style="display:flex;padding:7px 0;border-bottom:1px solid #FAF9F6"><div style="flex:0 0 96px;color:#898885;font-size:.85rem">' + esc(label) + '</div><div style="flex:1;font-size:.92rem">' + esc(val) + '</div></div>' : ''; }
      var age = '', bd = (String(cur['매칭키'] || '').split('|')[1]) || '';
      if (bd.length === 8) { var y = Number(bd.slice(0, 4)); if (y) age = (new Date().getFullYear() - y + 1) + '세'; }
      var famRows = family.map(function (f) { var isMe = f._rid === cur._rid; return '<tr' + (isMe ? ' style="background:#FCFBF8"' : '') + '><td><a href="#" class="gd-fam" data-rid="' + esc(f._rid) + '" style="color:var(--accent,#111111);text-decoration:none;font-weight:600">' + esc(f['이름']) + '</a></td><td>' + esc(f['관계'] || '') + '</td><td>' + esc(birthOf(f)) + '</td><td>' + esc(f['직책'] || '') + '</td></tr>'; }).join('');
      box.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:14px">' +
        '<div style="display:flex;gap:14px;align-items:center">' + avatar(cur, 84) + '<div><h3 style="margin:0;color:var(--accent,#111111)">' + esc(cur['이름']) + (cur['직책'] ? ' <span style="font-size:.8rem;color:#898885">' + esc(cur['직책']) + '</span>' : '') + '</h3><div style="color:#898885;font-size:.85rem;margin-top:3px">' + esc(cur['그룹'] || '') + (cur['세대주'] ? ' · ' + esc(cur['세대주']) + '의 가정' : '') + '</div></div></div>' +
        '<div style="display:flex;gap:6px"><button class="btn btn-solid" id="gd_edit" style="padding:4px 14px">수정</button><button class="btn btn-line" id="gd_del" style="padding:4px 12px;color:#A33A2A">🗑 삭제</button><button class="btn btn-line" id="gd_close" style="padding:4px 12px">닫기</button></div></div>' +
        '<div style="display:flex;gap:18px;flex-wrap:wrap"><div style="flex:1;min-width:240px">' +
        row('생년월일', birthOf(cur) + (age ? ' (' + age + ')' : '')) + row('성별', cur['성별']) + row('휴대폰', fmtPhone(cur['휴대폰'])) + row('신급', cur['신급']) + row('등록일', cur['등록일']) + row('학습일', cur['학습일']) + row('세례일', cur['세례일']) +
        '</div><div style="flex:1;min-width:240px">' +
        row('세대주', cur['세대주']) + row('세대주와 관계', cur['관계']) + row('배우자', cur['배우자']) + row('회원상태', cur['회원상태']) + row('임직일', cur['임직일']) + row('주일학교', cur['주일학교']) +
        '</div></div>' + (cur['주소'] ? row('주소', cur['주소']) : '') + (groupsOf(cur).length ? '<div style="margin-top:12px"><div style="color:#898885;font-size:.85rem;margin-bottom:5px">소속 그룹</div>' + groupsOf(cur).map(function (g) { return '<span class="fin-pill" style="background:#F9F8F5;color:#62615E;margin:0 6px 6px 0;display:inline-block">' + esc(g) + '</span>'; }).join('') + '</div>' : '') +
        '<div id="gd_qr" style="margin-top:12px"></div>' +
        '<div id="gd_edu" style="margin-top:12px"></div>' +
        '<div id="gd_class" style="margin-top:12px"></div>' +
        '<div id="gd_more" style="margin-top:14px"></div>' +
        '<div style="margin-top:16px"><div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--accent,#111111)">가족 관계</b><button class="btn btn-line" id="gd_family" style="padding:3px 12px;font-size:.8rem">👪 가족 구성/수정</button></div><div style="overflow:auto;margin-top:6px"><table class="fin-table" style="font-size:.86rem"><thead><tr><th>이름</th><th>관계</th><th>생년월일</th><th>직책</th></tr></thead><tbody>' + famRows + '</tbody></table></div></div>';
      box.querySelector('#gd_close').onclick = close;
      box.querySelector('#gd_edit').onclick = function () { editMode(cur); };
      box.querySelector('#gd_del').onclick = function () { showDelete(cur, function () { close(); renderMembers(document.getElementById('gjPanel')); }); };
      box.querySelector('#gd_family').onclick = function () { familyMode(cur); };
      showQr(box.querySelector('#gd_qr'), cur);
      if (window.GJX && GJX.ext) GJX.ext.detailTabs(box.querySelector('#gd_more'), cur, close);
      Array.prototype.forEach.call(box.querySelectorAll('.gd-fam'), function (a) { a.onclick = function (e) { e.preventDefault(); var f = byRid(ALL, a.dataset.rid); if (f) viewMode(f); }; });
      loadOngoingEdu().then(function () {
        var el = box.querySelector('#gd_edu'); if (!el) return;
        var list = eduOf(cur['매칭키']);
        if (!list.length) return;
        el.innerHTML = '<div style="color:#898885;font-size:.85rem;margin-bottom:5px">📚 진행중인 교육</div>' +
          list.map(function (r) { return '<span class="fin-pill" style="background:#FAF9F6;color:#4F4E4B;margin:0 6px 6px 0;display:inline-block">' + eduLabel(r) + '</span>'; }).join('');
      });
      loadClassroom(cur['매칭키']).then(function (cl) {
        var el = box.querySelector('#gd_class'); if (!el || !cl || (!cl.done.length && !cl.certs.length)) return;
        var CT = { learn: '학습 과정', baptism: '세례(입교) 과정', infant: '유아세례 과정(부모 교육)' }, pill = 'class="fin-pill" style="background:#F9F8F5;color:#62615E;margin:0 6px 6px 0;display:inline-block;text-decoration:none"';
        el.innerHTML = '<div style="color:#898885;font-size:.85rem;margin-bottom:5px">🎓 교육 이수 (강의실)</div>' +
          cl.done.map(function (r) { return '<a ' + pill + ' href="edu-print.html?sheet=' + r.id + '" target="_blank" rel="noopener" title="시험지 보기">' + esc(CT[r.course] || r.course) + ' 이수 · ' + esc(String(r.created_at || '').slice(0, 10)) + ' · ' + esc(r.score) + '점</a>'; }).join('') +
          cl.certs.map(function (c) { return '<a ' + pill.replace('#F9F8F5;color:#62615E', '#111111;color:#fff') + ' href="edu-print.html?cert=' + c.id + '" target="_blank" rel="noopener">' + esc(c.kind === '유아세례' ? '유아세례 증명서' : c.kind + '교인 증명서') + ' ' + esc(c.cert_no) + '</a>'; }).join('');
      });
    }

    function editMode(cur) {
      var curGroups = groupsOf(cur);
      var extraGroups = curGroups.filter(function (g) { return GROUP_PRESET.indexOf(g) < 0; }).join(', ');
      var fIsHead = (!cur['세대주'] || cur['세대주'] === cur['이름']);
      var fHasOrigin = !!(cur['부모세대']);
      function inp(label, col, type) {
        var v = (col === '생년월일') ? birthOf(cur) : (cur[col] == null ? '' : cur[col]);
        var ctrl;
        if (type === 'sex') ctrl = '<select data-col="' + col + '"><option value=""></option><option' + (v === '남' ? ' selected' : '') + '>남</option><option' + (v === '여' ? ' selected' : '') + '>여</option></select>';
        else if (type === 'grade') ctrl = '<select data-col="' + col + '">' + selOpts(GRADE_OPTS, v) + '</select>';
        else if (type === 'role') ctrl = '<select data-col="' + col + '">' + selOpts(ROLE_OPTS, v) + '</select>';
        else if (type === 'ssrole') ctrl = '<select data-col="' + col + '">' + selOpts(SS_OPTS, v) + '</select>';
        else if (type === 'status') ctrl = '<select data-col="' + col + '">' + selOpts(STATUS_OPTS, v) + '</select>';
        else if (type === 'mtype') ctrl = '<select data-col="' + col + '">' + MTYPE_OPTS.map(function (o) { return '<option' + (o === (v || '교인') ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>';
        else if (type === 'marry') ctrl = '<select data-col="' + col + '">' + selOpts(['기혼', '미혼', '사별', '이혼', '재혼'], v) + '</select>';
        else if (type === 'long') ctrl = '<textarea data-col="' + col + '" rows="2" style="width:100%;padding:8px 10px;border:1px solid #F4F3F0;border-radius:2px;font:inherit">' + esc(v) + '</textarea>';
        else ctrl = '<input type="text" data-col="' + col + '" value="' + esc(v) + '"' + (type === 'tel' ? ' inputmode="numeric"' : '') + (type === 'birth' ? ' placeholder="예: 1981-08-19"' : '') + (type === 'date' ? ' placeholder="예: 2010-03-21"' : '') + '>';
        return '<div class="af-field"' + (type === 'long' ? ' style="grid-column:1/-1"' : '') + '><label>' + esc(label) + '</label>' + ctrl + '</div>';
      }
      box.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><h3 style="margin:0;color:var(--accent,#111111)">교적 수정 — ' + esc(cur['이름']) + '</h3><button class="btn btn-line" id="gd_cancel" style="padding:4px 12px">취소</button></div>' +
        '<div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap;margin-bottom:12px">' +
        '<div style="text-align:center"><div id="gd_drop" style="border:2px dashed #D9D8D5;border-radius:2px;padding:10px;cursor:pointer;transition:.15s"><div id="gd_photo">' + avatar(cur, 96) + '</div><div style="font-size:.7rem;color:#A7A6A3;margin-top:6px;line-height:1.4">사진을 여기로<br>드래그하세요</div></div><div style="margin-top:8px"><input type="file" id="gd_file" accept="image/*" style="display:none"><button type="button" class="btn btn-line" id="gd_upbtn" style="padding:4px 10px;font-size:.8rem">📷 사진 선택</button></div><input type="hidden" data-col="사진" id="gd_photourl" value="' + esc(photoUrl(cur)) + '"><div id="gd_upmsg" style="font-size:.76rem;color:#898885;margin-top:4px"></div></div>' +
        '<div class="fin-grid" style="flex:1;min-width:260px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">' +
        EDIT_FIELDS.concat('등록일' in cur ? REG_FIELDS : []).concat('교인구분' in cur ? OJ_FIELDS : []).map(function (f) { return inp(f[0], f[1], f[2]); }).join('') +
        '</div></div>' +
        '<div style="margin-bottom:12px;border-top:1px solid #F9F8F5;padding-top:12px;display:flex;gap:18px;flex-wrap:wrap;align-items:center">' +
        '<label class="sw"><input type="checkbox" id="gd_ishead"' + (fIsHead ? ' checked' : '') + '> ⌂ 세대주(본인이 세대주)</label>' +
        '<label class="sw"><input type="checkbox" id="gd_branch"' + (fHasOrigin ? ' checked' : '') + '> 🌿 분가(분가한 세대)</label>' +
        '<div class="af-field" id="gd_origin_wrap" style="flex:1;min-width:180px;margin:0;' + (fHasOrigin ? '' : 'display:none') + '"><label>분가 출신(부모 세대주)</label><input type="text" data-col="부모세대" id="gd_origin" value="' + esc(cur['부모세대'] || '') + '" placeholder="예: 김충현"></div>' +
        '</div>' +
        '<div style="margin-bottom:12px;border-top:1px solid #F9F8F5;padding-top:12px"><label style="display:block;font-size:.8rem;color:#898885;margin-bottom:7px">소속 그룹 (여러 개 선택 가능)</label><div style="display:flex;flex-wrap:wrap;gap:8px 16px">' +
        GROUP_PRESET.map(function (g) { return '<label class="sw"><input type="checkbox" class="gd-grp" value="' + esc(g) + '"' + (curGroups.indexOf(g) >= 0 ? ' checked' : '') + '> ' + esc(g) + '</label>'; }).join('') +
        '</div><input type="text" id="gd_grp_extra" placeholder="기타 그룹 추가 (쉼표로 구분)" value="' + esc(extraGroups) + '" style="margin-top:9px;width:100%;padding:8px 10px;border:1px solid #F4F3F0;border-radius:2px;font:inherit"></div>' +
        '<div style="display:flex;gap:10px;align-items:center;margin-top:6px"><button class="btn btn-solid" id="gd_save">저장</button><span class="fin-msg" id="gd_msg"></span></div>' +
        '<p class="help" style="margin-top:8px">※ 이름·생년월일을 바꾸면 매칭키가 갱신됩니다(이전에 입력된 헌금 연결은 그대로 유지).</p>';
      box.querySelector('#gd_cancel').onclick = function () { viewMode(cur); };
      // 사진 업로드(버튼 + 드래그&드롭)
      var fileInp = box.querySelector('#gd_file'), upmsg = box.querySelector('#gd_upmsg'), purl = box.querySelector('#gd_photourl'), drop = box.querySelector('#gd_drop');
      function doUpload(f) {
        if (!f) return;
        if (!/^image\//.test(f.type)) { upmsg.style.color = '#A33A2A'; upmsg.textContent = '이미지 파일만 가능합니다.'; return; }
        if (!window.ChurchUpload || !ChurchUpload.isReady()) { upmsg.style.color = '#A33A2A'; upmsg.textContent = '업로드 서버가 설정되지 않았습니다.'; return; }
        upmsg.style.color = '#898885'; upmsg.textContent = '업로드 중…';
        ChurchUpload.upload(f, { folder: 'gyojeok' }).then(function (r) { purl.value = r.url; box.querySelector('#gd_photo').innerHTML = '<img src="' + esc(r.url) + '" style="width:96px;height:96px;border-radius:2px;object-fit:cover;border:1px solid #F5F4F1">'; upmsg.style.color = 'green'; upmsg.textContent = '✓ 사진 업로드됨'; }).catch(function (e) { upmsg.style.color = '#A33A2A'; upmsg.textContent = '업로드 실패: ' + e.message; });
      }
      box.querySelector('#gd_upbtn').onclick = function () { fileInp.click(); };
      drop.onclick = function () { fileInp.click(); };
      fileInp.onchange = function () { doUpload(fileInp.files && fileInp.files[0]); };
      ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); drop.style.borderColor = '#111111'; drop.style.background = '#f0faf3'; }); });
      ['dragleave', 'dragend'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.style.borderColor = '#D9D8D5'; drop.style.background = ''; }); });
      drop.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); drop.style.borderColor = '#D9D8D5'; drop.style.background = ''; var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; doUpload(f); });
      // 세대주/분가 체크박스
      var ishead = box.querySelector('#gd_ishead'), branch = box.querySelector('#gd_branch'), originWrap = box.querySelector('#gd_origin_wrap'), originInp = box.querySelector('#gd_origin');
      var headInp = box.querySelector('[data-col="세대주"]'), relInp = box.querySelector('[data-col="관계"]'), nameInp = box.querySelector('[data-col="이름"]');
      function syncHead() { if (ishead.checked) { if (headInp) { headInp.value = (nameInp && nameInp.value.trim()) || cur['이름']; headInp.disabled = true; } if (relInp && (!relInp.value.trim() || relInp.value.trim() === '세대주')) relInp.value = '세대주'; } else if (headInp) { headInp.disabled = false; } }
      ishead.onchange = syncHead;
      branch.onchange = function () { originWrap.style.display = branch.checked ? '' : 'none'; if (branch.checked) { ishead.checked = true; syncHead(); } else { originInp.value = ''; } };
      syncHead();
      box.querySelector('#gd_save').onclick = function () {
        var fields = {};
        Array.prototype.forEach.call(box.querySelectorAll('[data-col]'), function (el) { fields[el.dataset.col] = el.value.trim(); });
        if (ishead.checked) { fields['세대주'] = fields['이름']; fields['관계'] = '세대주'; }   // 세대주 지정
        if (!branch.checked) fields['부모세대'] = '';                                          // 분가 해제 시 연결 제거
        // 소속 그룹: 체크된 프리셋 + 기타입력 병합(중복 제거)
        var gset = [];
        Array.prototype.forEach.call(box.querySelectorAll('.gd-grp:checked'), function (c) { if (gset.indexOf(c.value) < 0) gset.push(c.value); });
        (box.querySelector('#gd_grp_extra').value || '').split(/[,·]/).forEach(function (s) { s = s.trim(); if (s && gset.indexOf(s) < 0) gset.push(s); });
        fields['소속그룹'] = gset.join(', ');
        var msg = box.querySelector('#gd_msg');
        if (!fields['이름']) { msg.style.color = '#A33A2A'; msg.textContent = '이름은 필수입니다.'; return; }
        msg.style.color = '#898885'; msg.textContent = '저장 중…';
        WPF.call('updateGyojeok', { id: cur['교적ID'], fields: fields }).then(function (r) {
          // 로컬 갱신
          Object.keys(fields).forEach(function (k) { cur[k] = fields[k]; });
          if (fields['이름'] || fields['생년월일']) { var b = String(fields['생년월일'] || birthOf(cur)).replace(/[^0-9]/g, '').slice(0, 8); cur['매칭키'] = String(fields['이름'] || cur['이름']).trim() + '|' + b; }
          msg.style.color = 'green'; msg.textContent = '✓ 저장되었습니다' + (r && r.promoted ? ' · 홈페이지 계정 정회원 승격됨' : '');
          setTimeout(function () { renderMembers(document.getElementById('gjPanel')); viewMode(cur); }, 500);
        }).catch(function (e) {
          if (/unknown action/i.test(e.message)) { msg.style.color = '#A33A2A'; msg.textContent = '교적 수정은 Apps Script 재배포 후 가능합니다.'; }
          else { msg.style.color = '#A33A2A'; msg.textContent = '저장 실패: ' + e.message; }
        });
      };
    }

    // ── 가족 관계 설정(관계형 구성) ──
    function familyMode(cur) {
      var REL = ['세대주', '배우자', '부', '모', '조부', '조모', '장남', '차남', '삼남', '아들', '장녀', '차녀', '삼녀', '딸', '자녀', '형제', '자매', '손자', '손녀', '사위', '며느리', '기타'];
      function relSel(id, val) { var has = REL.indexOf(val) >= 0; return '<select id="' + id + '">' + (val && !has ? '<option selected>' + esc(val) + '</option>' : '') + REL.map(function (o) { return '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>'; }
      var head = cur['세대주'] || cur['이름'];
      var fam = ALL.filter(function (x) { return (x['세대주'] || x['이름']) === head; });
      var cand = ALL.filter(function (x) { return (x['세대주'] || x['이름']) !== head; }).sort(function (a, b) { return String(a['이름']).localeCompare(String(b['이름']), 'ko'); });
      var msgEl;
      function setMsg(t, ok) { if (msgEl) { msgEl.style.color = ok ? 'green' : '#A33A2A'; msgEl.textContent = t; } }
      function rerun(id) { setMsg('처리 중…', true); return WPF.call('listGyojeok').then(function (r) { ALL = tagRids((r.members || []).filter(function (m) { return m['이름']; })); var nc = ALL.filter(function (x) { return String(x['교적ID']) === String(id); })[0] || cur; familyMode(nc); }).catch(function (e) { setMsg('오류: ' + e.message, false); }); }
      function doLink(memberRow, rel) {
        var fields = { 세대주: head, 관계: rel };
        var calls = [];
        if (rel === '배우자') {
          var headRow = ALL.filter(function (x) { return x['이름'] === head; })[0];
          fields['배우자'] = head; fields['배우자매칭키'] = headRow ? headRow['매칭키'] : '';
          if (headRow) calls.push(WPF.call('updateGyojeok', { id: headRow['교적ID'], fields: { 배우자: memberRow['이름'], 배우자매칭키: memberRow['매칭키'] } }));
        }
        calls.push(WPF.call('updateGyojeok', { id: memberRow['교적ID'], fields: fields }));
        return Promise.all(calls);
      }

      box.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><h3 style="margin:0;color:var(--accent,#111111)">👪 가족 관계 설정</h3><button class="btn btn-line" id="fm_back" style="padding:4px 12px">← 돌아가기</button></div>' +
        '<p style="color:#898885;font-size:.85rem;margin-bottom:10px"><b>' + esc(head) + '</b>의 가정 · ' + fam.length + '명</p>' +
        '<span class="fin-msg" id="fm_msg" style="display:block;margin-bottom:8px"></span>' +
        '<div class="fin-card" style="padding:12px;margin-bottom:14px"><b style="font-size:.85rem">현재 가족</b><div style="overflow:auto;margin-top:6px"><table class="fin-table" style="font-size:.85rem"><thead><tr><th>이름</th><th>생년월일</th><th>관계</th><th>관리</th></tr></thead><tbody>' +
        fam.map(function (f) { var isMe = f['교적ID'] === cur['교적ID']; return '<tr><td><b>' + esc(f['이름']) + '</b>' + (isMe ? ' <span style="color:#ABAAA7;font-size:.74rem">(본인)</span>' : '') + '</td><td>' + esc(birthOf(f)) + '</td><td>' + relSel('fm_rel_' + f['교적ID'], f['관계']) + '</td><td style="white-space:nowrap"><button class="btn btn-line fm-relsave" data-id="' + esc(f['교적ID']) + '" style="padding:2px 8px;font-size:.74rem">관계저장</button> <button class="btn btn-line fm-remove" data-id="' + esc(f['교적ID']) + '" data-name="' + esc(f['이름']) + '" style="padding:2px 8px;font-size:.74rem">제외</button></td></tr>'; }).join('') +
        '</tbody></table></div></div>' +
        (cur['이름'] !== head ? '<div style="margin-bottom:14px"><button class="btn btn-line" id="fm_sethead" style="padding:5px 12px;font-size:.84rem">⌂ ' + esc(cur['이름']) + '님을 세대주로 지정</button></div>' : '') +
        '<div class="fin-card" style="padding:12px;margin-bottom:14px"><b style="font-size:.85rem">기존 교인 연결</b><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-top:8px">' +
        '<div class="af-field" style="flex:2;min-width:160px"><label>교인 선택</label><select id="fm_member"><option value="">교인 선택</option>' + cand.map(function (m) { return '<option value="' + esc(m['교적ID']) + '">' + esc(m['이름']) + ' (' + esc(birthOf(m)) + ')</option>'; }).join('') + '</select></div>' +
        '<div class="af-field" style="flex:1;min-width:110px"><label>관계</label>' + relSel('fm_rel', '배우자') + '</div>' +
        '<button class="btn btn-solid" id="fm_addexist" style="padding:8px 14px">＋ 연결</button></div></div>' +
        '<div class="fin-card" style="padding:12px"><b style="font-size:.85rem">새 교인 추가</b><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-top:8px">' +
        '<div class="af-field" style="flex:1;min-width:110px"><label>이름</label><input type="text" id="fm_nname"></div>' +
        '<div class="af-field" style="flex:1;min-width:120px"><label>생년월일(선택)</label><input type="text" id="fm_nbirth" placeholder="예: 2010-03-21"></div>' +
        '<div class="af-field" style="flex:1;min-width:100px"><label>관계</label>' + relSel('fm_nrel', '자녀') + '</div>' +
        '<button class="btn btn-solid" id="fm_addnew" style="padding:8px 14px">＋ 추가</button></div></div>' +
        '<p class="help" style="margin-top:8px">※ 같은 세대주로 묶이면 가족이 됩니다. ‘배우자’로 연결하면 양쪽에 배우자가 자동 등록됩니다.</p>';

      msgEl = box.querySelector('#fm_msg');
      box.querySelector('#fm_back').onclick = function () { renderMembers(document.getElementById('gjPanel')); viewMode(cur); };
      var setHead = box.querySelector('#fm_sethead');
      if (setHead) setHead.onclick = function () { WPF.call('updateGyojeok', { id: cur['교적ID'], fields: { 세대주: cur['이름'], 관계: '세대주' } }).then(function () { rerun(cur['교적ID']); }).catch(function (e) { setMsg('오류: ' + e.message, false); }); };
      Array.prototype.forEach.call(box.querySelectorAll('.fm-relsave'), function (b) {
        b.onclick = function () { var sel = document.getElementById('fm_rel_' + b.dataset.id); var rel = sel ? sel.value : ''; var m = ALL.filter(function (x) { return String(x['교적ID']) === String(b.dataset.id); })[0]; if (!m) return; doLink(m, rel).then(function () { rerun(cur['교적ID']); }).catch(function (e) { setMsg('오류: ' + e.message, false); }); };
      });
      Array.prototype.forEach.call(box.querySelectorAll('.fm-remove'), function (b) {
        b.onclick = function () { if (!confirm(b.dataset.name + '님을 이 가족에서 제외할까요?')) return; WPF.call('updateGyojeok', { id: b.dataset.id, fields: { 세대주: b.dataset.name, 관계: '', 배우자: '', 배우자매칭키: '' } }).then(function () { rerun(cur['교적ID']); }).catch(function (e) { setMsg('오류: ' + e.message, false); }); };
      });
      box.querySelector('#fm_addexist').onclick = function () {
        var id = box.querySelector('#fm_member').value; if (!id) { setMsg('연결할 교인을 선택하세요.', false); return; }
        var rel = box.querySelector('#fm_rel').value; var m = ALL.filter(function (x) { return String(x['교적ID']) === String(id); })[0]; if (!m) return;
        setMsg('연결 중…', true); doLink(m, rel).then(function () { rerun(cur['교적ID']); }).catch(function (e) { setMsg('오류: ' + e.message, false); });
      };
      box.querySelector('#fm_addnew').onclick = function () {
        var nm = box.querySelector('#fm_nname').value.trim(); var bd = box.querySelector('#fm_nbirth').value.replace(/[^0-9]/g, ''); var rel = box.querySelector('#fm_nrel').value;
        if (!nm) { setMsg('이름을 입력하세요.', false); return; }
        if (bd && bd.length !== 8) { setMsg('생년월일은 8자리이거나 비워 두세요.', false); return; }
        setMsg('추가 중…', true);
        WPF.call('addGyojeok', { name: nm, birth: bd }).then(function (r) {
          return WPF.call('listGyojeok').then(function (lr) {
            ALL = tagRids((lr.members || []).filter(function (m) { return m['이름']; }));
            var newM = ALL.filter(function (x) { return String(x['매칭키']) === r.key; })[0];
            if (!newM) throw new Error('추가된 교인을 찾지 못했습니다.');
            return doLink(newM, rel);
          });
        }).then(function () { rerun(cur['교적ID']); }).catch(function (e) { setMsg('오류: ' + e.message, false); });
      };
    }

    viewMode(m);
  }

  /* ── 교적 삭제(보관함으로 이동) ──
   * 실제로 지우지 않고 supabase gyojeok_deleted 보관표로 옮긴다(delete_gyojeok RPC).
   * 헌금·계정연결·가족구성이 걸려 있으면 서버가 1차 요청을 거부하고 건수를 돌려주므로,
   * 그 내용을 그대로 보여준 뒤 관리자가 한 번 더 누를 때만 강제 진행한다. */
  // "함수/표가 없다"(SQL 미실행)만 골라 안내한다. 권한 오류 등은 원문을 그대로 보여줘야 한다.
  function needSqlMsg(e) {
    return /PGRST202|PGRST205|Could not find (the )?(function|table)|does not exist/i.test(e.message || '')
      ? '아직 백엔드 준비가 안 됐습니다. Supabase ▸ SQL Editor 에서 supabase/20260817_2330_gyojeok_delete_archive.sql 을 실행해 주세요.'
      : null;
  }
  function showDelete(cur, onDeleted) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;z-index:10000;padding:24px 16px;overflow:auto';
    ov.innerHTML = '<div class="fin-card" id="dl_box" style="max-width:480px;width:100%;background:#fff;margin:auto"></div>';
    document.body.appendChild(ov);
    var box = ov.querySelector('#dl_box');
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    var head = cur['세대주'] || cur['이름'];
    box.innerHTML =
      '<h3 style="margin:0 0 10px;color:#A33A2A">🗑 교적 삭제</h3>' +
      '<div style="background:#FDFCF9;border:1px solid #F7F6F3;border-radius:2px;padding:10px 12px;font-size:.9rem;line-height:1.8;margin-bottom:10px">' +
      '<b style="font-size:1rem">' + esc(cur['이름']) + '</b> ' + esc(cur['직책'] || '') + '<br>' +
      '<span style="color:#898885;font-size:.85rem">생년월일 ' + (birthOf(cur) || '(없음)') + ' · ' + esc(head) + '의 가정' + (cur['관계'] ? ' · ' + esc(cur['관계']) : '') + '</span></div>' +
      '<p style="font-size:.85rem;color:#4F4E4B;line-height:1.75;margin:0 0 10px">지운 교적은 <b>삭제 보관함</b>에 남아 있어 되돌릴 수 있습니다. 명단·헌금 입력·가계도·주일학교에서는 즉시 빠집니다. 이미 입력된 <b>헌금 기록은 그대로 보존</b>됩니다.</p>' +
      '<div class="af-field" style="margin-bottom:12px"><label>삭제 사유(선택)</label><input type="text" id="dl_reason" placeholder="예: 같은 사람이 두 번 등록됨"></div>' +
      '<div id="dl_warn"></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:6px"><span class="fin-msg" id="dl_msg" style="flex:1"></span><button class="btn btn-line" id="dl_cancel">취소</button><button class="btn btn-solid" id="dl_ok" style="background:#A33A2A;border-color:#A33A2A">삭제</button></div>';
    var msg = box.querySelector('#dl_msg'), warn = box.querySelector('#dl_warn'), okBtn = box.querySelector('#dl_ok');
    box.querySelector('#dl_cancel').onclick = close;
    function fail(t) { msg.style.color = '#A33A2A'; msg.textContent = t; okBtn.disabled = false; }
    function run(force) {
      if (cur['교적ID'] == null || cur['교적ID'] === '') { fail('이 행에는 교적ID가 없어 삭제할 수 없습니다.'); return; }
      msg.style.color = '#898885'; msg.textContent = '처리 중…'; okBtn.disabled = true;
      WPF.call('deleteGyojeok', { id: cur['교적ID'], reason: box.querySelector('#dl_reason').value, force: !!force })
        .then(function (r) {
          r = r || {};
          if (r.needConfirm) { showBlockers(r); return; }
          if (r.ok === false) { fail(r.error || '삭제가 거부되었습니다.'); return; }
          msg.style.color = 'green'; msg.textContent = '✓ ' + cur['이름'] + ' 님을 보관함으로 옮겼습니다';
          setTimeout(function () { close(); if (onDeleted) onDeleted(); }, 700);
        })
        .catch(function (e) { fail(needSqlMsg(e) || ('삭제 실패: ' + e.message)); });
    }
    function showBlockers(r) {
      var items = [];
      if (r.offerings) items.push('헌금 기록 <b>' + r.offerings + '건</b> — 삭제해도 기록은 남지만 이름 연결이 끊깁니다');
      if (r.receipts) items.push('기부금영수증 <b>' + r.receipts + '건</b>');
      if (r.links) items.push('홈페이지 계정 <b>' + r.links + '개</b>가 연결됨 — 준회원으로 되돌려집니다');
      if (r.submissions) items.push('주일학교 QT·필사 인증 <b>' + r.submissions + '건</b>');
      if (r.files) items.push('개인 파일 <b>' + r.files + '건</b>');
      if (r.family) items.push('이 사람을 세대주로 둔 가족 <b>' + r.family + '명</b> — 각자 세대주로 분리됩니다');
      if (r.branches) items.push('분가한 자녀 세대 <b>' + r.branches + '가정</b> — 부모 세대 연결이 해제됩니다');
      if (r.sameName) items.push('같은 이름의 교적이 <b>' + r.sameName + '건</b> 더 있어, 배우자·가족 연결 정리는 건너뜁니다');
      warn.innerHTML = '<div style="background:#fff4f2;border:1px solid #f3c7bf;border-radius:2px;padding:10px 12px;margin-bottom:10px;font-size:.85rem;line-height:1.9;color:#8c3a2b">' +
        '<b>확인해 주세요 — 이 교적에 연결된 것이 있습니다</b><ul style="margin:6px 0 0;padding-left:18px">' +
        items.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ul></div>';
      msg.style.color = '#A33A2A'; msg.textContent = '위 내용을 확인한 뒤 다시 눌러 주세요.';
      okBtn.disabled = false;
      okBtn.textContent = '확인했습니다 · 삭제';
      okBtn.onclick = function () { run(true); };
    }
    okBtn.onclick = function () { run(false); };
    setTimeout(function () { var f = box.querySelector('#dl_reason'); if (f) f.focus(); }, 50);
  }

  /* ── 삭제 보관함(복원) ── */
  function showTrash(panel) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:24px 16px;overflow:auto';
    ov.innerHTML = '<div class="fin-card" id="tr_box" style="max-width:620px;width:100%;background:#fff;margin:auto"></div>';
    document.body.appendChild(ov);
    var box = ov.querySelector('#tr_box');
    function close() { ov.remove(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    function load() {
      box.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
      WPF.call('listDeletedGyojeok').then(function (r) {
        var rows = r.members || [];
        box.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><h3 style="margin:0;color:var(--accent,#111111)">🗑 삭제 보관함 (' + rows.length + ')</h3><button class="btn btn-line" id="tr_close" style="padding:4px 12px">닫기</button></div>' +
          '<p style="color:var(--ink-soft);font-size:.83rem;margin-bottom:10px">삭제한 교적이 여기 남아 있습니다. <b>복원</b>하면 교적 명단으로 되돌아옵니다(가족·배우자 연결은 다시 지정해야 합니다).</p>' +
          (rows.length
            ? '<div style="overflow:auto;max-height:420px"><table class="fin-table" style="font-size:.86rem"><thead><tr><th>이름</th><th>생년월일</th><th>세대주</th><th>삭제일</th><th>사유</th><th></th></tr></thead><tbody>' +
              rows.map(function (m) {
                return '<tr><td><b>' + esc(m['이름']) + '</b></td><td>' + esc(birthOf(m)) + '</td><td>' + esc(m['세대주'] || '') + '</td><td>' + esc(String(m['삭제일시'] || '').slice(0, 10)) + '</td><td style="color:#898885">' + esc(m['삭제사유'] || '') + '</td>' +
                  '<td><button class="btn btn-line tr-restore" data-id="' + esc(m['교적ID']) + '" data-name="' + esc(m['이름']) + '" style="padding:2px 10px;font-size:.76rem">복원</button></td></tr>';
              }).join('') + '</tbody></table></div>'
            : '<p style="color:#A7A6A3;padding:10px 0">삭제한 교적이 없습니다.</p>') +
          '<p class="fin-msg" id="tr_msg" style="margin-top:8px"></p>' +
          '<p class="help" style="margin-top:6px">※ 보관함에서 완전히 지우는 일은 백업 확인 후 사람이 직접 합니다(4주 보관 원칙).</p>';
        box.querySelector('#tr_close').onclick = close;
        var msg = box.querySelector('#tr_msg');
        Array.prototype.forEach.call(box.querySelectorAll('.tr-restore'), function (b) {
          b.onclick = function () {
            if (!confirm(b.dataset.name + ' 님을 교적으로 복원할까요?')) return;
            msg.style.color = '#898885'; msg.textContent = '복원 중…';
            WPF.call('restoreGyojeok', { id: b.dataset.id }).then(function (r) {
              r = r || {};
              if (r.ok === false) { msg.style.color = '#A33A2A'; msg.textContent = r.error || '복원이 거부되었습니다.'; return; }
              renderMembers(panel); load();
            }).catch(function (e) { msg.style.color = '#A33A2A'; msg.textContent = needSqlMsg(e) || ('복원 실패: ' + e.message); });
          };
        });
      }).catch(function (e) {
        box.innerHTML = msgCard('보관함을 열 수 없습니다', needSqlMsg(e) || e.message) +
          '<div style="text-align:right;margin-top:10px"><button class="btn btn-line" id="tr_close2">닫기</button></div>';
        box.querySelector('#tr_close2').onclick = close;
      });
    }
    load();
  }

  /* ── 가족관계: 드래그로 가정 구성 ── */
  function renderFamily(panel) {
    var REL = ['세대주', '배우자', '부', '모', '조부', '조모', '장남', '차남', '삼남', '아들', '장녀', '차녀', '삼녀', '딸', '자녀', '형제', '자매', '손자', '손녀', '사위', '며느리', '기타'];
    var ORD = {}; REL.forEach(function (r, i) { ORD[r] = i + 1; });
    var KEYS = ['세대주', '관계', '배우자', '배우자매칭키', '부모세대'];
    var ALL = [], work = [], dragId = null, q = '', leftTab = 'name', activeHead = null, kinId = null, kinBox = document.createElement('div');
    kinBox.id = 'fam_kin'; kinBox.style.cssText = 'margin-top:16px';
    kinBox.addEventListener('click', function (e) {
      if (!e.target.closest('.ka-go2')) return; var m = byId(work, kinId);
      if (m && (!changes().length || confirm('저장하지 않은 변경이 있습니다. 그대로 나갈까요?'))) WPKinAdmin.open('g' + kinId, m['이름']);
    });
    /* 이름을 누르면 그분의 가정과 가계도를 함께 연다 */
    function openFam(head, m) { activeHead = head; showKin(m || byName(familyOf(head), head)); draw();
      var l = panel.querySelector('#fam_left'), rt = panel.querySelector('#fam_right');   // 좁은 화면에서는 결과가 목록 아래에 있다
      if (l && rt && rt.scrollIntoView && rt.getBoundingClientRect().top >= l.getBoundingClientRect().bottom && l.getBoundingClientRect().height) rt.scrollIntoView({ block: 'start' });
    }
    function showKin(m, again) {
      var id = m ? m['교적ID'] : null; if (!again && String(id) === String(kinId)) return; kinId = id;
      if (id != null && window.WPKinAdmin && WPKinAdmin.show) WPKinAdmin.show(kinBox, 'g' + id, m['이름']); else kinBox.innerHTML = '';
    }
    function headOf(m) { return m['세대주'] || m['이름']; }
    function isHeadM(m) { return headOf(m) === m['이름']; }
    function byId(arr, id) { for (var i = 0; i < arr.length; i++) if (String(arr[i]['교적ID']) === String(id)) return arr[i]; return null; }
    function byKey(arr, k) { for (var i = 0; i < arr.length; i++) if (arr[i]['매칭키'] === k) return arr[i]; return null; }
    function byName(arr, nm) { for (var i = 0; i < arr.length; i++) if (arr[i]['이름'] === nm) return arr[i]; return null; }
    function clone(arr) { return arr.map(function (m) { var o = {}; for (var k in m) o[k] = m[k]; return o; }); }
    function flash(t, ok) { var e = panel.querySelector('#fam_msg'); if (e) { e.style.color = ok === false ? '#A33A2A' : (ok ? 'green' : '#898885'); e.textContent = t; } }
    function load() { panel.innerHTML = '<p class="qt-loading">불러오는 중…</p>'; return WPF.call('listGyojeok').then(function (r) { ALL = (r.members || []).filter(function (m) { return m['이름']; }); work = clone(ALL); if (activeHead && !byName(work, activeHead)) activeHead = null; draw(); }).catch(function (e) { panel.innerHTML = msgCard('조회 실패', e.message); }); }
    function changes() { var out = []; work.forEach(function (w) { var o = byId(ALL, w['교적ID']); if (!o) return; var f = {}; KEYS.forEach(function (k) { if ((w[k] || '') !== (o[k] || '')) f[k] = w[k] || ''; }); if (Object.keys(f).length) out.push({ id: w['교적ID'], fields: f }); }); return out; }
    function set(id, f) { var m = byId(work, id); if (m) for (var k in f) m[k] = f[k]; }
    function heads() { return work.filter(isHeadM); }
    function familyOf(h) { return work.filter(function (m) { return headOf(m) === h; }); }
    function childHouseholds(headName) { return heads().filter(function (h) { return (h['부모세대'] || '') === headName && h['이름'] !== headName; }).sort(function (a, b) { return birthOf(a).localeCompare(birthOf(b)); }); }
    function descendantHeads(headName, acc) { acc = acc || {}; childHouseholds(headName).forEach(function (h) { if (!acc[h['이름']]) { acc[h['이름']] = 1; descendantHeads(h['이름'], acc); } }); return acc; }
    function pickHead(exclude) {
      return new Promise(function (resolve) {
        var cand = heads().filter(function (h) { return exclude.indexOf(h['이름']) < 0; }).sort(function (a, b) { return String(a['이름']).localeCompare(String(b['이름']), 'ko'); });
        var ov = document.createElement('div');
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:40px 16px;overflow:auto';
        ov.innerHTML = '<div class="fin-card" style="max-width:380px;width:100%;background:#fff;margin:auto"><h3 style="margin:0 0 8px;color:var(--accent,#111111)">부모 세대 선택</h3><p style="font-size:.84rem;color:#898885;margin:0 0 8px">이 가정이 분가해 나온 <b>부모 가정(세대주)</b>을 고르세요.</p><input type="text" id="ph_q" placeholder="🔍 세대주 검색" style="width:100%;padding:8px 11px;border:1px solid #F4F3F0;border-radius:2px;font:inherit"><div id="ph_list" style="max-height:300px;overflow:auto;margin-top:8px;border:1px solid #F9F8F5;border-radius:2px"></div><div style="text-align:right;margin-top:10px"><button class="btn btn-line" id="ph_cancel">취소</button></div></div>';
        document.body.appendChild(ov);
        function close(v) { ov.remove(); resolve(v); }
        function rend(qq) { var ql = (qq || '').trim().toLowerCase(); var L = ov.querySelector('#ph_list'); L.innerHTML = cand.filter(function (h) { return !ql || h['이름'].toLowerCase().indexOf(ql) >= 0; }).map(function (h) { return '<div class="ph-item" data-name="' + esc(h['이름']) + '" style="padding:9px 11px;border-bottom:1px solid #F8F7F4;cursor:pointer">⌂ <b>' + esc(h['이름']) + '</b> <span style="color:#A7A6A3;font-size:.8rem">' + esc(birthOf(h)) + '</span></div>'; }).join('') || '<p style="padding:10px;color:#A7A6A3">결과 없음</p>'; Array.prototype.forEach.call(L.querySelectorAll('.ph-item'), function (d) { d.onclick = function () { close(d.dataset.name); }; }); }
        ov.querySelector('#ph_q').oninput = function () { rend(this.value); };
        ov.querySelector('#ph_cancel').onclick = function () { close(null); };
        ov.addEventListener('click', function (e) { if (e.target === ov) close(null); });
        rend('');
      });
    }
    function setOrigin(headMember) {
      var exclude = [headMember['이름']]; var desc = descendantHeads(headMember['이름']); Object.keys(desc).forEach(function (n) { exclude.push(n); });
      pickHead(exclude).then(function (name) { if (!name) return; set(headMember['교적ID'], { 부모세대: name }); draw(); flash('「' + name + '」 가정의 분가 세대로 연결 — 저장하기로 반영하세요'); });
    }
    function removeOrigin(headMember) { set(headMember['교적ID'], { 부모세대: '' }); draw(); flash('부모 세대 연결 해제 — 저장하기로 반영하세요'); }
    function pickRel(member, head, dflt) {
      return new Promise(function (resolve) {
        var ov = document.createElement('div');
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px';
        ov.innerHTML = '<div class="fin-card" style="max-width:340px;width:100%;background:#fff"><h3 style="margin:0 0 10px;color:var(--accent,#111111)">관계 지정</h3>' +
          '<p style="font-size:.86rem;color:#898885;margin:0 0 10px"><b>' + esc(member['이름']) + '</b> → <b>' + esc(head) + '</b>님 가정</p>' +
          '<select id="pr_rel" style="width:100%;padding:8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit">' + REL.map(function (o) { return '<option' + (o === dflt ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>' +
          '<div style="display:flex;gap:8px;margin-top:14px;justify-content:flex-end"><button class="btn btn-line" id="pr_cancel">취소</button><button class="btn btn-solid" id="pr_ok">확인</button></div></div>';
        document.body.appendChild(ov);
        function close(v) { ov.remove(); resolve(v); }
        ov.addEventListener('click', function (e) { if (e.target === ov) close(null); });
        ov.querySelector('#pr_cancel').onclick = function () { close(null); };
        ov.querySelector('#pr_ok').onclick = function () { close(ov.querySelector('#pr_rel').value); };
      });
    }
    function assignLocal(member, head, rel) {
      set(member['교적ID'], { 세대주: head, 관계: rel });
      if (rel === '배우자') { var hr = byName(work, head); set(member['교적ID'], { 배우자: head, 배우자매칭키: hr ? hr['매칭키'] : '' }); if (hr) set(hr['교적ID'], { 배우자: member['이름'], 배우자매칭키: member['매칭키'] }); }
    }
    function addToActive(member) {
      if (!activeHead) return;
      if (member['이름'] === activeHead) { flash('세대주 본인입니다.', false); return; }
      pickRel(member, activeHead, member['배우자'] === activeHead ? '배우자' : '자녀').then(function (rel) { if (!rel) return; assignLocal(member, activeHead, rel); draw(); flash('추가됨 — 저장하기로 반영하세요'); });
    }
    function startFamily(member) { set(member['교적ID'], { 세대주: member['이름'], 관계: '세대주' }); openFam(member['이름'], member); flash('「' + member['이름'] + '」 세대주로 시작 — 가족을 드래그해 추가하세요'); }
    function removeMember(member) { set(member['교적ID'], { 세대주: member['이름'], 관계: '', 배우자: '', 배우자매칭키: '' }); draw(); flash('가족에서 제외 — 저장하기로 반영하세요'); }
    function save() {
      var ch = changes();
      if (!ch.length) { flash('변경된 내용이 없습니다.', true); return; }
      flash('저장 중… (' + ch.length + '건)');
      Promise.all(ch.map(function (c) { return WPF.call('updateGyojeok', { id: c.id, fields: c.fields }); }))
        .then(function () {
          /* 분명한 관계는 가계도에도 잇는다. 가계도가 막혀도 교적 저장은 이미 된 것이다 */
          var kin = window.WPKinAdmin && WPKinAdmin.follow ? WPKinAdmin.follow(ch.map(function (c) { return c.id; })).then(function (n) { return n ? ' 가계도에도 ' + n + '건을 이었습니다.' : ''; }, function () { return ' 가계도에는 잇지 못했습니다.'; }) : Promise.resolve('');
          return kin.then(function (t) { return load().then(function () { flash('✓ ' + ch.length + '건 저장되었습니다.' + t, true); if (kinId != null) showKin(byId(work, kinId), true); }); });
        })
        .catch(function (e) { flash('저장 실패: ' + e.message, false); });
    }
    function chip(m) {
      var isH = isHeadM(m);
      var sub = birthOf(m) + (isH ? ' · 세대주' : ' · ' + esc(m['세대주']) + '의 가정');
      var on = leftTab === 'head' ? activeHead === m['이름'] : String(kinId) === String(m['교적ID']);
      var add = activeHead && headOf(m) !== activeHead;   // 열린 가정에 없는 분: 끌지 못하는 휴대폰에서도 더할 수 있게
      return '<div class="fam-chip" draggable="true" data-id="' + esc(m['교적ID']) + '" style="padding:7px 10px;border:1px solid ' + (on ? '#C2C1BE' : '#F4F3F0') + ';border-radius:2px;margin-bottom:6px;cursor:grab;background:' + (on ? '#FAF9F6' : '#fff') + '">' + (leftTab === 'head' ? '<span style="color:#797875">⌂</span> ' : '') + '<b>' + esc(m['이름']) + '</b> <span style="color:#A7A6A3;font-size:.76rem">' + sub + '</span>' + (add ? '<button type="button" class="fam-add btn btn-line" data-id="' + esc(m['교적ID']) + '" aria-label="' + esc(m['이름']) + ' 이 가정에 더하기" style="float:right;padding:2px 9px;font-size:.76rem">더하기</button>' : '') + '</div>';
    }
    function leftHTML() {
      var ql = q.trim().toLowerCase();
      var src = leftTab === 'head' ? heads() : work;
      var list = src.filter(function (m) { return !ql || (m['이름'] || '').toLowerCase().indexOf(ql) >= 0; }).sort(function (a, b) { return String(a['이름']).localeCompare(String(b['이름']), 'ko'); });
      return list.map(chip).join('') || '<p style="color:#A7A6A3;padding:10px">결과 없음</p>';
    }
    function rightHTML() {
      if (!activeHead) {
        return '<div id="fam_canvas" style="border:2px dashed #D9D8D5;border-radius:2px;padding:34px 16px;text-align:center;color:#6F6E6B;font-size:.9rem">왼쪽에서 이름을 누르세요.</div>';
      }
      var fam = familyOf(activeHead);
      var headM = byName(fam, activeHead);
      var spouse = null;
      for (var i = 0; i < fam.length; i++) { var f = fam[i]; if (f === headM) continue; if (f['관계'] === '배우자' || (headM && f['매칭키'] && f['매칭키'] === headM['배우자매칭키'])) { spouse = f; break; } }
      var others = fam.filter(function (m) { return m !== headM && m !== spouse; }).sort(function (a, b) { return birthOf(a).localeCompare(birthOf(b)); });  // 태어난 순(위가 손위)
      function memNode(m, kind) { // kind: 'head' | 'spouse' | 'child'
        var isHead = kind === 'head';
        var icon = kind === 'head' ? '<span style="color:#797875;font-size:1.05rem">⌂</span>' : (kind === 'spouse' ? '<span style="color:#e0639b">💑</span>' : '<span style="color:#D7D6D3">└</span>');
        return '<span class="fam-node"' + (isHead ? '' : ' draggable="true"') + ' data-id="' + esc(m['교적ID']) + '" style="display:inline-flex;align-items:center;gap:6px;cursor:' + (isHead ? 'default' : 'grab') + '">' +
          icon + '<b style="' + (isHead ? 'color:var(--accent,#111111);font-size:1.02rem' : '') + '">' + esc(m['이름']) + '</b>' +
          '<span style="font-size:.74rem;color:#898885">' + (isHead ? '세대주' : esc(m['관계'] || (kind === 'spouse' ? '배우자' : '관계 미지정'))) + ' · ' + esc(birthOf(m)) + '</span>' +
          (isHead ? '' : '<button class="fam-x" data-id="' + esc(m['교적ID']) + '" title="가족에서 제외" style="border:0;background:none;color:#A33A2A;cursor:pointer;font-size:.82rem">✕</button>') +
          '</span>';
      }
      var topLine = '<div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:4px 0">' + (headM ? memNode(headM, 'head') : '') + (spouse ? '<span style="color:#D8D7D4">—</span>' + memNode(spouse, 'spouse') : '') + '</div>';
      var childRows = others.map(function (m) { return '<div style="padding:5px 0 5px 18px">' + memNode(m, 'child') + '</div>'; }).join('');
      var origin = headM ? (headM['부모세대'] || '') : '';
      var parentBar = '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;font-size:.83rem">' +
        (origin
          ? '<span style="color:#898885">↑ 분가 출신: <b style="color:var(--accent,#111111)">' + esc(origin) + '</b>님 가정</span> <button class="btn btn-line" id="fam_origin_open" style="padding:2px 9px;font-size:.74rem">부모 가정 열기</button> <button class="btn btn-line" id="fam_origin_set" style="padding:2px 9px;font-size:.74rem">변경</button> <button class="btn btn-line" id="fam_origin_rm" style="padding:2px 9px;font-size:.74rem">해제</button>'
          : '<button class="btn btn-line" id="fam_origin_set" style="padding:3px 11px;font-size:.78rem">＋ 부모 세대 연결(분가 출신 가정 지정)</button>') +
        '</div>';
      var kids = childHouseholds(activeHead);
      var kidsHTML = kids.length ? '<div style="margin-top:12px"><div style="font-size:.78rem;color:#A7A6A3;margin-bottom:5px">└ 분가한 자녀 세대 (' + kids.length + ')</div>' + kids.map(function (k) { return '<button class="fam-kid btn btn-line" data-name="' + esc(k['이름']) + '" style="padding:5px 12px;font-size:.83rem;margin:0 6px 6px 0">→ ' + esc(k['이름']) + '님 가정</button>'; }).join('') + '</div>' : '';
      return '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b style="color:var(--accent,#111111)">' + esc(activeHead) + '님 가정 (' + fam.length + '명)</b><button class="btn btn-line" id="fam_close" style="padding:3px 11px;font-size:.78rem">✕ 닫기</button></div>' +
        parentBar +
        '<div id="fam_canvas" style="border:2px dashed #D4D3D0;border-radius:2px;padding:12px 14px;min-height:130px;background:#fafcff">' + topLine + childRows + '<div style="font-size:.76rem;color:#A7A6A3;margin-top:8px;border-top:1px dashed #F4F3F0;padding-top:6px">＋ 왼쪽에서 이름을 여기로 드래그하면 이 가정에 추가됩니다</div></div>' +
        kidsHTML;
    }
    function wireLeft() {
      Array.prototype.forEach.call(panel.querySelectorAll('.fam-chip'), function (c) {
        c.addEventListener('dragstart', function (e) { dragId = c.dataset.id; e.dataTransfer.setData('text/plain', c.dataset.id); });
        c.addEventListener('click', function () {
          var m = byId(work, c.dataset.id); if (!m) return;
          openFam(leftTab === 'head' ? m['이름'] : headOf(m), m);
        });
      });
      Array.prototype.forEach.call(panel.querySelectorAll('.fam-add'), function (b) { b.onclick = function (e) { e.stopPropagation(); var m = byId(work, b.dataset.id); if (m) addToActive(m); }; });
    }
    function draw() {
      var ch = changes().length, was = panel.querySelector('#fam_left'), at = was ? was.scrollTop : 0;
      panel.innerHTML =
        '<div class="fin-card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px"><b>가족관계</b><span style="display:flex;gap:10px;align-items:center"><span class="fin-msg" id="fam_msg" style="font-size:.84rem"></span><button class="btn btn-solid" id="fam_save">💾 저장하기' + (ch ? ' (' + ch + ')' : '') + '</button><button class="btn btn-line" id="fam_revert">되돌리기</button></span></div>' +
        '<p style="color:var(--ink-soft);font-size:.83rem;margin:0 0 12px">이름을 누르면 가정과 가계도가 나옵니다. 가족을 더하려면 오른쪽으로 끌거나 「더하기」를 누르고 저장합니다.</p>' +
        '<div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap">' +
        '<div style="flex:0 0 280px;max-width:100%">' +
        '<div style="display:flex;gap:4px;margin-bottom:8px"><button class="fam-tab btn ' + (leftTab === 'name' ? 'btn-solid' : 'btn-line') + '" data-tab="name" style="flex:1;padding:6px 0;font-size:.84rem">이름</button><button class="fam-tab btn ' + (leftTab === 'head' ? 'btn-solid' : 'btn-line') + '" data-tab="head" style="flex:1;padding:6px 0;font-size:.84rem">세대주</button></div>' +
        '<input type="text" id="fam_q" value="' + esc(q) + '" placeholder="🔍 이름 검색" style="width:100%;padding:8px 11px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;margin-bottom:8px"><div id="fam_left" style="max-height:540px;overflow:auto;padding-right:4px">' + leftHTML() + '</div></div>' +
        '<div style="flex:1;min-width:280px"><div id="fam_right">' + rightHTML() + '</div></div>' +
        '</div></div>';
      panel.querySelector('#fam_left').scrollTop = at;
      var qel = panel.querySelector('#fam_q');
      qel.oninput = function () { q = qel.value; var le = panel.querySelector('#fam_left'); if (le) { le.innerHTML = leftHTML(); wireLeft(); } };
      Array.prototype.forEach.call(panel.querySelectorAll('.fam-tab'), function (t) { t.onclick = function () { leftTab = t.dataset.tab; draw(); }; });
      panel.querySelector('#fam_save').onclick = save;
      panel.querySelector('#fam_revert').onclick = function () { if (changes().length && !confirm('저장하지 않은 변경을 되돌릴까요?')) return; work = clone(ALL); if (activeHead && !byName(heads(), activeHead)) { activeHead = null; showKin(null); } draw(); };
      var fc = panel.querySelector('#fam_close'); if (fc) fc.onclick = function () { activeHead = null; showKin(null); draw(); };
      var os = panel.querySelector('#fam_origin_set'); if (os) os.onclick = function () { var hm = byName(work, activeHead); if (hm) setOrigin(hm); };
      var orm = panel.querySelector('#fam_origin_rm'); if (orm) orm.onclick = function () { var hm = byName(work, activeHead); if (hm) removeOrigin(hm); };
      var oo = panel.querySelector('#fam_origin_open'); if (oo) oo.onclick = function () { var hm = byName(work, activeHead); if (hm && hm['부모세대']) openFam(hm['부모세대']); };
      Array.prototype.forEach.call(panel.querySelectorAll('.fam-kid'), function (b) { b.onclick = function () { openFam(b.dataset.name); }; });
      wireLeft();
      if (activeHead) {
        panel.querySelector('#fam_right').appendChild(kinBox);   // 다시 그려도 가계도 그림은 그대로 옮겨 쓴다
      }
      // 트리 노드 드래그(가정 내 인물 이동)
      Array.prototype.forEach.call(panel.querySelectorAll('.fam-node[draggable]'), function (n) {
        n.addEventListener('dragstart', function (e) { e.stopPropagation(); dragId = n.dataset.id; e.dataTransfer.setData('text/plain', n.dataset.id); });
      });
      // 오른쪽 캔버스: 드롭 → 세대주 시작 또는 가정에 추가
      var canvas = panel.querySelector('#fam_canvas');
      if (canvas) {
        canvas.addEventListener('dragover', function (e) { e.preventDefault(); canvas.style.boxShadow = 'inset 0 0 0 2px #A9A8A5'; });
        canvas.addEventListener('dragleave', function () { canvas.style.boxShadow = ''; });
        canvas.addEventListener('drop', function (e) { e.preventDefault(); canvas.style.boxShadow = ''; var m = byId(work, dragId); if (!m) return; if (activeHead) addToActive(m); else startFamily(m); });
      }
      Array.prototype.forEach.call(panel.querySelectorAll('.fam-x'), function (b) {
        b.onclick = function (e) { e.stopPropagation(); var m = byId(work, b.dataset.id); if (m) removeMember(m); };
      });
    }
    load();
  }

  // js/gyojeok-ohjic.js 가 쓰는 공용 도구(같은 화면의 명단 ALL·상세창·추가·보관함을 그대로 쓴다)
  window.GJX = window.GJX || {};
  GJX.esc = esc; GJX.birthOf = birthOf; GJX.fmtPhone = fmtPhone; GJX.msgCard = msgCard; GJX.loading = loading;
  GJX.tagRids = tagRids; GJX.byRid = byRid; GJX.groupsOf = groupsOf; GJX.avatar = avatar; GJX.token = sbToken;
  GJX.setAll = function (list) { ALL = list; }; GJX.getAll = function () { return ALL; };
  GJX.showDetail = showDetail; GJX.showAdd = showAddMember; GJX.showTrash = showTrash; GJX.linkCheck = linkCheckBox;
  GJX.go = goTab;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
