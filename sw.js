/* 운평장로교회 서비스 워커 — 저장해 둔 화면을 먼저 보여 주고, 새 판은 뒤에서 받아 둔다 (2026-12-28 담임목사 "0.2초 안에")
   예전에는 html·js·css 를 열 때마다 모두 새로 받아(no-store) 쪽을 넘길 때마다 1~3초가 걸렸다.
     · 화면(html)      : 저장본을 바로 보여 주고 뒤에서 서버에 확인한다. 바뀌었으면 화면에 「새로 보기」 안내(js/layout.js)를 띄운다.
                         저장본이 8일보다 오래됐으면 서버를 먼저 기다린다(최대 1.5초).
     · js·css·그림     : ?v= 까지 같은 주소면 저장본을 쓴다 → 고치면 부르는 html 의 ?v= 를 꼭 올린다.
                         깜빡 잊어도 여섯 시간마다(?v= 없는 것은 10분마다) 뒤에서 다시 확인한다.
     · 새로고침        : 저장본을 쓰지 않고 화면과 js·css 를 모두 서버에서 확인한다.
     · 교인 자료(Supabase·재정 API)·영상·파일은 건드리지 않는다 — 저장하지 않는다.
   이 파일은 두 곳에서 쓴다: 그대로 등록되거나, 알림 워커(OneSignalSDKWorker.js)가 불러 쓴다. 한 사이트(/)에는 워커가 하나만
   살 수 있어 알림 워커가 자리를 차지하면 저장본이 꺼지기 때문이다. 이름이 겹치지 않게 전체를 함수로 감싼다.
   SW_VERSION: 이 값을 바꾸면 저장해 둔 것을 모두 버리고 처음부터 다시 받는다. */
(() => {
const SW_VERSION = "20261228-fast1";
const CACHE = "wpc-" + SW_VERSION;
const MIN = 60e3, DAY = 86400e3;
const PAGE_OLD = 8 * DAY, KEEP = 30 * DAY;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      // 모두의 성경(modu-*)의 저장소는 그쪽 서비스 워커가 돌본다
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.indexOf("modu-") !== 0).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* ── 공유 대상(Web Share Target): 인스타/사진 앱에서 '공유 → 운평장로교회' ──
   정적 사이트라 서버가 없으므로, 공유된 파일/링크를 서비스워커가 가로채
   IndexedDB에 잠시 저장한 뒤 share.html 로 리다이렉트해 업로드 폼을 채운다. */
function idbSavePending(payload) {
  return new Promise((resolve) => {
    let done = false; const ok = () => { if (!done) { done = true; resolve(); } };
    try {
      const req = indexedDB.open("wpc-share", 1);
      req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains("pending")) db.createObjectStore("pending", { keyPath: "id" }); };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction("pending", "readwrite");
          tx.objectStore("pending").put({ id: 1, ...payload });
          tx.oncomplete = ok; tx.onerror = ok; tx.onabort = ok;
        } catch (_) { ok(); }
      };
      req.onerror = ok;
    } catch (_) { ok(); }
  });
}

/* ── 저장소 ── */
const ageOf = (r) => Date.now() - (Number(r.headers.get("x-wpc-at")) || 0);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const isCode = (url) => /\.(?:js|css)(?:\?|$)/.test(url);

// 받은 시각을 적어 담는다. 담은 글이 예전과 다르면 true
async function keep(key, res, old) {
  const body = await res.arrayBuffer();
  const h = new Headers(res.headers);
  h.delete("content-encoding"); h.delete("content-length");
  h.set("x-wpc-at", String(Date.now()));
  let changed = false;
  if (old) {
    const a = new Uint8Array(await old.arrayBuffer()), b = new Uint8Array(body);
    changed = a.length !== b.length || a.some((x, i) => x !== b[i]);
  }
  try { await (await caches.open(CACHE)).put(key, new Response(body, { status: 200, headers: h })); } catch (_) { /* 저장 공간이 모자라면 그냥 지나간다 */ }
  return { changed, body };
}
const pageKey = (url) => url.origin + url.pathname.replace(/\/index\.html$/, "/");   // 첫 화면은 「/」와 「/index.html」을 하나로
const goodPage = (r) => r.ok && !r.redirected && /text\/html/.test(r.headers.get("content-type") || "");

