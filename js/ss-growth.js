/* ss-growth.js — 홈 '주일학교 성장기' 섹션
 * 어린이들의 QT·필사 인증 기록을 전용 섹션으로 게시(우리들 소식과 분리).
 * 데이터: rpc/ss_growth_feed — 이름·종류·날짜·사진·❤·확인 여부. 아이들 정보라 로그인한 교인(정회원)·교사단만 본다.
 *   · 비회원·준회원에게는 섹션을 통째로 감춘다(서버도 거절한다 — supabase/20261226_1500_ss_growth_members.sql, 2026-12-26).
 * 좋아요: rpc/ss_toggle_like — 로그인한 성도 누구나 누를 수 있다(교사단 전용이 아니다).
 *   · 로그인했으면 내 토큰으로 피드를 불러와 '내가 누른 하트'(mine)를 채워서 보여 준다.
 * 이번주 미션: rpc/ss_current_mission — 있으면 배너로 안내(로그인 불필요).
 * 교사단(rpc/ss_context.isTeacher)에게는 카드마다 [📣 소식으로] 버튼 —
 *   잘 나온 인증샷을 '우리들 소식' 갤러리(album_photos)에 게시한다(파일 복사 없이 URL 공유, 중복 방지).
 *   · 이미 게시된 인증샷(album_photos에 같은 URL이 있음)은 버튼 대신 '✓ 이미 게시됨' 표시 —
 *     예전에는 누가 로그인하든 버튼이 늘 다시 떠서 다른 교사가 또 누르면 중복 게시될 수 있었다(2026-09-08).
 *     게시 직전에도 서버에서 게시 여부를 다시 확인하고, 확인 자체가 실패하면 게시하지 않는다(안전 우선).
 * 지난 기록: '성장 기록 더 보기'를 누르면 rpc/ss_growth_feed(p_limit,p_offset)로 60건씩 이어 받아온다
 *   (예전에는 최신 60건만 받아 와서, 그보다 오래된 인증 사진은 눌러도 볼 수 없었다 — 2026-09-04)
 * 콘솔: [ss-growth.js] v20270102wg1
 */
console.log('[ss-growth.js] v20270102wg1');

