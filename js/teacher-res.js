/* ============================================================
   운평장로교회 — 교사자료실 (2026-12-11 담임목사 지시)
   - 자료실(library.html) 「교사자료실」: 주일학교 · 중고등부 두 칸
   - 구글 드라이브처럼 폴더를 통째로 올리고(끌어 놓기 · 「폴더 올리기」), 폴더를 눌러 들어가고 나온다.
     폴더 안의 폴더 · 파일 이름이 그대로 남는다.
   - 저장: 파일은 파일 워커(R2) resources/ — 지키는 폴더라 볼 수 있는 사람에게만 6시간 서명 주소로 열린다.
           목록은 resources 테이블: category = 'teacher-ss' | 'teacher-youth',
           title = 칸 안의 경로("2612_hk/01_주차별예배자료/…/파일.pptx" — 마지막 마디가 파일 이름)
   - 보기 · 내려받기: 교사(교적 주일학교 직분 교사 · 부장 · 서기, 또는 권한 관리의 교사 권한 — 20261212_2125) · 관리자 — 2026-12-11 담임목사 지시,
                       데이터베이스가 막는다(supabase/20261211_1130_teacher_res_teachers_only.sql)
     올리기 · 지우기: 관리자 (resources 테이블 · 워커 권한과 같다)
   - 이번 주 교사용 주보(2027-01-02 담임목사 지시): 유초등부 교사(교적 담당 부서 ss_dept)와 관리자에게 그 자리에서 펴 보인다.
     주일학교 칸에서 이름에 「교사용」과 그 주일 날짜(…_20270103.pdf)가 든 PDF 를 고른다. 월요일부터는 다음 주일 것.
     자료실로 들어오면 맨 위, 교사자료실(#teacher)로 들어오면 그 칸 맨 위에 보인다. 못 보게 막는 것은 위와 같이 데이터베이스.
   - 100MB 넘는 파일은 파일 워커 /mpu/ 로 50MB 조각을 나눠 올린다(워커 20261211tr1 부터).
   ============================================================ */
