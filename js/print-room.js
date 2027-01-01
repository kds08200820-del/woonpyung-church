/* ============================================================
   운평장로교회 — 자료실 > 인쇄실 (2027-01-01 담임목사 지시)
   - 담임목사(주인: 올리기 · 지우기까지)와 권한 관리에서 「인쇄실」을 받은 분(보기 · 인쇄 · 복사 · 내려받기)만 본다.
     다른 분께는 칸 자체가 보이지 않는다. 막는 것은 서버(RLS · 저장소 정책)가 한다
     — supabase/20270101_1900_print_room.sql · 20270101_2100_print_room_members.sql (rpc print_room_access · 표 print_docs · 비공개 버킷 print-room)
   - 날짜별로 중고등부 교재 · 기도문 · 찬송 · 기타.
   - 글(txt): 복사 · 인쇄 · 내려받기.  PDF: 바로 인쇄.
     Word 는 브라우저가 인쇄하지 못한다 → 이름이 같은 PDF 를 함께 올리면 한 줄로 묶어 [인쇄]는 PDF 로, [Word]는 내려받기로 한다.
   ============================================================ */
(function () {
  const sec = document.getElementById("print");
  const el = document.getElementById("printRoom");
  if (!sec || !el || !window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) return;
  const BUCKET = "print-room";
  const SECTIONS = [["youth", "중고등부 교재"], ["prayer", "기도문"], ["hymn", "찬송 · 찬양"], ["etc", "기타"]];
  const TYPES = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const extOf = (n) => { const m = String(n).match(/\.([a-z0-9]{1,5})$/i); return m ? m[1].toLowerCase() : ""; };
  const stemOf = (n) => String(n).replace(/\.[a-z0-9]{1,5}$/i, "");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const dow = (d) => new Date(d + "T00:00:00Z").getUTCDay();
  const fmtDate = (d) => { const p = d.split("-"); return `${p[0]}년 ${+p[1]}월 ${+p[2]}일 (${"일월화수목금토"[dow(d)]})`; };
  function nextSunday() { const t = kstToday(); return new Date(Date.parse(t) + ((7 - dow(t)) % 7) * 864e5).toISOString().slice(0, 10); }

  // ── 로그인 · 요청 (자료실의 다른 칸과 같은 방법) ──
  function session() {
    try { const s = JSON.parse(localStorage.getItem("sb-" + new URL(window.SUPABASE_URL).hostname.split(".")[0] + "-auth-token") || "null"); return s && s.currentSession ? s.currentSession : s; }
    catch (e) { return null; }
  }
  async function freshToken() {
    const s = session(); const exp = Number(s && s.expires_at) || 0;
    if (!exp || exp * 1000 > Date.now() + 60000) return;
    for (let i = 0; i < 60 && !(window.__sb && window.__sb.auth); i++) await sleep(100);
    try { if (window.__sb && window.__sb.auth) await window.__sb.auth.getSession(); } catch (e) {}
  }
  async function api(path, opts, ms) {
    await freshToken();
    const s = session(); const o = Object.assign({}, opts);
    o.headers = Object.assign({ apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + ((s && s.access_token) || "") }, o.headers);
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), ms || 15000); o.signal = ctl.signal;
    try {
      const res = await fetch(window.SUPABASE_URL + path, o);
      const txt = await res.text();
      let d = null; try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
      if (!res.ok) throw new Error((d && (d.message || d.error)) || "HTTP " + res.status);
      return d;
    } catch (e) { throw e.name === "AbortError" ? new Error("서버 응답이 늦습니다") : e; }
    finally { clearTimeout(tm); }
  }
  const JSONH = { "Content-Type": "application/json" };
  const encPath = (p) => p.split("/").map(encodeURIComponent).join("/");
  async function signed(row) {
    const d = await api(`/storage/v1/object/sign/${BUCKET}/${encPath(row.path)}`, { method: "POST", headers: JSONH, body: JSON.stringify({ expiresIn: 600 }) });
    return window.SUPABASE_URL + "/storage/v1" + d.signedURL;
  }
  async function removeObject(path) {
    try { await api(`/storage/v1/object/${BUCKET}/${encPath(path)}`, { method: "DELETE" }); } catch (e) {}
  }

  // ── 인쇄 ──
  let frame = null;
  function newFrame() {
    if (frame) frame.remove();
    frame = document.createElement("iframe");
    frame.className = "pr-frame"; frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
    return frame;
  }
  function printText(row) {
    const big = row.section === "prayer";   // 기도문은 강단에서 읽기 좋게 크게
    const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(stemOf(row.file_name))}</title><style>
      @page { size: A4; margin: 22mm 22mm 20mm; }
      body { margin: 0; color: #000; font-family: "Noto Serif KR", "바탕", Batang, serif; font-size: ${big ? 15 : 12}pt; line-height: 1.9; word-break: keep-all; }
      header { display: flex; justify-content: space-between; align-items: baseline; gap: 10mm; border-bottom: .3mm solid #000; padding-bottom: 3mm; margin-bottom: 7mm; }
      h1 { font-size: 17pt; line-height: 1.4; margin: 0; } small { font-size: 10pt; white-space: nowrap; }
      main { white-space: pre-wrap; overflow-wrap: anywhere; orphans: 2; widows: 2; }
      </style></head><body><header><h1>${esc(stemOf(row.file_name))}</h1><small>운평장로교회 · ${esc(fmtDate(row.service_date))}</small></header><main>${esc(row.body)}</main></body></html>`;
    if (isIOS) {   // 아이폰 · 아이패드는 숨은 창을 인쇄하지 못한다
      const w = window.open("", "_blank"); if (!w) throw new Error("새 창이 막혔습니다. 팝업을 허용해 주세요.");
      w.document.write(html); w.document.close(); w.focus(); w.print(); return;
    }
    const f = newFrame();
    f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); };
    f.srcdoc = html; document.body.appendChild(f);
  }
  async function printPdf(row) {
    const w = isIOS ? window.open("", "_blank") : null;
    try {
      const u = await signed(row);
      if (isIOS) { if (w) w.location.href = u; else location.href = u; return; }
      const res = await fetch(u); if (!res.ok) throw new Error("HTTP " + res.status);
      const obj = URL.createObjectURL(new Blob([await res.blob()], { type: TYPES.pdf }));
      const f = newFrame();
      f.onload = () => {
        setTimeout(() => {
          try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { window.open(obj, "_blank"); }
        }, 300);
      };
      f.src = obj; document.body.appendChild(f);
      setTimeout(() => URL.revokeObjectURL(obj), 10 * 60e3);
    } catch (e) { if (w) w.close(); throw e; }
  }
  async function download(row) {
    const a = document.createElement("a");
    if (row.body != null) {
      const obj = URL.createObjectURL(new Blob(["\ufeff" + row.body.replace(/\r?\n/g, "\r\n")], { type: "text/plain;charset=utf-8" }));
      a.href = obj; a.download = row.file_name; setTimeout(() => URL.revokeObjectURL(obj), 60000);
    } else a.href = (await signed(row)) + "&download=" + encodeURIComponent(row.file_name);
    document.body.appendChild(a); a.click(); a.remove();
  }
  async function copy(row, b) {
    await navigator.clipboard.writeText(row.body);
    b.textContent = "복사했습니다"; await sleep(1200);
  }

  // ── 그리기 ──
  let rows = [], openDays = null, owner = false;
  // 이름이 같은 Word · PDF 는 한 줄로 묶는다
  function pack(list) {
    const m = new Map();
    list.forEach((r) => { const k = stemOf(r.file_name); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "ko", { numeric: true }));
  }
  function rowHTML([stem, files]) {
    const pdf = files.find((r) => extOf(r.file_name) === "pdf");
    const text = files.find((r) => r.body != null);
    const b = (act, r, label, cls) => `<button type="button" class="pr-b ${cls || ""}" data-act="${act}" data-id="${r.id}">${label}</button>`;
    const main = pdf || text;
    return `<div class="pr-row"><span class="pr-name">${esc(stem)}${main ? "" : "<small>Word에서 열어 인쇄하세요</small>"}</span><span class="pr-btns">`
      + (main ? b("print", main, "인쇄", "main") : "")
      + (text ? b("copy", text, "복사") : "")
      + files.map((r) => b("dl", r, { docx: "Word", doc: "Word", pdf: "PDF", txt: "txt", hwp: "한글", hwpx: "한글", pptx: "PPT" }[extOf(r.file_name)] || "내려받기")).join("")
      + (owner ? `<button type="button" class="pr-b del" data-act="del" data-ids="${files.map((r) => r.id).join(",")}">삭제</button>` : "") + "</span></div>";
  }
  function renderList() {
    const days = [...new Set(rows.map((r) => r.service_date))].sort().reverse();
    const box = el.querySelector(".pr-days");
    if (!days.length) { box.innerHTML = '<p class="placeholder-note">아직 올린 자료가 없습니다.</p>'; return; }
    if (!openDays) { const coming = days.filter((d) => d >= kstToday()); openDays = new Set([coming.length ? coming[coming.length - 1] : days[0]]); }   // 다가오는 주일을 펴 둔다
    box.innerHTML = days.map((d) => {
      const of = rows.filter((r) => r.service_date === d);
      const body = SECTIONS.map(([id, label]) => {
        const p = pack(of.filter((r) => r.section === id));
        return p.length ? `<h3 class="pr-sec">${label}</h3>${p.map(rowHTML).join("")}` : "";
      }).join("");
      return `<details class="pr-day" data-day="${d}"${openDays.has(d) ? " open" : ""}><summary><span>${fmtDate(d)}</span><small>${of.length}개</small></summary><div class="pr-in">${body}</div></details>`;
    }).join("");
    box.querySelectorAll(".pr-day").forEach((x) => x.addEventListener("toggle", () => { if (x.open) openDays.add(x.dataset.day); else openDays.delete(x.dataset.day); }));
  }
  async function onAct(e) {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const row = rows.find((r) => String(r.id) === b.dataset.id);
    const old = b.textContent; b.disabled = true;
    try {
      if (b.dataset.act === "print") { if (row.body != null) printText(row); else { b.textContent = "준비 중…"; await printPdf(row); } }
      else if (b.dataset.act === "copy") await copy(row, b);
      else if (b.dataset.act === "dl") await download(row);
      else if (b.dataset.act === "del") {
        const ids = b.dataset.ids.split(","); const gone = rows.filter((r) => ids.includes(String(r.id)));
        if (confirm(`‘${stemOf(gone[0].file_name)}’ 을(를) 지울까요? 지운 자료는 되살릴 수 없습니다.`)) {
          await api(`/rest/v1/print_docs?id=in.(${ids.join(",")})`, { method: "DELETE" });
          gone.forEach((r) => { if (r.path) removeObject(r.path); });
          await reload(); return;
        }
      }
    } catch (err) { alert("오류: " + err.message); }
    b.textContent = old; b.disabled = false;
  }

  // ── 올리기 ──
  const guess = (n) => /중등|고등|교재|공과/.test(n) ? "youth" : /찬송|찬양|송영/.test(n) ? "hymn" : /기도|축도/.test(n) ? "prayer" : "etc";
  async function readText(file) {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { return new TextDecoder("euc-kr").decode(buf); }   // 옛 메모장 글
  }
  async function uploadOne(file, date, section) {
    const name = file.name.normalize("NFC"); const ext = extOf(name);   // 맥에서 온 한글 이름은 자모가 풀려 있다
    const row = { service_date: date, section: section || guess(name), file_name: name, size: file.size, path: null, body: null };
    const old = rows.find((r) => r.service_date === date && r.section === row.section && r.file_name === name);
    if (ext === "txt") row.body = await readText(file);
    else {
      row.path = `${date}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext ? "." + ext : ""}`;
      await api(`/storage/v1/object/${BUCKET}/${encPath(row.path)}`, { method: "POST", headers: { "Content-Type": file.type || TYPES[ext] || "application/octet-stream" }, body: file }, 180000);
    }
    try {
      await api("/rest/v1/print_docs?on_conflict=service_date,section,file_name", { method: "POST", headers: Object.assign({ Prefer: "resolution=merge-duplicates,return=minimal" }, JSONH), body: JSON.stringify(row) });
    } catch (e) { if (row.path) removeObject(row.path); throw e; }
    if (old && old.path) removeObject(old.path);
  }
  async function upload(files) {
    const list = [...files]; const msg = el.querySelector(".pr-msg"); const date = el.querySelector(".pr-date").value;
    if (!list.length) return;
    msg.className = "pr-msg err";
    if (!date) { msg.textContent = "날짜를 먼저 골라 주세요."; return; }
    const bad = [];
    msg.className = "pr-msg";
    for (let i = 0; i < list.length; i++) {
      msg.textContent = `올리는 중 ${i + 1} / ${list.length} · ${list[i].name}`;
      try { await uploadOne(list[i], date, el.querySelector(".pr-section").value); } catch (e) { bad.push(`${list[i].name}: ${e.message}`); }
    }
    if (openDays) openDays.add(date); else openDays = new Set([date]);
    try { await reload(); } catch (e) { bad.push("목록 새로 읽기: " + e.message); }
    msg.className = "pr-msg" + (bad.length ? " err" : "");
    msg.textContent = bad.length ? "올리지 못한 것이 있습니다. " + bad.join(" / ") : `${list.length}개를 올렸습니다.`;
  }

  async function reload() {
    rows = (await api("/rest/v1/print_docs?select=*&order=service_date.desc,id.asc&limit=1000")) || [];
    renderList();
  }
  function frameHTML() {
    const days = '<div class="pr-days"><p class="qt-loading">불러오는 중…</p></div>';
    if (!owner) return days;
    return `<div class="pr-up"><div class="pr-up-row">
        <label>쓰는 날<input type="date" class="pr-date" value="${nextSunday()}" /></label>
        <label>종류<select class="pr-section"><option value="">파일 이름으로 자동</option>${SECTIONS.map(([id, l]) => `<option value="${id}">${l}</option>`).join("")}</select></label>
        <button type="button" class="btn btn-solid pr-pick">파일 올리기</button><input type="file" class="pr-files" multiple hidden />
      </div>
      <p class="pr-hint">파일을 이 칸에 끌어다 놓아도 됩니다. Word와 이름이 같은 PDF를 함께 올리면 바로 인쇄할 수 있습니다.</p>
      <p class="pr-msg" aria-live="polite"></p></div>` + days;
  }
  async function start() {
    const s = session(); if (!s || !s.user) return;
    try {
      const a = await api("/rest/v1/rpc/print_room_access", { method: "POST", headers: JSONH, body: "{}" });
      if (!a || a.read !== true) return;
      owner = a.owner === true;
    } catch (e) { return; }
    el.innerHTML = frameHTML(); sec.hidden = false;
    if (location.hash === "#print") sec.scrollIntoView();
    el.querySelector(".pr-days").addEventListener("click", onAct);
    if (owner) wireUpload();
    try { await reload(); } catch (e) { el.querySelector(".pr-days").innerHTML = `<p class="qt-loading">불러오기 오류: ${esc(e.message)}</p>`; }
  }
  function wireUpload() {
    const up = el.querySelector(".pr-up"), inp = el.querySelector(".pr-files");
    el.querySelector(".pr-pick").addEventListener("click", () => inp.click());
    inp.addEventListener("change", async () => { const l = [...inp.files]; inp.value = ""; await upload(l); });
    ["dragenter", "dragover"].forEach((ev) => up.addEventListener(ev, (e) => { e.preventDefault(); up.classList.add("drag"); }));
    up.addEventListener("dragleave", (e) => { if (!up.contains(e.relatedTarget)) up.classList.remove("drag"); });
    up.addEventListener("drop", (e) => { e.preventDefault(); up.classList.remove("drag"); upload(e.dataTransfer.files); });
  }
  start();
  console.log("[print-room.js] v20270101pr2");
})();
