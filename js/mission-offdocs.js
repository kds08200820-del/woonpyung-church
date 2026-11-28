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
    return !!(S.admin || my.admin || (my.roles || []).some((r) => r.year === S.year && ["위원장", "부위원장", "서기", "회계"].indexOf(r.role) >= 0));
  }

  let rows = null, year = null, busy = false;
  async function render() {
    if (!canSee()) { sec.hidden = true; box.innerHTML = ""; return; }
    sec.hidden = false;
    const S = CM().state;
    document.querySelectorAll("#offdocs .ms-y").forEach((el) => { el.textContent = S.year + "년도"; });
    if (year !== S.year || rows === null) {
      year = S.year; rows = null;
      box.innerHTML = '<p class="ms-empty">불러오는 중…</p>';
      try { rows = await api(`/rest/v1/mission_officer_docs?select=id,title,doc_date,note,file_name,path,size,author_name,uploaded_by,created_at&fy_year=eq.${year}&order=doc_date.desc.nullslast,created_at.desc`, { headers: headers() }) || []; }
      catch (e) {
        rows = null;
        const notReady = e.status === 404 || /PGRST205|42P01/.test((e.code || "") + e.message);
        box.innerHTML = `<p class="ms-empty">${notReady ? "임원 자료방을 준비하고 있습니다." : "불러오지 못했습니다: " + esc(e.message)}</p>`;
        return;
      }
    }
    const me = (sess() || {}).user || {};
    const isAdmin = !!(S.admin || (S.home.my || {}).admin);
    box.innerHTML = `<p class="ms-form-hint">${esc(year)}년도 회기 임원(위원장 · 부위원장 · 서기 · 회계)과 관리자만 보는 곳입니다. 임원회 회의록, 결산 자료, 공문 등을 올려 두십시오.</p>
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
          <span class="od-date">${esc(dot(r.doc_date || r.created_at))}</span>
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
  window.MissionOffDocs = { render, canSee, reset: () => { rows = null; } };
  window.addEventListener("church:auth", () => { rows = null; setTimeout(render, 600); });
})();
