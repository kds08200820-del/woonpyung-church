/* ============================================================
   운평장로교회 — 운평 말씀지기 (페이지 내장 AI 질문창)
   #askForm 이 있는 페이지에서만 작동
   추천 질문은 '이번 주 말씀'(BULLETINS)에 맞춰 자동 생성

   답변은 교회 컴퓨터(24시간 켜짐)의 Claude CLI 가 만듭니다.
     ① ai_enqueue() 로 질문을 큐(ai_jobs)에 넣고
     ② 교회 PC 워커(tools/ai_worker.py)가 가져가 답을 쓰고
     ③ 이 화면이 폴링해서 답이 오면 보여 줍니다.
     ④ 페이지를 열면 지난 질문·답변 기록(내 것만)을 불러와 이어서 보여 주고,
        답을 못 받은 질문이 있으면 이어서 기다립니다 — 질문 당시 워커가
        꺼져 있었어도 답이 사라지지 않습니다.
     ⑤ 지난 질문은 질문한 사람이 지울 수 있습니다 — 하나씩(「지우기」) 또는 모두(「모두 지우기」).
        (2026-12-17 담임목사 지시, supabase/20261217_1210_ai_counsel_hide.sql — 줄은 남기고 화면에서만 뺀다.
         이 SQL 이 없으면 예전처럼 모두 보여 주고 「지우기」만 감춘다.)
   (예전에는 Edge Function → 구글 Gemini 였는데, 구글 사용 한도가
    걸리면서 전부 멈춰 이 방식으로 바꿨습니다. 외부 API 키가 없습니다.)
   ============================================================ */