/* 화면 하나를 서버에 확인해 담고, 그 화면이 부르는 js·css 가운데 없는 것을 받아 둔다 */
async function refreshPage(key) {
  const c = await caches.open(CACHE), old = await c.match(key);
  const r = await fetch(key, { cache: "no-cache" });
  if (r.status === 404) { await c.delete(key); return false; }
  if (!goodPage(r)) return false;
  const got = await keep(key, r, old);
  if (!old || got.changed) await fetchRefs(key, new TextDecoder().decode(got.body));
  return got.changed;
}
async function fetchRefs(base, html, all) {   // all: 있는 것도 다시 확인한다(새로고침). 바뀐 것이 있으면 true
  const c = await caches.open(CACHE), urls = [];
  let changed = false;
  html.replace(/<script[^>]*\ssrc="([^"]+)"|<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g, (_, a, b) => {
    try { const u = new URL(a || b, base); if (u.origin === self.location.origin && isCode(u.href) && u.pathname.indexOf("/modu/") !== 0) urls.push(u.href); } catch (_) {}
    return "";
  });
  for (let i = 0; i < urls.length; i += 4) {   // 네 개씩 — 보고 있는 화면의 자료를 밀어내지 않게
    await Promise.all(urls.slice(i, i + 4).map(async (u) => {
      const old = await c.match(u);
      if (old && !all) return;
      const r = await fetch(u, { cache: "no-cache" }).catch(() => null);
      if (r && r.ok && (await keep(u, r, old)).changed) changed = true;
    }));
  }
  return changed;
}
async function tellNew(clientId) {
  const cl = clientId && await self.clients.get(clientId);
  if (cl) cl.postMessage({ type: "wpc-new" });
}

/* ── 화면(html) ── */
const freshClients = new Set();   // 새로고침한 화면 — 그 화면의 js·css 도 서버에 확인한다
async function page(e, url) {
  const key = pageKey(url), id = e.resultingClientId;
  const c = await caches.open(CACHE), hit = await c.match(key);
  const reload = e.request.isReloadNavigation || /^(?:reload|no-cache|no-store)$/.test(e.request.cache) || url.searchParams.has("fresh");
  if (reload && id) freshClients.add(id);

  const desk = /\/(?:affairs|studio)\.html$/.test(url.pathname);   // 목회행정과 주보 편집실은 옛 판으로 저장하면 안 되므로 서버부터 확인한다 (2027-01-02)
  if (hit && !reload && !desk && ageOf(hit) < PAGE_OLD) {
    e.waitUntil(wait(300).then(() => refreshPage(key)).then((ch) => (ch ? tellNew(id) : null)).catch(() => {}));
    return hit;
  }
  const net = fetch(e.request.url, { cache: "no-cache" }).then((r) => {
    // 서버가 다른 주소로 넘긴(301) 페이지를 그대로 돌려주면 브라우저가 "사이트에 연결할 수 없음"으로 막는다 → 넘김으로 돌려준다
    if (r.redirected) return Response.redirect(r.url, 302);
    if (goodPage(r)) {
      e.waitUntil(keep(key, r.clone()).then((got) => {
        // 브라우저가 화면 기억(메모리)에서 js 를 다시 쓰면 이 워커까지 오지 않는다 → 새로고침이면 여기서 직접 확인한다
        if (reload) return wait(500).then(() => fetchRefs(key, new TextDecoder().decode(got.body), true)).then((ch) => (ch ? tellNew(id) : null));
      }).catch(() => {}));
    }
    return r;
  });
  if (!hit) return net;
  return Promise.race([net.catch(() => hit), wait(reload ? 6000 : desk ? 3000 : 1500).then(() => hit)]);
}

