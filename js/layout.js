/* ============================================================
   운평장로교회 — 공유 레이아웃 (모든 페이지 공통)
   헤더(5대메뉴)·푸터·설치배너 주입 + 스크롤/모바일메뉴 + PWA/푸시
   ============================================================ */
(function () {
  // 강의 목록(2026-12-28 담임목사 "강의실에 강의 목록을 만들어주세요") — 새 강의는 여기 한 줄만 더하면 위 메뉴와 강의실 첫 화면(js/classroom.js)에 함께 나온다
  //  hidden: 양육반은 반에 등록된 분과 관리자에게만. 강의실에서 한 번 확인되면 이 기기가 기억한다(wpc_disc)
  //  소그룹 성경공부 모임(2027-01-02)도 같다 — 중등부 · 고등부 학생과 담당 교사에게만(wpc_ssg)
  let disc = false, ssg = false;
  try { disc = localStorage.getItem("wpc_disc") === "1"; ssg = localStorage.getItem("wpc_ssg") === "1"; } catch (e) {}
  const COURSES = window.WPC_COURSES = [
    { key: "qt", href: "classroom.html#qt", label: "QT 학교" },
    { key: "disc", href: "classroom.html#disciple", label: "제자훈련 양육반", id: "navDisc", hidden: !disc },
    { key: "group", href: "classroom.html#group", label: "소그룹 성경공부 모임", id: "navGroup", hidden: !ssg },
    { key: "learn", href: "classroom.html#learn", label: "학습" },
    { key: "baptism", href: "classroom.html#baptism", label: "세례(입교)" },
    { key: "infant", href: "classroom.html#infant", label: "유아세례" },
  ];
  // 성경 놀이터(2027-01-02 담임목사 "나의 신앙정원 밑에 성경 놀이터", "게임이 앞으로 쭉 여기 리스트업", "정회원만 보이는 걸로")
  //  새 게임은 여기 한 줄만 더하면 첫 화면 박스(js/home-panels.js)와 위 메뉴에 차례로 이어진다. img 는 네모 그림, color 는 그 바탕색
  const GAMES = window.WPC_GAMES = [
    { href: "ss-game.html", label: "말씀 게임", note: "다섯 미션 깨고 달란트 받기", img: "images/ssgame/p_noah.webp", color: "#9AD6F5" },
    { href: "nehemiah2.html", label: "느헤미야 성벽 쌓기 시즌 2", note: "돌을 맞춰 성벽을 쌓고 산발랏 이기기", img: "images/ssgame/neh_cheer.webp", color: "#E9D2A6" },
    { href: "david.html", label: "다윗의 돌 던지기", note: "각도와 힘을 맞춰 골리앗 이기기", img: "images/ssgame/d_cheer.webp", color: "#F0D9B0" },
    { href: "playground.html", label: "함께 하는 놀이터", note: "방을 열고 만나서 겨루기", img: "images/ssgame/boy_cheer.webp", color: "#CFE3C4" },   // 늘 맨 끝. 새 게임은 이 위에
  ];
  const NAV = [
    { href: "dashboard.html", label: "대시보드", memberOnly: true },
    // 목회행정(2026-10-23): 교회행정 메뉴 밖으로 빼서 바로 — 관리자(admins)에게만 보인다
    { href: "affairs.html", label: "목회행정 매니저", adminOnly: true, id: "navAffairs" },
    { href: "welcome.html", label: "처음 오셨나요", sub: [
      { href: "welcome.html#worship", label: "예배 안내" },
      { href: "welcome.html#directions", label: "교회 가는 길" },
      { href: "welcome.html#about", label: "우리 교회는 어떤 곳" },
      { href: "welcome.html#newfamily", label: "새가족 등록" },
    ] },
    { href: "word.html", label: "온전한 예배", sub: [
      { href: "word.html#sermon", label: "이번 주 말씀" },
      { href: "worship.html", label: "예배순서" },
      { href: "word.html#qt", label: "매일 말씀 묵상" },
      { href: "word.html#archive", label: "주보" },
      { href: "word.html#believe", label: "우리가 믿는 것" },
      { href: "word.html#column", label: "목사님의 글" },
      { href: "book.html", label: "목사님의 책" },
      { href: "audiobook.html", label: "오디오북 듣기" },
    ] },
    // 강의실(2026-10-25 담임목사 "위 메뉴로"): 학습·세례(입교) 교육과정 — 장마다 풀이·진행 막대·이수 시험(js/classroom.js)
    { href: "classroom.html", label: "강의실", sub: COURSES },
    { href: GAMES[0].href, label: "성경 놀이터", playOnly: true, sub: GAMES.concat({ href: "talent-market.html", label: "달란트 마켓" }), also: ["talent-market.html"] },
    { href: "story.html", label: "우리 이야기", sub: [
      { href: "story.html#album", label: "우리들 소식" },
      { href: "story.html#notice", label: "공지사항" },
      { href: "forms.html", label: "신청서" },   // 신청서(2026-10-10): 지금 받는 신청서 · 내 신청서 · 지난 신청서 — js/forms.js
      { href: "org-report.html", label: "기관 보고" },   // 기관 보고서 · 예산 청원서(2026-11-15): 로그인한 성도 누구나 작성, 담임 승인 시 2027 기관 임원 반영 — js/org-report.js
      { href: "story.html#board", label: "게시판" },
      { href: "story.html#request", label: "기도 부탁" },
      { href: "story.html#thisweek", label: "이번 주 기도 제목" },
      { href: "story.html#howpray", label: "이렇게 기도합니다" },
      { href: "story.html#qna", label: "삶의 질문" },
      { href: "story.html#groups", label: "섬김 부서" },
      { href: "story.html#history", label: "교회 연혁" },
      { href: "story.html#communities", label: "그리스도의 몸 된 지체들" },
    ] },
    // 2026-11-27 담임목사: 지역과 세상 → 세상을 향하여 · 한 주간의 이슈 고민(나의 서재 정기 구독 — js/issues-feed.js)
    { href: "world.html", label: "세상을 향하여", also: ["mission.html"], sub: [
      { href: "world.html#local", label: "지역 연합사역" },
      { href: "world.html#issues", label: "한 주간의 이슈 고민" },
      { href: "mission.html", label: "구제선교위원회" },   // 2026-11-10 담임목사: 선교 → 구제선교위원회(회원·연간 사역·후원처) — js/mission.js
    ] },
    { href: "library.html", label: "자료실", sub: [
      { href: "library.html#edu", label: "교육 자료실" },
      { href: "library.html#teacher", label: "교사자료실" },   // 2026-12-11: 주일학교 · 중고등부, 폴더째 올리기 — js/teacher-res.js
      { href: "library.html#worship", label: "예배 자료실" },
      { href: "library.html#forms", label: "서식 자료실" },   // 2026-12-26 담임목사
      // 회의자료실(2026-11-21 담임목사): 당회록 = 당회원만 · 공동의회록 = 세례교인 / 요람 = 정회원 — js/meeting-docs.js
      { href: "library.html#meeting", label: "회의자료실" },
      { href: "library.html#yoram", label: "요람" },
      { href: "mahanaim.html", label: "마하나임 찬양단" },
    ] },
    { href: "finance.html", label: "교회행정", adminOnly: true, sub: [
      { href: "finance.html", label: "재정관리" },
      { href: "gyojeok.html", label: "교적관리" },
      { href: "org-report.html", label: "기관 보고 · 임원" },
      // 재정 청원(2026-11-24 담임목사 "교회 행정의 재정청원 항목에서", "권한이 있는 사람만"): 관리자 · 재정 청원 권한자 · 부서 부장만 보인다 — js/fin-petition.js
      { href: "petition.html", label: "재정 청원", id: "navPetition" },
      // 공용헌금봉투 신청(2026-12-07 담임목사 "교회행정에 공용헌금봉투 신청하기"): 로그인한 성도 모두 — js/env-request.js
      { href: "env-request.html", label: "감사헌금 봉투 신청", id: "navEnvReq" },
      // 증명서 발급(2026-10-25 담임목사): 목회자만 — 직분에 목사·전도사 또는 '목회자' 지명이면 아래에서 보이게 한다
      { href: "cert.html", label: "증명서 발급", id: "navCert", hidden: true },
    ] },
  ];

  const path = location.pathname.split("/").pop() || "home.html";

  // ===== 헤더 =====
  const navLinks = NAV.map((n) => {
    const active = (path === n.href.split("#")[0] || (n.also || []).indexOf(path) >= 0) ? ' class="active"' : "";
    const admAttr = n.adminOnly ? ` id="${n.id || "navAdmin"}" style="display:none"` : (n.memberOnly ? ' id="navMember" style="display:none"' : n.playOnly ? ' id="navPlay" style="display:none"' : "");
    if (!n.sub) return `<div class="nav-item"${admAttr}><a href="${n.href}"${active}>${n.label}</a></div>`;
    const subs = n.sub.map((s) => `<a href="${s.href}"${s.id ? ` id="${s.id}"` : ""}${s.hidden ? ' style="display:none !important"' : ""}>${s.label}</a>`).join("");
    return `<div class="nav-item has-sub"${admAttr}>
        <a href="${n.href}"${active}>${n.label}<span class="nav-caret" aria-hidden="true">⌄</span></a>
        <div class="nav-dropdown"><div class="nav-dropdown-inner">${subs}</div></div>
      </div>`;
  }).join("");

  const headerHTML = `
    <header id="header">
      <div class="nav-inner">
        <a href="home.html" class="logo">
          <img src="images/icon-192.png?v=20260625e" alt="" class="logo-mark" />
          <span class="logo-kr">운평장로교회</span>
        </a>
        <a href="modu/" class="hdr-dash-btn hdr-bible-btn" id="hdrBible" style="display:none" title="2026 모두의 성경 — 정회원 전용" aria-label="모두의 성경"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.2C10.6 5 8.6 4.4 6.4 4.4c-1.3 0-2.5.2-3.4.6v13.2c.9-.4 2.1-.6 3.4-.6 2.2 0 4.2.6 5.6 1.8 1.4-1.2 3.4-1.8 5.6-1.8 1.3 0 2.5.2 3.4.6V5c-.9-.4-2.1-.6-3.4-.6-2.2 0-4.2.6-5.6 1.8z"/><path d="M12 6.2v13.2"/><path d="M6 8.6c1 0 2 .2 3 .6M6 11.4c1 0 2 .2 3 .6M15 9.2c1-.4 2-.6 3-.6M15 12c1-.4 2-.6 3-.6"/></svg></a>
        <a href="dashboard.html" class="hdr-dash-btn" id="hdrDash" style="display:none">대시보드</a>
        <nav class="nav-menu" id="navMenu">${navLinks}</nav>
        <div class="auth-slot" id="authSlot"></div>
        <button class="nav-toggle" id="navToggle" aria-label="메뉴 열기"><span></span><span></span><span></span></button>
      </div>
    </header>`;
  document.body.insertAdjacentHTML("afterbegin", headerHTML);

  // ===== 푸터 =====
  const footerHTML = `
    <footer class="footer">
      <div class="container footer-inner">
        <div class="footer-brand">
          <span class="logo-kr">운평장로교회</span>
          <span class="logo-en">UNPYEONG PRESBYTERIAN CHURCH · SINCE 1964</span>
        </div>
        <nav class="footer-nav">${NAV.filter((n) => !n.adminOnly && !n.memberOnly && !n.playOnly).map((n) => `<a href="${n.href}">${n.label}</a>`).join("")}<a href="forms.html">신청서</a><a href="bylaws.html">정관</a><a href="terms.html">이용약관</a><a href="privacy.html">개인정보처리방침</a><a href="withdraw.html">회원탈퇴</a><a href="wechurch/">We Church</a><a href="./">K-LOGOS</a></nav>
        <div class="footer-actions">
          <a class="kakao-channel-btn" href="https://pf.kakao.com/_xkdNxfX" target="_blank" rel="noopener">카카오톡 채널 추가</a>
          <a class="give-btn" id="giveOnlineBtn" href="javascript:void(0)">온라인헌금</a>
          <a class="cts-partner" href="https://www.cts.tv" target="_blank" rel="noopener" title="CTS 기독교TV 홈페이지로 이동"><img src="images/cts-partner.png?v=20261010" alt="CTS 기독교TV 동역교회" style="display:block;height:64px;width:auto;border-radius:2px" /></a>
        </div>
        <div class="footer-meta">
          <p>담임목사 김동석 · 원로목사 김충현 · 협동목사 안창선</p>
          <p>화성특례시 만세구 우정읍 운평길 47 · T. <a href="tel:010-4032-2903">010-4032-2903</a></p>
          <p class="copy">© 2026 Unpyeong Presbyterian Church. All rights reserved.</p>
        </div>
      </div>
    </footer>
    <div class="install-bar" id="installBar" hidden>
      <img src="images/icon-192.png?v=20260625e" alt="운평교회" class="install-icon" />
      <div class="install-text">
        <strong>운평장로교회 앱 설치</strong>
        <span id="installMsg">홈 화면에 추가하여 앱처럼 사용하세요.</span>
      </div>
      <button class="install-go" id="installGo">설치</button>
      <button class="install-close" id="installClose" aria-label="닫기">&times;</button>
    </div>

    <!-- 로그인/회원가입 모달 -->
    <div class="modal" id="authModal" hidden>
      <div class="modal-backdrop" data-close></div>
      <div class="modal-box modal-box-auth" role="dialog" aria-modal="true" aria-label="로그인">
        <button class="modal-close" data-close aria-label="닫기">&times;</button>
        <div class="auth-head">
          <img src="images/icon-192.png?v=20260625e" alt="" class="auth-logo" />
          <h3 id="authTitle">로그인</h3>
          <p id="authSubtitle">운평장로교회 나눔터에 오신 것을 환영합니다.</p>
        </div>
        <button class="kakao-btn" id="kakaoLogin">카카오로 시작하기</button>
        <p class="auth-kakao-note" id="kakaoNote" hidden>카카오로 가입하면 <a href="terms.html" target="_blank" rel="noopener">이용약관</a>과 <a href="privacy.html" target="_blank" rel="noopener">개인정보처리방침</a>에 동의한 것으로 봅니다.</p>
        <div class="auth-divider"><span>또는 이메일로</span></div>
        <form id="authForm" class="auth-form">
          <div class="form-field" id="nameField" hidden><label>이름</label><input type="text" name="name" placeholder="홍길동" /></div>
          <div class="form-field"><label>이메일</label><input type="email" name="email" required placeholder="name@example.com" /></div>
          <div class="form-field"><label>비밀번호</label><input type="password" name="password" id="authPassword" required minlength="6" placeholder="비밀번호" /></div>
          <label class="auth-check" id="termsField" hidden><input type="checkbox" name="terms" id="termsConsent" /> <span><a href="terms.html" target="_blank" rel="noopener">이용약관</a>과 <a href="privacy.html" target="_blank" rel="noopener">개인정보처리방침</a>에 동의합니다 <em style="font-style:normal;color:#A33A2A">(필수)</em></span></label>
          <label class="auth-check" id="channelField" hidden><input type="checkbox" name="channel" id="channelConsent" checked /> <span>카카오톡 채널 추가에 동의합니다 (소식·QT 알림 받기)</span></label>
          <p class="auth-msg" id="authMsg" hidden></p>
          <button type="submit" class="btn btn-solid auth-submit" id="authSubmit">로그인</button>
        </form>
        <p class="auth-forgot" id="authForgotWrap"><button type="button" id="authForgot">비밀번호를 잊으셨나요?</button></p>
        <p class="auth-switch">처음이신가요? <button type="button" id="authToggle">회원가입</button></p>
      </div>
    </div>

    <!-- 온라인 헌금 모달 -->
    <div class="modal" id="giveModal" hidden>
      <div class="modal-backdrop" data-give-close></div>
      <div class="modal-box modal-box-give" role="dialog" aria-modal="true" aria-label="온라인 헌금">
        <button class="modal-close" data-give-close aria-label="닫기">&times;</button>
        <div class="give-head">
          <h3>온라인 헌금</h3>
          <p>아래 계좌로 헌금하실 수 있습니다. 정성을 다해 드리는 헌금에 감사드립니다.</p>
        </div>
        <div class="give-acct">
          <span class="give-bank">농협</span>
          <span class="give-no" id="giveAcctNo">351-1344-7987-23</span>
          <span class="give-holder">예금주 · 운평장로교회</span>
        </div>
        <div class="give-actions">
          <a class="give-toss" id="giveTossBtn" href="supertoss://send?bank=농협&accountNo=3511344798723">토스로 송금하기</a>
          <button type="button" class="give-copy" id="giveCopyBtn">계좌번호 복사</button>
        </div>
        <p class="give-note">‘토스로 송금하기’는 토스 앱이 설치된 휴대폰에서 송금 화면으로 연결됩니다. 그 외에는 계좌번호를 복사해 이용해 주세요.</p>
      </div>
    </div>`;
  document.body.insertAdjacentHTML("beforeend", footerHTML);
  // 온라인 헌금 모달 동작
  (function () {
    var giveBtn = document.getElementById("giveOnlineBtn");
    var giveModal = document.getElementById("giveModal");
    if (giveBtn && giveModal) {
      var openGive = function () { giveModal.removeAttribute("hidden"); document.body.style.overflow = "hidden"; };
      var closeGive = function () { giveModal.setAttribute("hidden", ""); document.body.style.overflow = ""; };
      giveBtn.addEventListener("click", openGive);
      giveModal.querySelectorAll("[data-give-close]").forEach(function (el) { el.addEventListener("click", closeGive); });
      var copyBtn = document.getElementById("giveCopyBtn");
      if (copyBtn) copyBtn.addEventListener("click", function () {
        var num = "3511344798723";
        var done = function () { var o = copyBtn.textContent; copyBtn.textContent = "✓ 복사되었습니다"; copyBtn.classList.add("copied"); setTimeout(function () { copyBtn.textContent = o; copyBtn.classList.remove("copied"); }, 1800); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(num).then(done, function () { window.prompt("계좌번호를 복사하세요", num); });
        } else { window.prompt("계좌번호를 복사하세요", num); }
      });
    }
  })();

  // ===== 토스트 메시지(로그아웃 등 안내) =====
  function showFlash(msg) {
    try {
      const t = document.createElement("div");
      t.className = "flash-toast";
      t.textContent = msg;
      t.setAttribute("style", "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:rgba(17,17,17,.96);color:#fff;padding:12px 22px;border-radius:2px;font-size:.95rem;font-weight:500;box-shadow:0 8px 24px rgba(0,0,0,.25);z-index:9999;opacity:0;transition:opacity .25s;");
      document.body.appendChild(t);
      requestAnimationFrame(() => { t.style.opacity = "1"; });
      setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 300); }, 2600);
    } catch (e) {}
  }
  // 다른 페이지로 이동한 뒤에도 안내가 보이도록(예: 로그아웃 후 홈)
  try {
    const fm = sessionStorage.getItem("flashMsg");
    if (fm) { sessionStorage.removeItem("flashMsg"); showFlash(fm); }
  } catch (e) {}

  // ===== 헤더 스크롤 상태 =====
  // 도서관 테마(2026-10-23): 머리글은 늘 크림 막대 — 어두운 히어로 위 흰 글씨 모드는 쓰지 않는다
  const header = document.getElementById("header");
  header.classList.add("scrolled");

  // ===== 모바일 메뉴 =====
  const navToggle = document.getElementById("navToggle");
  const navMenu = document.getElementById("navMenu");
  // 배경 딤(backdrop): 메뉴 열리면 본문 위를 덮어 비침/오작동 방지 + 탭하면 닫힘
  const navBackdrop = document.createElement("div");
  navBackdrop.className = "nav-backdrop";
  navBackdrop.id = "navBackdrop";
  // 헤더 안에 넣어야 메뉴(z-index 106)가 딤(104) 위에 와서 클릭됨
  header.appendChild(navBackdrop);

  function openMenu() {
    navMenu.classList.add("open");
    header.classList.add("menu-open");
    navBackdrop.classList.add("show");
    document.body.classList.add("menu-lock");   // 뒤 본문 스크롤 잠금
  }
  function closeMenu() {
    navMenu.classList.remove("open");
    header.classList.remove("menu-open");
    navBackdrop.classList.remove("show");
    document.body.classList.remove("menu-lock");
  }
  navToggle.addEventListener("click", () => {
    if (header.classList.contains("menu-open")) closeMenu(); else openMenu();
  });
  navBackdrop.addEventListener("click", closeMenu);
  navMenu.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", closeMenu)
  );
  // 모바일(또는 hdr-drawer 서랍): 상위 메뉴의 ⌄ 캐럿을 누르면 하위 메뉴 펼침/접힘 (텍스트는 그대로 이동)
  navMenu.querySelectorAll(".nav-item.has-sub > a .nav-caret").forEach((c) =>
    c.addEventListener("click", (e) => {
      if (header.classList.contains("hdr-drawer") || window.matchMedia("(max-width: 760px)").matches) {
        e.preventDefault();
        e.stopPropagation();
        c.closest(".nav-item").classList.toggle("open");
      }
    })
  );

  // ===== 머리글이 한 줄에 안 들어가면 좁게 → 그래도 넘치면 햄버거 서랍 (2026-10-23) =====
  // 관리자·정회원은 대시보드·목회행정·모두의 성경 단추와 긴 이름까지 붙어 중간 폭(노트북·태블릿)에서 넘친다.
  // 1단계 hdr-tight: 로고 글자 숨김·간격 축소. 2단계 hdr-drawer: 760px 이하와 같은 햄버거 서랍 메뉴.
  // 매번 두 단계를 다 떼고 한 줄 상태에서 다시 재므로 넓어지면 저절로 풀린다. 모바일(760px 이하)은 원래 햄버거라 해당 없음.
  const navInner = header.querySelector(".nav-inner");
  let fitRaf = 0;
  const fitHeader = () => {
    cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(() => {
      const wide = window.innerWidth > 760;
      const wasDrawer = header.classList.contains("hdr-drawer");
      if (!wide) { header.classList.remove("hdr-tight", "hdr-drawer"); return; }   // 760px 이하는 원래 서랍
      // 재는 동안 클래스를 뗐다 붙이므로 전환 효과를 끈다 — 안 끄면 서랍 딤이 한순간 검게 번쩍인다
      header.classList.add("hdr-measure");
      header.classList.remove("hdr-tight", "hdr-drawer");
      const overflows = () => navInner.scrollWidth > navInner.clientWidth + 1;
      if (overflows()) {
        header.classList.add("hdr-tight");
        if (overflows()) header.classList.replace("hdr-tight", "hdr-drawer");
      }
      void navInner.offsetWidth;   // 전환 효과가 꺼진 채로 최종 모양을 확정한 뒤 다시 켠다
      header.classList.remove("hdr-measure");
      // 서랍이 열린 채 한 줄 머리글로 돌아가면 닫아 둔다(본문 스크롤 잠금 풀기)
      if (wasDrawer && !header.classList.contains("hdr-drawer")) closeMenu();
    });
  };
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(fitHeader);
    ro.observe(navInner);
    ["navMenu", "authSlot"].forEach((id) => { const el = document.getElementById(id); if (el) ro.observe(el); });
  }
  window.addEventListener("resize", fitHeader);

  // ===== 알림 설정 버튼(🔔) — 클릭 시 휴대폰/브라우저 알림 권한 요청 =====
  const notifyBtn = document.getElementById("notifyBtn");
  if (notifyBtn) {
    function markNotifyState() {
      try { notifyBtn.classList.toggle("on", "Notification" in window && Notification.permission === "granted"); } catch (e) {}
    }
    markNotifyState();
    notifyBtn.addEventListener("click", function () {
      if (!window.ONESIGNAL_APP_ID) { alert("알림 기능이 아직 준비 중입니다."); return; }
      if (!("Notification" in window)) { alert("이 브라우저는 알림을 지원하지 않습니다."); return; }
      if (Notification.permission === "granted") { alert("이미 알림을 받고 있습니다."); return; }
      if (Notification.permission === "denied") {
        alert("브라우저에서 알림이 차단되어 있습니다.\n주소창 왼쪽 자물쇠(🔒) → 사이트 설정 → 알림을 '허용'으로 바꿔 주세요.");
        return;
      }
      // 기본(미결정) 상태 → 권한 팝업 띄우기
      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(async function (OneSignal) {
        try {
          await OneSignal.Notifications.requestPermission();
        } catch (e) {
          try { await OneSignal.Slidedown.promptPush(); } catch (e2) {}
        }
        setTimeout(markNotifyState, 800);
      });
    });
  }

  // ===== 서비스 워커(PWA) — 등록만(자동 새로고침 없음: 새로고침 루프 방지) =====
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      // 알림 워커(OneSignalSDKWorker.js)가 이미 있으면 그대로 둔다 — 그 안에 sw.js 가 들어 있고, 덮어쓰면 알림이 오지 않는다
      navigator.serviceWorker.getRegistration("/").then((r) => {
        const w = r && (r.installing || r.waiting || r.active);
        if (!w || !/OneSignalSDKWorker/.test(w.scriptURL)) return navigator.serviceWorker.register("sw.js");
      }).catch(() => {});
      // 메뉴에 보이는 화면을 한가할 때 미리 받아 둔다 → 누르면 바로 열린다(sw.js warm). 데이터 절약 모드에서는 하지 않는다
      const conn = navigator.connection || {};
      if (conn.saveData || /2g/.test(conn.effectiveType || "")) return;
      const warm = () => {
        navigator.serviceWorker.ready.then((reg) => {
          const pages = ["/"];
          document.querySelectorAll("#header a[href], .auth-slot a[href]").forEach((a) => {
            const own = a.closest(".nav-item");
            if ((own && own.style.display === "none") || a.style.display === "none") return;   // 볼 수 없는 화면은 받지 않는다
            const u = new URL(a.getAttribute("href"), location.href);
            if (u.origin === location.origin && /\.html$/.test(u.pathname) && pages.indexOf(u.pathname) < 0) pages.push(u.pathname);
          });
          if (reg.active) reg.active.postMessage({ type: "wpc-warm", pages });
        }).catch(() => {});
      };
      setTimeout(warm, 1500);
      navigator.serviceWorker.addEventListener("controllerchange", () => setTimeout(warm, 500));   // 처음 깔리거나 새 판으로 바뀐 때
    });
    // 저장본을 보여 준 뒤 새 판이 있음을 알았을 때 — 쓰던 글이 날아가지 않게 저절로 새로고침하지 않고 알려만 준다
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (!e.data || e.data.type !== "wpc-new" || document.getElementById("wpcNew")) return;
      const b = document.createElement("button");
      b.id = "wpcNew"; b.type = "button";
      b.textContent = "이 화면이 새로워졌습니다 · 새로 보기";
      b.setAttribute("style", "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:9000;background:#111;color:#fff;border:0;border-radius:3px;padding:12px 18px;font:inherit;font-size:.92rem;font-weight:700;white-space:nowrap;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer");
      b.onclick = () => location.reload();
      document.body.appendChild(b);
      setTimeout(() => b.remove(), 15000);
    });
  }

  // 미리 그려 두는 동안(아래)에는 하지 않고, 사람이 실제로 연 때 하는 일
  const whenShown = (fn) => { if (document.prerendering) document.addEventListener("prerenderingchange", fn, { once: true }); else fn(); };

  // ===== 누르기 직전에 미리 그려 두기 — 메뉴에 마우스를 올리거나 손가락을 대는 순간 그 화면을 뒤에서 열어, 떼면 바로 바뀐다 =====
  //  크롬·엣지·안드로이드만 한다(아이폰은 모르는 글이라 지나친다). 데이터 절약 모드면 브라우저가 스스로 하지 않는다.
  //  로그인 열쇠가 곧 끝나면 거둔다: 두 화면이 한꺼번에 열쇠를 새로 받다가 로그인이 풀리지 않게.
  whenShown(function () {
    if (!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports("speculationrules"))) return;
    let left = 3600e3;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!/^sb-.*-auth-token$/.test(k)) continue;
        const v = JSON.parse(localStorage.getItem(k)) || {}, ses = v.currentSession || v;
        if (ses.expires_at) left = ses.expires_at * 1000 - Date.now() - 180e3;
      }
    } catch (e) { return; }
    if (left <= 0) return;
    const s = document.createElement("script");
    s.type = "speculationrules";
    s.textContent = JSON.stringify({ prerender: [{ eagerness: "moderate", where: { and: [
      { href_matches: { pathname: "/*.html" } },
      { not: { href_matches: ["/modu/*", "/reset.html", "/withdraw.html", "/share.html", "/cert.html", "/*print*.html"].map((p) => ({ pathname: p })) } },
      { not: { href_matches: { pathname: location.pathname } } },
      { not: { selector_matches: "[target], [download]" } },
    ] } }] });
    document.head.appendChild(s);
    setTimeout(() => s.remove(), Math.min(left, 2e9));
  });

  // ===== 푸시 알림(OneSignal) — App ID 설정 시에만 =====
  if (window.ONESIGNAL_APP_ID) whenShown(function () {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    const s = document.createElement("script");
    s.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
    s.defer = true;
    document.head.appendChild(s);
    window.OneSignalDeferred.push(async function (OneSignal) {
      try {
        await OneSignal.init({
          appId: window.ONESIGNAL_APP_ID,
          serviceWorkerPath: "OneSignalSDKWorker.js",
          serviceWorkerParam: { scope: "/onesignal/" },
          allowLocalhostAsSecureOrigin: true,
          notifyButton: {
            enable: true,
            size: "medium",
            position: "bottom-right",
            text: {
              "tip.state.unsubscribed": "매일 QT 알림 받기",
              "tip.state.subscribed": "QT 알림을 받고 있습니다",
              "tip.state.blocked": "알림이 차단되어 있습니다",
              "message.prenotify": "클릭하여 매일 아침 QT 알림을 받으세요",
              "message.action.subscribed": "이제 매일 아침 QT를 받습니다.",
              "message.action.resubscribed": "QT 알림을 다시 받습니다.",
              "message.action.unsubscribed": "QT 알림을 끕니다",
              "dialog.main.title": "운평장로교회 QT 알림",
              "dialog.main.button.subscribe": "알림 받기",
              "dialog.main.button.unsubscribe": "알림 끄기",
              "dialog.blocked.title": "알림 차단 해제",
              "dialog.blocked.message": "브라우저 설정에서 알림을 허용해 주세요.",
            },
          },
        });
      } catch (e) {
        /* 대시보드 Web 설정 완료 전에는 조용히 무시 */
      }
      // 학습·세례(입교) 신청 대상 기기에 태그를 붙인다 — apps-script/baptism-form-push.gs 가 이 태그(bt_<신청서번호>=1)가 있는 기기에만 '신청하세요' 알림을 보낸다.
      // 대상은 서버(app_my_targets)가 내 교적 매칭키로 판단하며, 이름·키는 기기나 OneSignal 에 올리지 않는다. SQL 전·로그인 전에는 조용히 건너뛴다.
      try {
        const ref = new URL(window.SUPABASE_URL).hostname.split(".")[0];
        const raw = localStorage.getItem("sb-" + ref + "-auth-token");
        const s0 = raw && JSON.parse(raw), tok = s0 && (s0.access_token || (s0.currentSession && s0.currentSession.access_token));
        if (tok) {
          const r = await fetch(window.SUPABASE_URL + "/rest/v1/rpc/app_my_targets", { method: "POST", headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: "{}" });
          const ids = r.ok ? await r.json() : [];
          if (Array.isArray(ids)) ids.forEach(function (id) { try { OneSignal.User.addTag("bt_" + id, "1"); } catch (e2) {} });
        }
      } catch (e) { /* 알림 태그는 없어도 사이트는 정상 */ }
      // 교적 인증 신청 알림을 받을 관리자 기기에 태그를 붙인다 — apps-script/member-match-push.gs 가 태그 mm=<열쇠> 가 있는 기기에 '신청이 들어왔습니다' 를 보낸다.
      // 열쇠는 서버(member_match_admin_push_key)가 관리자에게만 내주고, 관리자가 아니면 태그를 뗀다. 창을 여는 동안 한 번만 묻는다. SQL 전·로그인 전에는 조용히 건너뛴다.
      try {
        const ref2 = new URL(window.SUPABASE_URL).hostname.split(".")[0];
        const raw2 = localStorage.getItem("sb-" + ref2 + "-auth-token");
        const s2 = raw2 && JSON.parse(raw2), c2 = (s2 && s2.currentSession) || s2;
        const tok2 = c2 && c2.access_token, uid2 = c2 && c2.user && c2.user.id;
        const memo = "wp_mm_tag_" + uid2;
        if (tok2 && uid2 && !sessionStorage.getItem(memo)) {
          const r2 = await fetch(window.SUPABASE_URL + "/rest/v1/rpc/member_match_admin_push_key", { method: "POST", headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + tok2, "Content-Type": "application/json" }, body: "{}" });
          if (r2.ok) {
            const a = await r2.json();
            if (a && a.ok && a.key) OneSignal.User.addTag("mm", String(a.key)); else OneSignal.User.removeTag("mm");
            sessionStorage.setItem(memo, "1");
          }
        }
      } catch (e) { /* 알림 태그는 없어도 사이트는 정상 */ }
    });
  });

  // ===== 회원/로그인(Supabase) — 키 설정 시에만 로드 =====
  if (window.SUPABASE_URL && window.SUPABASE_ANON_KEY) {
    // localStorage의 Supabase 세션을 즉시 읽어 헤더에 반영(페이지 이동 시에도 깜빡임 없음)
    const slot0 = document.getElementById("authSlot");
    let cachedUser = null;
    let cachedToken = null;
    try {
      const ref = new URL(window.SUPABASE_URL).hostname.split(".")[0];
      const raw = localStorage.getItem(`sb-${ref}-auth-token`);
      if (raw) {
        const sess = JSON.parse(raw);
        const s = (sess && sess.currentSession) ? sess.currentSession : sess;
        cachedUser = (s && s.user) || null;
        cachedToken = (s && s.access_token) || null;
      }
    } catch (e) {}
    // 로그인한 사용자에게만 헤더 '대시보드' 링크 노출(대시보드는 정회원 전용)
    if (cachedUser) { const hd = document.getElementById("hdrDash"); if (hd) hd.style.display = ""; }

    // 성경 놀이터를 볼 수 있는가 — 서버(ss_game_home)가 정회원인지, 열렸는지 가린다(관리자는 열기 전에도). 첫 화면 박스도 이것을 쓴다.
    //  볼 수 있다는 답만 이 탭이 30분 기억한다(계정이 바뀌면 다시 묻는다). 게임 화면과 기록은 서버가 따로 지킨다.
    window.wpcPlay = function () {
      let s = null;
      try { const v = JSON.parse(localStorage.getItem(`sb-${new URL(window.SUPABASE_URL).hostname.split(".")[0]}-auth-token`) || "null"); s = v && v.currentSession ? v.currentSession : v; } catch (e) {}
      const uid = s && s.user && s.user.id;
      if (!uid || !s.access_token) return Promise.resolve(false);
      try { const c = JSON.parse(sessionStorage.getItem("wpc_play") || "null"); if (c && c.uid === uid && Date.now() - c.t < 18e5) return Promise.resolve(true); } catch (e) {}
      if (window.wpcPlay.uid === uid && window.wpcPlay.p) return window.wpcPlay.p;
      window.wpcPlay.uid = uid;
      return window.wpcPlay.p = fetch(window.SUPABASE_URL + "/rest/v1/rpc/ss_game_home", { method: "POST", headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + s.access_token, "Content-Type": "application/json" }, body: "{}" })
        .then((r) => (r.ok ? r.json() : null))
        .then((g) => {
          const ok = !!(g && (g.open || g.admin));
          if (ok && g.open) try { sessionStorage.setItem("wpc_play", JSON.stringify({ uid, t: Date.now() })); } catch (e) {}
          if (!ok) window.wpcPlay.p = null;
          return ok;
        })
        .catch(() => { window.wpcPlay.p = null; return false; });
    };
    // 직분(profiles.role)을 읽어 헤더 이름을 "홍길동 담임목사님" 형태로 보강
    function enhanceHeaderWithRole(uid, baseName) {
      if (!uid) return;
      window.wpcPlay().then((ok) => { const el = document.getElementById("navPlay"); if (el) el.style.display = ok ? "" : "none"; });
      try {
        let token = cachedToken;
        try {
          const ref = new URL(window.SUPABASE_URL).hostname.split(".")[0];
          const raw = localStorage.getItem(`sb-${ref}-auth-token`);
          if (raw) { const s0 = JSON.parse(raw); const s = s0 && s0.currentSession ? s0.currentSession : s0; token = (s && s.access_token) || token; }
        } catch (e) {}
        const headers = { apikey: window.SUPABASE_ANON_KEY };
        if (token) headers.Authorization = "Bearer " + token;
        // 관리자(admins 테이블)면 헤더 '관리자' 메뉴 노출 + 목회행정 바로가기 버튼 삽입
        fetch(window.SUPABASE_URL + "/rest/v1/admins?uid=eq." + uid + "&select=uid", { headers })
          .then((r) => (r.ok ? r.json() : null))
          .then((rows) => {
            if (rows && rows.length) {
              ["navAdmin", "navAffairs", "navDisc"].forEach((id) => { const el = document.getElementById(id); if (el) el.style.display = ""; });
              // auth-card 안에 목회행정 바로가기 버튼 추가 (중복 방지)
              const card = document.querySelector(".auth-card");
              if (card && !card.querySelector(".ac-admin-go")) {
                const a = document.createElement("a");
                a.href = "affairs.html";
                a.className = "ac-admin-go";
                // 색은 페이지 테마(var(--accent))를 따른다 — 목회 행정 화면에서는 먹색
                a.style.cssText = "display:flex;align-items:center;justify-content:center;gap:6px;margin-top:8px;padding:9px 14px;background:var(--accent,#111111);color:#fff;border-radius:2px;font-size:.84rem;font-weight:700;text-decoration:none;letter-spacing:.03em;transition:opacity .18s";
                a.onmouseenter = function () { this.style.opacity = ".86"; };
                a.onmouseleave = function () { this.style.opacity = ""; };
                a.textContent = "목회행정 매니저";
                card.appendChild(a);
              }
            }
          })
          .catch(() => {});
        // 정회원(member_links.member_status)이면 헤더 '대시보드' 메뉴 노출
        fetch(window.SUPABASE_URL + "/rest/v1/member_links?user_id=eq." + uid + "&select=member_status", { headers })
          .then((r) => (r.ok ? r.json() : null))
          .then((rows) => {
            const row = rows && rows[0];
            if (row && row.member_status === "정회원") {
              const el = document.getElementById("navMember");
              if (el) el.style.display = "";
              const hb = document.getElementById("hdrBible");            // 모두의 성경 — 정회원에게만
              if (hb) hb.style.display = "";
              const card = document.querySelector(".auth-card");
              if (card && !card.querySelector(".ac-dash-go")) {
                const a = document.createElement("a");
                a.href = "dashboard.html";
                a.className = "ac-dash-go";
                a.style.cssText = "display:flex;align-items:center;justify-content:center;gap:6px;margin-top:8px;padding:9px 14px;background:var(--accent,#111111);color:#fff;border-radius:2px;font-size:.84rem;font-weight:700;text-decoration:none;letter-spacing:.03em;transition:opacity .18s";
                a.onmouseenter = function () { this.style.opacity = ".86"; };
                a.onmouseleave = function () { this.style.opacity = ""; };
                a.textContent = "대시보드";
                card.appendChild(a);
              }
            }
          })
          .catch(() => {});
        fetch(window.SUPABASE_URL + "/rest/v1/profiles?id=eq." + uid + "&select=name,role", { headers })
          .then((r) => (r.ok ? r.json() : null))
          .then((rows) => {
            const row = rows && rows[0];
            if (!row) return;
            const nm = row.name || baseName;
            const disp = row.role ? nm + " " + row.role : nm;
            if (/목사|전도사/.test(row.role || "")) { const nc = document.getElementById("navCert"); if (nc) nc.style.display = ""; }
            const nameEl = document.querySelector(".auth-name");
            if (nameEl) nameEl.textContent = disp + "님 ▾";
            const acName = document.querySelector(".ac-name");
            if (acName) acName.textContent = disp;
            markBroadcast();
          })
          .catch(() => {});
        // 방송실 관리자(can_broadcast)·목회자(can_pastor)·반주자(can_accompany)면 이름 아래에 '(방송실 관리자)'·'(반주자)' 처럼
        let roleText = "";
        function markBroadcast() {
          if (!roleText) return;
          [".auth-name", ".ac-name"].forEach((sel) => {
            const el = document.querySelector(sel);
            if (!el || el.querySelector(".auth-bc")) return;
            const s = document.createElement("small");
            s.className = "auth-bc";
            s.textContent = "(" + roleText + ")";
            el.appendChild(s);
          });
        }
        fetch(window.SUPABASE_URL + "/rest/v1/rpc/broadcast_access", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, headers), body: "{}" })
          .then((r) => (r.ok ? r.json() : null))
          .then((a) => {
            if (!a) return;
            roleText = [a.canBroadcast && "방송실 관리자", a.canPastor && !a.isAdmin && "목회자", a.canAccompany && "반주자"].filter(Boolean).join(" · ");
            if (a.canPastor) { const nc = document.getElementById("navCert"); if (nc) nc.style.display = ""; }
            if (!a.isAdmin) {
              // 관리자가 아닌 성도: 교회행정 메뉴를 열되 「공용헌금봉투 신청」(모두)과 「재정 청원」(청원 권한·부서 부장만)만 남긴다
              const pet = !!(a.canPetition || a.isDeptHead);
              const g = document.getElementById("navAdmin");
              if (g) {
                g.style.display = "";
                g.querySelectorAll(".nav-dropdown a").forEach((x) => { if (!((x.id === "navPetition" && pet) || x.id === "navEnvReq")) x.style.display = "none"; });
                const top = g.querySelector(":scope > a"); if (top) top.setAttribute("href", pet ? "petition.html" : "env-request.html");
              }
            }
            markBroadcast();
          })
          .catch(() => {});
      } catch (e) {}
    }
    window.__enhanceHeaderRole = enhanceHeaderWithRole;
    if (slot0) {
      if (cachedUser) {
        const meta = cachedUser.user_metadata || {};
        const name = meta.name || meta.full_name || meta.nickname || (cachedUser.email ? cachedUser.email.split("@")[0] : "성도");
        const email = cachedUser.email || "";
        const provider = (cachedUser.app_metadata && cachedUser.app_metadata.provider) || "email";
        const providerLabel = provider === "kakao" ? "카카오" : provider === "email" ? "이메일" : provider;
        const created = cachedUser.created_at ? new Date(cachedUser.created_at) : null;
        const joined = created ? `${created.getFullYear()}.${String(created.getMonth() + 1).padStart(2, "0")}.${String(created.getDate()).padStart(2, "0")}` : "";
        const avatar = meta.avatar_url || meta.picture || "";
        slot0.innerHTML = `
          <div class="auth-wrap">
            <a class="auth-name" href="admin.html" title="내 정보 보기">${name}님 ▾</a>
            <div class="auth-card" role="menu">
              <div class="ac-head">
                ${avatar ? `<img class="ac-avatar" src="${avatar}" alt="" />` : '<div class="ac-avatar ac-avatar-default">👤</div>'}
                <div class="ac-meta">
                  <div class="ac-name">${name}</div>
                  ${email ? `<div class="ac-email">${email}</div>` : ""}
                </div>
              </div>
              <div class="ac-rows">
                <div class="ac-row"><span>가입 방식</span><strong class="prov-tag prov-${provider}">${providerLabel}</strong></div>
                ${joined ? `<div class="ac-row"><span>가입일</span><strong>${joined}</strong></div>` : ""}
              </div>
              <a class="btn btn-line ac-go" href="admin.html">내 정보 · 수정</a>
            </div>
          </div>
          <button class="auth-btn" id="logoutBtnInit">로그아웃</button>`;
        document.getElementById("logoutBtnInit").addEventListener("click", (ev) => {
          const lb = ev.currentTarget;
          lb.disabled = true;
          lb.textContent = "로그아웃 중…";
          // 1) 로그인 토큰을 즉시 삭제(우리 UI의 기준값) — 관련 sb-* 키 모두 정리
          try {
            const ref = new URL(window.SUPABASE_URL).hostname.split(".")[0];
            localStorage.removeItem(`sb-${ref}-auth-token`);
          } catch (e) {}
          try {
            for (let i = localStorage.length - 1; i >= 0; i--) {
              const k = localStorage.key(i);
              if (k && k.indexOf("sb-") === 0 && k.indexOf("-auth-token") !== -1) localStorage.removeItem(k);
            }
          } catch (e) {}
          // 2) SDK signOut은 잠금으로 멈출 수 있으니 기다리지 않고 백그라운드로만 시도
          if (window.__sb) { try { window.__sb.auth.signOut().catch(() => {}); } catch (e) {} }
          // 3) 헤더 즉시 갱신 + 안내 후 홈으로 이동
          try { slot0.innerHTML = '<button class="auth-btn">로그인</button>'; } catch (e) {}
          try { sessionStorage.setItem("flashMsg", "로그아웃되었습니다."); } catch (e) {}
          showFlash("로그아웃되었습니다.");
          setTimeout(() => { location.href = "home.html"; }, 700);
        });
        // 직분이 지정돼 있으면 이름 옆에 붙여 표시
        enhanceHeaderWithRole(cachedUser.id, name);
      } else {
        slot0.innerHTML = '<button class="auth-btn" id="loginBtnInit">로그인</button>';
        document.getElementById("loginBtnInit").addEventListener("click", () => {
          const m = document.getElementById("authModal");
          if (m) { m.hidden = false; document.body.style.overflow = "hidden"; }
        });
      }
    }
    const sdk = document.createElement("script");
    sdk.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
    sdk.onload = function () {
      const auth = document.createElement("script");
      auth.src = "js/auth.js?v=20261227qr1";
      document.body.appendChild(auth);
      // 처음 배우기(2026-12-27): 새로 만든 계정(또는 방금 로그인해 돌아온 때)만 부른다 — js/newcomer.js 가 다시 가린다
      if (!window.WPLearn && !document.getElementById("gRoot") && ((cachedUser && String(cachedUser.created_at || "") >= "2026-12-26") || (!cachedUser && /(^|[#&])access_token=/.test(location.hash)))) {
        const nl = document.createElement("script");
        nl.src = "js/newcomer.js?v=20261227nl1";
        document.body.appendChild(nl);
      }
    };
    // SDK 로드 실패 시에도 버튼은 유지(클릭 시 모달은 위 핸들러가 처리)
    document.head.appendChild(sdk);
  } else {
    const slot = document.getElementById("authSlot");
    if (slot) slot.innerHTML = '<span class="auth-pending" title="로그인 기능 준비 중">로그인</span>';
  }
})();

/* 뒤로 가기: ModalNav 를 쓰지 않는 창(영상 · 글 · 메뉴 등)도 뒤로 가면 창만 닫힌다 — js/back-guard.js */
(function () {
  if (window.WPCBack) return;
  // popstate 는 듣겠다고 적은 차례대로 온다 — 아래 ModalNav 나 다른 파일보다 먼저 받아야 해서 자리만 먼저 잡아 둔다
  window.addEventListener("popstate", function (e) { if (window.__wpcBackPop) window.__wpcBackPop(e); });
  window.__wpcBackPop = null;
  var s = document.createElement("script");
  s.src = "js/back-guard.js?v=20261228bg1";
  document.head.appendChild(s);
})();

/* ============================================================
   ModalNav — 모달 뒤로가기 처리(전 페이지 공통)
   모달을 열면 history 항목을 하나 쌓고, 브라우저 '뒤로 가기'가
   사이트 밖으로 나가지 않고 '최상단 모달만' 닫도록 한다.
   사용: 열 때 ModalNav.open(닫는함수) / 닫기버튼·ESC·백드롭은 ModalNav.close()
   ============================================================ */
window.ModalNav = (function () {
  var stack = [];
  window.addEventListener("popstate", function () {
    if (stack.length) { var fn = stack.pop(); try { fn(); } catch (e) {} }
  });
  return {
    open: function (closeDom) {
      if (typeof closeDom !== "function") return;
      stack.push(closeDom);
      try { history.pushState({ modal: stack.length }, ""); } catch (e) {}
    },
    close: function () {
      if (!stack.length) return false;
      try { history.back(); } catch (e) { var fn = stack.pop(); try { fn(); } catch (_) {} }
      return true;
    },
    count: function () { return stack.length; }
  };
})();

/* ============================================================
   창 안에서 누른 채 바깥(어두운 바탕)에서 놓아도 창이 닫히지 않게 (2026-10-10 목사님 알림)
   — 브라우저는 누른 곳과 놓은 곳이 다르면 둘을 감싸는 요소(=화면을 덮은 바탕)를 '눌렀다'고 친다.
     그래서 '바탕을 누르면 닫기'인 창이 모두 닫혔다(곡 고르기·기도문·명단 창 등 50여 곳).
   · 클릭이 화면 전체를 덮은 고정 요소에 떨어졌는데, 누르기는 그 안쪽 다른 요소에서 시작했으면 그 클릭을 없앤다.
     바탕을 직접 눌렀다 놓은 것은 그대로 닫힌다.
   ============================================================ */
(function () {
  var downEl = null;
  document.addEventListener("pointerdown", function (e) { downEl = e.target; }, true);
  document.addEventListener("click", function (e) {
    var t = e.target, d = downEl;
    downEl = null;
    if (!e.isTrusted) return;   // 뒤로 가기가 바탕을 대신 누른 것(js/back-guard.js)
    if (!d || d === t || !(t instanceof Element) || !t.contains(d)) return;
    var cs = getComputedStyle(t);
    if (cs.position !== "fixed") return;
    var r = t.getBoundingClientRect();
    if (r.width < window.innerWidth * 0.9 || r.height < window.innerHeight * 0.9) return;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);
})();