(function () {
  const form = document.getElementById("askForm");
  if (!form) return; // 질문창이 있는 페이지에서만
  if (!window.SUPABASE_URL) return;

  const REST = window.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1";
  const POLL_MS = 1500;      // 답 확인 간격(처음 30초)
  const POLL_SLOW_MS = 4000; // 30초가 지나면 천천히 확인
  const OFFLINE_MS = 45000;  // 이 시간 안에 워커가 안 가져가면 '늦어지고 있어요' 안내
  const GIVEUP_MS = 600000;  // 최대 대기(10분) — 그 뒤에도 답은 기록에 저장된다
  const HISTORY_N = 20;      // 처음 열 때 불러올 지난 문답 수
  const input = document.getElementById("askInput");
  const sendBtn = document.getElementById("askSend");
  const thread = document.getElementById("askThread");
  const suggest = document.getElementById("askSuggest");

  let sb = null;
  let history = [];
  let busy = false;
  let canHide = true;        // 지우기 SQL(20261217_1210)이 있는지 — 없으면 「지우기」를 감춘다
  console.log("[counsel] v20261217del1");

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const fmt = (s) => esc(s).replace(/\n/g, "<br/>");

  // 마크다운 기호(**굵게**, > 인용, - 목록, # 제목)를 실제 서식으로 변환
  function inlineMd(t) {
    return t
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>")
      .replace(/_([^_\n]+)_/g, "<em>$1</em>")
      .replace(/`([^`\n]+)`/g, "$1");
  }
  function mdToHtml(src) {
    const lines = esc(src).split("\n");
    let html = "", inList = false, inQuote = false;
    const closeList = () => { if (inList) { html += "</ul>"; inList = false; } };
    const closeQuote = () => { if (inQuote) { html += "</blockquote>"; inQuote = false; } };
    for (const raw of lines) {
      const line = raw.replace(/\s+$/, "");
      if (/^\s*&gt;\s?/.test(line)) { // 인용( > )
        closeList();
        if (!inQuote) { html += '<blockquote class="askai-q">'; inQuote = true; }
        html += inlineMd(line.replace(/^\s*&gt;\s?/, "")) + "<br/>";
        continue;
      }
      closeQuote();
      const li = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.+)/); // 목록( - * 1. )
      if (li) {
        if (!inList) { html += '<ul class="askai-ul">'; inList = true; }
        html += "<li>" + inlineMd(li[1]) + "</li>";
        continue;
      }
      closeList();
      const h = line.match(/^\s*#{1,6}\s+(.+)/); // 제목( # )
      if (h) { html += '<strong class="askai-h">' + inlineMd(h[1]) + "</strong>"; continue; }
      if (line.trim() === "") { html += "<br/>"; continue; }
      html += inlineMd(line) + "<br/>";
    }
    closeList(); closeQuote();
    return html;
  }

  // quiet=true 면 화면을 움직이지 않는다(지난 기록을 채워 넣을 때 —
  //  페이지가 갑자기 질문창으로 튀지 않도록).
  //  turn 을 주면 그 묶음(질문 하나 + 답) 안, 「지우기」 줄 바로 위에 넣는다.
  function put(el, turn) {
    thread.hidden = false;
    if (turn) turn.insertBefore(el, turn._foot);
    else thread.appendChild(el);
  }
  function addMsg(role, text, quiet, turn) {
    const el = document.createElement("div");
    el.className = "askai-msg " + (role === "user" ? "me" : "ai");
    const body = role === "user" ? fmt(text) : mdToHtml(text);
    el.innerHTML = `<div class="askai-bubble">${body}</div>`;
    put(el, turn);
    if (!quiet) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return el;
  }
  function addTyping(quiet, turn) {
    const el = document.createElement("div");
    el.className = "askai-msg ai askai-waiting";
    el.innerHTML =
      `<div class="askai-bubble askai-typing"><span></span><span></span><span></span></div>` +
      `<div class="askai-wait" hidden></div>`;
    put(el, turn);
    if (!quiet) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    // 답이 오기까지 20~30초쯤 걸리므로, 멈춘 게 아니라는 것을 알려 준다.
    el.note = (t) => {
      const n = el.querySelector(".askai-wait");
      n.textContent = t || "";
      n.hidden = !t;
    };
    return el;
  }

  // ── 추천 질문: ①주일 말씀 ②오늘 큐티 ③신앙과 신학 교리 ──
  function group(no, title, items) {
    if (!items.length) return "";
    return (
      '<div class="askai-suggest-group">' +
        '<span class="askai-suggest-label"><span class="askai-grp-no">' + no + "</span>" + esc(title) + "</span>" +
        '<div class="askai-chip-row">' +
          items.map((c) => `<button type="button" class="askai-chip">${esc(c)}</button>`).join("") +
        "</div>" +
      "</div>"
    );
  }

  function buildSuggestions() {
    // ① 주일 말씀 (이번 주 설교 기반)
    const sermon = [];
    try {
      const list = (typeof BULLETINS !== "undefined") ? BULLETINS : (window.BULLETINS || null);
      const b = (list && list[0]) || null;
      if (b) {
        if (b.scripture) sermon.push(`이번 주 본문 「${b.scripture}」은 어떤 내용인가요?`);
        if (b.title) sermon.push(`설교 「${b.title}」을 쉽게 풀어 설명해 주세요`);
        if (b.scripture) sermon.push(`「${b.scripture}」에서 어려운 단어를 풀어 주세요`);
      }
    } catch (e) {}
    if (!sermon.length) sermon.push("이번 주 주일 설교 본문을 쉽게 설명해 주세요");

    // ② 오늘 큐티 (가능하면 오늘 본문 자동 반영)
    const qt = [];
    const qtRef = document.querySelector("#qtToday .qt-card-ref");
    const ref = qtRef && qtRef.textContent.trim();
    if (ref) qt.push(`오늘 QT 「${ref}」은 무슨 뜻인가요?`);
    qt.push("오늘 QT 말씀을 삶에 어떻게 적용할 수 있을까요?");
    qt.push("오늘 본문에서 하나님은 어떤 분으로 나타나나요?");

    // ③ 신앙과 신학 교리
    const doctrine = [
      "개혁주의 신앙이 무엇인지 쉽게 알려주세요",
      "구원은 어떻게 받는 건가요?",
      "하이델베르크 교리문답은 무엇인가요?",
    ];

    suggest.innerHTML =
      '<span class="askai-suggest-head">이런 걸 물어볼 수 있어요</span>' +
      group(1, "주일 말씀", sermon) +
      group(2, "오늘 큐티", qt) +
      group(3, "신앙과 신학 교리", doctrine);
    suggest.querySelectorAll(".askai-chip").forEach((btn) =>
      btn.addEventListener("click", () => { input.value = btn.textContent; ask(); })
    );
  }

  // ※ sb.auth.getSession()은 LockManager 잠금으로 멈출 수 있어 사용 금지.
  //   다른 페이지들과 동일하게 localStorage 토큰을 직접 읽습니다.
  function getToken() {
    try {
      const ref = new URL(window.SUPABASE_URL).hostname.split(".")[0];
      const raw = localStorage.getItem(`sb-${ref}-auth-token`);
      if (!raw) return null;
      const s = JSON.parse(raw);
      const sess = s && s.currentSession ? s.currentSession : s;
      return (sess && sess.access_token) || null;
    } catch (e) { return null; }
  }

  // 이번 주 설교 전문(bulletins.js의 manuscript)을 참고자료로 함께 전송
  function sermonContext() {
    try {
      const list = (typeof BULLETINS !== "undefined") ? BULLETINS : (window.BULLETINS || null);
      const b = list && list[0];
      if (b && b.manuscript) {
        return `[이번 주(${b.dateLabel || ""}) 설교 — ${b.title || ""} / ${b.scripture || ""}]\n${b.manuscript}`;
      }
    } catch (e) {}
    return "";
  }

  // ── 교회 PC(Claude CLI)에 질문을 맡기고 답을 기다린다 ──
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function headers(token) {
    return {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + token,
      "apikey": window.SUPABASE_ANON_KEY || "",
    };
  }

  // 질문을 큐에 넣는다. 한도 초과·권한 문제는 { ok:false, error } 로 돌아온다.
  async function enqueue(token, payload) {
    const res = await fetch(REST + "/rpc/ai_enqueue", {
      method: "POST",
      headers: headers(token),
      body: JSON.stringify({ p_kind: "counsel", p_payload: payload }),
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      console.error("[말씀지기] ai_enqueue", res.status, t);
      throw new Error(
        res.status === 404
          ? "AI 준비가 아직 끝나지 않았습니다. (supabase/ai_jobs.sql 실행 필요)"
          : "질문을 보내지 못했어요. 잠시 후 다시 시도해 주세요."
      );
    }
    return await res.json();
  }

  // 답이 올 때까지 확인한다. 질문은 이미 저장되어 있으므로 도중에 포기하지 않는다 —
  // 교회 컴퓨터가 늦게 켜져도 답이 만들어지면 이 화면(또는 다음 방문 때 기록)에 나타난다.
  //   onState('claimed')  교회 PC가 작업을 잡은 순간
  //   onState('offline')  워커가 오래 안 잡을 때(안내만 하고 계속 기다린다)
  //   alive()            false 가 되면(질문을 지움) 그만 기다린다 → { gone:true }
  async function waitForAnswer(token, id, onState, alive) {
    const t0 = Date.now();
    let claimed = false, toldOffline = false;
    while (Date.now() - t0 < GIVEUP_MS) {
      await sleep(Date.now() - t0 < 30000 ? POLL_MS : POLL_SLOW_MS);
      if (alive && !alive()) return { gone: true };
      const res = await fetch(
        REST + "/ai_jobs?id=eq." + encodeURIComponent(id) + "&select=status,result,error",
        { headers: headers(token) }
      );
      if (res.ok) {
        const row = (await res.json().catch(() => []))[0];
        if (row) {
          if (row.status === "done") return { text: row.result || "" };
          if (row.status === "error") return { error: row.error || "답변을 만들지 못했어요." };
          if (row.status === "processing" && !claimed) { claimed = true; onState && onState("claimed"); }
        }
      }
      if (!claimed && !toldOffline && Date.now() - t0 > OFFLINE_MS) {
        toldOffline = true;
        onState && onState("offline");
      }
    }
    return {
      error: claimed
        ? "답변이 평소보다 오래 걸리고 있어요. 완성되면 이 질문 기록에 저장되니, 잠시 뒤 화면을 새로고침해 확인해 주세요. 🙏"
        : "지금 말씀지기 컴퓨터가 응답하지 않고 있어요. 질문은 저장되었고, 컴퓨터가 다시 켜지면 답변이 만들어져 이 기록에 남습니다. 나중에 다시 확인해 주세요. 🙏",
      offline: !claimed,
    };
  }

  async function ask() {
    const msg = (input.value || "").trim();
    if (!msg || busy) return;
    busy = true; sendBtn.disabled = true;
    input.value = "";
    const turn = addTurn(null);
    turn._sending = true; sync();   // 질문이 서버에 들어가기 전에는 「지우기」를 감춘다
    addMsg("user", msg, false, turn);
    const uq = { role: "user", content: msg };
    history.push(uq); turn._hist.push(uq);
    const typing = addTyping(false, turn);

    const token = await getToken();
    if (!token) {
      typing.remove();
      addMsg("ai", "이 기능은 로그인한 교인만 이용할 수 있어요. 우측 상단에서 로그인하신 뒤 다시 물어봐 주세요.", false, turn);
      try { document.getElementById("loginBtnInit")?.click(); } catch (e) {}
      turn._sending = false; sync();
      busy = false; sendBtn.disabled = false; return;
    }

    typing.note("교회 컴퓨터에 질문을 전하고 있어요…");
    try {
      const q = await enqueue(token, {
        messages: history.slice(-12),
        context: sermonContext(),
      });

      // 보내는 사이에 「모두 지우기」를 눌렀으면, 방금 들어간 이 질문도 함께 지운다.
      if (turn._gone) {
        if (q && q.ok && q.id != null) rpc(token, "ai_counsel_hide", { p_id: Number(q.id) }).catch(() => {});
        return;
      }

      // 한도 초과·권한 등은 서버가 안내 문구를 그대로 담아 보낸다.
      if (!q || !q.ok) {
        typing.remove();
        addMsg("ai", (q && q.error) || "잠시 후 다시 시도해 주세요.", false, turn);
        return;
      }
      turn.dataset.id = String(q.id);
      turn._sending = false; sync();   // 이제 이 질문을 지울 수 있다

      typing.note("답을 기다리는 중이에요… (20~30초쯤 걸려요)");
      const r = await waitForAnswer(token, q.id, (state) => {
        if (state === "claimed") typing.note("말씀지기가 답을 쓰고 있어요…");
        else if (state === "offline")
          typing.note("교회 컴퓨터의 응답이 늦어지고 있어요. 질문은 저장되었으니 이대로 두시면 답이 도착하는 대로 여기에 보여드려요.");
      }, () => !turn._gone);
      if (r.gone || turn._gone) return;   // 기다리는 사이에 지운 질문
      typing.remove();

      const text = (r.text || "").trim();
      if (text) {
        addMsg("ai", text, false, turn);
        const ans = { role: "assistant", content: text };
        history.push(ans); turn._hist.push(ans);
      } else {
        if (r.offline) console.error("[말씀지기] 교회 PC 워커 응답 없음 — ai_worker.py 실행 여부 확인");
        addMsg("ai", r.error || "죄송해요, 답변을 만들지 못했어요. 다시 한 번 물어봐 주세요.", false, turn);
      }
    } catch (err) {
      if (turn._gone) return;
      typing.remove();
      addMsg("ai", (err && err.message) || "연결에 문제가 있어요. 잠시 후 다시 시도해 주세요.", false, turn);
    } finally {
      turn._sending = false; sync();
      busy = false; sendBtn.disabled = false; input.focus();
    }
  }

  // ── 지난 질문·답변 기록 — 페이지를 다시 열어도 이어서 보인다 ──
  //  질문할 때 워커가 꺼져 있어 답을 못 받았더라도, 나중에 만들어진 답이
  //  여기서 보인다. (내 질문만 — RLS 가 다른 사람 것은 막는다)
  function dayLabel(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return (d.getMonth() + 1) + "월 " + d.getDate() + "일";
  }
  function addDay(label) {
    const el = document.createElement("div");
    el.className = "askai-day";
    el.textContent = label;
    thread.hidden = false;
    thread.appendChild(el);
  }
  function lastQuestion(msgs) {
    if (!Array.isArray(msgs)) return "";
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m && m.role === "user" && m.content) return String(m.content);
    }
    return "";
  }

  // 아직 답이 오지 않은 지난 질문을 이어서 기다린다.
  async function resumeWait(token, id, typing, q, turn) {
    const r = await waitForAnswer(token, id, (state) => {
      if (state === "claimed") typing.note("말씀지기가 답을 쓰고 있어요…");
      else if (state === "offline")
        typing.note("교회 컴퓨터가 켜지면 답변이 도착해요. 이대로 두셔도 괜찮아요.");
    }, () => !turn._gone);
    if (r.gone || turn._gone) return;   // 기다리는 사이에 지운 질문
    typing.remove();
    const text = (r.text || "").trim();
    if (text) {
      addMsg("ai", text, true, turn);
      const uq = { role: "user", content: q }, ans = { role: "assistant", content: text };
      history.push(uq, ans); turn._hist.push(uq, ans);
    } else {
      addMsg("ai", r.error || "답변을 만들지 못했어요. 다시 한 번 물어봐 주세요.", true, turn);
    }
  }

  // ── 지난 질문 지우기 (2026-12-17) ──
  //  질문 하나와 그 답을 한 묶음(.askai-turn)으로 두고, 묶음마다 「지우기」를 단다.
  //  서버에서는 줄을 없애지 않고 지운 시각만 남긴다(ai_counsel_hide) — 다음부터 불러오지 않는다.
  function addTurn(id) {
    thread.hidden = false;
    const el = document.createElement("div");
    el.className = "askai-turn";
    if (id != null) el.dataset.id = String(id);
    el._hist = [];   // 이 묶음이 대화 맥락(history)에 넣은 글 — 지우면 맥락에서도 뺀다
    const foot = document.createElement("div");
    foot.className = "askai-turn-foot";
    foot.innerHTML =
      '<span class="askai-del-note" hidden></span>' +
      '<button type="button" class="askai-del" aria-label="이 질문과 답 지우기">지우기</button>';
    foot.querySelector(".askai-del").addEventListener("click", (e) => hideTurn(el, e.currentTarget));
    el.appendChild(foot);
    el._foot = foot;
    thread.appendChild(el);
    sync();
    return el;
  }
  function footNote(turn, t) {
    const n = turn._foot.querySelector(".askai-del-note");
    n.textContent = t || "";
    n.hidden = !t;
  }

  // 「모두 지우기」 줄 — 기록이 있을 때만 질문 기록 위에 보인다.
  const bar = document.createElement("div");
  bar.className = "askai-histbar";
  bar.hidden = true;
  bar.innerHTML =
    '<span class="askai-histbar-t">지난 질문과 답</span>' +
    '<span class="askai-histbar-r"><span class="askai-del-note" hidden></span>' +
    '<button type="button" class="askai-del" id="askClearAll">모두 지우기</button></span>';
  thread.parentNode.insertBefore(bar, thread);
  bar.querySelector("#askClearAll").addEventListener("click", (e) => hideAll(e.currentTarget));
  function barNote(t) {
    const n = bar.querySelector(".askai-del-note");
    n.textContent = t || "";
    n.hidden = !t;
  }

  // 「지우기」 · 「모두 지우기」를 보일지 다시 맞춘다.
  //  · 서버에 들어간 질문(번호 있음)은 지우기 SQL 이 있을 때만 지울 수 있다.
  //  · 서버에 남지 않은 줄(로그인 안내 등)은 화면에서만 지운다.
  function sync() {
    const turns = thread.querySelectorAll(".askai-turn");
    turns.forEach((t) => { t._foot.hidden = !!t._sending || !(canHide || !t.dataset.id); });
    bar.hidden = !(canHide && turns.length);
  }
  // 묶음을 화면과 대화 맥락에서 뺀다. 질문이 다 지워진 날짜 줄도 함께 지운다.
  function dropTurn(turn) {
    turn._gone = true;
    if (turn._hist.length) history = history.filter((m) => turn._hist.indexOf(m) < 0);
    turn.remove();
    tidy();
  }
  function tidy() {
    thread.querySelectorAll(".askai-day").forEach((d) => {
      const n = d.nextElementSibling;
      if (!n || !n.classList.contains("askai-turn")) d.remove();
    });
    if (!thread.children.length) thread.hidden = true;
    sync();
  }

  async function rpc(token, fn, body) {
    const res = await fetch(REST + "/rpc/" + fn, {
      method: "POST",
      headers: headers(token),
      body: JSON.stringify(body || {}),
    });
    if (!res.ok) {
      console.error("[말씀지기] " + fn, res.status);
      throw new Error(String(res.status));
    }
    return await res.json();
  }

  const DEL_FAIL = "지우지 못했습니다. 잠시 후 다시 눌러 주세요.";

  async function hideTurn(turn, btn) {
    if (!window.confirm("이 질문과 답을 기록에서 지울까요?\n지우면 이 화면에서 다시 볼 수 없습니다.")) return;
    const id = turn.dataset.id;
    if (!id) { dropTurn(turn); return; }   // 서버에 남지 않은 줄
    const token = getToken();
    if (!token) { footNote(turn, "로그인한 뒤 다시 눌러 주세요."); return; }
    btn.disabled = true; footNote(turn, "");
    try {
      const r = await rpc(token, "ai_counsel_hide", { p_id: Number(id) });
      if (r && r.ok) dropTurn(turn);
      else footNote(turn, (r && r.error) || DEL_FAIL);
    } catch (e) {
      footNote(turn, DEL_FAIL);
    } finally {
      btn.disabled = false;
    }
  }

  async function hideAll(btn) {
    if (!window.confirm("지난 질문과 답을 모두 지울까요?\n지우면 이 화면에서 다시 볼 수 없습니다.")) return;
    const clear = () => {
      thread.querySelectorAll(".askai-turn").forEach((t) => { t._gone = true; });
      thread.innerHTML = "";
      history = [];
      tidy();
    };
    const token = getToken();
    if (!token) { clear(); return; }   // 로그인 전 — 서버에 남은 것이 없다
    btn.disabled = true; barNote("");
    try {
      const r = await rpc(token, "ai_counsel_hide_all", {});
      if (!r || !r.ok) { barNote((r && r.error) || DEL_FAIL); return; }
      clear();
    } catch (e) {
      barNote(DEL_FAIL);
    } finally {
      btn.disabled = false;
    }
  }

  async function loadHistory(retry) {
    const token = getToken();
    if (!token) return;
    let rows = [];
    try {
      const url = REST + "/ai_jobs?kind=eq.counsel" +
        "&select=id,status,result,error,created_at,messages:payload->messages" +
        "&order=created_at.desc&limit=" + HISTORY_N;
      // 지운 질문(hidden_at)은 빼고 불러온다.
      let res = await fetch(url + "&hidden_at=is.null", { headers: headers(token) });
      if (res.status === 400) {
        // 지우기 SQL(20261217_1210)을 실행하기 전 — 예전처럼 모두 보여 주고 「지우기」만 감춘다.
        canHide = false;
        res = await fetch(url, { headers: headers(token) });
      }
      if (!res.ok) {
        console.error("[말씀지기] 기록 조회 실패", res.status);
        // 오랜만에 연 화면은 저장된 토큰이 만료돼 401이 난다 — 로그인 클라이언트가
        // 토큰을 갱신할 시간을 준 뒤 한 번 더 시도한다. (성장기와 같은 문제, 2026-08-25)
        if (!retry) setTimeout(() => loadHistory(true), 3000);
        return;
      }
      rows = (await res.json().catch(() => [])) || [];
    } catch (e) {
      if (!retry) setTimeout(() => loadHistory(true), 3000);
      return;
    }
    if (!rows.length) { sync(); return; }

    rows.reverse(); // 오래된 것부터 위에서 아래로
    let day = "";
    for (const row of rows) {
      const q = lastQuestion(row.messages);
      if (!q) continue;
      const d = dayLabel(row.created_at);
      if (d && d !== day) { addDay(d); day = d; }
      const turn = addTurn(row.id);
      addMsg("user", q, true, turn);
      if (row.status === "done" && (row.result || "").trim()) {
        addMsg("ai", row.result, true, turn);
        const uq = { role: "user", content: q }, ans = { role: "assistant", content: row.result };
        history.push(uq, ans); turn._hist.push(uq, ans);
      } else if (row.status === "error") {
        addMsg("ai", row.error || "그때는 답변을 만들지 못했어요. 다시 한 번 물어봐 주세요.", true, turn);
      } else {
        // pending / processing — 화면을 닫는 바람에 아직 답을 못 본 질문
        const typing = addTyping(true, turn);
        typing.note("아직 답을 기다리고 있는 질문이에요…");
        resumeWait(token, row.id, typing, q, turn);
      }
    }
    history = history.slice(-12);
    sync();
    // 스레드 안에서만 맨 아래(최근 문답)로 — 페이지 전체는 움직이지 않는다
    thread.scrollTop = thread.scrollHeight;
  }

  form.addEventListener("submit", (e) => { e.preventDefault(); ask(); });

  buildSuggestions();
  loadHistory();
  // 오늘 QT 본문이 비동기로 로드되면 ‘오늘 큐티’ 추천을 한 번 더 갱신
  let qtTries = 0;
  const qtTimer = setInterval(() => {
    qtTries++;
    if (document.querySelector("#qtToday .qt-card-ref")) { buildSuggestions(); clearInterval(qtTimer); }
    else if (qtTries > 12) clearInterval(qtTimer);
  }, 500);

  // Supabase 클라이언트 연결(로그인 여부 확인용)
  if (window.__sb) sb = window.__sb;
  else window.addEventListener("sb-ready", (e) => { sb = (e.detail && e.detail.sb) || window.__sb; }, { once: true });
})();
