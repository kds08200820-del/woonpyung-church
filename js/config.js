/* ============================================================
   운평장로교회 — 외부 서비스 설정
   ============================================================ */

/* --- 푸시 알림(OneSignal) ---
   OneSignal App ID. 비어 있으면 푸시 기능 꺼짐(사이트는 정상). */
window.ONESIGNAL_APP_ID = "a22a1ff9-5a05-4915-b70f-b0c6df6ccd71";

/* --- 회원/로그인/게시판(Supabase) — 로컬/프로덕션 자동 분리 ---
   두 값 모두 공개돼도 안전한 공개키입니다. 실제 보안은 DB의 RLS 정책으로 지킵니다.

   환경 판별: 브라우저에는 NODE_ENV가 없으므로 접속 호스트로 판별합니다.
     · localhost / 127.0.0.1 → development (로컬 Supabase)
     · 그 외 도메인          → production (원격 Supabase)
   window.APP_ENV = "development" | "production" 을 이 스크립트보다 먼저 지정하면 강제 전환됩니다.

   안전장치: 개발(development) 환경인데 URL이 원격(*.supabase.co)이면 즉시 에러로 중단합니다.
   (실수로 로컬 개발 중 프로덕션 DB에 연결하는 것을 차단) */
(function () {
  var host = (location.hostname || "").toLowerCase();
  var isLocal = host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1" || host === "[::1]";
  var env = window.APP_ENV || (isLocal ? "development" : "production");
  window.APP_ENV = env;

  // 로컬: supabase start 기본 데모 키(로컬에서만 동작). 프로덕션: 공개 publishable 키.
  var LOCAL = {
    url: "http://127.0.0.1:54321",
    anon: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlLWRlbW8iLCJpYXQiOjE2NDE3NjkyMDAsImV4cCI6MTc5OTUzNTYwMH0.dc_X5iR_VP_qT0zsiyj_I_OZ2T9FtRU2BBNWN8Bu4GE"
  };
  var PROD = {
    url: "https://cetacttsdwzxjzkyozgd.supabase.co",
    anon: "sb_publishable_qfq4Hvs4tF_1ZIezPoMojg_h6XNw01G"
  };
  var cfg = env === "development" ? LOCAL : PROD;
  window.SUPABASE_URL = cfg.url;
  window.SUPABASE_ANON_KEY = cfg.anon;

  // 안전장치: 개발 환경에서 원격 Supabase 연결 시도 시 중단
  if (env === "development" && /\.supabase\.co/i.test(window.SUPABASE_URL)) {
    throw new Error("[config] 개발 환경(development)에서 원격 Supabase(" + window.SUPABASE_URL + ")로 연결하려 합니다. 로컬(supabase start · http://127.0.0.1:54321)만 사용하세요.");
  }
})();

/* --- 파일 업로드(Cloudflare R2 Worker) ---
   Cloudflare에서 Worker를 배포한 뒤 받은 주소를 넣으세요.
   예: "https://church-files.<계정>.workers.dev"
   비어 있으면 사진/파일 업로드 기능은 자동으로 숨겨집니다(사이트는 정상). */
window.R2_UPLOAD_URL = "https://church-files.kds08200820.workers.dev";

/* --- 재정 API (Apps Script 웹앱) ---
   구글시트(교적·재정) 보안 API의 웹 앱 URL.
   공개돼도 안전: 모든 요청을 Supabase 로그인 토큰으로 서버(Apps Script)가 검증하며,
   본인 헌금은 본인만, 재정관리는 권한자만 접근됩니다.
   비어 있으면 헌금조회·재정관리 메뉴만 "준비 중"으로 표시되고 사이트는 정상 동작합니다. */
window.FINANCE_API_URL = "https://script.google.com/macros/s/AKfycbxdwH46NrPMVvkQHBKbyyfvO2UiuWTB8HarNx9UmcxGJsJR4xn6Ey166SWDMTPbVoQ/exec";

/* --- 연말정산 신청 알림 이메일(FormSubmit) ---
   계정/키 없이 관리자 이메일(kds08200820@gmail.com)로 알림이 발송됩니다(민감정보 제외).
   아래 값은 실제 이메일을 숨기는 FormSubmit '별칭(alias)'으로, 이미 활성화 완료됨.
   비어 있으면 이메일 알림만 꺼지고, 신청·관리자 조회는 정상 동작합니다. */
