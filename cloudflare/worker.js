/****************************************************************
 * 운평장로교회 — 파일 업로드 중계 Worker (Cloudflare Workers + R2)
 * --------------------------------------------------------------
 *  - POST   /upload        로그인 교인이 파일 업로드 → R2 저장 → { url, key } 반환
 *                          (2026-11-25: 웹 페이지 · 스크립트 · 실행 파일은 받지 않음, 관리자 폴더는 관리자 · 재정 권한자만,
 *                           보통 회원은 폴더마다 하루 60개 · 400MB)
 *  - GET    /f/<key>       저장된 파일 보기/다운로드 (공개, 1년 캐시) — 지키는 폴더는 막는다
 *  - POST   /sign-urls     지키는 폴더(교적 사진 · 문서 첨부 · 성도별 자료 · 자료실 · 재정 그림 · 증명서 도장)의
 *                          6시간짜리 서명 주소 발급(데이터베이스 file_access 가 볼 수 있는 사람을 정한다)
 *  - GET    /p/<key>       위 서명 주소로 보기(중간 서버에 남기지 않음)
 *                          (?dl=<파일 이름> 을 붙이면 그 이름으로 내려받기 — 2026-12-11)
 *  - DELETE /f/<key>       본인이 올린 파일 삭제
 *  - POST   /mpu/create · /mpu/part · /mpu/complete · /mpu/abort
 *                          100MB 넘는 파일을 50MB 조각으로 나눠 올리기(관리자 · 재정 권한자, 한 파일 최대 5GB — 2026-12-11 교사자료실)
 *  - GET    /version       배포 판 번호(WORKER_VERSION) — 배포본이 저장소와 같은 판인지 확인용
 *
 *  - POST   /qt-audio-list       QT 낭독 음원 목록      (관리자)
 *  - POST   /qt-audio-delete     QT 낭독 음원 삭제      (관리자, x-qt-name)
 *  - POST   /bible-audio-list    성경읽기 음원 목록      (관리자)
 *  - POST   /bible-audio-delete  성경읽기 음원 삭제      (관리자, x-bible-name)
 *  - POST   /book-audio-list     오디오북 음원 목록      (관리자)
 *  - POST   /book-audio-delete   오디오북 음원 삭제      (관리자, x-book-name)
 *    목회행정 대시보드의 "AI 음성 생성"·"성경 음원 관리"·"오디오북 음원 관리" 카드가 쓴다.
 *    성경은 1189장이라 R2 목록 한도(1회 1000개)를 넘으므로 이어받아 모두 가져온다.
 *
 *  - POST   /admin-temp-password 임시 비밀번호 발급     (담임목사=최고 관리자 전용)
 *    이메일 가입 성도가 비밀번호를 잊고 재설정 메일도 받기 어려울 때,
 *    담임목사가 임시 비밀번호를 만들어 전화·문자로 직접 전달한다.
 *    Settings → Variables and Secrets 에 Secret 2개 추가 필요:
 *         SUPABASE_SERVICE_ROLE_KEY = (Supabase → Settings → API 의 service_role 키)
 *         SUPER_ADMIN_EMAIL         = (담임목사 로그인 이메일)
 *    미설정 시 이 기능만 막히고 나머지는 정상 동작한다.
 *
 *  - POST   /book-audio-url      오디오북 재생 열쇠 발급 (정회원/관리자)
 *  - GET    /book-audio/<이름>    오디오북 재생          (열쇠 서명 확인 · Range 지원)
 *    책 «레위기에서 만난 예수 그리스도»는 판매 중인 책이라 음원을 공개하면 안 된다.
 *    그래서 오디오북만은 공개 경로(/f/)로 내보내지 않는다. 정회원임을 확인한 뒤
 *    짧은 기간(6시간)만 유효한 서명을 발급하고, 그 서명이 붙은 주소로만 들려준다.
 *    (주소에 개인정보를 담지 않는다 — 파일 이름과 만료 시각에 대한 서명뿐이다)
 *    Settings → Variables and Secrets 에 Secret 추가 필요:
 *         BOOK_AUDIO_SECRET  = (충분히 긴 무작위 문자열)
 *    미설정 시 오디오북 재생만 막히고 나머지 기능은 정상 동작한다.
 *
 *  - POST   /hymn-mr-audio       새찬송가 반주(MR) 올리기 (관리자·무인 워커, x-hymn-name: 305_orch.m4a)
 *  - POST   /hymn-mr-list        새찬송가 반주 목록      (관리자)
 *  - POST   /hymn-mr-url         반주 재생 열쇠 발급      (로그인한 성도, body {no:305}) — 노래방 가사(NNN_lyrics.json)도 같은 열쇠로
 *  - GET    /hymn-mr/<이름>       반주 재생               (열쇠 서명 확인 · Range 지원)
 *  - GET    /hymn-mr-have        반주가 준비된 장 번호 목록(공개, 번호만)
 *  - POST   /hymn-mr-review      '확인 필요' 반주 검토 목록 + 판단 (관리자) — 교회 PC 가 review_NNN_* 로 올린 것
 *  - POST   /hymn-mr-judge       검토 판단 {no, verdict: ok|fix|hold, note} (관리자) — ok 면 정식 자리(NNN_*)로 옮긴다
 *    새찬송가 악보·편곡은 한국찬송가공회 저작물이라 반주를 공개하지 않는다(2026-11-13 담임목사: 로그인한 성도만).
 *    오디오북과 같은 방법 — 공개 경로(/f/)로 내보내지 않고, 6시간짜리 서명 주소로만 들려준다.
 *    서명 비밀키는 오디오북의 BOOK_AUDIO_SECRET 을 함께 쓴다(서명 문자열에 "hymn:" 을 붙여 구분).
 *
 *  ▼ 대시보드 설정(코드에 비밀키 안 넣음)
 *    1) R2 버킷 생성 (예: church-uploads)
 *    2) 이 Worker 생성 후 이 코드 붙여넣기
 *    3) Settings → Variables and Secrets 에 일반 변수 2개 추가
 *         SUPABASE_URL       = https://cetacttsdwzxjzkyozgd.supabase.co
 *         SUPABASE_ANON_KEY  = sb_publishable_qfq4Hvs4tF_1ZIezPoMojg_h6XNw01G
 *    4) Settings → Bindings → R2 bucket 추가
 *         변수 이름(Variable name) = BUCKET   ← 반드시 이 이름
 *         버킷 = 위에서 만든 church-uploads
 *    5) 배포(Deploy) 후 Worker 주소(...workers.dev)를 js/config.js 의
 *       window.R2_UPLOAD_URL 에 넣기
 *
 *  ▼ (선택) 무인 워커 업로드 — 주일 자료 자동 생성용
 *    tools/worship_worker.py 는 사람 로그인 없이 도는 프로그램이라
 *    사용자 토큰을 만들 수 없다. 그 경우에만 쓰는 전용 비밀키를 둔다.
 *      Settings → Variables and Secrets 에 Secret 추가
 *         WORKER_UPLOAD_KEY  = (충분히 긴 무작위 문자열)
 *    같은 값을 워커 PC 환경변수 WORKER_UPLOAD_KEY 에도 넣는다.
 *    이 키는 업로드만 허용하며 삭제에는 쓸 수 없다. 미설정 시 무인 업로드는 막힌다.
 ****************************************************************/