/* ── js·css·그림 ── */
async function asset(e, key, opt) {
  const c = await caches.open(CACHE), hit = await c.match(key);
  const load = () => fetch(key, { cache: "no-cache", mode: opt.cors ? "cors" : "same-origin", credentials: opt.cors ? "omit" : "same-origin" });
  if (hit && !(isCode(key) && !opt.cors && freshClients.has(e.clientId))) {
    if (ageOf(hit) > opt.recheck) {
      e.waitUntil(wait(2500).then(load).then((r) => (r.ok ? keep(key, r, hit.clone()) : null))
        .then((got) => (got && got.changed && isCode(key) && !opt.cors ? tellNew(e.clientId) : null)).catch(() => {}));
    }
    return hit;
  }
  try {
    const r = await load();
    if (r.ok && r.status === 200) e.waitUntil(keep(key, r.clone()));
    return r;
  } catch (err) {
    const any = hit || await c.match(key, { ignoreSearch: true });
    if (any) return any;
    throw err;
  }
}

/* ── 다음에 누를 만한 화면을 미리 받아 두기 — js/layout.js 가 화면을 다 연 뒤 한가할 때 부른다 ── */
let warming = false;
async function warm(list) {
  if (warming) return;
  warming = true;
  try {
    const c = await caches.open(CACHE);
    const todo = list.slice(0, 30);
    const one = async () => {
      while (todo.length) {
        const u = new URL(todo.shift(), self.location.href);
        if (u.origin !== self.location.origin || !/(?:\.html|\/)$/.test(u.pathname)) continue;
        const hit = await c.match(pageKey(u));
        if (hit && ageOf(hit) < 10 * MIN) continue;
        await refreshPage(pageKey(u)).catch(() => {});
      }
    };
    await Promise.all([one(), one(), one()]);   // 세 화면씩
    for (const q of await c.keys()) {   // 오래 쓰지 않은 옛 판 지우기
      const r = await c.match(q);
      if (r && ageOf(r) > KEEP) await c.delete(q);
    }
  } finally { warming = false; }
}
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "wpc-warm" && Array.isArray(e.data.pages)) e.waitUntil(warm(e.data.pages));
});

self.addEventListener("fetch", (e) => {
  let url;
  try { url = new URL(e.request.url); } catch (_) { return; }

  // 공유 대상 POST(share.html) 가로채기 → IndexedDB 저장 후 폼으로 리다이렉트
  if (e.request.method === "POST" && url.origin === self.location.origin && /\/share\.html$/.test(url.pathname)) {
    e.respondWith((async () => {
      try {
        const form = await e.request.formData();
        const files = (form.getAll("photos") || []).filter((f) => f && f.size);
        await idbSavePending({
          text: form.get("text") || "",
          title: form.get("title") || "",
          url: form.get("url") || "",
          files: files,
          ts: Date.now(),
        });
      } catch (_) { /* 저장 실패해도 폼은 연다 */ }
      return Response.redirect("./share.html?shared=1", 303);
    })());
    return;
  }

  if (e.request.method !== "GET" || e.request.headers.has("range")) return;

  if (url.origin === self.location.origin) {
    const modu = url.pathname.indexOf("/modu/") === 0;
    if (e.request.mode === "navigate") {
      if (!modu && /(?:\.html|\/)$/.test(url.pathname)) e.respondWith(page(e, url));
      return;
    }
    if (/^(?:no-store|reload)$/.test(e.request.cache)) return;
    if (/(?:^\/sw\.js|OneSignalSDKWorker\.js)$/.test(url.pathname)) return;
    const versioned = /^\?v=[^&]+$/.test(url.search);
    if (/\.(?:js|css)$/.test(url.pathname) || (!modu && /^\/images\/.+\.(?:png|jpe?g|webp|svg|gif|ico)$/i.test(url.pathname))) {
      if (url.search && !versioned) return;
      e.respondWith(asset(e, url.href, { recheck: versioned ? 6 * 60 * MIN : 10 * MIN }));
    }
    return;
  }
  // 글꼴 목록(Google Fonts)과 Supabase 도구 — 화면이 이것을 기다리느라 늦게 뜨지 않게
  if (e.request.mode !== "navigate" && ((url.host === "fonts.googleapis.com" && url.pathname === "/css2") || (url.host === "cdn.jsdelivr.net" && /^\/npm\//.test(url.pathname)))) {
    e.respondWith(asset(e, url.href, { recheck: 3 * DAY, cors: true }).catch(() => fetch(e.request)));
  }
});
})();
