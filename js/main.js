// ============================================================
//  운평장로교회 홈페이지 스크립트
// ============================================================

// ===== 1. 말씀(설교) 카드 덱: 최대 4주 · 3D 회전 전환 =====
/* 말씀 요약(bulletins.js BULLETIN_SUMMARIES)이 그 주 주보보다 먼저 올라오면 말씀 카드를 먼저 보인다 — 주보가 게시되면 그 주보로 바뀐다 (2026-12-26) */
function sermonWeeks() {
  const L = BULLETINS.slice(0, 4), S = typeof BULLETIN_SUMMARIES === "undefined" ? {} : BULLETIN_SUMMARIES;
  const d = Object.keys(S).sort().pop(), s = S[d];
  if (!s || !s.scripture || (L[0] && L[0].date >= d)) return L;
  return [{ date: d, dateLabel: d.replace(/-/g, ". "), title: s.heading, scripture: s.scripture, preacher: s.preacher || "", quote: s.quote || "", summary: s, order: [], early: true }, ...L].slice(0, 4);
}
let WEEKS = sermonWeeks(); // 최근 4주만 표기 (게시된 새 주보가 오면 bulletins:live 에서 다시 잡는다)
const sermonDeck = document.getElementById("sermonDeck");
const sermonSide = document.getElementById("sermonSide");
const sermonDots = document.getElementById("sermonDots");
const sermonNewer = document.getElementById("sermonNewer");
const sermonOlder = document.getElementById("sermonOlder");
let active = 0; // 0 = 이번 주(최신)

function cardInner(b) {
  return `
    <div class="sermon-meta">
      <span class="sermon-date">${b.dateLabel} · 주일 낮 예배</span>
      <h3 class="sermon-title">${b.title}</h3>
      <p class="sermon-ref">${b.scripture}</p>
      <p class="sermon-preacher">설교 · ${b.preacher}</p>
    </div>
    ${b.quote ? `<blockquote class="sermon-quote">${b.quote}</blockquote>` : ""}
    ${b.summary ? `<span class="sermon-more">설교 요약 보기 →</span>` : ""}`;
}

/* 이 주의 예배 — 주보에 비어 있는 칸(쉬는 예배)은 빼고, 특별예배(성탄절 등, js/bulletins.js 의 SPECIAL_SERVICES)는 넣는다 */
function weekServices(b) {
  return [["수요기도회", b.wed], ["새벽기도회", b.dawn]]
    .map(([name, line]) => [name, (line || "").replace(new RegExp("^" + name + " · "), "")])
    .concat((typeof WPC_SPECIAL === "undefined" ? [] : WPC_SPECIAL.week(b.date)).map((s) => [s.name, WPC_SPECIAL.line(s)]))
    .filter(([, line]) => line);
}
const sideCards = (b) => weekServices(b).map(([name, line]) => `<div class="side-card"><span class="side-tag">${name}</span><p>${line}</p></div>`).join("");
const weekLines = (b) => weekServices(b).map(([name, line]) => `<li>${name} · ${line}</li>`).join("") + (b.qt ? `<li>${b.qt}</li>` : "");
function renderSide(b) { sermonSide.innerHTML = sideCards(b); }

/* 이번 주 예배순서 — 카드 덱에서 보고 있는 주의 주보 순서 (온전한 예배 페이지) */
const sermonOrder = document.getElementById("sermonOrder");
function renderOrder(b) {
  if (!sermonOrder) return;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rows = (b.order || []).map((l) => {
    const p = String(l).split(/\s*·\s*/), head = p[0] || "", rest = p.slice(1).join(" · ");
    return `<li><span class="so-head">${esc(head)}</span><span class="so-rest">${esc(rest)}</span></li>`;
  }).join("");
  const canOpen = !!(window.WPCWorship && WPCWorship.open);
  if (!rows && !(b.early && canOpen && b.date <= new Date(Date.now() + 324e5).toISOString().slice(0, 10))) { sermonOrder.innerHTML = ""; return; }
  sermonOrder.innerHTML = `
    <div class="so-card">
      <div class="so-top"><span class="side-tag">예배순서</span><span class="so-date">${esc(b.dateLabel || b.date)} · 주일 낮 예배</span></div>
      ${rows ? `<ol class="so-list">${rows}</ol>` : ""}
      ${canOpen ? `<button type="button" class="so-open" id="sermonOrderOpen">순서대로 보기 →</button>` : ""}
    </div>`;
  const btn = document.getElementById("sermonOrderOpen");
  if (btn) btn.addEventListener("click", () => WPCWorship.open("sunday", { date: b.date, bulletin: b.early ? null : b }));
  if (btn && !renderOrder.autoOpened && /[?&]open=sunday/.test(location.search)) { renderOrder.autoOpened = true; setTimeout(() => btn.click(), 300); }   /* 모두의 성경 '순서대로 보기' */
}

function layoutDeck() {
  [...sermonDeck.children].forEach((card) => {
    const i = Number(card.dataset.i);
    const d = i - active; // d>0: 지나간(과거) 주, d<0: 이후 주
    const ad = Math.abs(d);
    card.style.zIndex = String(50 - ad);
    if (d === 0) {
      card.style.transform = "translate(0,0) scale(1) rotateY(0deg)";
      card.style.opacity = "1";
      card.classList.add("is-active");
    } else {
      const dir = d > 0 ? 1 : -1;
      card.style.transform =
        `translateX(${dir * (30 + (ad - 1) * 10)}px) translateY(${ad * 16}px) ` +
        `scale(${1 - ad * 0.05}) rotateY(${dir * -14}deg)`;
      card.style.opacity = String(Math.max(0.06, 0.32 - (ad - 1) * 0.11));
      card.classList.remove("is-active");
    }
  });
  [...sermonDots.children].forEach((dot, i) => dot.classList.toggle("active", i === active));
  sermonNewer.classList.toggle("disabled", active <= 0);
  sermonOlder.classList.toggle("disabled", active >= WEEKS.length - 1);
  renderSide(WEEKS[active]);
  renderOrder(WEEKS[active]);
}

function buildDeck() {
  sermonDeck.innerHTML = WEEKS.map(
    (b, i) => `<article class="sermon-feature deck-card" data-i="${i}">${cardInner(b)}</article>`
  ).join("");
  sermonDots.innerHTML = WEEKS.map(
    (_, i) => `<button class="sdot" data-i="${i}" aria-label="${i + 1}주 전 말씀"></button>`
  ).join("");
  layoutDeck();
}

function goSermon(delta) {
  const n = Math.min(WEEKS.length - 1, Math.max(0, active + delta));
  if (n === active) return;
  active = n;
  layoutDeck();
}

if (sermonDeck) {
  buildDeck();
  sermonNewer.addEventListener("click", () => goSermon(-1)); // 이번 주 방향
  sermonOlder.addEventListener("click", () => goSermon(1)); // 지난 주 방향
  sermonDots.addEventListener("click", (e) => {
    const dot = e.target.closest(".sdot");
    if (dot) { active = Number(dot.dataset.i); layoutDeck(); }
  });

  // 모바일: 좌우 스와이프(손으로 밀기)로 카드 넘기기
  let touchStartX = 0, touchStartY = 0, swiped = false;
  sermonDeck.addEventListener("touchstart", (e) => {
    const t = e.changedTouches[0];
    touchStartX = t.clientX; touchStartY = t.clientY; swiped = false;
  }, { passive: true });
  sermonDeck.addEventListener("touchend", (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    // 가로 이동이 충분하고 세로(스크롤)보다 클 때만 카드 전환
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      swiped = true;
      goSermon(dx < 0 ? 1 : -1); // 왼쪽으로 밀면 지난 주, 오른쪽으로 밀면 이번 주
    }
  }, { passive: true });

  // 카드 클릭(탭): 활성 카드 → 설교 요약 열기 / 뒤 카드 → 앞으로 가져오기
  sermonDeck.addEventListener("click", (e) => {
    if (swiped) { swiped = false; return; } // 스와이프 동작은 탭으로 처리하지 않음
    const card = e.target.closest(".deck-card");
    if (!card) return;
    const i = Number(card.dataset.i);
    if (card.classList.contains("is-active")) {
      openSermonSummary(i);
    } else {
      active = i;
      layoutDeck();
    }
  });
}

// ===== 1-2. 이 달의 봉사위원 (현재 달 기준 자동 표시) =====
const committeeBox = document.getElementById("committee");
if (committeeBox && typeof COMMITTEES !== "undefined" && COMMITTEES.length) {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  // 현재 달과 일치하는 항목, 없으면 현재 달 이하 중 가장 최근, 그래도 없으면 첫 항목
  const sorted = [...COMMITTEES].sort((a, b) => (a.month < b.month ? 1 : -1));
  const c = sorted.find((x) => x.month === ym) || sorted.find((x) => x.month <= ym) || sorted[0];
  committeeBox.innerHTML = `
    <div class="committee-head">
      <span class="w-en light">SERVICE TEAM</span>
      <h4>${c.label} 봉사위원</h4>
    </div>
    <div class="committee-rows">
      ${c.roles.map((r) => `<div class="committee-item"><span class="c-role">${r.role}</span><p class="c-names">${r.names}</p></div>`).join("")}
    </div>`;
}

