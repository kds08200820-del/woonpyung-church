/* ============================================================
   운평장로교회 — 구제선교위원회 임원 자료방 (2026-11-29 담임목사 지시)
   mission.html #offdocs.  DB: supabase/20261129_0930_mission_officer_docs.sql
   · 고른 회기(왼쪽 회기 단추)의 임원(위원장 · 부위원장 · 서기 · 회계)과 관리자에게만 보인다.
     다른 회원에게는 칸도 메뉴도 없다. 권한은 서버(RLS · 저장소 정책)가 막고, 이 화면은 보여 주기만 한다.
   · 파일: 비공개 버킷 'mission-officer-docs', 경로 <회기>/<시각>_<무작위>.<확장자>
   ============================================================ */
(function () {
  const sec = document.getElementById("offdocs"), box = document.getElementById("msOffDocs");
  if (!sec || !box) return;
  const BUCKET = "mission-officer-docs";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (n) => { if (!n && n !== 0) return ""; if (n < 1024) return n + " B"; if (n < 1048576) return (n / 1024).toFixed(0) + " KB"; return (n / 1048576).toFixed(1) + " MB"; };
  const dot = (d) => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}.${m[2]}.${m[3]}` : ""; };
  const encPath = (p) => p.split("/").map(encodeURIComponent).join("/");
  function sess() {
    try {
      const ref = new URL(window.SUPABASE_URL).hostname.split(".")[0];
      const raw = localStorage.getItem(`sb-${ref}-auth-token`);
      if (!raw) return null;
      const s = JSON.parse(raw);
      return s && s.currentSession ? s.currentSession : s;
    } catch (e) { return null; }
  }
  function headers(extra) {
    const h = { apikey: window.SUPABASE_ANON_KEY };
    const s = sess(); if (s && s.access_token) h.Authorization = "Bearer " + s.access_token;
    return Object.assign(h, extra || {});
  }
  async function api(url, opts, ms) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms || 15000);
    try {
      const res = await fetch(window.SUPABASE_URL + url, Object.assign({ signal: ctl.signal }, opts || {}));
      const txt = await res.text();
      let data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
      if (!res.ok) { const e = new Error((data && (data.message || data.error)) || ("HTTP " + res.status)); e.status = res.status; e.code = data && data.code; throw e; }
      return data;
    } finally { clearTimeout(t); }
  }
  const CM = () => window.ChurchMission;
  // 그 회기 임원(직책 네 가지) 또는 관리자 — 재정 담당은 포함하지 않는다
  function canSee() {
    const c = CM(); if (!c || !c.state || !c.state.home) return false;
    const S = c.state, my = S.home.my || {};
    return !!(S.admin || my.admin || (my.roles || []).some((r) => r.year >= S.fy && ["위원장", "부위원장", "서기", "회계"].indexOf(r.role) >= 0));
  }

  let rows = null, year = null, busy = false;
  async function render() {
    if (!canSee()) { sec.hidden = true; box.innerHTML = ""; return; }
    sec.hidden = false;
    const S = CM().state;
    year = S.fy;                                   // 새로 올리는 자료 · 회의록이 속할 회기 = 지금 회기
    if (rows === null) {
      box.innerHTML = '<p class="ms-empty">불러오는 중…</p>';
      try { rows = await api(`/rest/v1/mission_officer_docs?select=id,fy_year,title,doc_date,note,file_name,path,size,author_name,uploaded_by,created_at&order=doc_date.desc.nullslast,created_at.desc`, { headers: headers() }) || []; }
      catch (e) {
        rows = null;
        const notReady = e.status === 404 || /PGRST205|42P01/.test((e.code || "") + e.message);
        box.innerHTML = `<p class="ms-empty">${notReady ? "임원 자료방을 준비하고 있습니다." : "불러오지 못했습니다: " + esc(e.message)}</p>`;
        return;
      }
    }
    const me = (sess() || {}).user || {};
    const isAdmin = !!(S.admin || (S.home.my || {}).admin);
    box.innerHTML = `<p class="ms-form-hint">임원(위원장 · 부위원장 · 서기 · 회계)과 관리자만 보는 곳입니다. 회기와 상관없이 지난 모든 자료와 회의록이 여기 쌓입니다.</p>
      <div id="odMinutes"></div>
      <h3 class="od-h">자료 파일</h3>
      <form class="od-form" id="odForm">
        <label class="nt-f"><span>제목 <small>(비우면 파일 이름)</small></span><input type="text" name="title" maxlength="200" placeholder="예: 12월 임원회 회의록" /></label>
        <label class="nt-f"><span>날짜</span><input type="date" name="date" /></label>
        <div class="od-drop" id="odDrop" tabindex="0" role="button" aria-label="파일을 끌어다 놓거나 눌러서 고르기">
          <input type="file" name="file" multiple hidden />
          <b>파일을 여기에 끌어다 놓으세요</b><span>또는 눌러서 고르기 · 여러 개도 됩니다</span>
          <em class="od-picked"></em>
        </div>
        <button type="submit" class="btn btn-solid ms-btn-s">올리기</button>
        <p class="od-msg" aria-live="polite"></p>
      </form>
      ${rows.length ? `<ul class="od-list">${rows.map((r) => `<li data-id="${r.id}">
          <span class="od-date">${esc(dot(r.doc_date || r.created_at))}<small>${esc(r.fy_year)}년도</small></span>
          <span class="od-title">${esc(r.title)}<small>${esc(r.file_name)}${r.size ? " · " + fmtSize(r.size) : ""}${r.author_name ? " · " + esc(r.author_name) : ""}</small></span>
          <span class="od-acts"><button type="button" class="btn btn-line ms-btn-s od-dl">내려받기</button>${(isAdmin || r.uploaded_by === me.id) ? '<button type="button" class="ms-link od-del">지우기</button>' : ""}</span>
        </li>`).join("")}</ul>` : `<p class="ms-empty">아직 올린 자료가 없습니다.</p>`}`;

    box.querySelectorAll("li[data-id]").forEach((li) => {
      const r = rows.find((x) => String(x.id) === li.dataset.id);
      li.querySelector(".od-dl").onclick = async (e) => {
        const b = e.currentTarget; b.disabled = true;
        try {
          const d = await api(`/storage/v1/object/sign/${BUCKET}/${encPath(r.path)}`, { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ expiresIn: 300 }) });
          window.open(window.SUPABASE_URL + "/storage/v1" + d.signedURL + "&download=" + encodeURIComponent(r.file_name || ""), "_blank");
        } catch (err) { alert("내려받지 못했습니다: " + err.message); }
        b.disabled = false;
      };
      const del = li.querySelector(".od-del");
      if (del) del.onclick = async () => {
        if (!confirm(`‘${r.title}’ 을(를) 지울까요? 지운 파일은 되살릴 수 없습니다.`)) return;
        del.disabled = true;
        try {
          await api(`/rest/v1/mission_officer_docs?id=eq.${r.id}`, { method: "DELETE", headers: headers({ Prefer: "return=minimal" }) });
          try { await api(`/storage/v1/object/${BUCKET}/${encPath(r.path)}`, { method: "DELETE", headers: headers() }); } catch (x) { }
          rows = null; render();
        } catch (err) { del.disabled = false; alert("지우지 못했습니다: " + err.message); }
      };
    });
    renderMinutes(me, isAdmin);
    const f = box.querySelector("#odForm"), drop = box.querySelector("#odDrop"), inp = f.elements.file;
    let picked = [];
    const showPicked = () => { drop.querySelector(".od-picked").textContent = picked.length ? picked.map((x) => x.name).join(", ") : ""; drop.classList.toggle("has", picked.length > 0); };
    const take = (list) => { picked = Array.from(list || []); showPicked(); };
    drop.onclick = () => inp.click();
    drop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inp.click(); } };
    inp.onchange = () => take(inp.files);
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "dragend"].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove("over")));
    drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); if (e.dataTransfer && e.dataTransfer.files.length) take(e.dataTransfer.files); });
    // 칸 밖에 잘못 놓아 브라우저가 파일을 열어 버리지 않게
    if (!window.__odGuard) { window.__odGuard = true; ["dragover", "drop"].forEach((ev) => window.addEventListener(ev, (e) => { if (!(e.target.closest && e.target.closest(".od-drop"))) e.preventDefault(); })); }

    async function uploadOne(file, title, date) {
      const ext = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const key = `${year}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext ? "." + ext : ""}`;
      await api(`/storage/v1/object/${BUCKET}/${encPath(key)}`, { method: "POST", headers: headers({ "Content-Type": file.type || "application/octet-stream" }), body: file }, 180000);
      try {
        const u = me.user_metadata || {};
        await api("/rest/v1/mission_officer_docs", { method: "POST", headers: headers({ "Content-Type": "application/json", Prefer: "return=minimal" }),
          body: JSON.stringify({ fy_year: year, title, doc_date: date || null, file_name: file.name, path: key, size: file.size, uploaded_by: me.id, author_name: u.name || u.full_name || "" }) });
      } catch (err) {
        try { await api(`/storage/v1/object/${BUCKET}/${encPath(key)}`, { method: "DELETE", headers: headers() }); } catch (x) { }
        throw err;
      }
    }
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      const msg = f.querySelector(".od-msg"), typed = f.elements.title.value.trim(), date = f.elements.date.value;
      if (!picked.length) { msg.textContent = "올릴 파일을 끌어다 놓거나 골라 주세요."; return; }
      busy = true; const btn = f.querySelector("button[type=submit]"); btn.disabled = true;
      const fails = [];
      for (let i = 0; i < picked.length; i++) {
        const file = picked[i];
        const base = file.name.replace(/\.[^.]+$/, "");
        const title = typed ? (picked.length > 1 ? `${typed} (${i + 1})` : typed) : base;
        msg.textContent = `‘${file.name}’ 올리는 중… (${i + 1}/${picked.length})`;
        try { await uploadOne(file, title.slice(0, 200), date); } catch (err) { fails.push(file.name + ": " + err.message); }
      }
      busy = false; rows = null;
      if (fails.length) { btn.disabled = false; msg.textContent = "올리지 못한 파일 — " + fails.join(" / "); return; }
      render();
    };
  }
  /* ───────── 임원회 회의록 (2026-11-29) — 회차는 서버가 매긴다(rpc mission_minutes_add) ───────── */
  let mins = null, editing = null;   // editing: null | "new" | 회의록 id
  const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const FIELDS = [["place", "장소", 1], ["presider", "사회", 1], ["recorder", "기록", 1], ["attendees", "참석자", 2], ["agenda", "안건과 토의", 5], ["decisions", "결의 사항", 5]];
  async function renderMinutes(me, isAdmin) {
    const el = box.querySelector("#odMinutes"); if (!el) return;
    if (mins === null) {
      editing = null;
      el.innerHTML = '<p class="ms-empty">회의록 불러오는 중…</p>';
      try { mins = await api(`/rest/v1/mission_officer_minutes?select=*&order=seq.desc`, { headers: headers() }) || []; }
      catch (e) {
        const notReady = e.status === 404 || /PGRST205|42P01/.test((e.code || "") + e.message);
        el.innerHTML = notReady ? "" : `<p class="ms-empty">회의록을 불러오지 못했습니다: ${esc(e.message)}</p>`; mins = null; return;
      }
    }
    const list = mins.filter((m) => !m.hidden);
    const next = (mins.reduce((a, m) => Math.max(a, m.seq), 0)) + 1;
    const u = me.user_metadata || {};
    const form = (m) => {
      const v = m || { meet_date: today(), recorder: u.name || u.full_name || "" };
      return `<form class="om-form" id="omForm">
        <p class="om-seq">${m ? `제${m.seq}차 임원회 회의록 고치기` : `제${next}차 임원회 회의록 <small>(회차는 저장할 때 자동으로 매겨집니다)</small>`}</p>
        <div class="om-grid">
          <label class="nt-f"><span>회의 날짜</span><input type="date" name="meet_date" required value="${esc(v.meet_date || "")}" /></label>
          ${FIELDS.map((x) => `<label class="nt-f om-${x[0]}"><span>${x[1]}</span>${x[2] > 1 ? `<textarea name="${x[0]}" rows="${x[2]}">${esc(v[x[0]] || "")}</textarea>` : `<input type="text" name="${x[0]}" value="${esc(v[x[0]] || "")}" />`}</label>`).join("")}
        </div>
        <div class="om-btns"><button type="submit" class="btn btn-solid ms-btn-s">저장</button><button type="button" class="ms-link" id="omCancel">닫기</button><span class="od-msg"></span></div>
      </form>`;
    };
    el.innerHTML = `<div class="om-head"><h3 class="od-h">임원회 회의록 <small>${list.length}건</small></h3>
        ${editing ? "" : `<button type="button" class="btn btn-solid ms-btn-s" id="omNew">제${next}차 회의록 쓰기</button>`}</div>
      ${editing === "new" ? form(null) : ""}
      ${list.length ? `<ul class="om-list">${list.map((m) => editing === m.id ? `<li>${form(m)}</li>` : `<li>
          <details><summary><b>제${m.seq}차 임원회</b> <span>${esc(dot(m.meet_date))}${m.place ? " · " + esc(m.place) : ""} · ${esc(m.fy_year)}년도 회기</span></summary>
            <div class="om-body">${FIELDS.filter((x) => m[x[0]]).map((x) => `<p><em>${x[1]}</em>${esc(m[x[0]]).replace(/\n/g, "<br>")}</p>`).join("")}
              <p class="om-acts"><button type="button" class="ms-link" data-print="${m.id}">인쇄</button>${(isAdmin || m.written_by === me.id) ? ` <button type="button" class="ms-link" data-edit="${m.id}">고치기</button> <button type="button" class="ms-link" data-hide="${m.id}">내리기</button>` : ""}</p></div>
          </details></li>`).join("")}</ul>` : (editing === "new" ? "" : `<p class="ms-empty">아직 쓴 회의록이 없습니다.</p>`)}`;
    const q = (s) => el.querySelector(s);
    if (q("#omNew")) q("#omNew").onclick = () => { editing = "new"; renderMinutes(me, isAdmin); };
    el.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => { editing = Number(b.dataset.edit); renderMinutes(me, isAdmin); });
    el.querySelectorAll("[data-hide]").forEach((b) => b.onclick = async () => {
      const m = mins.find((x) => String(x.id) === b.dataset.hide);
      if (!confirm(`제${m.seq}차 회의록을 내릴까요? 회차 번호는 다시 쓰지 않습니다.`)) return;
      try { await api(`/rest/v1/mission_officer_minutes?id=eq.${m.id}`, { method: "PATCH", headers: headers({ "Content-Type": "application/json", Prefer: "return=minimal" }), body: JSON.stringify({ hidden: true, updated_at: new Date().toISOString() }) }); mins = null; renderMinutes(me, isAdmin); }
      catch (e) { alert("내리지 못했습니다: " + e.message); }
    });
    el.querySelectorAll("[data-print]").forEach((b) => b.onclick = () => printMinutes(mins.find((x) => String(x.id) === b.dataset.print)));
    const f = q("#omForm");
    if (f) {
      q("#omCancel").onclick = () => { editing = null; renderMinutes(me, isAdmin); };
      f.onsubmit = async (e) => {
        e.preventDefault();
        const v = {}; ["meet_date", ...FIELDS.map((x) => x[0])].forEach((k) => { v[k] = (f.elements[k].value || "").trim(); });
        const msg = f.querySelector(".od-msg"), btn = f.querySelector("button[type=submit]");
        btn.disabled = true; msg.textContent = "저장 중…";
        try {
          if (editing === "new") {
            const r = await api("/rest/v1/rpc/mission_minutes_add", { method: "POST", headers: headers({ "Content-Type": "application/json" }),
              body: JSON.stringify({ p_year: year, p_date: v.meet_date, p_place: v.place, p_attendees: v.attendees, p_presider: v.presider, p_agenda: v.agenda, p_decisions: v.decisions, p_recorder: v.recorder, p_author: u.name || u.full_name || "" }) });
            alert(`제${r.seq}차 임원회 회의록으로 저장했습니다.`);
          } else {
            await api(`/rest/v1/mission_officer_minutes?id=eq.${editing}`, { method: "PATCH", headers: headers({ "Content-Type": "application/json", Prefer: "return=minimal" }), body: JSON.stringify(Object.assign(v, { updated_at: new Date().toISOString() })) });
          }
          mins = null; renderMinutes(me, isAdmin);
        } catch (err) { btn.disabled = false; msg.textContent = "저장하지 못했습니다: " + err.message; }
      };
    }
  }
  function printMinutes(m) {
    if (!m) return;
    const w = window.open("", "_blank");
    if (!w) { alert("팝업이 막혀 인쇄 창을 열지 못했습니다."); return; }
    const row = (k, t) => m[k] ? `<tr><th>${t}</th><td>${esc(m[k]).replace(/\n/g, "<br>")}</td></tr>` : "";
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>제${m.seq}차 임원회 회의록</title>
      <style>@page{size:A4;margin:16mm} body{font-family:"맑은 고딕","Malgun Gothic",sans-serif;color:#111;margin:0}
      .hd{display:flex;justify-content:space-between;border-bottom:1px solid #D6D6D6;font-size:8.5pt;font-weight:bold;color:#3A3A3A;padding-bottom:4px}
      .hd b{color:#C8102E;font-size:12pt} h1{font-size:30pt;margin:14px 0 0;color:#3A3A3A;line-height:1} h2{font-size:15pt;color:#C8102E;margin:4px 0 14px}
      table{border-collapse:collapse;width:100%;font-size:10.5pt} th,td{border:1px solid #D6D6D6;padding:7px 9px;vertical-align:top;text-align:left}
      th{width:90px;background:#F3F3F3} .sg{margin-top:26px;text-align:right;font-size:10.5pt} .bar{text-align:center;margin:8px} @media print{.bar{display:none}}</style></head><body>
      <div class="bar"><button onclick="window.print()">인쇄</button></div>
      <div class="hd"><span>운평장로교회 구제선교위원회</span><span>임원회 회의록 <b>제${m.seq}차</b></span></div>
      <h1>${String(m.seq).padStart(2, "0")}</h1><h2>제${m.seq}차 임원회 회의록</h2>
      <table>${row("meet_date", "일시")}${row("place", "장소")}${row("presider", "사회")}${row("attendees", "참석자")}${row("agenda", "안건과 토의")}${row("decisions", "결의 사항")}${row("recorder", "기록")}</table>
      <p class="sg">위원장 ____________ (인) &nbsp;&nbsp;&nbsp; 서기 ____________ (인)</p></body></html>`);
    w.document.close();
  }

  window.MissionOffDocs = { render, canSee, reset: () => { rows = null; mins = null; } };
  window.addEventListener("church:auth", () => { rows = null; setTimeout(render, 600); });
})();
