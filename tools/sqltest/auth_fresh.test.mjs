// js/config.js 의 「끝난 로그인 열쇠를 새로 받아 보내기」 시험 (2026-12-11) — node 내장 vm 만 쓴다. 실제 서버에는 아무것도 보내지 않는다.
//   node tools/sqltest/auth_fresh.test.mjs <저장소 경로>
// 가짜 window(localStorage · fetch · XMLHttpRequest · document)에 config.js 를 싣고,
// 끝난 열쇠가 든 요청이 새 열쇠로 바뀌어 나가는지, 상관없는 요청은 기다리지 않고 그대로 나가는지 본다.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.argv[2] || path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..");
const SRC = fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok", m); } else { fail++; console.log("  FAIL", m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const NOW = () => Math.floor(Date.now() / 1000);
const jwt = (sub, exp, extra) => b64u({ alg: "HS256", typ: "JWT" }) + "." + b64u({ sub, exp, role: "authenticated", ...(extra || {}) }) + ".sig";
const SB = "https://cetacttsdwzxjzkyozgd.supabase.co";
const KEY = "sb-cetacttsdwzxjzkyozgd-auth-token";
const UID = "11111111-1111-4111-8111-111111111111";

// 가짜 window 하나 — opts.client: 'late'(0.2초 뒤 __sb) · 'none'(없음, SDK 도 없음) · 'hang'(getSession 이 끝나지 않음)
function makeWin(opts = {}) {
  const store = new Map();
  const calls = [];        // 실제로 나간 fetch
  const xhrs = [];
  let getSessionN = 0, refreshPosts = 0;
  const OLD = opts.old || jwt(UID, NOW() - 600);
  const NEW = opts.newTok || jwt(UID, NOW() + 3600);
  const session = (tok, exp) => ({ access_token: tok, refresh_token: "rt-1", token_type: "bearer", expires_in: 3600, expires_at: exp, user: { id: UID } });
  if (opts.login !== false) store.set(KEY, JSON.stringify(opts.wrapped
    ? { currentSession: session(OLD, opts.fresh ? NOW() + 3600 : NOW() - 600), expiresAt: 0 }
    : session(opts.fresh ? NEW : OLD, opts.fresh ? NOW() + 3600 : NOW() - 600)));
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const fakeFetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.url;
    const headers = input instanceof Request ? input.headers : (init && init.headers);
    calls.push({ url, init, input, headers, at: Date.now() });
    if (url.startsWith(SB + "/auth/v1/token")) {
      refreshPosts++;
      if (opts.refreshFails) return new Response("{}", { status: 400 });
      return new Response(JSON.stringify({ access_token: NEW, refresh_token: "rt-2", expires_in: 3600, token_type: "bearer", user: { id: UID } }), { status: 200 });
    }
    return new Response("[]", { status: 200 });
  };
  class FakeXHR {
    constructor() { this.h = []; this.sent = null; xhrs.push(this); }
    open(m, u) { this.m = m; this.u = u; }
    setRequestHeader(n, v) { this.h.push([n, v]); }
    send(b) { this.sent = { body: b, at: Date.now() }; }
  }
  const doc = { readyState: opts.loading ? "loading" : "complete", querySelector: (sel) => (opts.sdkTag && /supabase-js/.test(sel) ? {} : null) };
  const ctx = {
    location: { hostname: "k-logos.com" }, localStorage, document: doc,
    fetch: fakeFetch, XMLHttpRequest: FakeXHR,
    Headers, Request, Response, FormData, URLSearchParams, URL, Blob,
    atob, escape, decodeURIComponent, setTimeout, clearTimeout, Promise, JSON, Date, Math, Array, Object, String, Number, Error, console,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  const client = { auth: { getSession: () => {
    getSessionN++;
    if (opts.client === "hang") return new Promise(() => {});
    store.set(KEY, JSON.stringify(session(NEW, NOW() + 3600)));
    return Promise.resolve({ data: { session: session(NEW, NOW() + 3600) } });
  } } };
  if (opts.client === "now" || opts.client === "hang") ctx.__sb = client;
  if (opts.client === "late") setTimeout(() => { ctx.__sb = client; }, 200);
  return { w: ctx, calls, xhrs, store, OLD, NEW, get getSessionN() { return getSessionN; }, get refreshPosts() { return refreshPosts; }, doc };
}
const authOf = (c) => { const h = c.headers; if (!h) return ""; if (h instanceof Headers) return h.get("authorization") || ""; if (Array.isArray(h)) return (h.find((p) => /^authorization$/i.test(p[0])) || [])[1] || ""; const k = Object.keys(h).find((x) => /^authorization$/i.test(x)); return k ? h[k] : ""; };