// ===== 공용 TTS(글 읽어주기) — 브라우저 내장 Web Speech(무료). 한국어 목소리 자동 선택 =====
// 긴 글은 문장 단위로 나눠 순차 재생(크롬의 긴 발화 끊김 버그 회피). window.WPCTts.toggle/stop 로 사용.
var WPCTts = (function () {
  var synth = window.speechSynthesis || null;
  var btnEl = null, btnLabel = "들어주기", active = false, gen = 0;
  var audio = null, queue = [], idx = 0, cache = {};
  // ── 낭독 따라 읽기: 본문 문단(줄) 하이라이트 ──
  //   AI 음성엔 단어별 타임스탬프가 없어, 오디오 진행도(현재시간/전체길이)를 문단 글자수 비율에
  //   맞춰 '지금 읽는 줄'을 추정해 표시한다. 문단마다 속도가 달라 약간의 오차는 있다.
  var hiEls = [], hiCum = [], hiIdx = -1, hiStart = 0;
  function setHiStyle(el, on) {
    if (!el) return;
    el.style.transition = "background-color .25s ease, box-shadow .25s ease";
    el.style.background = on ? "rgba(249,222,116,.5)" : "";
    el.style.borderRadius = on ? "6px" : "";
    el.style.boxShadow = on ? "0 0 0 5px rgba(249,222,116,.5)" : "";
  }
  function clearHi() { if (hiIdx >= 0) setHiStyle(hiEls[hiIdx], false); hiIdx = -1; }
  // 낭독 '시간'을 근사하는 가중치: 글자수(절 번호 제외) + 문장끝·줄바꿈마다 쉼 시간 보정.
  //   성경 본문은 짧은 절이 많아 쉼이 잦으므로, 글자수만 세면 하이라이트가 그만큼 앞서 나간다.
  var HI_PAUSE_W = 3;      // 쉼 1회(문장끝/줄바꿈) ≈ 가상 글자수
  var HI_INTRO_BONUS = 24; // 제목·구절 소개(구절을 길게 풀어 읽는 시간) 보정
  function lineWeight(s) {
    s = String(s || "");
    var chars = s.replace(/^\s*\d+\s+/gm, "").replace(/\s+/g, "").length;   // 절 번호(줄 앞 숫자) 제외
    var pauses = (s.match(/[.!?。…\n]/g) || []).length;                      // 문장끝·줄바꿈 = 쉼
    return Math.max(1, chars) + pauses * HI_PAUSE_W;
  }
  function buildHi(trackEl, preText) {
    clearHi(); hiEls = []; hiCum = []; hiStart = 0;
    if (!trackEl) return;
    var els = trackEl.querySelectorAll(".qt-d-head, .qt-d-sec p, .qtc-head, .qtc-verse, .qtc-body p, [data-tts-line]");
    var lens = [], total = 0;
    Array.prototype.forEach.call(els, function (el) {
      var L = lineWeight(el.textContent);
      lens.push(L); total += L; hiEls.push(el);
    });
    // 본문(줄)보다 먼저 음성이 읽는 '제목·성경 구절' 분량(+길게 풀어 읽는 시간) → 그만큼 시작을 늦춘다
    var preLen = preText ? (lineWeight(preText) + HI_INTRO_BONUS) : 0;
    total += preLen;
    hiStart = total ? preLen / total : 0;
    var acc = preLen; for (var i = 0; i < lens.length; i++) { acc += lens[i]; hiCum.push(acc / total); }
  }
  function setHi(i) {
    if (i === hiIdx || i < 0 || i >= hiEls.length) return;
    if (hiIdx >= 0) setHiStyle(hiEls[hiIdx], false);
    hiIdx = i; setHiStyle(hiEls[i], true);
    try { hiEls[i].scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
  }
  function hiFrac(frac) {
    if (!hiEls.length || !isFinite(frac)) return;
    if (frac < hiStart) { if (hiIdx !== -1) clearHi(); return; }   // 제목·구절 소개 구간엔 아직 표시 안 함
    var i = 0; while (i < hiCum.length - 1 && frac > hiCum[i]) i++;
    setHi(i);
  }
  // ── 기본 음성(브라우저, AI 실패 시 대체) ──
  function koVoice() {
    if (!synth) return null;
    var vs = synth.getVoices() || [];
    return vs.filter(function (v) { return /^ko/i.test(v.lang || ""); }).sort(function (a, b) {
      var s = function (v) { return /google|natural|neural|premium|yuna|siwoo|heami/i.test(v.name || "") ? 1 : 0; };
      return s(b) - s(a);
    })[0] || null;
  }
  function chunk(text) {
    var s = String(text).replace(/\s+/g, " ").trim();
    var sents = s.match(/[^.!?。…\n]+[.!?。…]?/g) || [s];
    var out = [], buf = "";
    sents.forEach(function (x) { x = x.trim(); if (!x) return; if ((buf + " " + x).length > 180) { if (buf) out.push(buf); buf = x; } else buf = buf ? buf + " " + x : x; });
    if (buf) out.push(buf);
    return out.length ? out : [s];
  }
  function browserNext(myGen) {
    if (!active || myGen !== gen) return;
    if (idx >= queue.length) { reset(); return; }
    if (queue.length) hiFrac(idx / queue.length);   // 기본 음성: 문장 순번으로 대략 따라 읽기 표시
    var u = new SpeechSynthesisUtterance(queue[idx]);
    u.lang = "ko-KR"; var v = koVoice(); if (v) u.voice = v; u.rate = 0.98; u.pitch = 1.0;
    u.onend = function () { idx++; browserNext(myGen); };
    u.onerror = function () { idx++; browserNext(myGen); };
    synth.speak(u);
  }
  function browserStart(text, myGen) {
    if (!synth) { reset(); return; }
    hideBar();                                  // 기본 음성은 탐색 불가 → 재생바 숨김
    queue = chunk(text); idx = 0;
    if (btnEl && myGen === gen) btnEl.textContent = "멈춤 (기본 음성)";
    browserNext(myGen);
  }
  // 낭독 규칙 판(版) — 숫자 읽기 같은 '읽는 방식'이 바뀌면 이 값을 올린다.
  //   올리면 저장 파일 이름(qt-<날짜>-<지문>.wav)이 통째로 달라져, 브라우저·CDN에 1년치로
  //   캐시된 옛 음성 대신 새 규칙으로 만든 음성을 받아 온다. (파일은 30일 뒤 자동 삭제)
  //   ⚠ 교회PC qt_tts_daily.mjs 의 TTS_RULES_VER 과 반드시 같은 값이어야 한다.
  //   판2(2026-08-19): 숫자를 한글로 읽음 — 100규빗 "일영영"이 아니라 "백 규빗"
  var TTS_RULES_VER = "2";
  // 낭독 텍스트의 짧은 지문(내용이 바뀌면 값도 바뀜) — 저장 파일명에 넣어 옛 음성 재사용을 막는다
  function textSig(s) { var h = 2166136261 >>> 0; s = String(s || ""); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
  function ttsBase() { return "https://church-files.kds08200820.workers.dev/f/tts/"; }   // QT 음성은 Cloudflare R2에 저장(Supabase 용량 문제로 이전)
  // ── AI 음성(Gemini TTS via Edge Function) ──
  // 서버 생성이 멈추거나 응답이 없어도 화면이 '만드는 중…'에 영원히 갇히지 않도록 시간 제한을 둔다(초과 시 기본 음성으로 전환).
  var TTS_GEN_TIMEOUT_MS = 150000;   // 최대 2분 30초 대기(정상 생성은 1~2분) — 넘으면 중단
  function aiFetch(text, date, sig) {
    var ak = window.SUPABASE_ANON_KEY, sb = (window.SUPABASE_URL || "").replace(/\/$/, "");
    if (!ak || !sb) return Promise.reject(new Error("no-config"));
    var tok = (window.WPF && WPF.token && WPF.token()) || ak;
    var payload = { text: text };
    if (date) { payload.date = date; if (sig) payload.sig = sig; }
    var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, TTS_GEN_TIMEOUT_MS) : null;
    var opt = {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: ak, Authorization: "Bearer " + tok },
      body: JSON.stringify(payload)
    };
    if (ctrl) opt.signal = ctrl.signal;
    return fetch(sb + "/functions/v1/tts", opt)
      .then(function (r) { if (timer) { clearTimeout(timer); timer = null; } if (!r.ok) return r.text().then(function (t) { throw new Error(t || ("HTTP " + r.status)); }); return r.blob(); })
      .catch(function (e) { if (timer) { clearTimeout(timer); timer = null; } if (e && (e.name === "AbortError" || /aborted/i.test(e.message || ""))) throw new Error("시간 초과"); throw e; });
  }
  // ── 재생바(진행 표시 + 탐색) ── AI 음성(오디오)만 해당. 기본 음성은 탐색 불가라 숨김.
  var barWrap = null, seekEl = null, timeEl = null, userSeeking = false;
  function fmtT(s) { s = Math.max(0, Math.floor(s || 0)); var m = Math.floor(s / 60), ss = s % 60; return m + ":" + (ss < 10 ? "0" : "") + ss; }
  function ensureBar() {
    if (barWrap) return barWrap;
    barWrap = document.createElement("div");
    barWrap.style.cssText = "display:flex;align-items:center;gap:9px;margin:10px 0 2px;max-width:520px";
    seekEl = document.createElement("input");
    seekEl.type = "range"; seekEl.min = "0"; seekEl.max = "1000"; seekEl.value = "0"; seekEl.step = "1";
    seekEl.setAttribute("aria-label", "낭독 위치 이동");
    seekEl.style.cssText = "flex:1;height:6px;cursor:pointer;accent-color:#111111";
    timeEl = document.createElement("span");
    timeEl.style.cssText = "font-size:.8rem;color:#898885;font-variant-numeric:tabular-nums;white-space:nowrap;min-width:84px;text-align:right";
    timeEl.textContent = "0:00 / 0:00";
    barWrap.appendChild(seekEl); barWrap.appendChild(timeEl);
    function applySeek() { if (audio && audio.duration) { audio.currentTime = (Number(seekEl.value) / 1000) * audio.duration; updateBar(); } }
    seekEl.addEventListener("input", function () { userSeeking = true; applySeek(); });
    seekEl.addEventListener("change", function () { applySeek(); userSeeking = false; });
    seekEl.addEventListener("pointerup", function () { userSeeking = false; });
    return barWrap;
  }
  function updateBar() {
    if (!audio || !timeEl) return;
    var d = audio.duration || 0, c = audio.currentTime || 0;
    timeEl.textContent = fmtT(c) + " / " + (isFinite(d) && d ? fmtT(d) : "0:00");
    if (seekEl && !userSeeking && d) seekEl.value = String(Math.round(c / d * 1000));
  }
  function showBar() {   // 현재 버튼 바로 아래에 배치
    ensureBar();
    if (btnEl && btnEl.parentNode) btnEl.parentNode.insertBefore(barWrap, btnEl.nextSibling);
    barWrap.style.display = "flex";
    if (seekEl) seekEl.value = "0";
    updateBar();
  }
  function hideBar() { if (barWrap && barWrap.parentNode) barWrap.parentNode.removeChild(barWrap); userSeeking = false; }
  // ── 이어 듣기: 재생 위치를 날짜별로 저장해 두고, 나갔다 들어와도 그 지점부터 ──
  var POS_LSK = "wpcQtPos", posDate = null, lastPosSave = 0;
  function savePos() {
    if (!audio || !posDate) return;
    try {
      var t = audio.currentTime || 0, d = audio.duration || 0;
      if (d && t >= d - 5) { clearPos(); return; }                       // 거의 끝 = 다 들은 것
      if (t > 5) localStorage.setItem(POS_LSK, JSON.stringify({ d: posDate, t: Math.floor(t) }));
    } catch (e) { }
  }
  function clearPos() { try { var sv = JSON.parse(localStorage.getItem(POS_LSK) || "null"); if (sv && sv.d === posDate) localStorage.removeItem(POS_LSK); } catch (e) { } }
  function restorePos() {
    try {
      var sv = JSON.parse(localStorage.getItem(POS_LSK) || "null");
      if (sv && sv.d === posDate && sv.t > 5 && audio && audio.duration && sv.t < audio.duration - 5) { audio.currentTime = sv.t; updateBar(); }
    } catch (e) { }
  }
  // ── 일시정지/재개 — 소리·위치를 유지한 채 잠시 멈춘다(듣기 버튼이 토글) ──
  function pause() {
    if (!audio) return;
    try { audio.pause(); } catch (e) { }
    savePos();
    if (btnEl) btnEl.textContent = "▶ 이어 듣기";
  }
  function resume() {
    if (!audio) return;
    audio.play().catch(function () { });
    if (btnEl) btnEl.textContent = "⏸ 잠시 멈춤";
  }
  // 스트리밍본·생성본 공통 재생: 하이라이트·재생바까지 함께 연결
  function bindAndPlay(a, myGen) {
    audio = a;
    audio.playbackRate = 1.08;                          // 10% 느리게
    try { audio.preservesPitch = true; } catch (e) {}   // 음정 유지
    audio.onended = function () { if (myGen === gen) { clearPos(); reset(); } };
    audio.onerror = function () { if (myGen === gen) reset(); };
    audio.onloadedmetadata = function () { updateBar(); restorePos(); };
    audio.ontimeupdate = function () {
      if (myGen === gen && audio && audio.duration) {
        hiFrac(audio.currentTime / audio.duration); updateBar();
        var now = Date.now(); if (now - lastPosSave > 2000) { lastPosSave = now; savePos(); }   // 위치 저장(2초 간격)
      }
    };
    showBar();
    if (btnEl) btnEl.textContent = "⏸ 잠시 멈춤";
    if (audio.duration) restorePos();                   // 이미 메타데이터가 있으면 바로 이어 듣기 지점으로
    audio.play().catch(function () { });
  }
  function playAudio(url, myGen) {   // blob URL 재생(생성본)
    if (!active || myGen !== gen) return;
    stopAudio();
    bindAndPlay(new Audio(url), myGen);
  }
  function stopAudio() { if (audio) { try { audio.pause(); } catch (e) {} try { audio.onerror = audio.oncanplay = audio.onended = audio.ontimeupdate = audio.onloadedmetadata = null; } catch (e) {} audio = null; } }
  function reset() { active = false; clearHi(); hideBar(); if (btnEl) btnEl.textContent = btnLabel; }
  function start(text, btn, label, opts) {
    stop();
    btnEl = btn || null; btnLabel = label || "들어주기"; active = true;
    var myGen = ++gen;
    // 이 클릭(사용자 제스처) 시점에 브라우저 음성을 한 번 '깨워' 둔다 — 나중에 AI 실패로 비동기 전환될 때
    // 기본 음성 speak()가 제스처 소실로 차단되는 것을 방지(무음 짧은 발화 1회, 세션당 한 번).
    try { if (synth) { synth.resume(); if (!window.__ttsPrimed) { var _w = new SpeechSynthesisUtterance(" "); _w.volume = 0; synth.speak(_w); window.__ttsPrimed = true; } } } catch (e) {}
    if (btnEl) btnEl.textContent = "⏳ 음성 준비 중…";
    var date = (opts && opts.date) || null;
    posDate = date;                                     // 이어 듣기 저장 키(날짜) — 날짜가 다르면 저장 위치를 안 쓴다
    var sig = date ? textSig(TTS_RULES_VER + "|" + text) : null;   // 내용·규칙 지문(둘 중 하나만 바뀌어도 파일명이 바뀜 → 옛 음성 안 씀)
    // ① 저장본 후보: 지문이 있으면 '내용 일치 파일'만(qt-<날짜>-<지문>.wav) — 내용이 바뀌면 새로 생성.
    //    지문이 없을 때만 미리 만든 로컬 음성(mp3/wav) 후보를 쓴다.
    var cands = sig ? [ttsBase() + "qt-" + date + "-" + sig + ".wav"]
                    : ((opts && opts.preUrls && opts.preUrls.length) ? opts.preUrls.slice() : []);
    buildHi(opts && opts.trackEl, opts && opts.preText);   // 따라 읽기 줄 목록 + 앞부분(제목·구절) 분량
    // ① 저장된 음원 후보를 실제로 로드 시도 → 존재하면 바로 재생(스트리밍)
    //    HEAD 확인은 일부 모바일에서 불안정하므로, 오디오 요소 로드 성공(=존재) 여부로 판단한다.
    (function tryStream(i) {
      if (!active || myGen !== gen) return;
      if (i >= cands.length) { doGenerate(); return; }   // 후보 모두 없음 → 생성
      var a = new Audio();
      a.preload = "auto";
      a.playbackRate = 1.08;                              // 10% 느리게
      try { a.preservesPitch = true; } catch (e) {}
      var moved = false, to = null;
      function nextOne() { if (moved) return; moved = true; if (to) { clearTimeout(to); to = null; } try { a.pause(); } catch (e) {} tryStream(i + 1); }
      a.onerror = nextOne;                                // 파일 없음/로드 실패 → 다음 후보
      a.oncanplay = function () {                         // 로드 성공(=저장본 존재) → 이 음원을 재생
        if (moved) return; moved = true; if (to) { clearTimeout(to); to = null; }
        if (!active || myGen !== gen) { try { a.pause(); } catch (e) {} return; }
        bindAndPlay(a, myGen);                            // 하이라이트·재생바 공통 연결
      };
      to = setTimeout(nextOne, 7000);                     // 저장본 로드가 응답 없이 멈추면(오류·CORS 등) 7초 후 다음 후보/생성으로 — '준비 중' 무한 멈춤 방지
      a.src = cands[i];
      try { a.load(); } catch (e) { nextOne(); }
    })(0);
    function doGenerate() {                               // ② 저장본 없음 → 교회 서버(GPT-SoVITS)에 생성 요청 → 완성되면 자동 재생
      if (!active || myGen !== gen) return;
      if (!date || !sig) { browserStart(text, myGen); return; }
      var sb = (window.SUPABASE_URL || "").replace(/\/$/, ""), ak = window.SUPABASE_ANON_KEY;
      // 생성 요청 등록(이미 요청돼 있으면 무시됨) — 교회 PC 워커가 20초 내 집어 생성 시작.
      // 요청 자체가 실패하면(tts_requests 테이블 없음·권한·네트워크) 아무리 기다려도 음성이
      // 생기지 않는다. 예전에는 오류를 삼키고 12분을 기다렸으므로, 지금은 바로 알리고 넘어간다.
      var reqErr = null;
      var asked;
      try {
        asked = fetch(sb + "/rest/v1/tts_requests", {
          method: "POST",
          headers: { apikey: ak, Authorization: "Bearer " + ak, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({ qt_date: date, sig: sig }),
        }).then(function (r) {
          if (r.ok || r.status === 409) return;                       // 409 = 이미 요청됨
          reqErr = (r.status === 404 || r.status === 401 || r.status === 403)
            ? "교회 서버 요청함(tts_requests)에 접수되지 않았습니다"
            : "요청 실패(HTTP " + r.status + ")";
          throw new Error(reqErr);
        });
      } catch (e) { asked = Promise.reject(e); }
      asked.then(startPoll, function () {
        if (!active || myGen !== gen) return;
        // 이유를 잠깐 보여 준 뒤(바로 넘어가면 '멈춤' 글자로 덮여 못 읽는다) 기본 음성으로 전환
        if (btnEl) btnEl.textContent = (reqErr || "교회 서버에 요청하지 못했습니다") + " — 기본 음성으로 읽어드려요";
        setTimeout(function () { if (active && myGen === gen) browserStart(text, myGen); }, 2500);
      });
      // R2에 파일이 나타날 때까지 15초 간격 폴링(최대 12분) → 완성 즉시 재생
      var deadline = Date.now() + 12 * 60 * 1000, tries = 0;
      function startPoll() {
        if (!active || myGen !== gen) return;
        poll();
      }
      function poll() {
        if (!active || myGen !== gen) return;
        var remain = Math.max(0, Math.round((deadline - Date.now()) / 1000));
        if (btnEl) btnEl.textContent = "⏳ 교회 서버가 음성을 만드는 중… " + Math.floor(remain / 60) + "분 " + ("0" + (remain % 60)).slice(-2) + "초";
        var a = new Audio();
        a.preload = "auto";
        a.playbackRate = 1.08;
        try { a.preservesPitch = true; } catch (e) {}
        var moved = false;
        a.onerror = function () {                        // 아직 없음 → 계속 대기 or 시간 초과 시 기본 음성
          if (moved || !active || myGen !== gen) return; moved = true;
          if (Date.now() > deadline) { if (btnEl) btnEl.textContent = "교회 서버가 응답하지 않아 기본 음성으로 읽어드려요 (교회 PC 확인 필요)"; browserStart(text, myGen); }
          else setTimeout(poll, 15000);
        };
        a.oncanplay = function () {                      // 완성! → 재생
          if (moved || !active || myGen !== gen) return; moved = true;
          bindAndPlay(a, myGen);
        };
        a.src = ttsBase() + "qt-" + date + "-" + sig + ".wav" + (tries ? "?r=" + tries : "");
        tries++;
        try { a.load(); } catch (e) { setTimeout(poll, 15000); }
      }
    }
  }
  function stop() { savePos(); gen++; active = false; stopAudio(); if (synth) { try { synth.cancel(); } catch (e) {} } clearHi(); hideBar(); if (btnEl) btnEl.textContent = btnLabel; }
  // 듣기 버튼: 재생 중 = 일시정지, 일시정지 중 = 이어 재생. (생성 대기·기본음성 중엔 기존처럼 정지)
  function toggle(text, btn, label, opts) {
    if (active && audio) { if (audio.paused) resume(); else pause(); return; }
    if (active) { stop(); return; }
    start(text, btn, label, opts);
  }
  // 날짜(YYYY-MM-DD)로 미리 만든 로컬 음성 후보 URL(mp3→wav)
  function preUrlsForDate(dashDate) {
    if (!dashDate) return [];
    var base = "https://church-files.kds08200820.workers.dev/f/tts/qt-" + dashDate;
    return [base + ".mp3", base + ".wav"];
  }
  window.addEventListener("pagehide", stop);
  return { toggle: toggle, stop: stop, supported: true, preUrlsForDate: preUrlsForDate };   // 로컬음성→AI→기본음성 순으로 항상 동작
})();
window.WPCTts = WPCTts;

// ===== 1-2b. QT 낭독 텍스트 공용 조립(WPCQtText) =====
// 홈(QT 모달)·교인 대시보드·교회PC 워커(qt_tts_daily.mjs)가 '완전히 같은 텍스트'로
// 지문(sig)을 계산해야 저장된 음성 파일명(qt-<날짜>-<sig>.wav)이 일치해 재생된다.
// ⚠ 여기를 바꾸면 교회PC의 qt_tts_daily.mjs 복제본도 반드시 같이 바꿔야 한다.
window.WPCQtText = (function () {
  function fmtKakaoDateFromIso(iso) {
    if (!iso) return "";
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return iso;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const dow = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"][d.getDay()];
    return `${m[1]}.${m[2]}.${m[3]} ${dow}`;
  }
  // 서식(HTML) 원고 → 평문(QT 표시용). 평문이면 그대로.
  function qtHtmlToText(html) {
    if (html == null) return "";
    const s = String(html);
    if (!/<[a-z!][\s\S]*>/i.test(s)) return s;
    const d = document.createElement("div");
    d.innerHTML = s.replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, "$&\n").replace(/<br\s*\/?>/gi, "\n");
    return (d.textContent || "").replace(/\n{3,}/g, "\n\n").replace(/[ \t]+\n/g, "\n").trim();
  }
  function rowToQtContent(r) {
    const dateStr = fmtKakaoDateFromIso(r.sermon_date);
    const out = [];
    out.push("📖 샬롬! 오늘의 QT입니다.");
    out.push("");
    out.push(`📅 날짜: ${dateStr}`);
    out.push("");
    if (r.title) out.push(r.title);
    if (r.scripture) out.push(r.scripture);
    out.push("");
    out.push("📖 성경 본문 (우리말 성경)");
    out.push((r.qt_bible_text || "").trim());
    out.push("");
    out.push("📝 묵상");
    out.push("");
    out.push(qtHtmlToText(r.content).trim());
    const prayer = qtHtmlToText(r.prayer).trim();
    if (prayer) { out.push(""); out.push("🙏 기도"); out.push(""); out.push(prayer); }
    return out.join("\n");
  }
  // QT 본문(시트 텍스트)을 제목·본문·섹션으로 구조화
  function parseQt(raw) {
    const lines = (raw || "").split("\n").map((s) => s.replace(/\s+$/g, ""));
    let date = "", title = "", ref = "";
    const sections = []; let cur = null;
    for (const ln of lines) {
      const t = ln.trim();
      if (!t) { if (cur) cur.body.push(""); continue; }
      if (/^📖/.test(t) && /(샬롬|오늘의\s*QT)/.test(t)) continue;           // 인사말 제거
      const dm = t.match(/^📅\s*날짜\s*[:：]?\s*(.+)$/);
      if (dm) { date = dm[1].trim(); continue; }                             // 날짜(한 번만)
      const hm = t.match(/^(?:📖|📝|🙏|💡|✏️|🕊️|✨|🌱|📌|✝️?)\s*(.+)$/);  // 섹션 헤더
      if (hm) { cur = { head: hm[1].trim(), body: [] }; sections.push(cur); continue; }
      if (!cur) {
        if (!title) { title = t; continue; }
        if (!ref && /\d/.test(t) && /[:：~∼\-장절,\s]/.test(t) && t.length <= 32) { ref = t; continue; }
        title += " " + t; continue;
      }
      cur.body.push(t);
    }
    return { date, title, ref, sections };
  }
  // parseQt 결과 → 낭독 텍스트(sig 계산용). 홈 모달·대시보드·워커 공용.
  function readTextFromParsed(p, fallback) {
    const parts = [];
    if (p.title) parts.push(p.title);
    if (p.ref) parts.push(p.ref);
    (p.sections || []).forEach((s) => { const h = String(s.head || "").replace(/[^가-힣A-Za-z0-9\s]/g, " ").trim(); if (h) parts.push(h); if (s.body) parts.push(s.body); });
    let readText = parts.join(". ");
    if (!readText.trim()) readText = fallback || "";
    return readText;
  }
  // qt_published 행 → 낭독 텍스트 한 번에 (대시보드 등에서 사용)
  function readTextFromRow(r) {
    const content = rowToQtContent(r);
    return readTextFromParsed(parseQt(content), content);
  }
  return { fmtKakaoDateFromIso: fmtKakaoDateFromIso, qtHtmlToText: qtHtmlToText, rowToQtContent: rowToQtContent, parseQt: parseQt, readTextFromParsed: readTextFromParsed, readTextFromRow: readTextFromRow };
})();