(function () {
  var body = document.getElementById('ssGrowthBody');
  if (!body) return;
  var section = document.getElementById('ssGrowth');
  function showSection(on) { if (section) section.style.display = on ? '' : 'none'; }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var SHOW = 8;                       // 처음에 보여줄 카드 수(더 보기로 확장)
  var STEP = 24;                      // '더 보기' 한 번에 늘려 보여줄 카드 수
  var PAGE = 60;                      // 서버에서 한 번에 받아오는 기록 수
  var rows = [], filterName = '', shownCount = SHOW, mission = null;
  var game = null;                    // 말씀 게임(정회원에게 열렸거나 관리자일 때만 단추를 보인다)
  var streak = null;                  // 진행 중인 연속 QT 미션(없으면 null)
  var hasMore = true;                 // 서버에 아직 더 지난 기록이 남아 있는지
  var loadingMore = false;            // 이어 불러오는 중(버튼 중복 클릭 방지)
  var pagingOk = true;                // 서버 함수가 p_offset(페이지 넘김)을 지원하는지
  var isTeacher = false;              // 교사단이면 카드에 [📣 소식으로] 버튼 표시
  var pubUrls = null;                 // 이미 '우리들 소식'에 게시된 인증샷 URL 목록({url:true}) — null=아직 못 받음

  // 로그인 정보(다른 홈 섹션과 같은 방식) — 없으면 보기만 가능
  function localSession() {
    try {
      var ref = new URL(window.SUPABASE_URL).hostname.split('.')[0];
      var raw = localStorage.getItem('sb-' + ref + '-auth-token');
      if (!raw) return null;
      var v = JSON.parse(raw);
      return v && v.currentSession ? v.currentSession : v;
    } catch (e) { return null; }
  }
  function token() { var ss = localSession(); return (ss && ss.access_token) || null; }
  function openLogin() { var m = document.getElementById('authModal'); if (m) { m.hidden = false; document.body.style.overflow = 'hidden'; } }

  function pill(stype) {
    var qt = stype === 'QT', ms = stype === '미션';
    return '<span style="font-size:.7rem;font-weight:700;border-radius:999px;padding:2px 9px;background:' + (ms ? '#fdf3e0' : qt ? '#F9F8F5' : '#E6F2EC') + ';color:' + (ms ? '#6C6B68' : qt ? '#62615E' : '#111111') + ';">' + esc(stype) + '</span>';
  }
  // 이번주 미션 배너 — 기록이 없어도, 미션만 정해져 있으면 보여 준다
  function missionBanner() {
    if (!mission) return '';
    var daily = Math.max(0, Number(mission.daily_days) || 0);   // 0=한 번에, n=여러 번(n회 · n일)
    var pil = !!mission.by_pilsa, seq = !!mission.consecutive;   // 필사 인증으로 셈 · 연속(SQL 20261228_1800)
    var cnt = daily > 0 ? 1 : Math.max(1, Number(mission.photo_count) || 1);
    return '<div style="max-width:620px;margin:0 auto 16px;text-align:center;border:1px solid #D1D0CD;background:#fffbe8;border-radius:2px;padding:11px 16px;">' +
      '<b style="color:#555451;font-size:.9rem;">🎯 이번주 미션</b> · <span style="font-size:.9rem;color:#4F4E4B;">' + esc(mission.title) + '</span> ' +
      '<span style="color:#6C6B68;font-weight:700;font-size:.86rem;">(달란트 ' + (Number(mission.amount) || 1) + '개' +
      (daily > 0 ? ' · ' + (pil ? '필사 ' : '') + (seq ? '연속 ' + daily + '일' : pil ? daily + '회' : '하루 1장 × ' + daily + '일') : (cnt > 1 ? ' · 사진 ' + cnt + '장' : '')) + ')</span>' +
      (mission.description ? '<div style="font-size:.8rem;color:#2C2B28;margin-top:4px;line-height:1.6;">' + esc(mission.description).replace(/\n/g, '<br>') + '</div>' : '') +
      '<div style="font-size:.74rem;color:#A7A6A3;margin-top:4px;">' +
      (daily > 0
        ? (pil ? '대시보드에서 필사 인증을 ' : '대시보드에서 하루 1장씩 인증샷을 ') +
          (seq ? daily + '일 동안 하루도 거르지 않고 올리면' : pil ? '토요일까지 ' + daily + '회 올리면(이어서 하지 않아도 돼요)' : daily + '일 올리면(이어서 하지 않아도 돼요)') +
          (pil ? ' 달란트를 더 받아요' : ' 달란트를 한 번에 받아요')
        : '주중 언제든 한 번, 대시보드에서 인증샷' + (cnt > 1 ? ' ' + cnt + '장' : '') + '을 올리면 달란트가 지급돼요') + '</div></div>';
  }
  // 연속 QT 미션 안내 — 기간 동안 매일 QT 인증을 올리면 추가 달란트(SQL 20261115_1800)
  // 말씀 게임 — 정회원에게 열렸을 때(관리자는 열기 전에도) 들어가는 단추 (SQL 20270102_1300_ss_word_game)
  function gameBanner() {
    if (!game) return '';
    return '<a href="ss-game.html" style="display:flex;align-items:center;gap:14px;max-width:620px;box-sizing:border-box;margin:0 auto 16px;padding:10px 16px;border:1px solid #D1D0CD;border-radius:2px;background:#FFF6DC;text-decoration:none;color:#333230;">' +
      '<img src="images/ssgame/d_cheer.webp?v=1" alt="" style="width:54px;height:54px;object-fit:contain;flex:none;">' +
      '<span style="flex:1;min-width:0;"><b style="display:block;font-size:1rem;">말씀 게임</b><span style="font-size:.84rem;color:#6C6B68;">' +
      (game.open ? '게임 다섯 개로 말씀을 배우고 달란트도 받아요' : '아직 관리자에게만 보입니다') + '</span></span>' +
      '<b style="flex:none;font-size:.9rem;">하러 가기 ›</b></a>';
  }
  function streakBanner() {
    if (!streak || !streak.start_date || !streak.end_date) return '';
    function md(x) { var d = new Date(x + 'T00:00:00'); return (d.getMonth() + 1) + '/' + d.getDate() + '(' + '일월화수목금토'.charAt(d.getDay()) + ')'; }
    return '<div style="max-width:620px;margin:0 auto 16px;text-align:center;border:1px solid #D1D0CD;background:#FBFAF7;border-radius:2px;padding:11px 16px;">' +
      '<b style="color:#555451;font-size:.9rem;">연속 QT 미션</b> · <span style="font-size:.9rem;color:#4F4E4B;">' + md(streak.start_date) + ' ~ ' + md(streak.end_date) + '</span> ' +
      '<span style="color:#6C6B68;font-weight:700;font-size:.86rem;">(추가 달란트 ' + (Number(streak.amount) || 0) + '개)</span>' +
      '<div style="font-size:.74rem;color:#A7A6A3;margin-top:4px;">하루도 빠지지 않고 대시보드에서 QT 인증을 올리면 달란트를 더 받아요</div></div>';
  }
  function monthKey(d) { return String(d || '').slice(0, 7); }

  // 하트 버튼 모양 — 카드를 그릴 때와 누른 뒤 갱신할 때 같은 함수를 쓴다
  function likeStyle(mine) {
    return 'border:1px solid ' + (mine ? '#e0639b' : '#F5F4F1') +
      ';background:' + (mine ? '#fdeef5' : '#fff') +
      ';color:' + (mine ? '#e0639b' : '#A7A6A3') +
      ';border-radius:0;padding:3px 10px;font:inherit;font-size:.76rem;cursor:pointer;line-height:1.4;';
  }
  // 누른 뒤 그 버튼만 고쳐 그린다 — 목록을 다시 그리면 스크롤이 맨 위로 튄다(휴대폰에서 특히)
  function paintLike(btn, likes, mine) {
    btn.setAttribute('style', likeStyle(mine));
    btn.title = mine ? '좋아요 취소' : '어린이를 응원해 주세요';
    btn.textContent = (mine ? '❤' : '♡') + ' ' + (likes || 0);
  }

  // 카드의 사진 영역 — 여러 장 미션(photos 배열)이면 나눠서, 아니면 한 장 크게
  function photoArea(r) {
    var alt = esc(r.name || '') + ' ' + esc(r.stype) + ' 인증';
    var ps = (Array.isArray(r.photos) && r.photos.length > 1 ? r.photos : [r.photo]).filter(Boolean);
    if (ps.length <= 1) {
      return '<a href="' + esc(ps[0] || r.photo) + '" target="_blank" rel="noopener" style="display:block;text-decoration:none;color:inherit;">' +
        '<div style="aspect-ratio:1/1;overflow:hidden;background:#FBFAF7;"><img src="' + esc(ps[0] || r.photo) + '" alt="' + alt + '" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;"></div></a>';
    }
    var shown = ps.slice(0, 4);   // 카드에는 4장까지, 나머지는 +n 으로
    return '<div style="aspect-ratio:1/1;overflow:hidden;background:#FBFAF7;display:grid;grid-template-columns:repeat(2,1fr);' +
      (shown.length > 2 ? 'grid-template-rows:repeat(2,1fr);' : '') + 'gap:2px;">' +
      shown.map(function (u, i) {
        var extra = (i === shown.length - 1) ? ps.length - shown.length : 0;
        return '<a href="' + esc(u) + '" target="_blank" rel="noopener" style="position:relative;display:block;overflow:hidden;">' +
          '<img src="' + esc(u) + '" alt="' + alt + '" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;">' +
          (extra > 0 ? '<span style="position:absolute;inset:0;background:rgba(17,17,17,.45);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:1.1rem;">+' + extra + '</span>' : '') +
          '</a>';
      }).join('') + '</div>';
  }

  function card(r) {
    var mine = !!r.mine;
    return '<div style="border:1px solid var(--line,#F5F4F1);border-radius:2px;overflow:hidden;background:#fff;box-shadow:0 3px 14px rgba(17,17,17,.06);">' +
      photoArea(r) +
      '<div style="padding:10px 12px;">' +
      '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><b style="font-size:.9rem;color:var(--accent,#111111);">' + esc(r.name || '어린이') + '</b>' + pill(r.stype) + '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:.76rem;color:#898885;">' +
      '<span>' + esc(String(r.date || '').slice(0, 10)) + '</span>' +
      '<span style="display:flex;align-items:center;gap:6px;">' +
      '<button type="button" class="ssg-like" data-id="' + esc(r.id) + '" title="' + (mine ? '좋아요 취소' : '어린이를 응원해 주세요') + '" ' +
      'style="' + likeStyle(mine) + '">' + (mine ? '❤' : '♡') + ' ' + (r.likes || 0) + '</button>' +
      (r.confirmed ? '<span style="color:#111111;font-weight:700;">✓ 확인</span>' : '') +
      '</span></div>' +
      (isTeacher ? pubArea(r) : '') +
      '</div></div>';
  }
  // [교사] 카드 아래 게시 영역 — 이미 게시된 인증샷이면 버튼 대신 표시만(누가 로그인해도 같음)
  function publishedLabel() {
    return '<div class="ssg-pubdone" style="margin-top:8px;width:100%;box-sizing:border-box;border:1px solid #bfe0c8;background:#f0f9f2;color:#111111;border-radius:2px;padding:5px 8px;font-size:.78rem;font-weight:600;text-align:center;">✓ 이미 우리들 소식에 게시되었습니다</div>';
  }
  function pubArea(r) {
    if (pubUrls === null) return '';                 // 게시 여부를 아직 못 받았으면 버튼을 내지 않는다(중복 게시 방지)
    if (isPublished(r)) return publishedLabel();
    return '<button type="button" class="ssg-pub" data-id="' + esc(r.id) + '" title="이 인증샷을 홈 \'우리들 소식\' 갤러리에 게시합니다(교사)" ' +
      'style="margin-top:8px;width:100%;border:1px solid #D9D8D5;background:#FDFCF9;color:var(--accent,#111111);border-radius:2px;padding:5px 8px;font:inherit;font-size:.78rem;font-weight:600;cursor:pointer;">📣 우리들 소식으로 올리기</button>';
  }
  function rowPhotos(r) {
    return (Array.isArray(r.photos) && r.photos.length ? r.photos : [r.photo]).filter(Boolean);
  }
  // 인증샷 사진이 전부 갤러리에 있으면 '게시됨'
  function isPublished(r) {
    var ps = rowPhotos(r);
    if (!ps.length || !pubUrls) return false;
    for (var i = 0; i < ps.length; i++) if (!pubUrls[ps[i]]) return false;
    return true;
  }
  // 갤러리에 이미 올라간 인증샷 URL 목록을 서버에서 받아온다(인증샷 주소는 모두 /f/ss-cert/ 를 포함).
  //   개별 URL을 조회 조건에 넣지 않고 목록을 통째로 받아 비교하므로 주소 인코딩 문제가 끼어들 여지가 없다.
  //   실패하면 null(알 수 없음) — 이때는 버튼을 내지 않는다.
  function fetchPublished() {
    return fetch(window.SUPABASE_URL + '/rest/v1/album_photos?select=url&url=like.*%2Ff%2Fss-cert%2F*&limit=2000', { headers: restHeaders() })
      .then(function (res) { return res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status)); })
      .then(function (list) {
        var m = {};
        (list || []).forEach(function (p) { if (p && p.url) m[p.url] = true; });
        pubUrls = m;
        return m;
      })
      .catch(function () { return null; });
  }

  // 지워진 인증 카드 걷어내기 — 펼쳐 둔 수 · 고른 어린이는 그대로 두고, 첫 장 안이면 서버 목록으로 다시 맞춘다
  function dropGone(id) {
    rows = rows.filter(function (x) { return String(x.id) !== String(id); });
    render();
    alert('이 인증은 지워진 기록이에요. 목록을 새로 맞췄습니다.');
    if (rows.length >= PAGE) return;
    fetchPage(0).then(function (res) {
      if (!res) return;
      rows = res; hasMore = pagingOk && rows.length >= PAGE; render();
    });
  }

  // 좋아요 — 로그인한 성도 누구나. 교사 화면과 같은 함수(rpc/ss_toggle_like)를 쓴다.
  function bindLikes() {
    Array.prototype.forEach.call(body.querySelectorAll('.ssg-like'), function (b) {
      b.onclick = function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var tk = token();
        if (!tk) { alert('좋아요를 누르려면 로그인해 주세요.'); openLogin(); return; }
        if (b.disabled) return;
        b.disabled = true;
        fetch(window.SUPABASE_URL + '/rest/v1/rpc/ss_toggle_like', {
          method: 'POST',
          headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_id: Number(b.dataset.id) })
        }).then(function (r) { return r.ok ? r.json() : r.text().then(function (t) { throw new Error(t || ('HTTP ' + r.status)); }); })
          .then(function (res) {
            var row = rows.filter(function (x) { return String(x.id) === String(b.dataset.id); })[0];
            if (row && res) { row.likes = res.likes; row.mine = res.mine; }
            paintLike(b, res && res.likes, res && res.mine);   // 이 버튼만 갱신 → 보던 자리 그대로
            b.disabled = false;
          })
          .catch(function (e) {
            b.disabled = false;
            // 화면을 열어 둔 사이에 지워진 인증(2026-12-07) — 다시 눌러도 저장될 수 없으니 카드를 걷고 목록을 맞춘다
            if (String(e && e.message).indexOf('인증 기록을 찾을 수 없') >= 0) { dropGone(b.dataset.id); return; }
            alert('좋아요를 저장하지 못했어요. 잠시 후 다시 눌러 주세요.');
          });
      };
    });
  }

  // ── [교사] 인증샷을 '우리들 소식' 갤러리에 게시 ──
  //   파일은 복사하지 않고 같은 URL을 album_photos에 등록(key=null → 갤러리에서 지워도 원본 인증샷 파일은 유지).
  //   같은 URL이 이미 갤러리에 있으면 중복 게시하지 않는다.
  function restHeaders(extra) {
    var h = { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + (token() || window.SUPABASE_ANON_KEY), 'Content-Type': 'application/json' };
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }
  function publishRow(r, btn) {
    var ss = localSession(), me = ss && ss.user;
    if (!me) { alert('로그인이 필요합니다.'); openLogin(); return; }
    var photos = rowPhotos(r);
    if (!photos.length) { alert('사진 주소를 찾지 못했습니다.'); return; }
    if (!confirm(r.name + ' 어린이의 ' + r.stype + ' 인증샷 ' + photos.length + '장을\n홈 \'우리들 소식\' 갤러리에 올릴까요?')) return;
    btn.disabled = true; btn.textContent = '올리는 중…';
    var authorName = (me.user_metadata && (me.user_metadata.name || me.user_metadata.full_name)) || (me.email ? me.email.split('@')[0] : '교사');
    var title = '주일학교 · ' + (r.name || '어린이') + ' ' + r.stype + ' 인증';
    var date = String(r.date || '').slice(0, 10) || null;
    var posted = 0, dup = 0;
    function reset() { btn.disabled = false; btn.textContent = '📣 우리들 소식으로 올리기'; }
    function done() {
      // 버튼을 '게시됨' 표시로 바꾼다(다시 누를 수 없음). 다음에 다시 그려도 같은 표시가 나온다(pubUrls).
      var wrap = document.createElement('div'); wrap.innerHTML = publishedLabel();
      if (btn.parentNode) btn.parentNode.replaceChild(wrap.firstChild, btn);
      if (posted) try { window.dispatchEvent(new Event('church:auth')); } catch (e) {}   // 홈 '우리들 소식' 즉시 갱신
      else alert('이 인증샷은 이미 우리들 소식에 올라가 있어요. 다시 올리지 않았습니다.');
    }
    function one(i) {
      if (i >= photos.length) { done(); return; }
      var u = photos[i];
      // 중복 확인(게시 직전, 서버 기준으로 다시) → 갤러리에 없을 때만 게시
      //   ※ 확인이 실패하면 '없다'고 보지 않고 게시를 중단한다 — 예전에는 실패를 '없음'으로 취급해 중복 게시가 날 수 있었다.
      Promise.resolve(pubUrls && pubUrls[u] ? pubUrls : fetchPublished())
        .then(function (m) {
          if (!m) throw new Error('게시 여부를 확인하지 못했습니다');
          if (m[u]) { dup++; one(i + 1); return null; }
          var base = { category: '주일학교', url: u, key: null, caption: null, user_id: me.id, author_name: authorName };
          var withCols = Object.assign({ title: title, event_date: date }, base);
          return fetch(window.SUPABASE_URL + '/rest/v1/album_photos', { method: 'POST', headers: restHeaders({ Prefer: 'return=minimal' }), body: JSON.stringify(withCols) })
            .then(function (res) {
              if (res.ok) return true;
              return res.text().then(function (t) {
                // title/event_date 컬럼이 없는 옛 스키마면 기본 필드로 재시도
                if (/column|event_date|title|schema cache/i.test(t)) {
                  return fetch(window.SUPABASE_URL + '/rest/v1/album_photos', { method: 'POST', headers: restHeaders({ Prefer: 'return=minimal' }), body: JSON.stringify(base) })
                    .then(function (r2) { if (!r2.ok) return r2.text().then(function (t2) { throw new Error(t2); }); return true; });
                }
                throw new Error(t || ('HTTP ' + res.status));
              });
            })
            .then(function (ok) { if (ok) { posted++; if (pubUrls) pubUrls[u] = true; } one(i + 1); });
        })
        .catch(function (e) {
          reset();
          alert('게시하지 못했습니다: ' + ((e && e.message) || '오류') + '\n잠시 후 다시 시도해 주세요.');
        });
    }
    one(0);
  }
  function bindPublish() {
    Array.prototype.forEach.call(body.querySelectorAll('.ssg-pub'), function (b) {
      b.onclick = function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var row = rows.filter(function (x) { return String(x.id) === String(b.dataset.id); })[0];
        if (row) publishRow(row, b);
      };
    });
  }
  // 교사단 여부 — 로그인한 경우에만 확인(교사면 다시 그려서 버튼 표시)
  function checkTeacher() {
    var tk = token(); if (!tk || isTeacher) return;
    fetch(window.SUPABASE_URL + '/rest/v1/rpc/ss_context', {
      method: 'POST',
      headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' },
      body: '{}'
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (ctx) {
        if (!ctx || !ctx.isTeacher) return;
        isTeacher = true;
        // 어떤 인증샷이 이미 게시됐는지 먼저 받은 뒤에 그린다 — 게시된 카드는 버튼 대신 '✓ 이미 게시됨'
        return fetchPublished().then(function () { if (rows.length) render(); });
      })
      .catch(function () {});
  }

  function render() {
    if (!rows.length) {
      body.innerHTML = missionBanner() + streakBanner() + gameBanner() +
        '<div style="max-width:560px;margin:0 auto;text-align:center;border:1px dashed #D9D8D5;border-radius:2px;padding:34px 20px;background:#fafbfd;">' +
        '<div style="font-size:2rem;">🌱</div>' +
        '<p style="margin:10px 0 4px;font-weight:700;color:var(--accent,#111111);">아직 올라온 성장 기록이 없어요</p>' +
        '<p style="margin:0;color:var(--ink-soft,#898885);font-size:.88rem;">어린이들이 대시보드에서 QT·필사 인증샷을 올리면<br>이곳에 한 장 한 장 차곡차곡 쌓입니다.</p></div>';
      return;
    }
    var ym = monthKey(new Date().toISOString());
    var mQt = rows.filter(function (r) { return r.stype === 'QT' && monthKey(r.date) === ym; }).length;
    var mPil = rows.filter(function (r) { return r.stype === '필사' && monthKey(r.date) === ym; }).length;
    var mMs = rows.filter(function (r) { return r.stype === '미션' && monthKey(r.date) === ym; }).length;
    var names = [];
    rows.forEach(function (r) { if (r.name && names.indexOf(r.name) < 0) names.push(r.name); });
    names.sort(function (a, b) { return a.localeCompare(b, 'ko'); });
    var list = filterName ? rows.filter(function (r) { return r.name === filterName; }) : rows;
    var shown = list.slice(0, shownCount);
    body.innerHTML = missionBanner() + streakBanner() + gameBanner() +
      '<p style="text-align:center;color:var(--ink-soft,#898885);font-size:.86rem;margin:0 0 14px;">함께 자라는 어린이 <b style="color:var(--accent,#111111);">' + names.length + '명</b> · 이번 달 QT <b>' + mQt + '회</b> · 필사 <b>' + mPil + '회</b>' + (mMs ? ' · 미션 <b>' + mMs + '회</b>' : '') + '</p>' +
      (names.length > 1 ?
        '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:14px;">' +
        '<button type="button" class="ssg-chip" data-n="" style="border:1px solid ' + (!filterName ? 'var(--accent,#111111)' : '#D9D8D5') + ';background:' + (!filterName ? 'var(--accent,#111111)' : '#fff') + ';color:' + (!filterName ? '#fff' : 'var(--accent,#111111)') + ';border-radius:0;padding:5px 14px;font:inherit;font-size:.82rem;cursor:pointer;">전체</button>' +
        names.map(function (n) {
          var on = filterName === n;
          return '<button type="button" class="ssg-chip" data-n="' + esc(n) + '" style="border:1px solid ' + (on ? 'var(--accent,#111111)' : '#D9D8D5') + ';background:' + (on ? 'var(--accent,#111111)' : '#fff') + ';color:' + (on ? '#fff' : 'var(--accent,#111111)') + ';border-radius:0;padding:5px 14px;font:inherit;font-size:.82rem;cursor:pointer;">' + esc(n) + '</button>';
        }).join('') + '</div>' : '') +
      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px;">' + shown.map(card).join('') + '</div>' +
      // '더 보기'와 '접기'는 함께 보인다 — 지난 기록이 아직 남아 있어도 펼친 걸 되접을 수 있게
      (function () {
        var canMore = (list.length > shown.length || hasMore);
        var canLess = shownCount > SHOW;
        if (!canMore && !canLess) return '';
        return '<div style="display:flex;gap:8px;justify-content:center;margin-top:16px;">' +
          (canMore ? '<button type="button" class="btn btn-line" id="ssgMore"' + (loadingMore ? ' disabled' : '') + '>' +
            (loadingMore ? '불러오는 중…' : '성장 기록 더 보기' + (list.length > shown.length ? ' (' + list.length + '건)' : '')) +
          '</button>' : '') +
          (canLess ? '<button type="button" class="btn btn-line" id="ssgLess">접기</button>' : '') +
          '</div>';
      })();
    Array.prototype.forEach.call(body.querySelectorAll('.ssg-chip'), function (b) {
      b.onclick = function () { filterName = b.dataset.n; shownCount = SHOW; render(); };
    });
    var more = body.querySelector('#ssgMore');
    if (more) more.onclick = function () {
      shownCount += STEP;
      // 보여 줄 만큼 이미 받아 뒀으면 그리기만, 모자라면 서버에서 지난 기록을 이어 받아온다
      if (shownCount > list.length && hasMore) loadMore(); else render();
    };
    var less = body.querySelector('#ssgLess');
    if (less) less.onclick = function () {
      shownCount = SHOW; render();
      // 많이 펼친 뒤 접으면 화면이 섹션 아래(빈 곳)에 남는다 — 성장기 첫머리로 되돌려 준다
      try { (body.closest('section') || body).scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { }
    };
    bindLikes();
    bindPublish();
  }

  function callRpc(name, auth, args) {
    return fetch(window.SUPABASE_URL + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {})
    }).then(function (r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); });
  }
  // 홈을 오랜만에 열면 저장된 로그인 토큰이 만료돼 401이 나면서 성장기가
  // '기록 없음'으로 비어 보이던 문제(2026-08-25) — 실패하면 익명 키로 다시
  // 시도한다. 미션 안내만 해당한다 — 아이들 기록(피드)은 익명으로 받지 않고, 토큰이 갱신되면(sb-ready) 다시 부른다.
  function rpc(name, args) {
    var tk = token();
    var p = callRpc(name, tk || window.SUPABASE_ANON_KEY, args);
    if (tk) p = p.catch(function () { return callRpc(name, window.SUPABASE_ANON_KEY, args); });
    return p.catch(function () { return null; });   // null = 진짜 실패(빈 배열과 구분)
  }
  // 피드 — 내 토큰으로만. 401(만료)·403(준회원)이면 denied 를 세운다. null = 실패
  var denied = false;
  function feed(args) {
    var tk = token();
    if (!tk) { denied = true; return Promise.resolve(null); }
    return callRpc('ss_growth_feed', tk, args).then(function (res) { denied = false; return res; })
      .catch(function (e) { if (e && (e.status === 401 || e.status === 403)) denied = true; return null; });
  }
  // 지난 기록 한 장(page) 받아오기.
  //   서버 함수가 아직 p_offset 없는 예전 판이면 인자를 붙인 호출이 실패하므로,
  //   그때는 인자 없는 예전 방식(최신 60건)으로 한 번만 받아 오고 페이지 넘김을 끈다.
  function fetchPage(offset) {
    if (!pagingOk) return offset === 0 ? feed() : Promise.resolve([]);
    return feed({ p_limit: PAGE, p_offset: offset }).then(function (res) {
      if (res !== null || denied) return res;
      pagingOk = false; hasMore = false;
      return offset === 0 ? feed() : [];
    });
  }
  // '더 보기' — 서버에서 다음 장을 받아 이어 붙인다
  function loadMore() {
    if (loadingMore || !hasMore) { render(); return; }
    loadingMore = true; render();
    fetchPage(rows.length).then(function (more) {
      loadingMore = false;
      if (!more || !more.length) { hasMore = false; render(); return; }
      rows = rows.concat(more);
      if (more.length < PAGE) hasMore = false;   // 마지막 장
      render();
    });
  }
  var retries = 0;
  function load() {
    if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) { body.innerHTML = ''; return; }
    Promise.all([fetchPage(0), rpc('ss_current_mission'), rpc('ss_qt_streak_current'), token() ? rpc('ss_game_home') : null])
      .then(function (res) {
        if (denied) { rows = []; body.innerHTML = ''; showSection(false); return; }
        showSection(true);
        // 네트워크가 잠깐 막힌 경우 — 빈 화면으로 확정하지 말고 잠시 뒤 다시 시도
        if (res[0] === null && retries < 2) { retries++; setTimeout(load, 2000 * retries); return; }
        rows = res[0] || []; mission = res[1] || null; streak = res[2] || null;
        game = res[3] && (res[3].open || res[3].admin) ? res[3] : null;
        shownCount = SHOW;
        hasMore = pagingOk && rows.length >= PAGE;   // 첫 장이 덜 찼으면 그게 전부
        render();
        checkTeacher();   // 교사단이면 카드에 [📣 우리들 소식으로] 버튼을 붙여 다시 그림
      })
      .catch(function () { body.innerHTML = ''; });
  }

  if (!token()) showSection(false);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
  // 로그인 세션이 준비되면(토큰 갱신 포함) 한 번 더 불러와 '내 하트' 표시를 복원
  window.addEventListener('sb-ready', function (ev) {
    setTimeout(load, 400);
    // 카카오 로그인 직후 · 토큰 갱신이 늦게 끝난 때 — 감춰 둔 섹션을 다시 부른다
    var sb = ev && ev.detail && ev.detail.sb;
    if (sb && sb.auth && sb.auth.onAuthStateChange) sb.auth.onAuthStateChange(function () { setTimeout(function () { if (denied && token()) load(); }, 0); });
  }, { once: true });
})();