window.FORMSUBMIT_EMAIL = "a1f1dbcdaacadfa2efd1e9872a575b67";

/* --- 나의 도서관(구글 드라이브 책 목록 Apps Script 웹앱) ---
   apps-script/library-api.gs 를 본인 계정에 배포한 뒤(폴더 ID 입력),
   받은 웹앱 주소(/exec)를 아래에 넣으세요.
   비어 있으면 목회행정 '나의 도서관'은 "설정 필요"로 표시됩니다(사이트는 정상). */
window.LIBRARY_API_URL = "https://script.google.com/macros/s/AKfycbx722xD8hyFTuiESTsRGvZn4n4TiCZ6plK46hoX_GrIoH9B6cT5CUxU42prHiG12SQ6/exec";
/* 책 폴더 ID(또는 이름). 비우면 Apps Script 안의 FOLDER_ID 사용.
   드라이브 폴더 주소 .../folders/XXXX 의 XXXX 부분. */
window.LIBRARY_FOLDER_ID = "1AvTRhMLV1ZSIBTSEEa-SbXKhE8U1V67V";

/* --- 끝난 로그인 열쇠를 새로 받아 보내기 (2026-12-11 담임목사 지시) ---
   한 시간 넘게 지나 페이지를 열면 브라우저에 남은 로그인 열쇠(access_token)가 이미 끝나 있다.
   열쇠를 localStorage 에서 바로 읽어 보내는 화면(js 39개)이 그 열쇠로 묻다가 「JWT expired」로 실패했다.
   여기(모든 페이지가 맨 먼저 싣는 파일)에서 fetch · XMLHttpRequest 를 한 번 감싼다:
   보내려는 요청의 머리글 · 주소 · 글 본문에 끝난 열쇠가 들어 있으면 새 열쇠를 받아 바꿔 끼운 뒤 보낸다.
     · 새 열쇠 받기: auth.js 의 Supabase 클라이언트(window.__sb).auth.getSession() — 끝난 세션이면 스스로 새로 받는다.
       클라이언트가 없는 페이지(인쇄 · 공유 화면)는 refresh_token 으로 직접 받는다. 최대 8초 기다리고, 못 받으면 원래대로 보낸다.
     · 끝나지 않은 열쇠 · 공개 키 · 로그인 서버(/auth/v1/) 요청 · 열쇠 없는 요청은 기다리지 않고 그대로 보낸다.
     · 다른 사람의 열쇠로 바꿔 끼우지 않는다(sub 이 같을 때만).
   되돌리기: 이 블록을 지우면 예전처럼 움직인다. */