// ===== 1-3. 매일 말씀 묵상(QT) — Supabase qt_published 뷰(오늘 날짜 자동) =====
(function () {
  const todayBox = document.getElementById("qtToday");
  const modal = document.getElementById("qtModal");
  if (!todayBox || !modal) return;
  const dateListEl = document.getElementById("qtDateList");
  const detailEl = document.getElementById("qtDetail");
  const yearBarEl = document.getElementById("qtYearBar");
  const yearLabelEl = document.getElementById("qtYearLabel");
  const yearNewerBtn = document.getElementById("qtYearNewer"); // ‹ 최근 연도
  const yearOlderBtn = document.getElementById("qtYearOlder"); // › 지난 연도

  let entries = []; // [{date, content, title, ref}] (최신 → 과거)

  // 오늘의 말씀 영상 — 교회 PC 가 매일 만들어 교회 파일 저장소에 올리고 sermons.media_url 에 넣은 주소.
  // 저장소의 mp4 는 이 화면 안에서 바로 틀고, 유튜브 주소는 새 창으로 연다. 주소가 없으면 단추는 숨은 채로 둔다.
  const qtVideoByDate = {};   // "YYYY.MM.DD" → 영상 주소 (날짜별 글 화면에서도 쓴다)
  let qtOpenVideo = null;     // (url) → 저장소 영상이면 화면 안에서 틀고 true
  (function () {
    const a = document.getElementById("qtHomeVideo");
    if (!(window.SUPABASE_URL && window.SUPABASE_ANON_KEY)) return;
    const store = (window.R2_UPLOAD_URL || "https://church-files.kds08200820.workers.dev").replace(/\/$/, "") + "/f/";
    function openPlayer(url) {
      const ov = document.createElement("div");
      ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "오늘의 말씀 영상");
      ov.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:16px";
      const v = document.createElement("video");
      v.src = url; v.controls = true; v.autoplay = true; v.playsInline = true;
      v.setAttribute("playsinline", ""); v.setAttribute("controlslist", "nodownload");
      v.style.cssText = "max-width:100%;max-height:100%;background:#000";
      const x = document.createElement("button");
      x.type = "button"; x.textContent = "닫기";
      x.style.cssText = "position:absolute;top:14px;right:14px;padding:8px 16px;border:1px solid #fff;background:transparent;color:#fff;font:inherit;cursor:pointer";
      function close() { v.pause(); ov.remove(); document.removeEventListener("keydown", onKey); }
      function onKey(e) { if (e.key === "Escape") close(); }
      x.addEventListener("click", close);
      ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
      document.addEventListener("keydown", onKey);
      ov.appendChild(v); ov.appendChild(x); document.body.appendChild(ov);
    }
    const isMine = (url) => url.indexOf(store) === 0 && /\.mp4$/i.test(url);
    const isTube = (url) => /^https:\/\/(youtu\.be\/|(www\.)?youtube\.com\/)/.test(url);
    qtOpenVideo = (url) => { if (!isMine(url)) return false; openPlayer(url); return true; };
    const u = window.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/qt_published?select=sermon_date,media_url&media_url=not.is.null&order=sermon_date.desc&limit=180";
    fetch(u, { headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + window.SUPABASE_ANON_KEY } })
      .then((r) => r.ok ? r.json() : null)
      .then((rows) => {
        (rows || []).forEach((r) => {
          const url = String(r.media_url || "").trim();
          const m = String(r.sermon_date || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (m && url && (isMine(url) || isTube(url))) qtVideoByDate[`${m[1]}.${m[2]}.${m[3]}`] = url;
        });
        // 홈 '오늘의 말씀' 단추: 오늘(한국 시각) 글에 영상이 있을 때만
        const k = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, ".");
        const url = qtVideoByDate[k];
        if (a && url) {
          a.href = url; a.hidden = false;
          const hv = document.getElementById("hpGV"); if (hv) hv.hidden = false;   // 첫 화면 정원 칸의 「영상 보기」
          a.addEventListener("click", (e) => { e.preventDefault(); if (!qtOpenVideo(url)) window.open(url, "_blank", "noopener"); });   // 저장소 영상은 이 화면 안에서, 유튜브는 새 창
        }
        const cur = document.querySelector("#qtDetail #qtVideoBtn[data-date]");   // 이미 열려 있는 날짜별 글
        if (cur && qtVideoByDate[cur.dataset.date]) { cur.href = qtVideoByDate[cur.dataset.date]; cur.hidden = false; }
      })
      .catch(() => {});
  })();

  // Supabase 'qt_published' 뷰에서 매일 QT 가져오기 → 카카오톡 발송 양식과 동일한 텍스트로 합성
  // (텍스트 조립은 WPCQtText 공용 모듈 사용 — 낭독 sig 일치를 위해 단일화)
  const rowToQtContent = window.WPCQtText.rowToQtContent;
  const parseQt = window.WPCQtText.parseQt;
  function loadQtFromSupabase(limit) {
    if (!(window.SUPABASE_URL && window.SUPABASE_ANON_KEY)) return Promise.resolve(null);
    const u = window.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/qt_published?select=sermon_date,title,scripture,qt_bible_text,content,prayer&order=sermon_date.desc&limit=" + (limit || 180);
    return fetch(u, { headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + window.SUPABASE_ANON_KEY } })
      .then((r) => r.ok ? r.json() : null)
      .then((rows) => {
        if (!rows || !rows.length) return null;
        const ymd = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}.${m[2]}.${m[3]}` : ""; };
        return rows
          .filter((r) => r.sermon_date && (r.qt_bible_text || r.content))
          .map((r) => ({ date: ymd(r.sermon_date), content: rowToQtContent(r) }));
      })
      .catch(() => null);
  }

  // ── 갓피아(GODpia) 성경 듣기 딥링크: reading.asp?vol=<책코드>&chap=<장> ──
  const GODPIA_BASE = "https://www.godpia.com/read/reading.asp";
  const GODPIA_VOL = {
    "창세기":"gen","출애굽기":"exo","레위기":"lev","민수기":"num","신명기":"deu",
    "여호수아":"jos","사사기":"jdg","룻기":"rut","사무엘상":"1sa","사무엘하":"2sa",
    "열왕기상":"1ki","열왕기하":"2ki","역대상":"1ch","역대하":"2ch","에스라":"ezr",
    "느헤미야":"neh","에스더":"est","욥기":"job","시편":"psa","잠언":"pro",
    "전도서":"ecc","아가":"sng","이사야":"isa","예레미야":"jer","예레미야애가":"lam",
    "에스겔":"ezk","다니엘":"dan","호세아":"hos","요엘":"jol","아모스":"amo",
    "오바댜":"oba","요나":"jnh","미가":"mic","나훔":"nam","하박국":"hab",
    "스바냐":"zep","학개":"hag","스가랴":"zec","말라기":"mal","마태복음":"mat",
    "마가복음":"mrk","누가복음":"luk","요한복음":"jhn","사도행전":"act","로마서":"rom",
    "고린도전서":"1co","고린도후서":"2co","갈라디아서":"gal","에베소서":"eph","빌립보서":"php",
    "골로새서":"col","데살로니가전서":"1th","데살로니가후서":"2th","디모데전서":"1ti","디모데후서":"2ti",
    "디도서":"tit","빌레몬서":"phm","히브리서":"heb","야고보서":"jas","베드로전서":"1pe",
    "베드로후서":"2pe","요한일서":"1jn","요한이서":"2jn","요한삼서":"3jn","유다서":"jud","요한계시록":"rev",
    // 흔한 약어
    "창":"gen","출":"exo","레":"lev","민":"num","신":"deu","수":"jos","삿":"jdg","룻":"rut",
    "삼상":"1sa","삼하":"2sa","왕상":"1ki","왕하":"2ki","대상":"1ch","대하":"2ch","스":"ezr",
    "느":"neh","에":"est","욥":"job","시":"psa","잠":"pro","전":"ecc","아":"sng","사":"isa",
    "렘":"jer","애":"lam","겔":"ezk","단":"dan","호":"hos","욜":"jol","암":"amo","옵":"oba",
    "욘":"jnh","미":"mic","나":"nam","합":"hab","습":"zep","학":"hag","슥":"zec","말":"mal",
    "마":"mat","막":"mrk","눅":"luk","요":"jhn","행":"act","롬":"rom","고전":"1co","고후":"2co",
    "갈":"gal","엡":"eph","빌":"php","골":"col","살전":"1th","살후":"2th","딤전":"1ti","딤후":"2ti",
    "딛":"tit","몬":"phm","히":"heb","약":"jas","벧전":"1pe","벧후":"2pe","요일":"1jn","요이":"2jn",
    "요삼":"3jn","유":"jud","계":"rev",
  };
  // "나훔 2:1~7", "시편 119:105", "고린도전서 13:4" → 책+장으로 변환
  function godpiaUrl(ref) {
    if (!ref) return GODPIA_BASE;
    const m = String(ref).replace(/\s+/g, " ").trim().match(/([가-힣]+)\s*(\d+)\s*[:：]/);
    if (!m) return GODPIA_BASE;
    const code = GODPIA_VOL[m[1]];
    return code ? `${GODPIA_BASE}?vol=${code}&chap=${m[2]}` : GODPIA_BASE;
  }

  function digest(content) {
    const lines = content.split("\n").map((s) => s.trim()).filter(Boolean);
    const meaningful = lines.filter((l) => !/^📖|^📅|^샬롬|오늘의 QT/.test(l));
    const ref = meaningful.find((l) => /\d+\s*[:：]\s*\d+/.test(l) && l.length < 30) || "";
    const title = meaningful.find((l) => l !== ref) || meaningful[0] || "오늘의 말씀 묵상";
    return { title, ref };
  }

  function todayStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
  }
  // 날짜 문자열 → 비교용 숫자(YYYYMMDD). 미래 QT 숨김에 사용
  function dateNum(s) {
    const m = String(s).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
    return m ? Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]) : 0;
  }
  function todayNum() {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }

  function renderToday() {
    if (!entries.length) {
      todayBox.innerHTML = `<p class="qt-loading">아직 등록된 QT 말씀이 없습니다.</p>`;
      return;
    }
    const ts = todayStr();
    const todayEntry = entries.find((e) => e.date === ts);
    const entry = todayEntry || entries[0];
    const isToday = !!todayEntry;
    todayBox.innerHTML = `
      <button class="qt-card-today" id="qtOpen">
        <span class="qt-badge">${isToday ? "오늘의 QT" : "최근 QT"} · ${entry.date}</span>
        <h3 class="qt-card-title">${entry.title}</h3>
        ${entry.ref ? `<p class="qt-card-ref">${entry.ref}</p>` : ""}
        <span class="qt-card-more">묵상 전문 읽기 →</span>
      </button>`;
    document.getElementById("qtOpen").addEventListener("click", () => openModal(entry.date));

    // '오늘의 말씀 듣기'(TTS) → 본문 모달을 열어(팝업) 낭독 시작 (대시보드와 동일 컨셉)
    const homeTts = document.getElementById("qtHomeTts");
    if (homeTts) {
      if (!(window.WPCTts && window.WPCTts.supported)) { homeTts.style.display = "none"; }
      else {
        homeTts.onclick = () => {
          openModal(entry.date);                          // 오늘 큐티 본문 팝업(모달)
          const mb = document.getElementById("qtTtsBtn"); // 모달 안의 낭독 버튼을 눌러 재생 시작
          if (mb) mb.click();
        };
      }
    }
  }

  const escQt = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  function qtParas(lines) {
    const out = []; let buf = [];
    for (const l of lines) { if (l === "") { if (buf.length) { out.push(buf.join("\n")); buf = []; } } else buf.push(l); }
    if (buf.length) out.push(buf.join("\n"));
    return out;
  }

  // 자료에 존재하는 연도 목록(최신 → 과거). entries는 최신순 정렬 상태.
  function qtYears() {
    const seen = [];
    for (const e of entries) { const y = e.date.slice(0, 4); if (!seen.includes(y)) seen.push(y); }
    return seen;
  }
  // 해당 연도에서 가장 최근 묵상 날짜(entries가 최신순이라 첫 매치)
  function latestDateOfYear(y) {
    const e = entries.find((x) => x.date.slice(0, 4) === y);
    return e ? e.date : null;
  }
  // 연도 넘김 바 상태 갱신 — 현재 보고 있는 날짜의 연도를 표시하고 양끝에서 화살표 비활성화
  function updateYearBar(activeDate) {
    if (!yearBarEl) return;
    if (!entries.length) { yearBarEl.hidden = true; return; }
    yearBarEl.hidden = false;
    const years = qtYears();
    const y = String(activeDate).slice(0, 4);
    if (yearLabelEl) yearLabelEl.textContent = y + "년";
    const idx = years.indexOf(y);
    if (yearNewerBtn) yearNewerBtn.disabled = idx <= 0;                       // 더 최근 연도 없음
    if (yearOlderBtn) yearOlderBtn.disabled = idx < 0 || idx >= years.length - 1; // 더 지난 연도 없음
  }
  // dir: -1 = 최근 연도로, +1 = 지난 연도로
  function jumpYear(dir) {
    const years = qtYears();
    const act = dateListEl.querySelector(".qt-dl-item.active");
    const cy = act ? act.dataset.date.slice(0, 4) : (years[0] || "");
    const target = years[years.indexOf(cy) + dir];
    if (!target) return;
    const d = latestDateOfYear(target);
    if (d) showDetail(d);
  }

  function buildDateList(activeDate) {
    dateListEl.innerHTML = entries
      .map((e) => `<button class="qt-dl-item${e.date === activeDate ? " active" : ""}" data-date="${e.date}">${e.date}</button>`)
      .join("");
  }

  // ── 홈 QT 아멘 체크(대시보드와 동일한 qt_checks 사용) — 로그인한 회원만 ──
  function dotToDash(d) { const m = String(d).match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/); return m ? `${m[1]}-${("0" + m[2]).slice(-2)}-${("0" + m[3]).slice(-2)}` : d; }
  function qtSession() {
    try {
      if (!window.SUPABASE_URL) return null;
      const ref = new URL(window.SUPABASE_URL).hostname.split(".")[0];
      const raw = localStorage.getItem(`sb-${ref}-auth-token`);
      if (!raw) return null;
      const s0 = JSON.parse(raw);
      const s = (s0 && s0.currentSession) ? s0.currentSession : s0;
      const uid = s && s.user && s.user.id, token = s && s.access_token;
      return (uid && token) ? { uid, token } : null;
    } catch (e) { return null; }
  }
  const AMEN_NOTE = "margin-top:16px;padding:12px 15px;background:#F8F7F4;border-radius:2px;color:#6D6C69;font-size:.9rem;line-height:1.55;text-align:center";
  const AMEN_DONE = "margin-top:16px;padding:13px 15px;background:#e7f4ea;border:1px solid #bfe0c8;border-radius:2px;color:#1e7a45;font-weight:700;font-size:.95rem;text-align:center";
  function amenDoneBox(box, cd, sess, rankMsg) {
    box.innerHTML = `<div style="${AMEN_DONE}">${escQt(rankMsg || "✓ 오늘의 큐티를 마치고 아멘 하셨습니다")}</div>`;
    if (rankMsg) return;
    fetch(window.SUPABASE_URL + "/rest/v1/rpc/qt_check_rank", { method: "POST", headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + sess.token, "Content-Type": "application/json" }, body: JSON.stringify({ p_date: cd }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((rank) => { if (rank) box.innerHTML = `<div style="${AMEN_DONE}">✓ 오늘 ${rank}번째 아멘! 은혜 충만한 하루 되세요</div>`; })
      .catch(() => {});
  }
  function loadHomeAmen(date) {
    const box = document.getElementById("qtAmenBox");
    if (!box) return;
    const cd = dotToDash(date), SB = window.SUPABASE_URL, AK = window.SUPABASE_ANON_KEY;
    const sess = qtSession();
    if (!SB || !AK) { box.innerHTML = ""; return; }
    if (!sess) { box.innerHTML = `<div style="${AMEN_NOTE}"><b>로그인</b>하시면 오늘의 큐티에 <b>아멘</b> 체크를 할 수 있어요. <span style="color:#A7A6A3">(화면 오른쪽 위 로그인)</span></div>`; return; }
    const H = { apikey: AK, Authorization: "Bearer " + sess.token };
    box.innerHTML = `<div style="${AMEN_NOTE}">확인 중…</div>`;
    // 본인(user_id) 것만 조회 — 관리자는 전체 qt_checks를 읽을 수 있어 필터 없으면 남의 아멘이 잡힘
    fetch(SB + "/rest/v1/qt_checks?select=id&user_id=eq." + sess.uid + "&check_date=eq." + cd, { headers: H })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (rows && rows.length) { amenDoneBox(box, cd, sess); return; }
        box.innerHTML = `<label style="display:flex;align-items:center;gap:10px;margin-top:16px;padding:14px 16px;background:#eef5ef;border:1px solid #cfe3d4;border-radius:2px;color:#111111;font-size:.95rem;cursor:pointer"><input type="checkbox" id="qtAmenInput" style="width:18px;height:18px"> 기도문까지 읽고, 오늘의 큐티에 <b>아멘</b> 합니다</label>`;
        const chk = document.getElementById("qtAmenInput");
        chk.addEventListener("change", () => {
          if (!chk.checked) return;
          chk.disabled = true;
          fetch(SB + "/rest/v1/qt_checks", { method: "POST", headers: { ...H, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ user_id: sess.uid, check_date: cd }) })
            .then((r) => { if (!r.ok && r.status !== 409) return r.text().then((t) => { throw new Error(t); }); amenDoneBox(box, cd, sess); })
            .catch((e) => {
              chk.disabled = false; chk.checked = false;
              const m = (e && e.message) || "";
              box.innerHTML = /does not exist|42P01|schema cache|Could not find/i.test(m)
                ? `<div style="${AMEN_NOTE};color:#A33A2A">아멘 저장 테이블이 아직 없습니다 — 관리자는 supabase/qt_checks.sql 을 1회 실행해 주세요.</div>`
                : `<div style="${AMEN_NOTE};color:#A33A2A">저장에 실패했습니다. 다시 시도해 주세요.</div>`;
            });
        });
      })
      .catch(() => { box.innerHTML = ""; });
  }

  function showDetail(date) {
    const e = entries.find((x) => x.date === date);
    if (!e) return;
    if (window.WPCTts) window.WPCTts.stop();   // 날짜 바꾸면 이전 낭독 정지
    const p = parseQt(e.content);
    const secHtml = p.sections.map((s) => `
      <h4 class="qt-d-head">${escQt(s.head)}</h4>
      <div class="qt-d-sec">${qtParas(s.body).map((par) => `<p>${escQt(par)}</p>`).join("")}</div>`).join("");
    detailEl.innerHTML = `
      <div class="qt-d-top">
        <span class="qt-d-date">${escQt(p.date || e.date)}</span>
        ${p.title ? `<h3 class="qt-d-title">${escQt(p.title)}</h3>` : ""}
        ${p.ref ? `<p class="qt-d-ref">${escQt(p.ref)}</p>` : ""}
      </div>
      <div class="qt-d-controls">
        <button type="button" class="qt-d-listen" id="qtTtsBtn" style="border:0;font:inherit;cursor:pointer">오늘의 말씀 듣기</button>
        <a class="qt-d-listen" id="qtVideoBtn" data-date="${escQt(date)}" href="${escQt(qtVideoByDate[date] || "#")}" ${qtVideoByDate[date] ? "" : "hidden"} style="margin-left:8px;text-decoration:none">말씀 영상</a>
      </div>
      ${secHtml || `<div class="qt-d-sec"><p>${escQt(e.content)}</p></div>`}
      <div id="qtAmenBox"></div>`;
    loadHomeAmen(date);
    const vBtn = detailEl.querySelector("#qtVideoBtn");
    if (vBtn) vBtn.addEventListener("click", (ev) => {
      const href = vBtn.getAttribute("href");
      ev.preventDefault();
      if (!href || href === "#") return;
      if (window.WPCTts) window.WPCTts.stop();
      if (!(qtOpenVideo && qtOpenVideo(href))) window.open(href, "_blank", "noopener");
    });
    (function wireTts() {
      const btn = detailEl.querySelector("#qtTtsBtn");
      if (!btn) return;
      if (!(window.WPCTts && window.WPCTts.supported)) { btn.style.display = "none"; return; }
      const readText = window.WPCQtText.readTextFromParsed(p, e.content);   // 워커와 동일 조립(sig 일치)
      const dd = dotToDash(date);
      const preText = [p.title || "", p.ref || ""].filter(Boolean).join(" ");
      btn.onclick = () => window.WPCTts.toggle(readText, btn, "오늘의 말씀 듣기", { date: dd, trackEl: detailEl, preText: preText });
    })();
    const items = [...dateListEl.querySelectorAll(".qt-dl-item")];
    items.forEach((b) => b.classList.toggle("active", b.dataset.date === date));
    const act = dateListEl.querySelector(".qt-dl-item.active");
    if (act && act.scrollIntoView) act.scrollIntoView({ inline: "center", block: "nearest" });
    detailEl.scrollTop = 0;
    updateYearBar(date);
  }

  function openModal(date) {
    buildDateList(date);
    showDetail(date);
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeModal() {
    if (window.WPCTts) window.WPCTts.stop();
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  dateListEl.addEventListener("click", (e) => {
    const b = e.target.closest(".qt-dl-item");
    if (b) showDetail(b.dataset.date);
  });
  if (yearNewerBtn) yearNewerBtn.addEventListener("click", () => jumpYear(-1));
  if (yearOlderBtn) yearOlderBtn.addEventListener("click", () => jumpYear(1));
  modal.addEventListener("click", (e) => { if (e.target.hasAttribute("data-close")) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeModal(); });

  let opened = false;   // 두 번(먼저 며칠 치 → 전체) 그려도 창은 한 번만 연다
  function afterEntries() {
    entries = entries
      .filter((e) => e.date && e.content)
      .filter((e) => dateNum(e.date) <= todayNum())
      .map((e) => ({ ...e, ...digest(e.content) }));
    entries.sort((a, b) => (a.date < b.date ? 1 : -1));
    renderToday();
    if (!modal.hidden) buildDateList((dateListEl.querySelector(".active") || {}).dataset?.date || entries[0]?.date);
    const wantOpen =
      location.hash === "#qt-open" ||
      new URLSearchParams(location.search).get("qt") === "open";
    if (wantOpen && entries.length && !opened) {
      opened = true;
      const ts = todayStr();
      openModal(entries.find((e) => e.date === ts) ? ts : entries[0].date);
    }
  }

  // QT는 Supabase qt_published 뷰에서만 가져온다(구글시트 레거시 제거 — 2026-06-30)
  // 반년 치(약 0.8MB)를 기다리지 않게 최근 며칠을 먼저 그리고, 전체는 이어서 받는다 (2026-12-28 속도)
  loadQtFromSupabase(5).then((sb) => {
    if (sb && sb.length) { entries = sb; afterEntries(); }
    return loadQtFromSupabase();
  }).then((sb) => {
    if (!sb && entries.length) return;   // 전체를 못 받아도 먼저 그린 오늘 말씀은 그대로 둔다
    entries = sb || [];
    afterEntries();
  }).catch(() => {
    todayBox.innerHTML = `<p class="qt-loading">오늘의 말씀을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>`;
  });
})();

// ===== 2. 주보 보관함: 월 필터 + 검색 =====
const bulletinList = document.getElementById("bulletinList");
const bulletinMonth = document.getElementById("bulletinMonth");
const bulletinSearch = document.getElementById("bulletinSearch");
const bulletinEmpty = document.getElementById("bulletinEmpty");

// 월 선택 목록 — 정적 BULLETINS 와 Supabase 게시분의 달을 합쳐 최신 달부터. 고른 값은 유지.
function buildMonthOptions() {
  const months = [];
  BULLETINS.forEach((b) => {
    if (!months.find((m) => m.value === b.month)) months.push({ value: b.month, label: b.monthLabel });
  });
  SB_BULLETINS.forEach((b) => {
    const ym = String(b.bdate || "").slice(0, 7);
    if (ym.length === 7 && !months.find((m) => m.value === ym)) months.push({ value: ym, label: `${Number(ym.slice(0, 4))}년 ${Number(ym.slice(5, 7))}월` });
  });
  months.sort((a, b) => (a.value < b.value ? 1 : a.value > b.value ? -1 : 0));
  const cur = bulletinMonth.value;
  bulletinMonth.innerHTML =
    `<option value="all">전체 보기</option>` +
    months.map((m) => `<option value="${m.value}">${m.label}</option>`).join("");
  if (cur && months.find((m) => m.value === cur)) bulletinMonth.value = cur;
}

function bulletinCardHTML(b, idx) {
  return `
    <button class="bulletin-card" data-idx="${idx}">
      <span class="b-week">${b.week}</span>
      <span class="b-date">${b.dateLabel}</span>
      <h4>${b.title}</h4>
      <p class="b-ref">${b.scripture}</p>
      <span class="b-more">주보 보기 →</span>
    </button>`;
}

// Supabase에 게시된 주보(bulletins_public) — 헌금 금액은 뷰에서 이미 제외됨
let SB_BULLETINS = [];
function escB(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function hasSBSummary(b) {
  const s = b && b.data && b.data.summary;
  return !!(s && ((s.points && s.points.length) || s.apply));
}
function sbBulletinCardHTML(b, i) {
  const d = b.data || {};
  const dl = String(b.bdate || "").slice(0, 10).replace(/-/g, ". ");
  return `
    <button class="bulletin-card" data-sb="${i}">
      <span class="b-week">${escB(d.week || "주보")}</span>
      <span class="b-date">${escB(dl)}</span>
      <h4>${escB(b.title || "(제목 없음)")}</h4>
      <p class="b-ref">${escB(b.scripture || "")}</p>
      <span class="b-more">주보 보기 →</span>
      ${hasSBSummary(b) ? `<span class="b-sum" data-sum="${i}">📖 설교 요약</span>` : ""}
    </button>`;
}

function renderBulletins() {
  const month = bulletinMonth.value;
  const q = bulletinSearch.value.trim().toLowerCase();
  // Supabase 게시분과 정적 BULLETINS 를 한 목록으로 합쳐 날짜 내림차순 — 항상 최신 주보가 맨 위.
  // (예전엔 Supabase 분을 무조건 앞에 두어 8월 첫째 주가 9월 주보 위에 고정돼 보였고,
  //  같은 날짜가 양쪽에 있으면 두 번 나왔다 — 2026-09-18. 같은 날짜는 게시분 하나만 보인다)
  const sbDates = {};
  const cards = [];
  SB_BULLETINS.forEach((b, i) => {
    const date = String(b.bdate || "").slice(0, 10);
    sbDates[date] = true;
    const text = `${b.title || ""} ${b.scripture || ""} ${date} ${(b.data && b.data.week) || ""}`.toLowerCase();
    if ((month === "all" || date.slice(0, 7) === month) && (!q || text.includes(q))) cards.push({ date, html: sbBulletinCardHTML(b, i) });
  });
  BULLETINS.forEach((b, i) => {
    if (sbDates[b.date]) return;
    const text = `${b.title} ${b.scripture} ${b.dateLabel} ${b.week} ${b.preacher}`.toLowerCase();
    if ((month === "all" || b.month === month) && (!q || text.includes(q))) cards.push({ date: b.date, html: bulletinCardHTML(b, i) });
  });
  cards.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  bulletinList.innerHTML = cards.map((c) => c.html).join("");
  bulletinEmpty.hidden = cards.length > 0;
}

function loadSBBulletins() {
  if (!bulletinList || !(window.SUPABASE_URL && window.SUPABASE_ANON_KEY)) return;
  const u = window.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/bulletins_public?select=*&order=bdate.desc&limit=60";
  fetch(u, { headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + window.SUPABASE_ANON_KEY } })
    .then((r) => (r.ok ? r.json() : []))
    .then((rows) => {
      SB_BULLETINS = rows || [];
      // 게시분에 설교 요약이 비었으면 bulletins.js 의 날짜별 요약(BULLETIN_SUMMARIES)을 붙인다
      SB_BULLETINS.forEach((b) => {
        const x = typeof BULLETIN_SUMMARIES !== "undefined" && BULLETIN_SUMMARIES[String(b.bdate || "").slice(0, 10)];
        if (x && !hasSBSummary(b)) b.data = Object.assign({}, b.data, { summary: x });
      });
      if (SB_BULLETINS.length) { buildMonthOptions(); renderBulletins(); }
    })
    .catch(() => {});
}

if (bulletinList) {
  buildMonthOptions();
  renderBulletins();
  loadSBBulletins();
  bulletinMonth.addEventListener("change", renderBulletins);
  bulletinSearch.addEventListener("input", renderBulletins);
}

// ===== 3. 주보 상세 모달 =====
const modal = document.getElementById("bulletinModal");
const modalBody = document.getElementById("modalBody");

function openBulletin(idx) {
  const b = BULLETINS[idx];
  if (!b) return;
  modalBody.innerHTML = `
    <span class="m-eyebrow">${b.week} · 주일 낮 예배</span>
    <h3 id="modalTitle" class="m-title">${b.title}</h3>
    <p class="m-sub">${b.dateLabel} · ${b.scripture} · ${b.preacher}</p>
    <blockquote class="m-quote">${b.quote}</blockquote>

    <h4 class="m-head">예배 순서</h4>
    <ol class="m-order">${b.order.map((o) => `<li>${o}</li>`).join("")}</ol>

    <h4 class="m-head">이 주의 말씀 강해</h4>
    <ul class="m-extra">
      ${weekLines(b)}
    </ul>

    <h4 class="m-head">한 주의 소식</h4>
    <ol class="m-news">
      ${(b.news || []).map((n) => `<li><strong>${n.title}</strong><span>${n.detail}</span></li>`).join("")}
    </ol>

    <h4 class="m-head">향기로운 예물</h4>
    <div class="m-offering">
      ${(b.offering || []).map((o) => `<div class="m-off-row"><span class="m-off-cat">${o.cat}</span><span class="m-off-names">${o.names.split(" · ").map((n) => `<span>${n}</span>`).join("")}</span></div>`).join("")}
    </div>

    ${b.book ? `
    <h4 class="m-head">Faith &amp; Books</h4>
    <div class="m-book">
      <p class="m-book-title">「${b.book.title}」 · ${b.book.author} <span>(${b.book.publisher})</span></p>
      <p class="m-book-text">${b.book.text}</p>
    </div>` : ""}

    <p class="m-note">* 감사한 마음으로 드린 예물의 명단만 안내하며, 헌금 금액 내역은 게시하지 않습니다.</p>`;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
}

// 설교 카드 클릭 시: 요약 설교 보기
function openSermonSummary(idx) {
  const b = WEEKS[idx];
  if (!b || !b.summary || !modal || !modalBody) return;
  const s = b.summary;
  modalBody.innerHTML = `
    <span class="m-eyebrow">${b.dateLabel} · 주일 낮 예배 · 설교 요약</span>
    <h3 id="modalTitle" class="m-title">${s.heading}</h3>
    <p class="m-sub">${b.scripture} · ${b.preacher}</p>

    <h4 class="m-head">${s.sectionTitle}</h4>
    <div class="sm-points">
      ${s.points.map((p) => `<div class="sm-point"><strong>${p.lead}</strong><p>${p.text}</p></div>`).join("")}
    </div>

    <div class="sm-apply">
      <span class="sm-apply-tag">적용 및 결단</span>
      <p>${s.apply}</p>
      ${s.applyRef ? `<span class="sm-apply-ref">${s.applyRef}</span>` : ""}
    </div>`;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeModal() {
  modal.hidden = true;
  document.body.style.overflow = "";
}

// Supabase 게시 주보의 설교 요약 — 정적 주보와 같은 모달로 표시
function openSBSummary(b) {
  const s = b && b.data && b.data.summary;
  if (!s || !modal || !modalBody) return;
  const dl = String(b.bdate || "").slice(0, 10).replace(/-/g, ". ");
  modalBody.innerHTML = `
    <span class="m-eyebrow">${escB(dl)} · 주일 낮 예배 · 설교 요약</span>
    <h3 id="modalTitle" class="m-title">${escB(s.heading || b.title || "")}</h3>
    <p class="m-sub">${escB([b.scripture, b.preacher].filter(Boolean).join(" · "))}</p>

    ${s.sectionTitle ? `<h4 class="m-head">${escB(s.sectionTitle)}</h4>` : ""}
    <div class="sm-points">
      ${(s.points || []).map((p) => `<div class="sm-point">${p.lead ? `<strong>${escB(p.lead)}</strong>` : ""}<p>${escB(p.text || "")}</p></div>`).join("")}
    </div>

    ${s.apply ? `
    <div class="sm-apply">
      <span class="sm-apply-tag">적용 및 결단</span>
      <p>${escB(s.apply)}</p>
      ${s.applyRef ? `<span class="sm-apply-ref">${escB(s.applyRef)}</span>` : ""}
    </div>` : ""}`;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
}

// Supabase 게시 주보 — 공용 렌더러(js/bulletin-render.js)로 새 탭 보기(헌금 금액 없음)
function openPublicBulletinView(b) {
  if (!b) return;
  if (window.BulletinRender) { window.BulletinRender.open(b, { amounts: false }); return; }
  alert("주보 보기를 불러오지 못했습니다. 페이지를 새로고침해 주세요.");
}

if (modal) {
  /* 대시보드에는 설교 요약 창만 있고 주보 목록이 없다 — 여기서 멈추면 창 닫기·앱 설치 안내까지 돌지 않는다 (2026-12-20) */
  if (bulletinList) bulletinList.addEventListener("click", (e) => {
    const sum = e.target.closest("[data-sum]");
    if (sum) { openSBSummary(SB_BULLETINS[Number(sum.dataset.sum)]); return; }
    const card = e.target.closest(".bulletin-card");
    if (!card) return;
    if (card.dataset.sb != null) { openPublicBulletinView(SB_BULLETINS[Number(card.dataset.sb)]); return; }
    openBulletin(Number(card.dataset.idx));
  });
  modal.addEventListener("click", (e) => {
    if (e.target.hasAttribute("data-close")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
  });
}

// ===== 3-2. 앱 설치 안내 배너 (PWA) =====
(function () {
  const bar = document.getElementById("installBar");
  if (!bar) return;
  const goBtn = document.getElementById("installGo");
  const closeBtn = document.getElementById("installClose");
  const msg = document.getElementById("installMsg");

  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  const dismissed = localStorage.getItem("installDismissed") === "1";
  if (isStandalone || dismissed) return; // 이미 설치했거나 닫았으면 표시 안 함

  let deferredPrompt = null;

  // 기기 판별: iOS(아이폰·아이패드)는 프로그램 설치 미지원 → 안내만 가능
  const ua = window.navigator.userAgent;
  const isIOS =
    /iphone|ipad|ipod/i.test(ua) ||
    // 아이패드OS 사파리는 UA가 'Macintosh'로 보고됨 → 터치 지원으로 보정
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isIOSNonSafari = isIOS && /crios|fxios|edgios|naver|kakaotalk|daum/i.test(ua);

  // 안드로이드/크롬·엣지(데스크톱): 설치 프롬프트 가로채기
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    msg.textContent = "홈 화면에 추가하여 앱처럼 사용하세요.";
    goBtn.textContent = "설치";
    goBtn.hidden = false;
    bar.hidden = false;
  });

  goBtn.addEventListener("click", async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      bar.hidden = true;
    } else if (isIOS) {
      showIosGuide(); // iOS는 설치 API가 없으므로 수동 추가 방법을 안내
    }
  });

  closeBtn.addEventListener("click", () => {
    bar.hidden = true;
    localStorage.setItem("installDismissed", "1");
  });

  // iOS: beforeinstallprompt 미지원 → '방법' 버튼으로 안내 모달 제공
  if (isIOS && !isStandalone) {
    msg.textContent = isIOSNonSafari
      ? "Safari에서 ‘홈 화면에 추가’로 설치할 수 있어요."
      : "공유 → ‘홈 화면에 추가’로 설치하세요.";
    goBtn.textContent = "방법 보기";
    goBtn.hidden = false;
    bar.hidden = false;
  }

  function showIosGuide() {
    let m = document.getElementById("iosGuideModal");
    if (!m) {
      const shareSvg =
        '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#111111" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="M8.5 7.5 12 4l3.5 3.5"/><rect x="5" y="11" width="14" height="9" rx="2"/></svg>';
      const safariSteps =
        '<li><span class="ios-step-no">1</span><div>화면 아래(아이패드는 위)의 <b>공유 버튼</b> <span class="ios-share">' + shareSvg + '</span> 을 누릅니다.</div></li>' +
        '<li><span class="ios-step-no">2</span><div>메뉴를 내려 <b>‘홈 화면에 추가’</b> 를 누릅니다.</div></li>' +
        '<li><span class="ios-step-no">3</span><div>오른쪽 위 <b>‘추가’</b> 를 누르면 홈 화면에 운평교회 앱이 생깁니다.</div></li>';
      const note = isIOSNonSafari
        ? '<p class="ios-note">※ 지금 브라우저(크롬 등)에서는 설치가 제한될 수 있어요. <b>Safari</b>로 <b>k-logos.com</b>을 연 뒤 위 방법으로 진행해 주세요.</p>'
        : '<p class="ios-note">※ 아이폰·아이패드는 이렇게 ‘홈 화면에 추가’ 방식으로만 앱을 설치할 수 있어요(애플 정책).</p>';
      m = document.createElement("div");
      m.id = "iosGuideModal";
      m.className = "modal";
      m.hidden = true;
      m.innerHTML =
        '<div class="modal-backdrop" data-iclose></div>' +
        '<div class="modal-box modal-box-ios" role="dialog" aria-modal="true" aria-label="앱 설치 방법">' +
          '<button class="modal-close" data-iclose aria-label="닫기">&times;</button>' +
          '<div class="ios-guide">' +
            '<img src="images/icon-192.png?v=20260629a" class="ios-guide-icon" alt="" />' +
            '<h3>홈 화면에 앱 추가하기</h3>' +
            '<p class="ios-guide-sub">아이폰·아이패드는 아래 방법으로 설치합니다.</p>' +
            '<ol class="ios-steps">' + safariSteps + '</ol>' +
            note +
          '</div>' +
        '</div>';
      document.body.appendChild(m);
      m.addEventListener("click", (e) => { if (e.target.hasAttribute("data-iclose")) m.hidden = true; });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !m.hidden) m.hidden = true; });
    }
    m.hidden = false;
  }
})();

// (헤더 스크롤·모바일 메뉴 로직은 js/layout.js로 이관됨)

// ===== 4. 홈 '이번 주 말씀' 하이라이트 =====
const homeSermon = document.getElementById("homeSermon");
function renderHomeSermon() {
  if (!homeSermon || typeof BULLETINS === "undefined" || !BULLETINS.length) return;
  const b = sermonWeeks()[0];
  homeSermon.innerHTML = `
    <span class="hs-date">${b.dateLabel} · 주일 낮 예배</span>
    <h3 class="hs-title">${b.title}</h3>
    <p class="hs-ref">${b.scripture} · ${b.preacher}</p>
    ${b.quote ? `<blockquote class="hs-quote">${b.quote}</blockquote>` : ""}
    <a class="btn btn-line" href="word.html"${b.quote ? "" : ' style="margin-top:28px"'}>설교 더 보기 →</a>`;
}
renderHomeSermon();

// ===== 4b. 홈 '이번 주 주보' 미리보기 =====
const homeBulletin = document.getElementById("homeBulletin");
function renderHomeBulletin() {
  if (!homeBulletin || typeof BULLETINS === "undefined" || !BULLETINS.length) return;
  const b = BULLETINS[0];
  const orderItems = (b.order || []).map((o) => `<li>${o}</li>`).join("");
  const newsItems = (b.news || []).slice(0, 3).map((n) => `<li><strong>${n.title}</strong>${n.detail}</li>`).join("");
  homeBulletin.innerHTML = `
    <div class="hb-card">
      <div class="hb-hd">
        <span class="hb-hd-week">${b.week} · 주일 낮 예배</span>
        <span class="hb-hd-date">${b.dateLabel}</span>
      </div>
      <div class="hb-body">
        <div class="hb-col">
          <p class="hb-col-title">예배 순서</p>
          <ol class="hb-order">${orderItems}</ol>
        </div>
        <div class="hb-col">
          <p class="hb-col-title">이 주의 말씀 강해</p>
          <ul class="hb-extra">
            ${weekLines(b)}
          </ul>
          ${newsItems ? `<p class="hb-col-title">한 주의 소식</p><ul class="hb-news">${newsItems}</ul>` : ""}
        </div>
      </div>
      <div class="hb-ft">
        <a class="btn btn-line" href="word.html#archive">주보 전체 보기 →</a>
      </div>
    </div>`;
}
renderHomeBulletin();

// ===== 5. 새가족 등록 폼 (welcome) =====
const newcomerForm = document.getElementById("newcomerForm");
if (newcomerForm) {
  newcomerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(newcomerForm);
    const name = (fd.get("name") || "").trim();
    const phone = (fd.get("phone") || "").trim();
    if (!name || !phone) { alert("이름과 연락처를 입력해 주세요."); return; }
    const val = (k) => (fd.get(k) || "").trim();
    const btn = newcomerForm.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = "보내는 중…"; }
    // 1) 교회 홈페이지에 저장(관리자만 본다, supabase/20261224_1900) → 홈 「새 신청」 숫자에 뜬다  2) 담당자에게 메일. 둘 중 하나만 되어도 접수
    const save = async () => {
      if (!window.SUPABASE_URL) throw new Error("준비 중입니다");
      const res = await fetch(window.SUPABASE_URL + "/rest/v1/rpc/newcomer_submit", {
        method: "POST", headers: { apikey: window.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ p_name: name, p_phone: phone, p_visit: val("visit"), p_family: val("family"), p_message: val("message") }),
      });
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.code === "P0001" ? j.message : "전송에 실패했습니다"); }
    };
    const mail = async () => {
      const to = window.FORMSUBMIT_EMAIL;
      if (!to) throw new Error("no mail");
      const res = await fetch("https://formsubmit.co/ajax/" + encodeURIComponent(to), {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          _subject: "[운평장로교회] 새가족 등록 신청", _template: "table", _captcha: "false",
          이름: name, 연락처: phone, 방문예정일: val("visit") || "-", 함께오는가족: val("family") || "-", 남기실말씀: val("message") || "-",
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!(j && (j.success === "true" || j.success === true))) throw new Error("mail");
    };
    try {
      const mailed = mail().then(() => true, () => false);
      try { await save(); } catch (err) { if (!(await mailed)) throw err; }
      newcomerForm.innerHTML = '<div style="text-align:center;padding:24px 0;"><p style="font-size:1.1rem;font-weight:600;color:var(--accent);">등록 신청이 접수되었습니다.</p><p style="color:var(--ink-soft);margin-top:8px;">새가족 담당자가 따뜻하게 연락드리겠습니다.</p></div>';
    } catch (err) {
      if (btn) { btn.disabled = false; btn.textContent = "등록 신청"; }
      alert("신청을 보내지 못했습니다: " + err.message + "\n잠시 후 다시 시도해 주세요.");
    }
  });
}

// ===== 5-2. 삶의 질문 Q&A 아코디언 =====
document.querySelectorAll(".qna-q").forEach((btn) => {
  btn.addEventListener("click", () => {
    const item = btn.closest(".qna-item");
    const open = item.classList.toggle("open");
    const mark = btn.querySelector(".qna-mark");
    if (mark) mark.textContent = open ? "−" : "+";
  });
});

// ===== 5-3. 하이델베르크 요리문답 — 카드 클릭 시 문답 탐색 =====
(function () {
  const card = document.getElementById("hcCard");
  const modal = document.getElementById("hcModal");
  if (!card || !modal || !window.HEIDELBERG) return;
  const body = document.getElementById("hcBody");
  const search = document.getElementById("hcSearch");
  const HC = window.HEIDELBERG;

  // 자주 묻는 신앙의 궁금증 → 해당 문답 번호
  const CURATED = [
    { n: 3, label: "내 죄와 비참함은 무엇을 통해 알 수 있나요?" },
    { n: 8, label: "사람은 정말 선을 조금도 행할 수 없나요?" },
    { n: 11, label: "하나님은 자비로우신데 왜 죄를 그냥 넘기지 않으시나요?" },
    { n: 16, label: "중보자는 왜 참 하나님이면서 참 사람이어야 했나요?" },
    { n: 21, label: "‘참된 믿음’이란 정확히 무엇인가요?" },
    { n: 38, label: "사도신경의 ‘본디오 빌라도에게 고난을 받으사’는 왜 들어 있나요?" },
    { n: 44, label: "예수님이 ‘음부에 내려가셨다’는 건 무슨 뜻인가요?" },
    { n: 60, label: "나는 어떻게 하나님 앞에서 의롭다 함을 받나요?" },
    { n: 72, label: "세례의 물 자체가 죄를 씻어 주는 건가요?" },
    { n: 78, label: "성찬의 떡과 포도주가 실제로 살과 피로 변하나요?" },
    { n: 86, label: "구원은 은혜로 받았는데 왜 선을 행해야 하나요?" },
    { n: 99, label: "십계명에서 하나님의 이름을 ‘망령되이 일컫지 말라’는 것의 의미는?" },
    { n: 103, label: "제4계명, 주일은 꼭 지켜야 하나요?" },
    { n: 105, label: "‘살인하지 말라’가 마음의 미움까지 포함하나요?" },
    { n: 116, label: "하나님은 다 아시는데 왜 기도해야 하나요?" },
    { n: 125, label: "‘일용할 양식을 주옵시고’는 무엇을 구하는 기도인가요?" },
    { n: 129, label: "기도 끝의 ‘아멘’은 무슨 뜻인가요?" },
  ];

  let part = "전체", query = "";
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const get = (n) => HC.find((x) => x.n === n);

  function listView() {
    const q = query.trim().toLowerCase();
    let items = HC;
    if (part !== "전체") items = items.filter((x) => x.part === part);
    if (q) items = items.filter((x) => `문 ${x.n} ${x.q} ${x.a} ${x.ldTitle}`.toLowerCase().includes(q));

    const curated = !q ? `
      <div class="hc-curated">
        <p class="hc-section-t">이런 것이 궁금하셨나요?</p>
        <div class="hc-chips">
          ${CURATED.map((c) => `<button class="hc-chip" data-n="${c.n}">${esc(c.label)}</button>`).join("")}
        </div>
      </div>` : "";

    const tabs = `
      <div class="hc-filters">
        ${["전체", "비참", "구원", "감사"].map((p) => `<button class="hc-tab${p === part ? " active" : ""}" data-part="${p}">${p}</button>`).join("")}
        <span class="hc-count">${items.length}문항</span>
      </div>`;

    const list = items.length
      ? `<div class="hc-list">${items.map((x) => `
          <button class="hc-item" data-n="${x.n}">
            <span class="hc-num">문 ${x.n}</span>
            <span class="hc-q">${esc(x.q)}</span>
            <span class="hc-ld">${x.part} · ${esc(x.ldTitle)}</span>
          </button>`).join("")}</div>`
      : `<p class="hc-empty">검색 결과가 없습니다.</p>`;

    body.innerHTML = curated + tabs + list;
    body.scrollTop = 0;
  }

  function detailView(n) {
    const it = get(n);
    if (!it) return;
    const ans = esc(it.a).split("\n").map((p) => `<p>${p}</p>`).join("");
    const prev = get(n - 1), next = get(n + 1);
    body.innerHTML = `
      <button class="hc-back" data-back>← 목록으로</button>
      <div class="hc-detail">
        <span class="hc-d-meta">제${it.n}문 · 제${it.ld}주일 ${esc(it.ldTitle)} · ${it.part}</span>
        <h4 class="hc-d-q">${esc(it.q)}</h4>
        <div class="hc-d-a">${ans}</div>
        <div class="hc-d-nav">
          ${prev ? `<button class="hc-navbtn" data-n="${prev.n}">← 제${prev.n}문</button>` : `<span></span>`}
          ${next ? `<button class="hc-navbtn" data-n="${next.n}">제${next.n}문 →</button>` : `<span></span>`}
        </div>
      </div>`;
    body.scrollTop = 0;
  }

  function openModal() { listView(); modal.hidden = false; document.body.style.overflow = "hidden"; }
  function closeModal() { modal.hidden = true; document.body.style.overflow = ""; if (search) search.value = ""; query = ""; part = "전체"; }

  card.addEventListener("click", openModal);
  card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openModal(); } });

  body.addEventListener("click", (e) => {
    if (e.target.closest("[data-back]")) { listView(); return; }
    const tab = e.target.closest(".hc-tab");
    if (tab) { part = tab.dataset.part; listView(); return; }
    const el = e.target.closest("[data-n]");
    if (el) { detailView(Number(el.dataset.n)); return; }
  });

  if (search) search.addEventListener("input", () => { query = search.value; listView(); });
  modal.addEventListener("click", (e) => { if (e.target.hasAttribute("data-close")) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeModal(); });

  // 다른 페이지(히어로 등)에서 ?hc=open 으로 진입하면 모달 자동 열기
  if (new URLSearchParams(location.search).get("hc") === "open") openModal();
})();

// ===== 5-4. 목사님의 글(칼럼) — 카드 렌더 + 전문 모달 =====
(function () {
  const grid = document.getElementById("columnGrid");
  const modal = document.getElementById("columnModal");
  if (!grid || !modal || !window.COLUMNS) return;
  const body = document.getElementById("columnBody");
  const COLS = window.COLUMNS;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  grid.innerHTML = COLS.map((c, i) => {
    const open = !c.coming && Array.isArray(c.body) && c.body.length;
    return `
      <article class="story-card column-card${open ? " is-open" : " is-coming"}"${open ? ` data-col="${i}" role="button" tabindex="0"` : ""}>
        <div class="sc-body">
          <span class="sc-tag">${esc(c.tag || "칼럼")}</span>
          <h3>${esc(c.title)}</h3>
          <p>${esc(c.teaser || "")}${c.coming ? " <span class=\"placeholder-note\">준비 중</span>" : ""}</p>
          ${open ? `<span class="column-go">전문 읽기 →</span>` : ""}
        </div>
      </article>`;
  }).join("");

  function openCol(i) {
    const c = COLS[i];
    if (!c || !c.body) return;
    body.innerHTML = `
      <span class="m-eyebrow">PASTOR'S COLUMN${c.scripture ? " · " + esc(c.scripture) : ""}</span>
      <h3 class="column-title">${esc(c.title)}</h3>
      ${c.author ? `<p class="column-author">${esc(c.author)}</p>` : ""}
      <div class="column-text">${c.body.map((p) => `<p>${esc(p)}</p>`).join("")}</div>`;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    body.scrollTop = 0;
  }
  function closeCol() { modal.hidden = true; document.body.style.overflow = ""; }

  grid.addEventListener("click", (e) => {
    const card = e.target.closest("[data-col]");
    if (card) openCol(Number(card.dataset.col));
  });
  grid.addEventListener("keydown", (e) => {
    const card = e.target.closest("[data-col]");
    if (card && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openCol(Number(card.dataset.col)); }
  });
  modal.addEventListener("click", (e) => { if (e.target.hasAttribute("data-close")) closeCol(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeCol(); });
})();

// ===== 5-5. 히어로 제목 회전 + 점 인디케이터 + 손가락 스와이프 =====
//  슬라이드는 나중에 붙을 수 있다(신청서 — js/forms.js). 붙인 쪽이 window.WPCHero.refresh() 를 부르면
//  슬라이드·점을 다시 세고, is-active 가 붙은 슬라이드부터 다시 돈다.
(function () {
  const rot = document.getElementById("heroRotator");
  if (!rot) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dotsBox = document.getElementById("heroDots");
  let i = 0, timer = null, slides = [], dots = [];

  // 슬라이드 목록·점(바) 만들기
  function build() {
    slides = [...rot.querySelectorAll(".hero-slide")];
    i = Math.max(0, slides.findIndex((s) => s.classList.contains("is-active")));
    slides.forEach((s, n) => s.classList.toggle("is-active", n === i));
    dots = [];
    if (!dotsBox) return;
    dotsBox.innerHTML = slides.length < 2 ? "" : slides
      .map((_, n) => `<button type="button" class="hero-dot${n === i ? " active" : ""}" aria-label="${n + 1}번째 슬라이드"></button>`)
      .join("");
    dots = [...dotsBox.querySelectorAll(".hero-dot")];
    dots.forEach((d, n) => d.addEventListener("click", () => { go(n); start(); }));
  }

  function go(n) {
    if (slides.length < 2) return;
    slides[i].classList.remove("is-active");
    if (dots[i]) dots[i].classList.remove("active");
    i = (n + slides.length) % slides.length;
    slides[i].classList.add("is-active");
    if (dots[i]) dots[i].classList.add("active");
  }
  // 2026-12-06 담임목사: 움직임 최소화 → 슬라이드는 저절로 넘기지 않는다(점 · 밀기로만)
  function start() { stop(); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }

  build();
  window.WPCHero = { refresh() { build(); start(); }, stop: stop, start: start };

  // 손가락 스와이프(좌/우) — 슬라이드가 하나뿐이면 go() 가 아무것도 하지 않는다
  let x0 = null;
  const surface = rot.closest(".hero") || rot;
  surface.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  surface.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) { go(dx < 0 ? i + 1 : i - 1); start(); }
    x0 = null;
  }, { passive: true });

  start();
})();

// ===== 5-6. 함께 드리는 기도(prayer.html) — 이번 주 기도 제목 =====
function renderPrayerThisWeek() {
  const box = document.getElementById("prayerThisWeek");
  if (!box || typeof BULLETINS === "undefined" || !BULLETINS.length) return;
  const b = BULLETINS[0];
  const news = (b.news || []).map((n) => `<div class="pr-item"><h4>${n.title}</h4><p>${n.detail}</p></div>`).join("");
  box.innerHTML = `
    <div class="pr-meet">
      ${sideCards(b)}
    </div>
    ${news ? `<div class="pr-news">${news}</div>` : ""}
    <p class="pr-source">${b.dateLabel} 주보 기준</p>`;
}
renderPrayerThisWeek();

// ===== 게시된 새 주보(js/bulletins-live.js)가 늦게 오면 — 페이지를 열 때 한 번 그린 곳을 다시 그린다 (2026-10-10) =====
window.addEventListener("bulletins:live", () => {
  WEEKS = sermonWeeks(); active = 0;
  if (sermonDeck) buildDeck();
  renderHomeSermon(); renderHomeBulletin(); renderPrayerThisWeek();
  if (bulletinList) { buildMonthOptions(); renderBulletins(); }
});

// ===== 5-7. 지도 모달 (선교지 등 주소 카드 클릭 시) =====
(function () {
  const modal = document.getElementById("mapModal");
  if (!modal) return;
  const frame = document.getElementById("mapFrame");
  const titleEl = document.getElementById("mapTitle");
  const addrEl = document.getElementById("mapAddr");
  const kakao = document.getElementById("mapKakao");
  function openMap(name, addr) {
    titleEl.textContent = name || "지도";
    addrEl.textContent = addr;
    frame.contentWindow.location.replace("https://www.google.com/maps?q=" + encodeURIComponent(addr) + "&hl=ko&z=15&output=embed");   // src 로 바꾸면 방문 기록이 쌓여 뒤로 가기가 헛돈다
    kakao.href = "https://map.kakao.com/?q=" + encodeURIComponent(addr);
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeMap() { modal.hidden = true; document.body.style.overflow = ""; frame.contentWindow.location.replace("about:blank"); }
  document.querySelectorAll("[data-map]").forEach((el) => {
    el.addEventListener("click", () => openMap(el.dataset.name, el.dataset.map));
  });
  modal.addEventListener("click", (e) => { if (e.target.hasAttribute("data-close")) closeMap(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeMap(); });
})();

// ===== 6. 스크롤 등장 애니메이션 =====
const revealTargets = document.querySelectorAll(
  ".about-intro, .servants, .worship-card, .sermon-nav, .sermon-side, .qt-today, .bulletin-controls, .bulletin-card, .news-item, .mission-card, .location-grid, .entry-card, .home-sermon, .info-card, .roadmap-step, .community-card, .group-card, .story-card, .qna-item, .timeline-item, .region-card, .cta-flow"
);
revealTargets.forEach((el) => el.classList.add("reveal"));

const io = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        entry.target.style.transitionDelay = `${(i % 4) * 0.08}s`;
        entry.target.classList.add("visible");
        io.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.12 }
);
revealTargets.forEach((el) => io.observe(el));

// ===== 7. 김동석 목사 저서 — 책 미리보기 모달 =====
(function () {
  const modal = document.getElementById("bookModal");
  if (!modal) return;
  const box = modal.querySelector(".book-read");
  const openers = [
    document.getElementById("bookPreviewOpen"),
    document.getElementById("bookPreviewOpen2"),
  ].filter(Boolean);

  function open() {
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    if (box) box.scrollTop = 0;
  }
  function close() {
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  openers.forEach((el) => {
    el.addEventListener("click", open);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
    });
  });
  modal.addEventListener("click", (e) => { if (e.target.hasAttribute("data-bclose")) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) close(); });
})();