(function () {
  const AREAS = [
    { el: document.getElementById("teacherSS"), cat: "teacher-ss", label: "주일학교" },
    { el: document.getElementById("teacherYouth"), cat: "teacher-youth", label: "중고등부" },
  ].filter((a) => a.el);
  if (!AREAS.length) return;

  if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) {
    AREAS.forEach((a) => (a.el.innerHTML = '<p class="placeholder-note">로그인 기능 연결 후 이용할 수 있습니다.</p>'));
    return;
  }

  const BIG = 90 * 1024 * 1024;          // 이보다 크면 조각으로 나눠 올린다(워커 한 번 상한 100MB)
  const PART = 50 * 1024 * 1024;         // 조각 크기(마지막 조각만 작다 — R2 규칙)
  const POOL = 3;                        // 동시에 올리는 파일 수
  const JUNK = /^(thumbs\.db|desktop\.ini|\.ds_store)$|^~\$|^\._/i;
  const VIEWABLE = /\.(pdf|png|jpe?g|gif|webp|mp4|m4v|mov|webm|mp3|m4a|wav|ogg)$/i;

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (n) => { n = Number(n) || 0; if (n < 1024) return n + " B"; if (n < 1048576) return Math.round(n / 1024) + " KB"; if (n < 1073741824) return (n / 1048576).toFixed(1) + " MB"; return (n / 1073741824).toFixed(2) + " GB"; };
  const collate = new Intl.Collator("ko", { numeric: true, sensitivity: "base" });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const baseName = (t) => String(t || "").split("/").pop();
  const extOf = (n) => { const m = String(n || "").match(/\.([a-z0-9]{1,5})$/i); return m ? m[1].toUpperCase() : ""; };
  const cleanPath = (p) => String(p || "").split(/[\\/]+/).map((s) => s.trim()).filter((s) => s && s !== "." && s !== "..").join("/");
  const isR2Path = (p) => /^https?:\/\//.test(String(p || ""));
  const r2Base = () => String(window.R2_UPLOAD_URL || "").replace(/\/$/, "");

  // ── 로그인 · 요청 ──
  function sbKey() { try { return "sb-" + new URL(window.SUPABASE_URL).hostname.split(".")[0] + "-auth-token"; } catch (e) { return ""; } }
  function session() {
    try { const s = JSON.parse(localStorage.getItem(sbKey()) || "null"); return s && s.currentSession ? s.currentSession : s; } catch (e) { return null; }
  }
  const token = () => { const s = session(); return (s && s.access_token) || ""; };
  const me = () => { const s = session(); return (s && s.user) || null; };
  // 큰 폴더는 한 시간 넘게 걸린다 — 파일마다 로그인 열쇠가 곧 끝나는지 보고 새로 받는다(auth.js 의 Supabase 클라이언트)
  // 페이지를 처음 열 때도 쓴다: 한 시간 넘게 지나 열면 브라우저에 남은 열쇠가 이미 끝나 「JWT expired」가 났다(2026-12-11).
  // auth.js 는 이 파일보다 늦게 실릴 수 있어 잠깐 기다린다.
  async function freshToken() {
    const s = session(); const exp = Number(s && s.expires_at) || 0;
    if (!exp || exp * 1000 > Date.now() + 120000) return;
    for (let i = 0; i < 60 && !(window.__sb && window.__sb.auth); i++) await sleep(100);
    try { if (window.__sb && window.__sb.auth) await window.__sb.auth.getSession(); } catch (e) {}
  }
  function hdr(extra) {
    const h = { apikey: window.SUPABASE_ANON_KEY };
    const t = token(); if (t) h.Authorization = "Bearer " + t;
    return Object.assign(h, extra || {});
  }
  async function jfetch(url, opts, ms) {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), ms || 15000);
    let res;
    try { res = await fetch(url, Object.assign({ signal: ctl.signal }, opts || {})); }
    catch (e) { throw new Error(e.name === "AbortError" ? "서버 응답이 늦습니다" : "네트워크 오류"); }
    finally { clearTimeout(tm); }
    const txt = await res.text();
    let d = null; try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
    if (!res.ok) { const err = new Error((d && (d.error || d.message || d.msg || d.hint)) || "HTTP " + res.status); err.status = res.status; throw err; }
    return d;
  }
  const rest = (path) => window.SUPABASE_URL + "/rest/v1/" + path;

  async function isAdminUser(uid) {
    try { const r = await jfetch(rest("admins?uid=eq." + uid + "&select=uid"), { headers: hdr() }, 8000); return Array.isArray(r) && r.length > 0; }
    catch (e) { return false; }
  }
  async function listRows() {
    const cats = AREAS.map((a) => a.cat).join(",");
    const out = [];
    for (let off = 0; off < 100000; off += 1000) {
      const r = await jfetch(rest(`resources?select=id,category,title,path,size,created_at&category=in.(${cats})&order=id.asc&limit=1000&offset=${off}`), { headers: hdr() }, 15000);
      out.push(...(r || []));
      if (!r || r.length < 1000) break;
    }
    return out;
  }

  // 파일 워커가 나눠 올리기(/mpu/)와 ?dl= 내려받기를 아는 판인지(20261211tr1 부터)
  let workerNew = null;
  async function checkWorker() {
    if (workerNew !== null || !r2Base()) return workerNew;
    try { const d = await jfetch(r2Base() + "/version", {}, 8000); workerNew = String((d && d.version) || "").slice(0, 8) >= "20261211"; }
    catch (e) { workerNew = false; }
    return workerNew;
  }

  // ── 상태 ──
  let admin = false;
  const rowsBy = {};                      // cat → rows
  AREAS.forEach((a) => { a.path = ""; a.job = null; rowsBy[a.cat] = []; });

  // 지금 폴더(prefix)의 바로 아래 폴더 · 파일
  function childrenOf(cat, prefix) {
    const folders = new Map(); const files = [];
    const pre = prefix ? prefix + "/" : "";
    rowsBy[cat].forEach((r) => {
      const t = String(r.title || "");
      if (pre && t.indexOf(pre) !== 0) return;
      const tail = t.slice(pre.length);
      const i = tail.indexOf("/");
      if (i < 0) { files.push(r); return; }
      const name = tail.slice(0, i);
      const f = folders.get(name) || { name, n: 0, bytes: 0 };
      f.n++; f.bytes += Number(r.size) || 0;
      folders.set(name, f);
    });
    return {
      folders: [...folders.values()].sort((a, b) => collate.compare(a.name, b.name)),
      files: files.sort((a, b) => collate.compare(baseName(a.title), baseName(b.title))),
    };
  }

  const FOLDER_SVG = '<svg class="tr-ico" viewBox="0 0 20 16" aria-hidden="true"><path d="M1.5 2.5h6l1.6 2h9.4v9.5H1.5z" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';

  // ── 그리기 ──
  function render(a) {
    const { folders, files } = childrenOf(a.cat, a.path);
    const segs = a.path ? a.path.split("/") : [];
    const crumbs = [segs.length
        ? `<button type="button" class="tr-crumb tr-root" data-depth="0">${esc(a.label)}</button>`
        : `<span class="tr-crumb-cur tr-root">${esc(a.label)}</span>`]
      .concat(segs.map((s, i) => i === segs.length - 1
        ? `<span class="tr-crumb-cur">${esc(s)}</span>`
        : `<button type="button" class="tr-crumb" data-depth="${i + 1}">${esc(s)}</button>`))
      .join('<span class="tr-sep">/</span>');
    const busy = a.job && a.job.running;
    const acts = admin ? `<div class="tr-acts">
        <button type="button" class="btn btn-line tr-pick-folder"${busy ? " disabled" : ""}>폴더 올리기</button>
        <button type="button" class="btn btn-line tr-pick-files"${busy ? " disabled" : ""}>파일 올리기</button>
        <input type="file" class="tr-in-folder" webkitdirectory directory multiple hidden />
        <input type="file" class="tr-in-files" multiple hidden />
      </div>` : "";
    const list = folders.map((f) => `<div class="tr-row tr-folder" data-folder="${esc(f.name)}">
        <button type="button" class="tr-open">${FOLDER_SVG}<span class="tr-name">${esc(f.name)}</span></button>
        <span class="tr-meta">파일 ${f.n}개 · ${fmtSize(f.bytes)}</span>
        <span class="tr-btns">${admin ? `<button type="button" class="tr-btn tr-del-folder"${busy ? " disabled" : ""}>삭제</button>` : ""}</span>
      </div>`).concat(files.map((r) => {
        const nm = baseName(r.title);
        return `<div class="tr-row tr-file" data-id="${r.id}">
        <span class="tr-ext">${esc(extOf(nm) || "FILE")}</span>
        ${VIEWABLE.test(nm) ? `<button type="button" class="tr-open tr-view" title="새 창에서 보기"><span class="tr-name">${esc(nm)}</span></button>` : `<span class="tr-open tr-plain"><span class="tr-name">${esc(nm)}</span></span>`}
        <span class="tr-meta">${fmtSize(r.size)}</span>
        <span class="tr-btns"><button type="button" class="tr-btn tr-dl">내려받기</button>${admin ? `<button type="button" class="tr-btn tr-del"${busy ? " disabled" : ""}>삭제</button>` : ""}</span>
      </div>`;
      })).join("");
    a.el.innerHTML = `<div class="tr-box${admin ? " tr-admin" : ""}">
        <div class="tr-bar"><nav class="tr-crumbs" aria-label="폴더 위치">${crumbs}</nav>${acts}</div>
        ${admin ? `<p class="tr-hint">폴더나 파일을 이 칸에 끌어다 놓으면 지금 보고 있는 폴더 안에 폴더 모양 그대로 올라갑니다.</p>` : ""}
        <div class="tr-prog"${a.job ? "" : " hidden"}></div>
        <div class="tr-list">${list || `<p class="tr-empty">${a.path ? "빈 폴더입니다." : "등록된 자료가 없습니다."}</p>`}</div>
      </div>`;
    if (a.job) drawJob(a);
    wire(a);
    if (a.cat === "teacher-ss") drawWeek();
  }

  // ── 이번 주 교사용 주보 ──
  const week = { on: false, sec: null, key: "", view: null };
  function thisSunday(now) {   // 한국 날짜로 오늘이 주일이면 오늘, 아니면 다가오는 주일 → "20270103"
    const d = new Date((now || Date.now()) + 9 * 3600e3);
    d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
    return d.toISOString().slice(0, 10).replace(/-/g, "");
  }
  function dateIn(name) {   // 파일 이름의 마지막 날짜. 20270103 · 2027-01-03 · 2027.01.03
    const m = [...name.matchAll(/(?:^|\D)(20\d{2})[-_. ]?(\d{2})[-_. ]?(\d{2})(?!\d)/g)].pop();
    return m ? m[1] + m[2] + m[3] : "";
  }
  function weekRow(rows, day) {
    const hit = rows.filter((r) => { const n = baseName(r.title).normalize("NFC"); return /\.pdf$/i.test(n) && n.indexOf("교사용") >= 0 && dateIn(n) === day; });
    const inMonth = (r) => (String(r.title).indexOf(day.slice(2, 6)) === 0 ? 1 : 0);   // 그 달 폴더(2701…)의 것을 먼저, 그다음 나중에 올린 것
    return hit.sort((x, y) => inMonth(y) - inMonth(x) || Number(y.id) - Number(x.id))[0] || null;
  }
  function placeWeek() {
    const inTeacher = !!location.hash;
    const first = document.querySelector("#teacher .tr-area"), hero = document.querySelector(".page-hero");
    if (inTeacher && first) { week.sec.className = "tr-week"; first.before(week.sec); }
    else if (hero) { week.sec.className = "block tr-week-top"; hero.after(week.sec); }
  }
  async function drawWeek() {
    if (!week.on) return;
    const day = thisSunday(), row = weekRow(rowsBy["teacher-ss"] || [], day), key = day + ":" + (row ? row.id : "");
    if (week.key === key) return;   // 폴더를 여닫을 때마다 다시 펴지 않는다
    week.key = key;
    if (week.view) { week.view.destroy(); week.view = null; }
    if (!week.sec) { week.sec = document.createElement("section"); week.sec.id = "teacherWeek"; placeWeek(); window.addEventListener("hashchange", placeWeek); }
    const when = `${Number(day.slice(4, 6))}월 ${Number(day.slice(6))}일 주일`;
    week.sec.innerHTML = `<div class="container"><div class="tr-week-head"><div><h3>이번 주 교사용 주보</h3><p>${when} · 유초등부</p></div>
        ${row ? `<div class="tr-acts"><button type="button" class="btn btn-line tr-week-open">새 창에서 보기</button><button type="button" class="btn btn-line tr-week-dl">내려받기</button></div>` : ""}</div>
      <div class="tr-week-view">${row ? "" : `<p class="tr-empty">${when} 교사용 주보가 아직 올라오지 않았습니다.</p>${admin ? `<p class="tr-hint">주일학교 칸에 이름에 「교사용」과 ${day} 이 든 PDF 를 올리면 여기에 보입니다.</p>` : ""}`}</div></div>`;
    if (!row) return;
    week.sec.querySelector(".tr-week-open").onclick = () => openView(row);
    const dl = week.sec.querySelector(".tr-week-dl"); dl.onclick = () => download(row, dl);
    const box = week.sec.querySelector(".tr-week-view");
    try {
      const url = await signedOf(row);
      if (week.key !== key) return;
      week.view = window.WPCYoram.mount(box, { url, size: Number(row.size) || 0, title: baseName(row.title), what: "주보를" });
    } catch (e) { if (week.key === key) box.innerHTML = '<p class="tr-empty">주보를 펴지 못했습니다. 「새 창에서 보기」를 눌러 주세요.</p>'; }
  }
  async function seesWeek() {
    if (admin) return true;
    try { const c = await jfetch(rest("rpc/ss_context"), { method: "POST", headers: hdr({ "Content-Type": "application/json" }), body: "{}" }, 8000); return !!c && c.isTeacher === true && String(c.dept || "").split(",").some((d) => d.trim() === "유초등부"); }
    catch (e) { return false; }
  }

  // 올리는 동안 목록은 1.5초에 한 번만 다시 그린다
  function softRender(a) {
    if (a._t) return;
    a._t = setTimeout(() => { a._t = null; render(a); }, 1500);
  }

  function wire(a) {
    const box = a.el.querySelector(".tr-box");
    a.el.querySelectorAll(".tr-crumb").forEach((b) => b.addEventListener("click", () => {
      const d = Number(b.getAttribute("data-depth")) || 0;
      a.path = a.path ? a.path.split("/").slice(0, d).join("/") : "";
      render(a);
    }));
    a.el.querySelectorAll(".tr-folder").forEach((el) => {
      const name = el.getAttribute("data-folder");
      el.querySelector(".tr-open").addEventListener("click", () => { a.path = a.path ? a.path + "/" + name : name; render(a); });
      const del = el.querySelector(".tr-del-folder");
      if (del) del.addEventListener("click", () => deleteFolder(a, (a.path ? a.path + "/" : "") + name, del));
    });
    a.el.querySelectorAll(".tr-file").forEach((el) => {
      const row = rowsBy[a.cat].find((r) => String(r.id) === el.getAttribute("data-id"));
      if (!row) return;
      const dl = el.querySelector(".tr-dl");
      dl.addEventListener("click", () => download(row, dl));
      const view = el.querySelector(".tr-view");
      if (view) view.addEventListener("click", () => openView(row));
      const del = el.querySelector(".tr-del");
      if (del) del.addEventListener("click", () => deleteFile(a, row, del));
    });
    if (!admin) return;
    const inFolder = a.el.querySelector(".tr-in-folder");
    const inFiles = a.el.querySelector(".tr-in-files");
    a.el.querySelector(".tr-pick-folder").addEventListener("click", () => inFolder.click());
    a.el.querySelector(".tr-pick-files").addEventListener("click", () => inFiles.click());
    inFolder.addEventListener("change", () => { const l = fromInput(inFolder.files); inFolder.value = ""; startUpload(a, l); });
    inFiles.addEventListener("change", () => { const l = fromInput(inFiles.files); inFiles.value = ""; startUpload(a, l); });
    ["dragenter", "dragover"].forEach((ev) => box.addEventListener(ev, (e) => {
      if (!e.dataTransfer || [...(e.dataTransfer.types || [])].indexOf("Files") < 0) return;
      e.preventDefault(); box.classList.add("drag");
    }));
    box.addEventListener("dragleave", (e) => { if (!box.contains(e.relatedTarget)) box.classList.remove("drag"); });
    box.addEventListener("drop", (e) => {
      if (!e.dataTransfer) return;
      e.preventDefault(); box.classList.remove("drag");
      if (a.job && a.job.running) { alert("올리는 중입니다. 다 끝난 뒤에 다시 놓아 주세요."); return; }
      // 끌어 놓은 항목은 이 이벤트가 끝나면 사라지므로 폴더 입구(entry)를 먼저 모두 받아 둔다
      const entries = [...(e.dataTransfer.items || [])].map((it) => (it.kind === "file" && it.webkitGetAsEntry ? it.webkitGetAsEntry() : null)).filter(Boolean);
      const plain = entries.length ? null : fromInput(e.dataTransfer.files);
      (entries.length ? fromEntries(entries) : Promise.resolve(plain))
        .then((l) => startUpload(a, l))
        .catch((err) => alert("폴더를 읽지 못했습니다: " + err.message));
    });
  }

  // ── 올릴 파일 모으기: { file, rel(칸 안 지금 폴더에서 본 경로) } ──
  function fromInput(fileList) {
    return [...(fileList || [])].map((f) => ({ file: f, rel: cleanPath(f.webkitRelativePath || f.name) }));
  }
  async function fromEntries(entries) {
    const out = [];
    const readAll = (dir) => new Promise((resolve, reject) => {
      const reader = dir.createReader(); const all = [];
      const step = () => reader.readEntries((batch) => { if (!batch.length) resolve(all); else { all.push(...batch); step(); } }, reject);
      step();
    });
    async function walk(entry, prefix) {
      if (entry.isFile) {
        const f = await new Promise((resolve, reject) => entry.file(resolve, reject));
        out.push({ file: f, rel: cleanPath(prefix + f.name) });
      } else if (entry.isDirectory) {
        const kids = await readAll(entry);
        for (const k of kids) await walk(k, prefix + entry.name + "/");
      }
    }
    for (const en of entries) await walk(en, "");
    return out;
  }

  // ── 올리기 ──
  function mediaType(f) {
    if (f.type) return f.type;
    const m = String(f.name || "").toLowerCase().match(/\.([a-z0-9]{1,5})$/);
    const T = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", pdf: "application/pdf" };
    return (m && T[m[1]]) || "application/octet-stream";
  }
  // 진행률이 보이게 XHR 로 보낸다
  function xhrPost(job, url, body, headers, onProg) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      job.xhrs.add(x);
      x.open("POST", url);
      Object.keys(headers).forEach((k) => x.setRequestHeader(k, headers[k]));
      x.upload.onprogress = (e) => { if (e.lengthComputable && onProg) onProg(e.loaded / e.total); };
      const done = () => job.xhrs.delete(x);
      x.onerror = () => { done(); reject(new Error("네트워크 오류")); };
      x.onabort = () => { done(); reject(new Error("멈춤")); };
      x.onload = () => {
        done();
        let d = {}; try { d = JSON.parse(x.responseText || "{}"); } catch (e) {}
        if (x.status >= 200 && x.status < 300) resolve(d);
        else { const err = new Error(d.error || "HTTP " + x.status); err.status = x.status; reject(err); }
      };
      x.send(body);
    });
  }
  const retryable = (e) => !e.status || e.status >= 500 || e.status === 429;
  async function withRetry(job, fn) {
    for (let i = 0; ; i++) {
      try { return await fn(); }
      catch (e) { if (job.stopped || i >= 2 || !retryable(e)) throw e; await sleep(2000 * (i + 1)); await freshToken(); }
    }
  }

  async function putSmall(job, file, onProg) {
    return withRetry(job, () => xhrPost(job, r2Base() + "/upload", file, {
      Authorization: "Bearer " + token(), "Content-Type": mediaType(file),
      "x-filename": encodeURIComponent(file.name || "file"), "x-folder": "resources",
    }, onProg));
  }
  async function putBig(job, file, onProg) {
    const post = (op, body) => jfetch(r2Base() + "/mpu/" + op, {
      method: "POST", headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" }, body: JSON.stringify(body),
    }, 30000);
    const c = await withRetry(job, () => post("create", { folder: "resources", filename: file.name, type: mediaType(file), size: file.size }));
    try {
      const parts = [];
      for (let off = 0, n = 1; off < file.size; off += PART, n++) {
        if (job.stopped) throw new Error("멈춤");
        const blob = file.slice(off, Math.min(off + PART, file.size));
        await freshToken();
        const u = r2Base() + "/mpu/part?key=" + encodeURIComponent(c.key) + "&id=" + encodeURIComponent(c.uploadId) + "&n=" + n;
        const r = await withRetry(job, () => xhrPost(job, u, blob, { Authorization: "Bearer " + token(), "Content-Type": "application/octet-stream" },
          (p) => onProg((off + p * blob.size) / file.size)));
        parts.push({ n: r.n, etag: r.etag });
      }
      return await withRetry(job, () => post("complete", { key: c.key, id: c.uploadId, parts }));
    } catch (e) {
      post("abort", { key: c.key, id: c.uploadId }).catch(() => {});
      throw e;
    }
  }
  async function addRow(cat, title, url, size) {
    const r = await jfetch(rest("resources"), {
      method: "POST", headers: hdr({ "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify({ category: cat, title, path: url, size }),
    }, 15000);
    return Array.isArray(r) ? r[0] : r;
  }
  function r2KeyOf(path) {
    const m = String(path || "").match(/\/f\/(.+)$/);
    if (!m) return "";
    try { return m[1].split("/").map(decodeURIComponent).join("/"); } catch (e) { return ""; }
  }
  async function removeObject(row) {
    if (isR2Path(row.path)) {
      const k = r2KeyOf(row.path);
      if (k && window.ChurchUpload) { try { await window.ChurchUpload.remove(k); } catch (e) {} }
    } else if (row.path) {
      try { await fetch(window.SUPABASE_URL + "/storage/v1/object/resources/" + row.path.split("/").map(encodeURIComponent).join("/"), { method: "DELETE", headers: hdr() }); } catch (e) {}
    }
  }
  async function deleteRows(rows) {
    for (let i = 0; i < rows.length; i += 100) {
      const ids = rows.slice(i, i + 100).map((r) => r.id).join(",");
      await jfetch(rest("resources?id=in.(" + ids + ")"), { method: "DELETE", headers: hdr({ Prefer: "return=minimal" }) }, 15000);
    }
  }

  async function startUpload(a, items) {
    items = (items || []).filter((it) => it.rel && !JUNK.test(baseName(it.rel)));
    if (!items.length) { alert("올릴 파일이 없습니다."); return; }
    if (a.job && a.job.running) return;
    if (!r2Base() || !window.ChurchUpload) { alert("파일 서버가 아직 설정되지 않았습니다."); return; }
    await checkWorker();
    const total = items.reduce((s, it) => s + it.file.size, 0);
    const bigN = items.filter((it) => it.file.size > BIG).length;
    if (bigN && !workerNew) {
      if (!confirm(`100MB 넘는 파일 ${bigN}개는 파일 서버를 새 판으로 바꾼 뒤에 올릴 수 있습니다.\n나머지 파일만 먼저 올릴까요?`)) return;
    }
    const where = (a.path ? a.label + " / " + a.path : a.label);
    if (items.length > 1 && !confirm(`‘${where}’ 안에 파일 ${items.length}개(${fmtSize(total)})를 올립니다. 폴더 모양은 그대로 남습니다.\n올리는 동안 이 창을 닫지 마세요. 시작할까요?`)) return;

    const pre = a.path ? a.path + "/" : "";
    const have = new Map(); rowsBy[a.cat].forEach((r) => { const l = have.get(r.title) || []; l.push(r); have.set(r.title, l); });
    const job = a.job = {
      running: true, stopped: false, xhrs: new Set(),
      queue: items.map((it) => ({ file: it.file, title: pre + it.rel })),
      total: items.length, totalBytes: total, doneBytes: 0, live: new Map(),
      ok: 0, skipped: 0, failed: [], cur: "",
    };
    render(a);
    async function one(it) {
      const f = it.file;
      const old = have.get(it.title) || [];
      if (old.some((r) => Number(r.size) === f.size)) { job.skipped++; job.doneBytes += f.size; return; }   // 같은 자리 · 같은 크기 = 이미 올린 것
      if (!f.size) { job.failed.push({ it, why: "빈 파일" }); return; }
      if (f.size > BIG && !workerNew) { job.failed.push({ it, why: "100MB 넘음 — 파일 서버 새 판 필요" }); job.doneBytes += f.size; return; }
      job.live.set(it, 0);
      try {
        await freshToken();
        const prog = (p) => { job.live.set(it, p * f.size); drawJob(a); };
        const up = f.size > BIG ? await putBig(job, f, prog) : await putSmall(job, f, prog);
        const row = await withRetry(job, () => addRow(a.cat, it.title, up.url, f.size));
        if (row && row.id) rowsBy[a.cat].push(row);
        // 같은 자리에 크기가 다른 예전 파일이 있었으면 새 것으로 바꾼다
        if (old.length) { try { await deleteRows(old); old.forEach(removeObject); rowsBy[a.cat] = rowsBy[a.cat].filter((r) => old.indexOf(r) < 0); } catch (e) {} }
        job.ok++;
        softRender(a);
      } catch (e) {
        if (!job.stopped) job.failed.push({ it, why: e.message });
      } finally {
        job.live.delete(it); job.doneBytes += f.size; drawJob(a);
      }
    }
    const runners = [];
    for (let i = 0; i < POOL; i++) runners.push((async () => {
      while (job.queue.length && !job.stopped) {
        const it = job.queue.shift();
        job.cur = it.title;
        await one(it);
      }
    })());
    await Promise.all(runners);
    job.running = false;
    clearTimeout(a._t); a._t = null;
    render(a);
  }

  function drawJob(a) {
    const job = a.job; const box = a.el.querySelector(".tr-prog");
    if (!job || !box) return;
    box.hidden = false;
    let live = 0; job.live.forEach((v) => (live += v));
    const bytes = Math.min(job.totalBytes, job.doneBytes + live);
    const pct = job.totalBytes ? Math.floor((bytes / job.totalBytes) * 100) : 100;
    const doneN = job.ok + job.skipped + job.failed.length;
    if (job.running) {
      const now = [...job.live.keys()].map((it) => esc(baseName(it.title))).join(", ");
      box.innerHTML = `<div class="tr-prog-top"><strong>올리는 중</strong> · ${doneN} / ${job.total}개 · ${fmtSize(bytes)} / ${fmtSize(job.totalBytes)} (${pct}%)
          <button type="button" class="tr-btn tr-stop"${job.stopped ? " disabled" : ""}>${job.stopped ? "멈추는 중…" : "멈추기"}</button></div>
        <div class="tr-bar-out"><div class="tr-bar-in" style="width:${pct}%"></div></div>
        <p class="tr-now">${now ? "지금: " + now : ""}</p>`;
      const stop = box.querySelector(".tr-stop");
      if (stop) stop.onclick = () => { job.stopped = true; job.xhrs.forEach((x) => { try { x.abort(); } catch (e) {} }); drawJob(a); };
      return;
    }
    const fails = job.failed.length ? `<ul class="tr-fails">${job.failed.slice(0, 30).map((f) => `<li>${esc(f.it.title)} — ${esc(f.why)}</li>`).join("")}${job.failed.length > 30 ? `<li>그 밖에 ${job.failed.length - 30}개</li>` : ""}</ul>` : "";
    const left = job.stopped ? job.total - doneN : 0;
    box.innerHTML = `<div class="tr-prog-top"><strong>${job.stopped ? "멈췄습니다" : "다 올렸습니다"}</strong> · 올림 ${job.ok}개${job.skipped ? ` · 이미 있어 건너뜀 ${job.skipped}개` : ""}${job.failed.length ? ` · <span class="tr-bad">못 올림 ${job.failed.length}개</span>` : ""}${left ? ` · 남은 것 ${left}개` : ""}
        <button type="button" class="tr-btn tr-close">닫기</button></div>${fails}
      ${job.failed.length || left ? `<p class="tr-now">같은 폴더를 다시 올리면 이미 올라간 파일은 건너뛰고 나머지만 올립니다.</p>` : ""}`;
    box.querySelector(".tr-close").onclick = () => { a.job = null; render(a); };
  }

  window.addEventListener("beforeunload", (e) => {
    if (AREAS.some((a) => a.job && a.job.running)) { e.preventDefault(); e.returnValue = ""; }
  });

  // ── 보기 · 내려받기 ──
  async function signedOf(row) {
    if (isR2Path(row.path)) {
      const map = window.ChurchUpload && window.ChurchUpload.signUrls ? await window.ChurchUpload.signUrls([row.path]) : {};
      return map[row.path] || row.path;
    }
    const d = await jfetch(window.SUPABASE_URL + "/storage/v1/object/sign/resources/" + row.path.split("/").map(encodeURIComponent).join("/"), {
      method: "POST", headers: hdr({ "Content-Type": "application/json" }), body: JSON.stringify({ expiresIn: 3600 }),
    }, 10000);
    return window.SUPABASE_URL + "/storage/v1" + d.signedURL;
  }
  async function download(row, btn) {
    const name = baseName(row.title);
    const old = btn.textContent; btn.textContent = "준비 중…"; btn.disabled = true;
    try {
      const u = await signedOf(row);
      await checkWorker();
      const a = document.createElement("a");
      if (isR2Path(row.path) && workerNew && /\/p\//.test(u)) {
        a.href = u + (u.indexOf("?") < 0 ? "?" : "&") + "dl=" + encodeURIComponent(name);   // 워커가 이 이름으로 내려받게 한다(큰 영상도 메모리에 담지 않음)
      } else if (!isR2Path(row.path)) {
        a.href = u + "&download=" + encodeURIComponent(name);
      } else {
        const res = await fetch(u); if (!res.ok) throw new Error("HTTP " + res.status);   // 예전 워커: 받아서 저장
        const obj = URL.createObjectURL(await res.blob());
        a.href = obj; a.download = name; setTimeout(() => URL.revokeObjectURL(obj), 60000);
      }
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { alert("내려받기 오류: " + e.message); }
    btn.textContent = old; btn.disabled = false;
  }
  async function openView(row) {
    const w = window.open("", "_blank");   // 팝업 막기를 피하려고 누르는 순간 창을 먼저 연다
    try {
      const u = await signedOf(row);
      if (w) w.location.href = u; else location.href = u;
    } catch (e) { if (w) w.close(); alert("열기 오류: " + e.message); }
  }

  // ── 지우기 (관리자) ──
  async function deleteFile(a, row, btn) {
    if (!confirm(`‘${baseName(row.title)}’ 파일을 지울까요?`)) return;
    btn.disabled = true;
    try {
      await deleteRows([row]);
      rowsBy[a.cat] = rowsBy[a.cat].filter((r) => r !== row);
      removeObject(row);
      render(a);
    } catch (e) { btn.disabled = false; alert("삭제 오류: " + e.message); }
  }
  async function deleteFolder(a, full, btn) {
    const inside = rowsBy[a.cat].filter((r) => String(r.title).indexOf(full + "/") === 0);
    if (!inside.length) return;
    if (!confirm(`‘${baseName(full)}’ 폴더와 그 안의 파일 ${inside.length}개를 모두 지울까요?\n지운 파일은 되돌릴 수 없습니다.`)) return;
    btn.disabled = true; btn.textContent = "지우는 중…";
    try {
      await deleteRows(inside);
      const gone = new Set(inside);
      rowsBy[a.cat] = rowsBy[a.cat].filter((r) => !gone.has(r));
      render(a);
      for (let i = 0; i < inside.length; i += 5) await Promise.all(inside.slice(i, i + 5).map(removeObject));
    } catch (e) { alert("삭제 오류: " + e.message); load(); }
  }

  // ── 시작 ──
  // 교사 = 교적의 주일학교 직분이 교사 · 부장 · 서기(계정이 교적에 연결된 정회원) 또는 권한 관리의 교사 권한(member_links.can_teach, 2026-12-12) + 관리자 — is_ss_teacher()
  function lock(loggedIn) {
    AREAS.forEach((a) => {
      a.el.innerHTML = `<div class="member-lock"><h3>${esc(a.label)} · 교사 전용</h3>` + (loggedIn
        ? `<p>주일학교 교사만 볼 수 있습니다(교적의 주일학교 직분이 교사 · 부장 · 서기인 분, 또는 권한 관리에서 교사 권한을 받은 분). 교사인데 이 글이 보이면 교회 사무실에 교사 권한을 부탁해 주세요.</p></div>`
        : `<p>주일학교 교사(교사 · 부장 · 서기)가 로그인하면 교사 자료를 보고 내려받을 수 있습니다.</p>
        <button type="button" class="btn btn-line tr-login" style="margin-top:12px;">로그인</button></div>`);
    });
    document.querySelectorAll(".tr-login").forEach((b) => b.addEventListener("click", () => {
      const m = document.getElementById("authModal"); if (m) { m.hidden = false; document.body.style.overflow = "hidden"; }
    }));
  }
  async function isTeacher() {   // true · false, 물어보지 못하면 null(목록은 데이터베이스가 어차피 교사에게만 준다)
    try { const r = await jfetch(rest("rpc/is_ss_teacher"), { method: "POST", headers: hdr({ "Content-Type": "application/json" }), body: "{}" }, 8000); return r === true; }
    catch (e) { return null; }
  }
  async function load() {
    await freshToken();
    const u = me();
    if (!u || !u.id) { lock(false); return; }
    AREAS.forEach((a) => (a.el.innerHTML = '<p class="qt-loading">불러오는 중…</p>'));
    admin = await isAdminUser(u.id);
    if (!admin && (await isTeacher()) === false) { lock(true); return; }
    try {
      const [rows, sees] = await Promise.all([listRows(), seesWeek()]);
      week.on = sees;
      AREAS.forEach((a) => { rowsBy[a.cat] = rows.filter((r) => r.category === a.cat); render(a); });
    } catch (e) {
      AREAS.forEach((a) => (a.el.innerHTML = `<p class="qt-loading">불러오기 오류: ${esc(e.message)}</p>`));
    }
  }
  window.__teacherRes = { load, areas: AREAS, rows: rowsBy, thisSunday, weekRow };   // 시험용
  load();
})();