console.log("1) 열쇠가 살아 있으면 손대지 않는다");
{
  const t = makeWin({ fresh: true, client: "now" });
  const tok = JSON.parse(t.store.get(KEY)).access_token;
  const p = t.w.fetch(SB + "/rest/v1/x", { headers: { apikey: "k", Authorization: "Bearer " + tok } });
  ok(t.calls.length === 1, "바로 나감(기다리지 않음)");
  ok(authOf(t.calls[0]) === "Bearer " + tok, "머리글 그대로");
  ok(t.getSessionN === 0, "getSession 부르지 않음");
  ok((await p).status === 200, "응답을 그대로 돌려줌");
  ok(typeof t.w.__authFresh === "object" && t.w.__authFresh.version === "20261211jwt1", "__authFresh 판 번호");
}

console.log("2) 끝난 열쇠: Supabase 클라이언트가 0.2초 뒤에 와도 기다렸다가 새 열쇠로 보낸다");
{
  const t = makeWin({ client: "late", sdkTag: true });
  const t0 = Date.now();
  const r = await t.w.fetch(SB + "/rest/v1/resources?select=id", { headers: { apikey: "k", Authorization: "Bearer " + t.OLD } });
  ok(r.status === 200, "응답 받음");
  ok(t.calls.length === 1 && authOf(t.calls[0]) === "Bearer " + t.NEW, "새 열쇠로 바뀌어 나감");
  ok(t.calls[0].at - t0 >= 150, "클라이언트가 올 때까지 기다림");
  ok(t.getSessionN === 1, "getSession 한 번");
}

console.log("3) 동시에 여러 요청 — getSession 은 한 번만, 모두 새 열쇠");
{
  const t = makeWin({ client: "late", sdkTag: true });
  await Promise.all([1, 2, 3, 4].map((i) => t.w.fetch(SB + "/rest/v1/t" + i, { headers: { Authorization: "Bearer " + t.OLD } })));
  ok(t.calls.length === 4 && t.calls.every((c) => authOf(c) === "Bearer " + t.NEW), "네 요청 모두 새 열쇠");
  ok(t.getSessionN === 1, "getSession 한 번 (" + t.getSessionN + ")");
}

console.log("4) 주소 · 글 본문(재정 Apps Script 처럼) · FormData · URLSearchParams 안의 열쇠도 바꾼다");
{
  const t = makeWin({ client: "now" });
  await t.w.fetch("https://script.google.com/macros/s/x/exec", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ action: "me", token: t.OLD }) });
  ok(JSON.parse(t.calls[0].init.body).token === t.NEW, "JSON 글 본문의 token");
  await t.w.fetch("https://church-files.example.test/p/a?token=" + t.OLD);
  ok(t.calls[1].url.endsWith("token=" + t.NEW), "주소의 token");
  const fd = new t.w.FormData(); fd.append("token", t.OLD); fd.append("file", new Blob(["abc"]), "a.txt");
  await t.w.fetch("https://church-files.example.test/upload", { method: "POST", body: fd });
  const sent = t.calls[2].init.body;
  ok(sent instanceof FormData && sent.get("token") === t.NEW && sent.get("file") && sent.get("file").name === "a.txt", "FormData 글 칸만 바꾸고 파일은 그대로");
  await t.w.fetch("https://x.test/a", { method: "POST", body: new URLSearchParams({ t: t.OLD }) });
  ok(String(t.calls[3].init.body) === "t=" + encodeURIComponent(t.NEW).replace(/%2B/g, "+"), "URLSearchParams");
  await t.w.fetch(SB + "/rest/v1/y", { headers: new Headers({ Authorization: "Bearer " + t.OLD, apikey: "k" }) });
  ok(t.calls[4].init.headers instanceof Headers && t.calls[4].init.headers.get("authorization") === "Bearer " + t.NEW && t.calls[4].init.headers.get("apikey") === "k", "Headers 객체");
  await t.w.fetch(SB + "/rest/v1/z", { headers: [["Authorization", "Bearer " + t.OLD]] });
  ok(authOf(t.calls[5]) === "Bearer " + t.NEW, "배열 머리글");
  await t.w.fetch(new Request(SB + "/rest/v1/req", { headers: { Authorization: "Bearer " + t.OLD } }));
  ok(t.calls[6].input instanceof Request && t.calls[6].input.headers.get("authorization") === "Bearer " + t.NEW, "Request 객체");
}