(function () {
  if (window.__authFresh || typeof window.fetch !== "function") return;
  var WAIT = 8000, MARGIN = 30, COOL = 30000;   // 끝나기 30초 전부터 끝난 것으로 본다 · 새로 받기에 실패하면 30초 쉬고 다시
  function key() { try { return "sb-" + new URL(window.SUPABASE_URL).hostname.split(".")[0] + "-auth-token"; } catch (e) { return ""; } }
  function readRaw() { try { var raw = localStorage.getItem(key()); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  function stored() { var s = readRaw(); return s && s.currentSession ? s.currentSession : s; }
  function now() { return Math.floor(Date.now() / 1000); }
  function claims(t) {   // 사용자 열쇠(JWT 이고 sub 가 있음)의 내용. 아니면 null
    try {
      var p = String(t || "").split("."); if (p.length !== 3) return null;
      var b = p[1].replace(/-/g, "+").replace(/_/g, "/"); while (b.length % 4) b += "=";
      var o = JSON.parse(decodeURIComponent(escape(atob(b))));
      return o && o.sub ? o : null;
    } catch (e) { return null; }
  }
  function staleSession(s) { var e = Number(s && s.expires_at) || 0; return !!(s && s.access_token && e && e < now() + MARGIN); }
  function staleTok(t) { var c = claims(t); return !!(c && c.exp && Number(c.exp) < now() + MARGIN); }
  function bearerOf(v) { var m = /^\s*Bearer\s+(\S+)/i.exec(v || ""); return m ? m[1] : ""; }
  function authPath(url) { var b = window.SUPABASE_URL || ""; return !!b && String(url).indexOf(b + "/auth/v1/") === 0; }

  // 요청 안의 끝난 열쇠들 — 머리글의 Bearer, 주소 · 글 본문 속 사용자 열쇠(JWT), 저장소의 끝난 열쇠와 같은 글
  var JWT_RE = /eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]+/g;
  function staleIn(url, auth, text) {
    var out = [], b = bearerOf(auth), s = stored();
    function add(t) { if (t && out.indexOf(t) < 0) out.push(t); }
    if (b && staleTok(b)) add(b);
    [String(url), text || ""].forEach(function (str) {
      if (str.indexOf("eyJ") < 0) return;
      (str.match(JWT_RE) || []).forEach(function (t) { if (staleTok(t)) add(t); });
    });
    if (s && staleSession(s)) {
      var t = s.access_token;
      if (b === t || String(url).indexOf(t) >= 0 || (text && text.indexOf(t) >= 0)) add(t);
    }
    return out;
  }
  // 바꿔 끼울 새 열쇠 — 끝나지 않았고, 옛 열쇠와 같은 사람일 때만
  function freshFor(olds) {
    var s = stored(), nt = s && s.access_token;
    if (!nt || staleSession(s) || staleTok(nt) || olds.indexOf(nt) >= 0) return "";
    var who = (claims(nt) || {}).sub || (s.user && s.user.id) || "";
    for (var i = 0; i < olds.length; i++) { var o = (claims(olds[i]) || {}).sub; if (o && who && o !== who) return ""; }
    return nt;
  }
  function swap(str, olds, nt) { str = String(str); for (var i = 0; i < olds.length; i++) str = str.split(olds[i]).join(nt); return str; }

  // 새 열쇠 받기(여러 요청이 함께 기다린다)
  var pending = null, coolUntil = 0;
  function client() { var sb = window.__sb; return sb && sb.auth && typeof sb.auth.getSession === "function" ? sb : null; }
  function sdkComing() { return !!(window.supabase || document.querySelector('script[src*="supabase-js"]')); }
  function selfRefresh() {
    var raw = readRaw(), s = stored();
    if (!s || !s.refresh_token || !window.SUPABASE_URL) return Promise.resolve();
    return _fetch.call(window, window.SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST", headers: { apikey: window.SUPABASE_ANON_KEY || "", "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: s.refresh_token }),
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.access_token) return;
      var cur = stored();
      if (cur && cur.access_token !== s.access_token) return;   // 그사이 다른 곳(로그인 화면 · 다른 탭)이 바꿨다
      var ns = {}, k;
      for (k in s) ns[k] = s[k];
      for (k in d) ns[k] = d[k];
      if (!d.expires_at && d.expires_in) ns.expires_at = now() + Number(d.expires_in);
      localStorage.setItem(key(), JSON.stringify(raw && raw.currentSession ? { currentSession: ns, expiresAt: ns.expires_at } : ns));
    }).catch(function () {});
  }
  function refresh() {
    if (pending) return pending;
    if (Date.now() < coolUntil) return Promise.resolve();
    var t0 = Date.now();
    pending = new Promise(function (resolve) {
      var done = false, timer = setTimeout(finish, WAIT);
      function finish() {
        if (done) return; done = true; clearTimeout(timer); pending = null;
        if (staleSession(stored())) coolUntil = Date.now() + COOL;
        resolve();
      }
      (function step() {
        if (done) return;
        var sb = client();
        if (sb) { Promise.resolve().then(function () { return sb.auth.getSession(); }).then(finish, finish); return; }
        // 페이지를 다 읽었는데 Supabase 클라이언트가 오지 않거나(인쇄 · 공유 화면), 5초 넘게 안 오면 직접 받는다
        if ((document.readyState !== "loading" && !sdkComing()) || Date.now() - t0 > 5000) { selfRefresh().then(finish, finish); return; }
        setTimeout(step, 100);
      })();
    });
    return pending;
  }

  // 머리글 읽기 · 바꾸기 (Headers · 배열 · 보통 객체)
  function getH(h, name) {
    if (!h) return "";
    if (typeof Headers !== "undefined" && h instanceof Headers) return h.get(name) || "";
    if (Array.isArray(h)) { for (var i = 0; i < h.length; i++) if (String(h[i][0]).toLowerCase() === name) return h[i][1]; return ""; }
    for (var k in h) if (k.toLowerCase() === name) return h[k];
    return "";
  }
  function swapH(h, olds, nt) {
    if (typeof Headers !== "undefined" && h instanceof Headers) {
      var n = new Headers(h); n.forEach(function (v, k) { if (k.toLowerCase() === "authorization") n.set(k, swap(v, olds, nt)); }); return n;
    }
    if (Array.isArray(h)) return h.map(function (p) { return String(p[0]).toLowerCase() === "authorization" ? [p[0], swap(p[1], olds, nt)] : p; });
    var o = {}; for (var k in h) o[k] = k.toLowerCase() === "authorization" ? swap(h[k], olds, nt) : h[k];
    return o;
  }
  function formText(fd) { var t = ""; try { fd.forEach(function (v) { if (typeof v === "string") t += v + "\n"; }); } catch (e) {} return t; }

  var _fetch = window.fetch;
  window.fetch = function (input, init) {
    var args = arguments;
    try {
      var isReq = typeof Request !== "undefined" && input instanceof Request;
      var url = isReq ? input.url : String(input && input.href ? input.href : input);
      if (authPath(url)) return _fetch.apply(window, args);
      var h = init && init.headers ? init.headers : (isReq ? input.headers : null);
      var body = init ? init.body : null;
      var isForm = typeof FormData !== "undefined" && body instanceof FormData;
      var isParams = typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams;
      var text = typeof body === "string" ? body : isParams ? body.toString() : isForm ? formText(body) : "";
      var olds = staleIn(url, getH(h, "authorization"), text);
      if (!olds.length) return _fetch.apply(window, args);
      var go = function () {
        var nt = freshFor(olds);
        if (!nt) return _fetch.apply(window, args);
        var ni = {}, k;
        if (init) for (k in init) ni[k] = init[k];
        if (h) ni.headers = swapH(h, olds, nt);
        if (typeof body === "string") ni.body = swap(body, olds, nt);
        else if (isParams) ni.body = new URLSearchParams(swap(body.toString(), olds, nt));
        else if (isForm) { var fd = new FormData(); body.forEach(function (v, k2) { if (typeof v === "string") fd.append(k2, swap(v, olds, nt)); else fd.append(k2, v); }); ni.body = fd; }
        if (isReq) return _fetch.call(window, new Request(input, ni));
        return _fetch.call(window, swap(url, olds, nt), ni);
      };
      if (freshFor(olds)) return go();   // 화면이 옛 열쇠를 붙잡고 있었을 뿐, 새 열쇠는 이미 있다
      return refresh().then(go);
    } catch (e) { return _fetch.apply(window, args); }
  };

  // XMLHttpRequest(파일 올리기 진행 막대): Authorization 을 send 때까지 미뤘다가, 끝난 열쇠면 새로 받아 끼운다
  if (window.XMLHttpRequest && XMLHttpRequest.prototype) {
    var XP = XMLHttpRequest.prototype, _open = XP.open, _setH = XP.setRequestHeader, _send = XP.send;
    XP.open = function (m, u, async) {
      this.__af = { url: String(u), sync: arguments.length > 2 && async === false, auth: null };
      return _open.apply(this, arguments);
    };
    XP.setRequestHeader = function (n, v) {
      var a = this.__af;
      if (a && !a.sync && String(n).toLowerCase() === "authorization" && !authPath(a.url)) { a.auth = [n, v]; return; }
      return _setH.apply(this, arguments);
    };
    XP.send = function (body) {
      var x = this, a = x.__af, args = arguments;
      if (!a || !a.auth) return _send.apply(x, args);
      var n = a.auth[0], v = a.auth[1]; a.auth = null;
      var olds = [];
      try { olds = staleIn(a.url, v, typeof body === "string" ? body : ""); } catch (e) {}
      if (!olds.length) { _setH.call(x, n, v); return _send.apply(x, args); }
      var put = function () {
        var nt = freshFor(olds);
        try { _setH.call(x, n, nt ? swap(v, olds, nt) : v); _send.apply(x, args); } catch (e) {}
      };
      if (freshFor(olds)) return put();
      refresh().then(put);
    };
  }

  window.__authFresh = { version: "20261211jwt1", refresh: refresh, stale: function () { return staleSession(stored()); } };
})();