// 업로드를 허용할 출처(우리 홈페이지)
const ALLOW_ORIGINS = [
  "https://k-logos.com",
  "https://www.k-logos.com",
  "https://kds08200820-del.github.io",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  // 이 저장소의 로컬 미리보기 서버(.claude/launch.json 의 church-static)
  "http://localhost:8099",
  "http://127.0.0.1:8099",
];
// 배포 판 번호 — 고쳐 올릴 때마다 올린다. GET /version 으로 배포본이 어느 판인지 본다(2026-11-25)
const WORKER_VERSION = "20261211tr1";
const MAX_BYTES = 100 * 1024 * 1024; // 1건 최대 100MB (Cloudflare 무료 플랜 요청 본문 상한)
const MPU_MAX_BYTES = 5 * 1024 * 1024 * 1024; // 나눠 올리기(/mpu/) 한 파일 최대 5GB (2026-12-11)

function corsHeaders(req) {
  const origin = req.headers.get("Origin") || "";
  const allow = ALLOW_ORIGINS.includes(origin) ? origin : ALLOW_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    // x-worker-key 는 일부러 뺀다 — 브라우저에서 쓰라고 만든 키가 아니다.
    "Access-Control-Allow-Headers": "authorization, content-type, x-filename, x-folder, x-qt-name, x-bible-name, x-book-name, x-hymn-name",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(obj, status, req) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(req) },
  });
}

// Supabase 토큰으로 로그인 사용자 확인
async function verifyUser(token, env) {
  if (!token || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
  try {
    const r = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token },
    });
    if (!r.ok) return null;
    const u = await r.json();
    return u && u.id ? u : null;
  } catch (e) {
    return null;
  }
}

// 무인 워커 확인 — 길이가 같을 때만 비교하고, 자리마다 XOR 을 누적해
// 앞부분만 맞춰가며 키를 알아내는 시도(타이밍 공격)를 막는다.
function isWorkerKey(req, env) {
  const want = env.WORKER_UPLOAD_KEY || "";
  const got = req.headers.get("x-worker-key") || "";
  if (!want || want.length < 24 || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

// 관리자인지 확인 — admins 테이블에 자기 행이 보이는지로 판단한다.
// (admins_select_self 정책 덕분에 본인 행은 본인 토큰으로 읽을 수 있다)
async function isAdmin(user, token, env) {
  try {
    const r = await fetch(
      env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/admins?select=uid&uid=eq." + user.id,
      { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token } }
    );
    if (!r.ok) return false;
    const rows = await r.json();
    return Array.isArray(rows) && rows.length > 0;
  } catch (e) {
    return false;
  }
}

// 재정 청원 영수증 폴더 — 공개 /f/ 로 나가지 않는다(청원자 본인 · 재정 권한자만, 서명 주소로).
const RCPT_PREFIX = "fin-receipts/";
// 재정 권한자인지 — 데이터베이스 함수 can_access_finance() 를 본인 토큰으로 부른다.
async function canFinance(token, env) {
  try {
    const r = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/can_access_finance", {
      method: "POST",
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: "{}",
    });
    if (!r.ok) return false;
    return (await r.json()) === true;
  } catch (e) {
    return false;
  }
}

// 정회원인지 확인 — member_links 의 본인 행을 본인 토큰으로 읽어 판단한다.
// (member_links_select 정책 덕분에 본인 행은 본인 토큰으로 읽을 수 있다)
async function isFullMember(user, token, env) {
  try {
    const r = await fetch(
      env.SUPABASE_URL.replace(/\/$/, "") +
        "/rest/v1/member_links?select=member_status&user_id=eq." + user.id,
      { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token } }
    );
    if (!r.ok) return false;
    const rows = await r.json();
    return Array.isArray(rows) && rows[0] && rows[0].member_status === "정회원";
  } catch (e) {
    return false;
  }
}