console.log("5) 상관없는 요청은 기다리지 않는다");
{
  const t = makeWin({ client: "hang" });
  t.w.fetch(SB + "/rest/v1/bulletins_public?select=*", { headers: { apikey: "sb_publishable_x" } });
  ok(t.calls.length === 1, "열쇠 없는 공개 요청: 바로");
  t.w.fetch(SB + "/rest/v1/q", { headers: { apikey: "sb_publishable_x", Authorization: "Bearer sb_publishable_x" } });
  ok(t.calls.length === 2, "공개 키를 Bearer 로 보낸 요청: 바로");
  const anon = b64u({ alg: "HS256" }) + "." + b64u({ role: "anon", exp: NOW() - 10 }) + ".s";
  t.w.fetch(SB + "/rest/v1/q2", { headers: { Authorization: "Bearer " + anon } });
  ok(t.calls.length === 3, "sub 없는 JWT(로컬 공개 키): 바로");
  t.w.fetch(SB + "/auth/v1/logout", { method: "POST", headers: { Authorization: "Bearer " + t.OLD } });
  ok(t.calls.length === 4 && authOf(t.calls[3]) === "Bearer " + t.OLD, "로그인 서버(/auth/v1/) 요청: 손대지 않음");
  t.w.fetch("https://cdn.jsdelivr.net/npm/x");
  ok(t.calls.length === 5, "다른 곳: 바로");
  ok(t.getSessionN === 0, "getSession 부르지 않음");
}

console.log("6) 화면이 옛 열쇠를 붙잡고 있어도(저장소엔 새 열쇠) 기다리지 않고 바로 바꾼다");
{
  const t = makeWin({ fresh: true, client: "hang" });
  const OLD = jwt(UID, NOW() - 100);
  t.w.fetch(SB + "/rest/v1/a", { headers: { Authorization: "Bearer " + OLD } });
  await sleep(0);
  ok(t.calls.length === 1 && authOf(t.calls[0]) === "Bearer " + t.NEW, "새 열쇠로 바로");
  ok(t.getSessionN === 0, "getSession 부르지 않음");
}

console.log("7) 다른 사람의 열쇠로는 바꾸지 않는다");
{
  const t = makeWin({ client: "now" });
  const other = jwt("22222222-2222-4222-8222-222222222222", NOW() - 100);
  await t.w.fetch(SB + "/rest/v1/a", { headers: { Authorization: "Bearer " + other } });
  ok(t.calls.length === 1 && authOf(t.calls[0]) === "Bearer " + other, "남의 열쇠는 그대로 보냄");
}

console.log("8) Supabase 클라이언트가 없는 페이지(인쇄 · 공유): refresh_token 으로 직접 받아 저장하고 보낸다");
{
  const t = makeWin({ client: "none" });
  const r = await t.w.fetch(SB + "/rest/v1/a", { headers: { Authorization: "Bearer " + t.OLD } });
  ok(r.status === 200 && t.refreshPosts === 1, "refresh 요청 한 번");
  const tokCall = t.calls.find((c) => c.url.includes("/auth/v1/token"));
  ok(tokCall && JSON.parse(tokCall.init.body).refresh_token === "rt-1", "refresh_token 을 보냄");
  const saved = JSON.parse(t.store.get(KEY));
  ok(saved.access_token === t.NEW && saved.refresh_token === "rt-2" && saved.expires_at > NOW() + 3000 && saved.user && saved.user.id === UID, "새 세션 저장(사용자 정보 유지)");
  ok(authOf(t.calls[t.calls.length - 1]) === "Bearer " + t.NEW, "새 열쇠로 나감");
}

console.log("9) 예전 저장 모양(currentSession)도 읽고 같은 모양으로 저장");
{
  const t = makeWin({ client: "none", wrapped: true });
  await t.w.fetch(SB + "/rest/v1/a", { headers: { Authorization: "Bearer " + t.OLD } });
  const saved = JSON.parse(t.store.get(KEY));
  ok(saved.currentSession && saved.currentSession.access_token === t.NEW, "currentSession 안에 새 열쇠");
  ok(authOf(t.calls[t.calls.length - 1]) === "Bearer " + t.NEW, "새 열쇠로 나감");
}

console.log("10) 새로 받기에 실패하면 원래대로 보내고, 30초 동안은 다시 묻지 않는다");
{
  const t = makeWin({ client: "none", refreshFails: true });
  await t.w.fetch(SB + "/rest/v1/a", { headers: { Authorization: "Bearer " + t.OLD } });
  ok(authOf(t.calls[t.calls.length - 1]) === "Bearer " + t.OLD, "옛 열쇠 그대로 보냄(서버가 로그인 필요를 알림)");
  await t.w.fetch(SB + "/rest/v1/b", { headers: { Authorization: "Bearer " + t.OLD } });
  ok(t.refreshPosts === 1, "두 번째 요청은 refresh 하지 않음");
}

console.log("11) 페이지를 읽는 중이면 layout.js 가 Supabase 를 넣을지 모르니 직접 받지 않고 기다린다");
{
  const t = makeWin({ client: "none", loading: true });
  const p = t.w.fetch(SB + "/rest/v1/a", { headers: { Authorization: "Bearer " + t.OLD } });
  await sleep(300);
  ok(t.refreshPosts === 0 && t.calls.length === 0, "읽는 중: 기다림");
  t.doc.readyState = "interactive";
  await p;
  ok(t.refreshPosts === 1 && authOf(t.calls[t.calls.length - 1]) === "Bearer " + t.NEW, "다 읽은 뒤 SDK 가 없으니 직접 받아 보냄");
}

console.log("12) getSession 이 멈추면(잠금) 8초 뒤 원래대로 보낸다");
{
  const t = makeWin({ client: "hang", sdkTag: true });
  const t0 = Date.now();
  await t.w.fetch(SB + "/rest/v1/a", { headers: { Authorization: "Bearer " + t.OLD } });
  const took = Date.now() - t0;
  ok(took >= 7900 && took < 9500, "8초쯤 뒤 보냄 (" + took + "ms)");
  ok(authOf(t.calls[0]) === "Bearer " + t.OLD, "옛 열쇠 그대로");
}

console.log("13) XMLHttpRequest(파일 올리기): 끝난 열쇠면 send 를 미뤘다가 새 열쇠로");
{
  const t = makeWin({ client: "late", sdkTag: true });
  const x = new t.w.XMLHttpRequest();
  x.open("PUT", "https://church-files.example.test/upload");
  x.setRequestHeader("Content-Type", "application/octet-stream");
  x.setRequestHeader("Authorization", "Bearer " + t.OLD);
  x.send("data");
  ok(x.sent === null, "바로 보내지 않음");
  await sleep(400);
  ok(x.sent && x.sent.body === "data", "보냄");
  ok(x.h.some((p) => p[0] === "Authorization" && p[1] === "Bearer " + t.NEW) && !x.h.some((p) => p[1] === "Bearer " + t.OLD), "새 열쇠 머리글");
  ok(x.h.some((p) => p[0] === "Content-Type"), "다른 머리글은 그대로");
  const t2 = makeWin({ fresh: true, client: "hang" });
  const tok = JSON.parse(t2.store.get(KEY)).access_token;
  const y = new t2.w.XMLHttpRequest();
  y.open("PUT", "https://church-files.example.test/upload");
  y.setRequestHeader("Authorization", "Bearer " + tok);
  y.send("d");
  ok(y.sent && y.h.some((p) => p[1] === "Bearer " + tok), "살아 있는 열쇠: 바로 보냄");
  const z = new t2.w.XMLHttpRequest();
  z.open("GET", "https://x.test/a", false);
  z.setRequestHeader("Authorization", "Bearer " + tok);
  ok(z.h.length === 1, "동기 XHR: 머리글 바로 넣음");
}

console.log("14) 로그인 안 한 사람");
{
  const t = makeWin({ login: false, client: "hang" });
  t.w.fetch(SB + "/rest/v1/a", { headers: { apikey: "k" } });
  ok(t.calls.length === 1, "바로");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