// ── 오디오북 재생 열쇠(서명) ──────────────────────────────────
// 파일 이름 + 만료 시각에 대한 HMAC. 주소에 개인정보를 담지 않으면서도
// 정회원 확인을 거친 사람만 그 주소를 만들 수 있게 한다.
function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function bookSign(name, exp, env) {
  const secret = env.BOOK_AUDIO_SECRET || "";
  if (!secret || secret.length < 24) return null;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const mac = await crypto.subtle.sign(
    "HMAC", key, new TextEncoder().encode(`${name}|${exp}`)
  );
  return hex(mac).slice(0, 40);
}
// 자리마다 XOR 을 누적해 앞부분만 맞춰가며 서명을 알아내는 시도를 막는다.
function sameSig(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// 음원 관리 대상. 대시보드의 음원 카드들이 이 경로들을 부른다.
const AUDIO_ROUTES = {
  "/qt-audio-list": { prefix: "tts/", del: false },
  "/qt-audio-delete": { prefix: "tts/", del: true, nameHeader: "x-qt-name" },
  "/bible-audio-list": { prefix: "bible/", del: false },
  "/bible-audio-delete": { prefix: "bible/", del: true, nameHeader: "x-bible-name" },
  "/book-audio-list": { prefix: "audiobook/", del: false },
  "/book-audio-delete": { prefix: "audiobook/", del: true, nameHeader: "x-book-name" },
  "/hymn-mr-list": { prefix: "hymnmr/", del: false },
};

// 오디오북 저장 위치. 공개 /f/ 로 나가지 않는 유일한 폴더다.
const BOOK_PREFIX = "audiobook/";
const BOOK_TICKET_SEC = 6 * 60 * 60; // 재생 열쇠 유효 시간(6시간)
// 새찬송가 반주(MR). 로그인한 성도만 — 공개 /f/ 로 나가지 않는다.
const HYMN_PREFIX = "hymnmr/";

// 음원 업로드 대상. 교회PC의 무인 스크립트가 '이름을 지정해' 올린다.
//   · /upload 는 키를 <folder>/<owner>/<시각>-<난수> 로 만들기 때문에 쓸 수 없다.
//     홈페이지는 tts/qt-<날짜>-<지문>.wav 라는 정확한 이름으로 음성을 찾는다.
//   · 교회PC qt_tts_daily.mjs → POST /qt-audio (x-qt-name 헤더에 파일 이름)
const AUDIO_UPLOAD_ROUTES = {
  "/qt-audio": { prefix: "tts/", nameHeader: "x-qt-name" },
  "/bible-audio": { prefix: "bible/", nameHeader: "x-bible-name" },
  "/book-audio": { prefix: BOOK_PREFIX, nameHeader: "x-book-name" },
  "/hymn-mr-audio": { prefix: HYMN_PREFIX, nameHeader: "x-hymn-name" },
};

// R2 목록은 한 번에 1000개까지만 온다. 성경은 1189장이라 반드시 이어받아야 한다.
async function listAll(bucket, prefix) {
  const out = [];
  let cursor;
  for (let guard = 0; guard < 20; guard++) {
    const page = await bucket.list({ prefix, limit: 1000, cursor });
    for (const o of page.objects) {
      out.push({
        name: o.key.slice(prefix.length),
        size: o.size,
        created_at: o.uploaded ? new Date(o.uploaded).toISOString() : null,
      });
    }
    if (!page.truncated) break;
    cursor = page.cursor;
  }
  return out;
}

function rand() {
  return Math.random().toString(36).slice(2, 10);
}

function safeExt(name) {
  const m = String(name || "").toLowerCase().match(/\.[a-z0-9]{1,8}$/);
  return m ? m[0] : "";
}

// ── 지켜야 하는 폴더 (2026-11-25) ─────────────────────────────
//   교적 사진 · 문서 첨부 · 성도별 자료 · 자료실 · 재정 그림(영수증 그림 · 직인 · 고유번호증) · 증명서 도장.
//   공개 경로 /f/ 로 내보내지 않는다. /sign-urls 가 볼 수 있는 사람인지 데이터베이스(file_access)에 물어
//   6시간짜리 서명 주소(/p/…)를 내준다. 폴더 이름은 올릴 때 '/' 가 빠진 모양이다(affairs/documents → affairsdocuments).
const PROTECTED_FOLDERS = {
  gyojeok: 1, financereceipt: 1, churchseal: 1, affairsdocuments: 1, archive: 1, resources: 1,
};
function isProtectedKey(key) {
  return !!PROTECTED_FOLDERS[String(key || "").split("/")[0]];
}
// 관리자 · 재정 권한자만 올리는 폴더 = 지키는 폴더(화면에서도 이들만 올린다). 무인 워커 키는 예전처럼 올릴 수 있다.
const STAFF_FOLDERS = PROTECTED_FOLDERS;
// 어느 폴더에도 받지 않는 형식 — 웹 페이지 · 스크립트 · 실행 파일(교회 주소로 남을 속이는 데 쓰일 수 있다)
const BLOCKED_EXT = new Set([
  ".html", ".htm", ".xhtml", ".shtml", ".svg", ".svgz", ".xml", ".js", ".mjs", ".hta", ".php",
  ".exe", ".msi", ".bat", ".cmd", ".com", ".scr", ".ps1", ".vbs", ".vbe", ".wsf", ".jar", ".apk", ".dll", ".sh", ".lnk", ".reg",
]);
function blockedType(ext, ct) {
  if (BLOCKED_EXT.has(ext)) return true;
  return /(text\/html|xhtml|image\/svg|javascript|ecmascript|application\/xml|text\/xml|x-msdownload|x-msdos|x-sh\b)/i.test(ct || "");
}
// 보통 회원의 하루 한도(폴더마다, 한국 시간 하루) — 관리자 · 재정 권한자 · 무인 워커는 한도 없음
const DAY_MAX_FILES = 60;
const DAY_MAX_BYTES = 400 * 1024 * 1024;
function kstDayStartMs() {
  const KST = 9 * 3600 * 1000;
  return Math.floor((Date.now() + KST) / 86400000) * 86400000 - KST;
}
async function todayUsage(bucket, folder, owner) {
  const prefix = `${folder}/${owner}/`;
  const startAfter = prefix + String(kstDayStartMs());   // 키 = folder/owner/<13자리 시각>-… 이라 글자 순서 = 시간 순서
  let n = 0, bytes = 0, cursor;
  for (let i = 0; i < 5; i++) {
    const r = await bucket.list({ prefix, startAfter, cursor, limit: 1000 });
    for (const o of r.objects || []) { n++; bytes += o.size || 0; }
    if (!r.truncated) break;
    cursor = r.cursor;
  }
  return { n, bytes };
}
// 받은 파일을 내보낼 때: 웹 페이지처럼 열리는 형식은 내려받기로만
function safeServeHeaders(h) {
  h.set("X-Content-Type-Options", "nosniff");
  const ct = h.get("Content-Type") || "";
  if (/(text\/html|application\/xhtml|image\/svg|javascript|ecmascript|^\s*application\/xml|^\s*text\/xml|\+xml)/i.test(ct)) {
    h.set("Content-Type", "application/octet-stream");
    h.set("Content-Disposition", "attachment");
  }
}
// 데이터베이스에 묻는다: 이 사람이 이 파일들을 볼 수 있는가(file_access — 본인 토큰으로)
async function fileAccess(keys, token, env) {
  try {
    const r = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/file_access", {
      method: "POST",
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ p_keys: keys }),
    });
    if (!r.ok) return [];
    const out = await r.json();
    return Array.isArray(out) ? out.map(String) : [];
  } catch (e) {
    return [];
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);

    if (req.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders(req) });
    }

    // ----- 배포 판 번호(공개 — 판 번호만) -----
    if (req.method === "GET" && url.pathname === "/version") {
      return json({ ok: true, version: WORKER_VERSION }, 200, req);
    }

    // ----- 오디오북 재생 (열쇠 서명 확인 · Range 지원) -----
    // 로그인 헤더를 붙일 수 없는 <audio> 태그가 부르는 자리라, 로그인 대신
    // 아래 /book-audio-url 이 발급한 짧은 서명으로 확인한다.
    const isHymnGet = req.method === "GET" && url.pathname.startsWith("/hymn-mr/");
    if (req.method === "GET" && (url.pathname.startsWith("/book-audio/") || isHymnGet)) {
      const name = decodeURIComponent(url.pathname.slice((isHymnGet ? "/hymn-mr/" : "/book-audio/").length));
      const exp = parseInt(url.searchParams.get("e") || "0", 10);
      const sig = url.searchParams.get("s") || "";
      if (!name || name.includes("/") || name.includes("..")) {
        return json({ error: "파일 이름이 올바르지 않습니다." }, 400, req);
      }
      if (!exp || exp * 1000 < Date.now()) {
        return json({ error: "재생 시간이 만료되었습니다. 새로고침 후 다시 들어 주세요." }, 401, req);
      }
      const want = await bookSign((isHymnGet ? "hymn:" : "") + name, exp, env);
      if (!want || !sameSig(want, sig)) {
        return json({ error: "재생 권한을 확인할 수 없습니다." }, 403, req);
      }
      const obj = await env.BUCKET.get((isHymnGet ? HYMN_PREFIX : BOOK_PREFIX) + name, { range: req.headers, onlyIf: req.headers });
      if (!obj) return new Response("Not found", { status: 404, headers: corsHeaders(req) });
      const h = new Headers(corsHeaders(req));
      obj.writeHttpMetadata(h);
      h.set("etag", obj.httpEtag);
      h.set("Accept-Ranges", "bytes");
      // 정회원에게만 들려주는 파일이라 중간 서버(CDN·회사망)에 남지 않게 한다.
      h.set("Cache-Control", "private, max-age=3600");
      // 206(부분 응답)은 브라우저가 Range 를 실제로 요청했을 때만 준다.
      // (R2 는 Range 가 없어도 obj.range 를 채워 주므로 헤더로 판단해야 한다)
      const asked = req.headers.get("range") !== null;
      let status = obj.body ? 200 : 304;
      if (obj.body && asked && obj.range && typeof obj.range.offset === "number" && typeof obj.range.length === "number") {
        const start = obj.range.offset;
        const end = start + obj.range.length - 1;
        h.set("Content-Range", `bytes ${start}-${end}/${obj.size}`);
        h.set("Content-Length", String(obj.range.length));
        status = 206;
      } else if (obj.body) {
        h.set("Content-Length", String(obj.size));
      }
      return new Response(obj.body, { status, headers: h });
    }

    // ----- 재정 청원 영수증 보기 (2026-11-24: 청원자와 재정 담당자만) -----
    //   /fin-rcpt-urls 가 발급한 6시간짜리 서명으로만 연다. 공개 /f/ 로는 막는다.
    if (req.method === "GET" && url.pathname.startsWith("/fin-rcpt/")) {
      const key = decodeURIComponent(url.pathname.slice("/fin-rcpt/".length));
      const exp = parseInt(url.searchParams.get("e") || "0", 10);
      const sig = url.searchParams.get("s") || "";
      if (!key.startsWith(RCPT_PREFIX) || key.includes("..")) return json({ error: "파일 이름이 올바르지 않습니다." }, 400, req);
      if (!exp || exp * 1000 < Date.now()) return json({ error: "보기 시간이 지났습니다. 화면을 새로고침해 주세요." }, 401, req);
      const want = await bookSign("rcpt:" + key, exp, env);
      if (!want || !sameSig(want, sig)) return json({ error: "영수증을 볼 권한을 확인할 수 없습니다." }, 403, req);
      const obj = await env.BUCKET.get(key);
      if (!obj) return new Response("Not found", { status: 404, headers: corsHeaders(req) });
      const h = new Headers(corsHeaders(req));
      obj.writeHttpMetadata(h);
      h.set("etag", obj.httpEtag);
      h.set("Cache-Control", "private, max-age=3600");   // 중간 서버(CDN)에 남기지 않는다
      h.set("Content-Length", String(obj.size));
      return new Response(obj.body, { status: 200, headers: h });
    }

    // ----- 지키는 폴더의 파일 보기 (2026-11-25: /sign-urls 가 발급한 6시간짜리 서명으로만) -----
    if (req.method === "GET" && url.pathname.startsWith("/p/")) {
      let key = "";
      try { key = decodeURIComponent(url.pathname.slice(3)); } catch (e) { key = ""; }
      const exp = parseInt(url.searchParams.get("e") || "0", 10);
      const sig = url.searchParams.get("s") || "";
      if (!key || key.includes("..") || !isProtectedKey(key)) return json({ error: "파일 이름이 올바르지 않습니다." }, 400, req);
      if (!exp || exp * 1000 < Date.now()) return json({ error: "보기 시간이 지났습니다. 화면을 새로고침해 주세요." }, 401, req);
      const want = await bookSign("p:" + key, exp, env);
      if (!want || !sameSig(want, sig)) return json({ error: "이 파일을 볼 권한을 확인할 수 없습니다." }, 403, req);
      const obj = await env.BUCKET.get(key, { range: req.headers, onlyIf: req.headers });
      if (!obj) return new Response("Not found", { status: 404, headers: corsHeaders(req) });
      const h = new Headers(corsHeaders(req));
      obj.writeHttpMetadata(h);
      h.set("etag", obj.httpEtag);
      h.set("Accept-Ranges", "bytes");
      h.set("Cache-Control", "private, max-age=3600");   // 중간 서버(CDN)에 남기지 않는다
      safeServeHeaders(h);
      // ?dl=<파일 이름> 이면 그 이름으로 내려받기(2026-12-11 교사자료실 — 큰 영상을 화면 메모리에 담지 않고 바로 받게)
      const dlName = (url.searchParams.get("dl") || "").replace(/[\u0000-\u001f\u007f"\\/]/g, "_").slice(0, 200);
      if (dlName) {
        const ascii = dlName.replace(/[^\x20-\x7e]/g, "_");
        const star = encodeURIComponent(dlName).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
        h.set("Content-Disposition", `attachment; filename="${ascii}"; filename*=UTF-8''${star}`);
      }
      const asked = req.headers.get("range") !== null;
      let status = obj.body ? 200 : 304;
      if (obj.body && asked && obj.range && typeof obj.range.offset === "number" && typeof obj.range.length === "number") {
        const start = obj.range.offset;
        h.set("Content-Range", `bytes ${start}-${start + obj.range.length - 1}/${obj.size}`);
        h.set("Content-Length", String(obj.range.length));
        status = 206;
      } else if (obj.body) {
        h.set("Content-Length", String(obj.size));
      }
      return new Response(obj.body, { status, headers: h });
    }

    // ----- 새찬송가 반주가 준비된 장 번호 목록 (공개 — 번호만, 소리는 없음) -----
    if (req.method === "GET" && url.pathname === "/hymn-mr-have") {
      const nos = [...new Set((await listAll(env.BUCKET, HYMN_PREFIX))
        .map((f) => parseInt(f.name, 10)).filter((n) => n >= 1 && n <= 645))].sort((x, y) => x - y);
      const h = new Headers(corsHeaders(req));
      h.set("Content-Type", "application/json; charset=utf-8");
      h.set("Cache-Control", "public, max-age=600");
      return new Response(JSON.stringify({ nos }), { status: 200, headers: h });
    }

    // ----- 파일 보기/다운로드 (공개, Range 지원) -----
    //   Range 를 못 받으면 QT 낭독·오디오북 미리듣기 등에서 '이어 듣기'로 저장해 둔
    //   지점으로 이동(seek)이 안 된다(브라우저가 seekable을 [0,0]으로 봄) — /book-audio/ 와 동일한 처리.
    if (req.method === "GET" && url.pathname.startsWith("/f/")) {
      const key = decodeURIComponent(url.pathname.slice(3));
      // 오디오북은 판매 중인 책이라 공개 경로로 내보내지 않는다.
      if (key.startsWith(BOOK_PREFIX)) {
        return json({ error: "오디오북은 정회원 로그인 후 들을 수 있습니다." }, 403, req);
      }
      if (key.startsWith(HYMN_PREFIX)) {
        return json({ error: "찬송가 반주는 로그인한 성도만 들을 수 있습니다." }, 403, req);
      }
      if (key.startsWith(RCPT_PREFIX)) {
        return json({ error: "영수증은 청원자와 재정 담당자만 볼 수 있습니다. 재정 청원 · 재정관리 화면에서 보세요." }, 403, req);
      }
      if (isProtectedKey(key)) {
        return json({ error: "이 파일은 로그인한 뒤 홈페이지 화면에서 열 수 있습니다." }, 403, req);
      }
      const obj = await env.BUCKET.get(key, { range: req.headers, onlyIf: req.headers });
      if (!obj) return new Response("Not found", { status: 404, headers: corsHeaders(req) });
      const h = new Headers(corsHeaders(req));
      obj.writeHttpMetadata(h);
      h.set("etag", obj.httpEtag);
      h.set("Cache-Control", "public, max-age=31536000, immutable");
      h.set("Accept-Ranges", "bytes");
      safeServeHeaders(h);
      // 206(부분 응답)은 브라우저가 Range 를 실제로 요청했을 때만 준다.
      // (R2 는 Range 가 없어도 obj.range 를 채워 주므로 헤더로 판단해야 한다)
      const asked = req.headers.get("range") !== null;
      let status = obj.body ? 200 : 304;
      if (obj.body && asked && obj.range && typeof obj.range.offset === "number" && typeof obj.range.length === "number") {
        const start = obj.range.offset;
        const end = start + obj.range.length - 1;
        h.set("Content-Range", `bytes ${start}-${end}/${obj.size}`);
        h.set("Content-Length", String(obj.range.length));
        status = 206;
      } else if (obj.body) {
        h.set("Content-Length", String(obj.size));
      }
      return new Response(obj.body, { status, headers: h });
    }

    // ----- 여기부터는 로그인(또는 무인 워커 키) 필요 -----
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const user = await verifyUser(token, env);
    const isWorker = !user && isWorkerKey(req, env);
    if (!user && !isWorker) return json({ error: "로그인이 필요합니다. 다시 로그인 후 시도해 주세요." }, 401, req);

    // ----- 오디오북 재생 열쇠 발급 (정회원 또는 관리자) -----
    // 한 번 부르면 요청한 파일들에 대한 서명을 한꺼번에 돌려준다(챕터마다 왕복하지 않게).
    if (req.method === "POST" && url.pathname === "/book-audio-url") {
      if (!user) return json({ error: "로그인이 필요합니다." }, 401, req);
      if (!env.BOOK_AUDIO_SECRET || env.BOOK_AUDIO_SECRET.length < 24) {
        return json({ error: "오디오북 설정이 아직 끝나지 않았습니다(관리자 문의)." }, 503, req);
      }
      const ok = (await isFullMember(user, token, env)) || (await isAdmin(user, token, env));
      if (!ok) {
        return json({ error: "정회원만 들을 수 있습니다.", reason: "not-member" }, 403, req);
      }
      let names = [];
      try {
        const body = await req.json();
        names = Array.isArray(body && body.names) ? body.names : [];
      } catch (e) {}
      names = names
        .filter((n) => typeof n === "string" && n && !n.includes("/") && !n.includes("..") && n.length <= 200)
        .slice(0, 200);
      if (!names.length) return json({ error: "재생할 파일이 없습니다." }, 400, req);
      // 실제로 올라와 있는 장에만 서명을 준다 — 홈페이지가 '아직 없는 장'을 따로
      // 확인하러 다시 오지 않아도 되고, 없는 파일로 재생을 시도하지도 않는다.
      const have = new Set((await listAll(env.BUCKET, BOOK_PREFIX)).map((f) => f.name));
      const exp = Math.floor(Date.now() / 1000) + BOOK_TICKET_SEC;
      const files = {};
      for (const n of names) if (have.has(n)) files[n] = await bookSign(n, exp, env);
      return json({ ok: true, exp, base: `${url.origin}/book-audio/`, files }, 200, req);
    }

    // ----- 새찬송가 반주 재생 열쇠 (로그인한 성도) -----
    // body {no: 305} → 그 장의 오케스트라·피아노 반주 중 올라와 있는 것에 서명을 준다.
    if (req.method === "POST" && url.pathname === "/hymn-mr-url") {
      if (!user) return json({ error: "로그인한 성도만 들을 수 있습니다." }, 401, req);
      if (!env.BOOK_AUDIO_SECRET || env.BOOK_AUDIO_SECRET.length < 24) {
        return json({ error: "반주 설정이 아직 끝나지 않았습니다(관리자 문의)." }, 503, req);
      }
      let no = 0, review = false;
      try { const b = await req.json(); no = parseInt(b.no, 10) || 0; review = !!b.review; } catch (e) {}
      if (!(no >= 1 && no <= 645)) return json({ error: "장 번호가 올바르지 않습니다." }, 400, req);
      // 검토용(확인 필요) 반주는 관리자만
      if (review && !(await isAdmin(user, token, env))) return json({ error: "관리자만 들을 수 있습니다." }, 403, req);
      const pad = (review ? "review_" : "") + String(no).padStart(3, "0");
      const exp = Math.floor(Date.now() / 1000) + BOOK_TICKET_SEC;
      const files = {};
      for (const kind of ["orch", "piano", "lyrics"]) {
        const n = kind === "lyrics" ? `${pad}_lyrics.json` : `${pad}_${kind}.m4a`;
        if (await env.BUCKET.head(HYMN_PREFIX + n)) files[kind] = `${url.origin}/hymn-mr/${n}?e=${exp}&s=${await bookSign("hymn:" + n, exp, env)}`;
      }
      return json({ ok: true, no, exp, files }, 200, req);
    }

    // ----- 새찬송가 반주 검토(확인 필요 장) — 관리자 -----
    // 교회 PC 가 자동 대조에서 걸린 장을 review_NNN_{orch,piano}.m4a·_lyrics.json·_info.json 으로 올린다(공개 목록에는 안 나옴).
    // 판단은 hymnmr/_verdicts.json 에 둔다. 교회 PC 도 같은 관리자 로그인으로 판단을 읽어 간다.
    if (req.method === "POST" && (url.pathname === "/hymn-mr-review" || url.pathname === "/hymn-mr-judge")) {
      if (!user || !(await isAdmin(user, token, env))) return json({ error: "관리자만 사용할 수 있습니다." }, 403, req);
      const VK = HYMN_PREFIX + "_verdicts.json";
      const vobj = await env.BUCKET.get(VK);
      let verdicts = {};
      if (vobj) { try { verdicts = JSON.parse(await vobj.text()) || {}; } catch (e) { verdicts = {}; } }
      if (url.pathname === "/hymn-mr-review") {
        const names = (await listAll(env.BUCKET, HYMN_PREFIX)).map((f) => f.name).filter((n) => n.startsWith("review_"));
        const byNo = {};
        for (const n of names) {
          const m = /^review_(\d{3})_(orch|piano|lyrics|info)\./.exec(n);
          if (m) (byNo[+m[1]] = byNo[+m[1]] || {})[m[2]] = true;
        }
        const items = [];
        for (const no of Object.keys(byNo).map(Number).sort((a, b) => a - b)) {
          let info = null;
          if (byNo[no].info) {
            const o = await env.BUCKET.get(HYMN_PREFIX + "review_" + String(no).padStart(3, "0") + "_info.json");
            if (o) { try { info = JSON.parse(await o.text()); } catch (e) {} }
          }
          items.push({ no, has: byNo[no], info, verdict: verdicts[no] || null });
        }
        for (const k of Object.keys(verdicts)) if (!byNo[+k]) items.push({ no: +k, has: {}, info: null, verdict: verdicts[k] });   // 승인되어 옮겨진 장
        return json({ ok: true, items }, 200, req);
      }
      let b = {};
      try { b = await req.json(); } catch (e) {}
      const no = parseInt(b.no, 10) || 0, verdict = String(b.verdict || "");
      if (!(no >= 1 && no <= 645) || !["ok", "fix", "hold"].includes(verdict)) return json({ error: "장 번호나 판단이 올바르지 않습니다." }, 400, req);
      const pad = String(no).padStart(3, "0");
      if (verdict === "ok") {                          // 정식 자리로 옮긴다(복사 후 검토용 지움)
        const moved = [];
        for (const k of ["orch.m4a", "piano.m4a", "lyrics.json"]) {
          const o = await env.BUCKET.get(HYMN_PREFIX + "review_" + pad + "_" + k);
          if (!o) continue;
          await env.BUCKET.put(HYMN_PREFIX + pad + "_" + k, await o.arrayBuffer(), { httpMetadata: o.httpMetadata });   // 한 장 5MB 안팎 — 통째로 옮긴다
          moved.push(k);
        }
        if (!moved.some((k) => k.endsWith(".m4a"))) return json({ error: "검토용 반주 파일이 없습니다." }, 404, req);
        for (const k of ["orch.m4a", "piano.m4a", "lyrics.json", "info.json"]) await env.BUCKET.delete(HYMN_PREFIX + "review_" + pad + "_" + k);
      }
      verdicts[no] = { verdict, note: String(b.note || "").slice(0, 1000), at: new Date().toISOString(), by: user.email || user.id };
      await env.BUCKET.put(VK, JSON.stringify(verdicts), { httpMetadata: { contentType: "application/json" } });
      return json({ ok: true, no, verdict: verdicts[no] }, 200, req);
    }

    // ----- 임시 비밀번호 발급 (담임목사=최고 관리자 전용) -----
    // 이메일 가입 성도가 비밀번호를 잊었을 때 담임목사가 임시 비밀번호를 만들어 준다.
    // 카카오 가입 계정(비밀번호 없음)과 다른 관리자 계정은 대상이 아니다.
    if (req.method === "POST" && url.pathname === "/admin-temp-password") {
      if (!user) return json({ error: "로그인이 필요합니다." }, 401, req);
      const svc = env.SUPABASE_SERVICE_ROLE_KEY || "";
      const superEmail = String(env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
      if (!svc || !superEmail) {
        return json({ error: "임시 비밀번호 기능 설정이 아직 끝나지 않았습니다(Cloudflare Secret 필요 — 설정가이드 참고)." }, 503, req);
      }
      if (String(user.email || "").toLowerCase() !== superEmail || !(await isAdmin(user, token, env))) {
        return json({ error: "담임목사(최고 관리자)만 사용할 수 있습니다." }, 403, req);
      }
      let email = "";
      try { email = String(((await req.json()) || {}).email || "").trim().toLowerCase(); } catch (e) {}
      if (!email || !email.includes("@") || email.length > 200) {
        return json({ error: "성도의 가입 이메일을 입력해 주세요." }, 400, req);
      }
      const base = env.SUPABASE_URL.replace(/\/$/, "");
      const sh = { apikey: svc, Authorization: "Bearer " + svc, "Content-Type": "application/json" };
      // 이메일로 계정 찾기 (가입 시 만들어지는 profiles 기준)
      const pr = await fetch(base + "/rest/v1/profiles?select=id,name,email&email=eq." + encodeURIComponent(email), { headers: sh });
      const profs = pr.ok ? await pr.json() : [];
      if (!Array.isArray(profs) || !profs.length) {
        return json({ error: "해당 이메일로 가입된 계정이 없습니다. (카카오 가입 계정은 이메일이 등록되지 않아 찾을 수 없습니다)" }, 404, req);
      }
      const target = profs[0];
      // 가입 방식 확인 — 이메일 가입자만. 카카오 계정은 비밀번호 자체가 없다.
      const ur = await fetch(base + "/auth/v1/admin/users/" + target.id, { headers: sh });
      if (!ur.ok) return json({ error: "계정 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 502, req);
      const au = await ur.json();
      const provider = (au && au.app_metadata && au.app_metadata.provider) || "";
      if (provider !== "email") {
        return json({ error: "카카오로 가입한 계정입니다. 비밀번호가 없으니 노란 '카카오 로그인' 버튼을 쓰도록 안내해 주세요." }, 400, req);
      }
      // 다른 관리자 계정의 비밀번호는 여기서 못 바꾼다(계정 탈취 방지) — 본인 것은 가능
      if (target.id !== user.id) {
        const ar = await fetch(base + "/rest/v1/admins?select=uid&uid=eq." + target.id, { headers: sh });
        const arows = ar.ok ? await ar.json() : [];
        if (Array.isArray(arows) && arows.length) {
          return json({ error: "다른 관리자 계정의 비밀번호는 여기서 바꿀 수 없습니다." }, 403, req);
        }
      }
      // 전화로 불러주기 쉬운 임시 비밀번호 — 헷갈리는 글자(0·O·1·l·I) 제외, xxxx-xxxx-xxxx
      const chars = "23456789abcdefghjkmnpqrstuvwxyz";
      const buf = new Uint8Array(12);
      crypto.getRandomValues(buf);
      const raw = [...buf].map((b) => chars[b % chars.length]).join("");
      const temp = raw.slice(0, 4) + "-" + raw.slice(4, 8) + "-" + raw.slice(8, 12);
      const put = await fetch(base + "/auth/v1/admin/users/" + target.id, {
        method: "PUT", headers: sh, body: JSON.stringify({ password: temp }),
      });
      if (!put.ok) {
        let m = "";
        try { m = ((await put.json()) || {}).msg || ""; } catch (e) {}
        return json({ error: "비밀번호 설정에 실패했습니다." + (m ? " (" + m + ")" : "") }, 502, req);
      }
      return json({ ok: true, name: target.name || "", email: target.email || email, tempPassword: temp }, 200, req);
    }

    // ----- 음원 목록·삭제 (관리자 전용) -----
    const audio = AUDIO_ROUTES[url.pathname];
    if (req.method === "POST" && audio) {
      if (!user || !(await isAdmin(user, token, env))) {
        return json({ error: "관리자만 사용할 수 있습니다." }, 403, req);
      }
      if (!audio.del) {
        const files = await listAll(env.BUCKET, audio.prefix);
        return json({ ok: true, files }, 200, req);
      }
      let name = req.headers.get(audio.nameHeader) || "";
      try { name = decodeURIComponent(name); } catch (e) {}
      // 파일 이름만 받는다 — 경로를 섞어 다른 폴더를 건드리지 못하게 한다.
      if (!name || name.includes("/") || name.includes("..")) {
        return json({ error: "파일 이름이 올바르지 않습니다." }, 400, req);
      }
      await env.BUCKET.delete(audio.prefix + name);
      return json({ ok: true, deleted: name }, 200, req);
    }

    // ----- 음원 업로드 (이름 지정 · 관리자 또는 무인 워커) -----
    // 교회PC 스크립트가 만든 낭독 음성을 홈페이지가 찾는 정확한 이름으로 저장한다.
    const audioUp = AUDIO_UPLOAD_ROUTES[url.pathname];
    if (req.method === "POST" && audioUp) {
      if (!isWorker && !(user && (await isAdmin(user, token, env)))) {
        return json({ error: "관리자만 사용할 수 있습니다." }, 403, req);
      }
      let name = req.headers.get(audioUp.nameHeader) || "";
      try { name = decodeURIComponent(name); } catch (e) {}
      // 파일 이름만 받는다 — 경로를 섞어 다른 폴더에 쓰지 못하게 한다.
      if (!name || name.includes("/") || name.includes("..") || name.length > 200) {
        return json({ error: "파일 이름이 올바르지 않습니다." }, 400, req);
      }
      const hymnLyrics = audioUp.prefix === HYMN_PREFIX && /^(review_)?\d{3}_(lyrics|info)\.json$/.test(name);   // 반주의 노래방 가사 시간표
      if (!hymnLyrics && !/\.(wav|mp3|m4a|ogg)$/i.test(name)) {
        return json({ error: "음성 파일(wav·mp3·m4a·ogg)만 올릴 수 있습니다." }, 400, req);
      }
      const upLen = parseInt(req.headers.get("Content-Length") || "0", 10);
      if (upLen > MAX_BYTES) {
        return json({ error: "파일이 너무 큽니다(최대 " + Math.round(MAX_BYTES / 1024 / 1024) + "MB)." }, 413, req);
      }
      if (!req.body) return json({ error: "빈 파일입니다." }, 400, req);
      const audioKey = audioUp.prefix + name;
      // 메모리에 담지 않고 R2로 바로 스트리밍(낭독 음성은 30MB를 넘는다)
      await env.BUCKET.put(audioKey, req.body, {
        httpMetadata: { contentType: req.headers.get("Content-Type") || "audio/wav" },
      });
      return json({ ok: true, url: `${url.origin}/f/${audioUp.prefix}${encodeURIComponent(name)}`, key: audioKey }, 200, req);
    }

    // ----- 업로드 -----
    // ----- 재정 청원 영수증 보기 열쇠 발급 -----
    //   키는 fin-receipts/<올린 사람 uid>/... 꼴(/upload 가 그렇게 만든다).
    //   본인이 올린 것은 본인에게, 나머지는 재정 권한(can_access_finance)이 있을 때만.
    if (req.method === "POST" && url.pathname === "/fin-rcpt-urls") {
      if (!user) return json({ error: "로그인이 필요합니다." }, 401, req);
      let body = {};
      try { body = await req.json(); } catch (e) {}
      const keys = Array.isArray(body.keys) ? body.keys.slice(0, 300).map(String) : [];
      let fin = null;   // 필요할 때 한 번만 묻는다
      const exp = Math.floor(Date.now() / 1000) + 6 * 3600;
      const urls = {};
      for (const key of keys) {
        if (!key.startsWith(RCPT_PREFIX) || key.includes("..")) continue;
        const mine = key.startsWith(RCPT_PREFIX + user.id + "/");
        if (!mine) {
          if (fin === null) fin = await canFinance(token, env);
          if (!fin) continue;
        }
        const sig = await bookSign("rcpt:" + key, exp, env);
        if (!sig) return json({ error: "서명 열쇠(BOOK_AUDIO_SECRET)가 설정되지 않았습니다." }, 500, req);
        urls[key] = `${url.origin}/fin-rcpt/${key.split("/").map(encodeURIComponent).join("/")}?e=${exp}&s=${sig}`;
      }
      return json({ ok: true, urls }, 200, req);
    }

    // ----- 지키는 폴더의 서명 주소 발급 (2026-11-25) -----
    //   body { keys: ["gyojeok/<uid>/….jpg", …] } → { ok, urls: { key: "…/p/key?e=…&s=…" } }
    //   볼 수 있는지는 데이터베이스 file_access 가 정한다(교적 사진 · 재정 그림 = 재정 권한, 문서 첨부 = 관리자,
    //   성도별 자료 = 관리자 또는 그 자료의 본인, 자료실 = 로그인한 성도, 그리고 올린 사람 본인).
    if (req.method === "POST" && url.pathname === "/sign-urls") {
      if (!user) return json({ error: "로그인이 필요합니다." }, 401, req);
      let body = {};
      try { body = await req.json(); } catch (e) {}
      const keys = [...new Set((Array.isArray(body.keys) ? body.keys : []).slice(0, 300).map(String))]
        .filter((k) => k && !k.includes("..") && k.length <= 300 && isProtectedKey(k));
      const urls = {};
      if (keys.length) {
        const allowed = await fileAccess(keys, token, env);
        const exp = Math.floor(Date.now() / 1000) + 6 * 3600;
        for (const key of keys) {
          if (!allowed.includes(key)) continue;
          const sig = await bookSign("p:" + key, exp, env);
          if (!sig) return json({ error: "서명 열쇠(BOOK_AUDIO_SECRET)가 설정되지 않았습니다." }, 500, req);
          urls[key] = `${url.origin}/p/${key.split("/").map(encodeURIComponent).join("/")}?e=${exp}&s=${sig}`;
        }
      }
      return json({ ok: true, urls }, 200, req);
    }

    if (req.method === "POST" && url.pathname === "/upload") {
      const folder = (req.headers.get("x-folder") || "uploads").replace(/[^a-zA-Z0-9_-]/g, "") || "uploads";
      let origName = req.headers.get("x-filename") || "file";
      try { origName = decodeURIComponent(origName); } catch (e) {}
      const ext = safeExt(origName);
      const ct = req.headers.get("Content-Type") || "application/octet-stream";
      const lenHeader = req.headers.get("Content-Length");
      const len = lenHeader ? parseInt(lenHeader, 10) : 0;
      const maxMB = Math.round(MAX_BYTES / 1024 / 1024);
      if (len > MAX_BYTES) return json({ error: "파일이 너무 큽니다(최대 " + maxMB + "MB)." }, 413, req);
      if (!req.body || len === 0) return json({ error: "빈 파일입니다." }, 400, req);
      if (blockedType(ext, ct)) return json({ error: "이 형식의 파일은 올릴 수 없습니다. 그림 · PDF · 문서 · 음성 · 영상 파일을 올려 주세요." }, 415, req);
      // 관리자 · 재정 권한자만 올리는 폴더 / 보통 회원은 하루 한도 (2026-11-25)
      if (user) {
        const staff = (await isAdmin(user, token, env)) || (await canFinance(token, env));
        if (!staff && STAFF_FOLDERS[folder]) return json({ error: "이 자리에는 관리자만 파일을 올릴 수 있습니다." }, 403, req);
        if (!staff) {
          const u = await todayUsage(env.BUCKET, folder, user.id);
          if (u.n >= DAY_MAX_FILES || u.bytes + len > DAY_MAX_BYTES) {
            return json({ error: "오늘 올릴 수 있는 양을 넘었습니다. 내일 다시 올려 주세요." }, 429, req);
          }
        }
      }
      // 무인 워커가 올린 것은 사람 파일과 섞이지 않게 system 아래 둔다.
      const owner = user ? user.id : "system";
      const key = `${folder}/${owner}/${Date.now()}-${rand()}${ext}`;
      // 메모리에 담지 않고 R2로 바로 스트리밍(큰 파일 안전)
      await env.BUCKET.put(key, req.body, { httpMetadata: { contentType: ct } });
      const fileUrl = `${url.origin}/f/${key.split("/").map(encodeURIComponent).join("/")}`;
      return json({ url: fileUrl, key }, 200, req);
    }

    // ----- 큰 파일 나눠 올리기 (2026-12-11: 교사자료실 폴더 올리기 — 100MB 넘는 영상) -----
    //   Cloudflare 무료 플랜은 요청 한 번에 100MB 까지라, 화면이 큰 파일을 같은 크기 조각(50MB)으로 잘라 보낸다.
    //   POST /mpu/create   { folder, filename, type, size }         → { key, uploadId }   관리자 · 재정 권한자만
    //   POST /mpu/part?key=…&id=…&n=1   (몸통 = 조각 하나)          → { n, etag }
    //   POST /mpu/complete { key, id, parts: [{ n, etag }, …] }     → { url, key }
    //   POST /mpu/abort    { key, id }                              → { ok }
    //   키는 /upload 와 같은 꼴(<folder>/<올린 사람>/<시각>-<난수><확장자>)이고, 조각 · 완료 · 취소는 그 키의 주인만 한다.
    if (req.method === "POST" && url.pathname.startsWith("/mpu/")) {
      if (!user) return json({ error: "로그인이 필요합니다." }, 401, req);
      const op = url.pathname.slice(5);
      const mine = (k) => {
        const p = String(k || "").split("/");
        return p.length === 3 && p[1] === user.id && /^[a-zA-Z0-9_-]+$/.test(p[0]) && /^[0-9]{13}-[a-z0-9]+(\.[a-z0-9]{1,8})?$/.test(p[2]);
      };
      if (op === "create") {
        let b = {};
        try { b = await req.json(); } catch (e) {}
        const folder = String(b.folder || "uploads").replace(/[^a-zA-Z0-9_-]/g, "") || "uploads";
        const ext = safeExt(String(b.filename || ""));
        const ct = String(b.type || "") || "application/octet-stream";
        const size = Number(b.size) || 0;
        if (size <= 0) return json({ error: "빈 파일입니다." }, 400, req);
        if (size > MPU_MAX_BYTES) return json({ error: "파일이 너무 큽니다(최대 " + Math.round(MPU_MAX_BYTES / 1024 / 1024 / 1024) + "GB)." }, 413, req);
        if (blockedType(ext, ct)) return json({ error: "이 형식의 파일은 올릴 수 없습니다. 그림 · PDF · 문서 · 음성 · 영상 파일을 올려 주세요." }, 415, req);
        const staff = (await isAdmin(user, token, env)) || (await canFinance(token, env));
        if (!staff) return json({ error: "큰 파일 나눠 올리기는 관리자만 쓸 수 있습니다." }, 403, req);
        const key = `${folder}/${user.id}/${Date.now()}-${rand()}${ext}`;
        const mpu = await env.BUCKET.createMultipartUpload(key, { httpMetadata: { contentType: ct } });
        return json({ key: mpu.key, uploadId: mpu.uploadId }, 200, req);
      }
      if (op === "part") {
        const key = url.searchParams.get("key") || "";
        const id = url.searchParams.get("id") || "";
        const n = parseInt(url.searchParams.get("n") || "0", 10);
        if (!mine(key) || !id || !(n >= 1 && n <= 10000)) return json({ error: "올바르지 않은 요청입니다." }, 400, req);
        const len = parseInt(req.headers.get("Content-Length") || "0", 10);
        if (!req.body || !len) return json({ error: "빈 조각입니다." }, 400, req);
        if (len > MAX_BYTES) return json({ error: "조각이 너무 큽니다." }, 413, req);
        try {
          const part = await env.BUCKET.resumeMultipartUpload(key, id).uploadPart(n, req.body);
          return json({ n: part.partNumber, etag: part.etag }, 200, req);
        } catch (e) {
          return json({ error: "조각을 올리지 못했습니다. 다시 시도해 주세요." }, 502, req);
        }
      }
      if (op === "complete" || op === "abort") {
        let b = {};
        try { b = await req.json(); } catch (e) {}
        const key = String(b.key || "");
        const id = String(b.id || "");
        if (!mine(key) || !id) return json({ error: "올바르지 않은 요청입니다." }, 400, req);
        const mpu = env.BUCKET.resumeMultipartUpload(key, id);
        if (op === "abort") {
          try { await mpu.abort(); } catch (e) {}
          return json({ ok: true }, 200, req);
        }
        const parts = (Array.isArray(b.parts) ? b.parts : [])
          .map((p) => ({ partNumber: parseInt(p && p.n, 10), etag: String((p && p.etag) || "") }))
          .filter((p) => p.partNumber >= 1 && p.etag)
          .sort((x, y) => x.partNumber - y.partNumber);
        if (!parts.length) return json({ error: "조각이 없습니다." }, 400, req);
        try {
          await mpu.complete(parts);
        } catch (e) {
          return json({ error: "파일을 다 맞추지 못했습니다. 다시 올려 주세요." }, 502, req);
        }
        return json({ url: `${url.origin}/f/${key.split("/").map(encodeURIComponent).join("/")}`, key }, 200, req);
      }
      return json({ error: "지원하지 않는 요청입니다." }, 404, req);
    }

    // ----- 삭제(본인 파일만) -----
    if (req.method === "DELETE" && url.pathname.startsWith("/f/")) {
      // 무인 워커 키로는 지울 수 없다 — 실수나 유출 시 피해를 업로드로만 묶어둔다.
      if (!user) return json({ error: "삭제는 로그인 후에만 가능합니다." }, 403, req);
      const key = decodeURIComponent(url.pathname.slice(3));
      if (!key.includes(`/${user.id}/`)) {
        return json({ error: "본인이 올린 파일만 삭제할 수 있습니다." }, 403, req);
      }
      await env.BUCKET.delete(key);
      return json({ ok: true }, 200, req);
    }

    return json({ error: "지원하지 않는 요청입니다." }, 404, req);
  },
};
