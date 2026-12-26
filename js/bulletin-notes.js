/* ============================================================
   그 주 주보에 넣을 자료 — 담임목사가 말씀으로 주신 광고 · 예배 및 교육 안내 (2026-12-26)
   주보 편집실(studio.html)의 「주보 자동생성」과 「… 갱신」이 읽는다(js/affairs.js readBulletinSermons).
   · 홈페이지에 주보를 게시하는 것이 아니다 — 게시용 주보는 js/bulletins.js
   · BULLETIN_NOTES: date(그 주일), id(고쳐서 다시 넣게 하려면 바꾼다), news(한 주의 소식),
     fixed.info(예배 및 교육 안내 — 그 뒤 주보는 지난 보관본에서 저절로 이어받는다)
   · BULLETIN_DAWN: 새벽기도회 자율 기간(해마다 혹한기 · 여름 휴가기)의 기본값. 편집실 「새벽기도회」 칸에서 적용하면
     church_settings.bulletin_dawn 에 저장되고, 그 뒤로는 저장된 것이 먼저다
   · BULLETIN_SPECIAL: 「믿음과 책」 자리에 넣는 성탄 · 송구영신예배 순서의 기본값. 편집실에서 「작업 저장」을 하면
     church_settings.bulletin_special 에 저장되고, 그 뒤로는 저장된 것이 먼저다
   ============================================================ */
const BULLETIN_NOTES = [
  {
    date: "2026-12-27",
    id: "2026-12-27/1",
    news: [
      { title: "송구영신예배 안내", detail: "31일(목) 오후 7시 30분" },
      { title: "금주부터 새벽기도회는 혹한기로 인하여 자율로 합니다.", detail: "" },
      { title: "제자훈련 양육반은 2학기를 종강하였습니다.", detail: "" },
      { title: "화성특례시기독교총연합회 제37대 대표회장 이취임식", detail: "28일(월) 오전 11시 서신교회" },
      { title: "연말정산은 어플로 온라인으로 신청하실 수 있습니다.", detail: "" },
      { title: "이름이 인쇄된 감사헌금 봉투 신청을 어플로 하실 수 있습니다.", detail: "" },
    ],
    fixed: {
      /* 양육반(주일 2:30 · 목 10:00 · 토 오후 6:00)은 2학기 종강으로 뺐다 — 개강하면 다시 넣는다 */
      info: "주일예배 · LORD'S DAY\nⅠ　오전 11:00　Morning Worship\n주일학교 · SUNDAY SCHOOL\nⅠ　오전 11시 교육관 2층　Bible study\nⅡ　오후 1시 본당　Worship\n중등부　오후 1시 교육관 2층　Bible study\n주중 모임 · WEEKDAYS\n주일　화　수　목　금　토\n-　새벽기도회　새벽기도회 / 수요기도회　새벽기도회　새벽기도회　-\n-　5:00　5:00 / 11:00　5:00　5:00　-",
    },
  },
];
const BULLETIN_DAWN = {
  /* 그 주일부터 다음에 바꿀 때까지 이어진다. mode: winter 혹한기 자율 · summer 여름 휴가기 자율 · "" 평소대로 */
  changes: [{ from: "2026-12-27", mode: "winter" }],
  /* lines 새벽기도회 및 QT 상자 위의 안내, news 바꾼 첫 주의 소식 한 줄 */
  texts: {
    winter: {
      name: "혹한기",
      lines: ["새벽기도회는 혹한기 동안 자율로 합니다.", "매일 QT는 계속 진행합니다. 홈페이지 「오늘의 QT」에서 함께 묵상해 주세요."],
      news: "금주부터 새벽기도회는 혹한기로 인하여 자율로 합니다.",
    },
    summer: {
      name: "여름 휴가기",
      lines: ["새벽기도회는 여름 휴가기 동안 자율로 합니다.", "매일 QT는 계속 진행합니다. 홈페이지 「오늘의 QT」에서 함께 묵상해 주세요."],
      news: "금주부터 새벽기도회는 여름 휴가기로 인하여 자율로 합니다.",
    },
  },
};
const BulletinDawn = {
  /* 저장된 설정에 없는 것은 기본값으로 채운다 */
  merge(saved) {
    const texts = {};
    for (const k of Object.keys(BULLETIN_DAWN.texts)) texts[k] = { ...BULLETIN_DAWN.texts[k], ...(saved && saved.texts && saved.texts[k]) };
    return { changes: saved && Array.isArray(saved.changes) ? saved.changes : BULLETIN_DAWN.changes, texts };
  },
  /* 그 주일의 상태 — lines 는 상자 안내, news 는 바뀐 첫 주에만 */
  at(set, date) {
    const c = set.changes.filter((x) => x.from <= date).sort((a, b) => (a.from < b.from ? 1 : -1))[0];
    const t = c && set.texts[c.mode];
    return { mode: t ? c.mode : "", from: t ? c.from : "", lines: t ? t.lines : [], news: t && c.from === date ? t.news : "", texts: set.texts };
  },
  /* date 주보부터 mode 로 바꾼 새 설정. 앞과 같은 상태가 이어지는 줄은 남기지 않는다 */
  change(set, date, mode, text) {
    const one = (t) => String(t || "").replace(/\s+/g, " ").trim(), texts = { ...set.texts };
    if (mode && !texts[mode]) throw new Error("모르는 기간입니다: " + mode);
    if (mode && text) texts[mode] = { ...texts[mode], lines: (text.lines || []).map(one).filter(Boolean), news: one(text.news) };
    const all = set.changes.filter((x) => x.from !== date).concat({ from: date, mode: mode || "" }).sort((a, b) => (a.from < b.from ? -1 : 1));
    return { changes: all.filter((x, i) => x.mode !== (i ? all[i - 1].mode : "")), texts };
  },
};
const BULLETIN_SPECIAL = {
  /* 이름 = 상자 제목. day 드리는 날, on 이 글을 쓴 해의 그날(비면 어느 해든 본문 · 설교 제목은 그해 것으로),
     text 첫 줄은 「일시　인도」, 다음 줄부터 「순서　내용」, 전각 빈칸이 없는 줄은 앞 내용에 이어진다 */
  "송구영신예배": {
    day: "12-31",
    on: "2026-12-31",
    text: [
      "31일 오후 7시 30분　인도: 김동석 목사",
      "묵도　한 해를 인도 하신 하나님 앞에 감사함으로 섭니다.",
      "목회 기도　사회자",
      "찬송　254장 “내 주의 보혈은”",
      "한 해를 보내며 합심 기도　1. 부족과 허물을 하나님 앞에 내려 놓습니다.",
      "2. 하나님을 사랑하지 못한 삶을 용서하소서.",
      "3. 여전히 육신의 정욕에 사로잡혀 있는 우리를 불쌍히 여겨 주옵소서.",
      "찬송　“예수 사랑해요”",
      "314장 “내 구주 예수를 더욱 사랑”",
      "성경 봉독　시편 42:1-11",
      "말씀 선포　『주님밖에 없습니다』",
      "찬양　94장 “주 예수보다 더 귀한 것은 없네”",
      "서원과 결단의 기도　‘진실 된 고백과 다짐을 담아 드리는 결단의’ 기도",
      "헌금봉헌　신령과 진정으로",
      "교회소식　사회자",
      "기도　사회자",
      "찬양　552장 “아침 해가 돋을 때”",
      "축복기도　김동석 목사",
    ].join("\n"),
  },
  "성탄 감사예배": {
    day: "12-25",
    on: "",
    text: [
      "25일 오전 11시　인도: 김동석 목사",
      "경배와 찬양　112장 “그 맑고 환한 밤중에”",
      "목회 기도　사회자",
      "송영　10장 “전능왕 오셔서”",
      "성시교독　교독문 119번 (성탄절 1)",
      "신앙고백　사도신경",
      "찬송　122장 “참 반가운 성도여”",
      "기도　",
      "성경봉독　",
      "성가대 찬양　주일학교 찬양 율동",
      "말씀강해　",
      "헌금봉헌　신령과 진정으로",
      "교회소식　사회자",
      "기도　사회자",
      "송영　115장 “기쁘다 구주 오셨네”",
      "축복기도　김동석 목사",
    ].join("\n"),
  },
};
const BulletinSpecial = {
  merge(saved) {
    const out = {};
    for (const k of Object.keys(BULLETIN_SPECIAL)) out[k] = { ...BULLETIN_SPECIAL[k], ...(saved && saved[k] && saved[k].text ? saved[k] : null), day: BULLETIN_SPECIAL[k].day };
    return out;
  },
  /* 그 날짜 뒤(그날은 빼고) 여섯 날 안에 드는 특별예배 이름 — 성탄절과 섣달그믐이 함께 들면 송구영신 */
  week(date) {
    const days = [1, 2, 3, 4, 5, 6].map((n) => new Date(Date.parse(date + "T00:00:00Z") + n * 864e5).toISOString().slice(5, 10));
    return Object.keys(BULLETIN_SPECIAL).find((k) => days.includes(BULLETIN_SPECIAL[k].day)) || "";
  },
  /* 그 날짜부터 처음 오는 그 예배의 날 */
  dayOf(name, date) {
    const d = date.slice(0, 5) + BULLETIN_SPECIAL[name].day;
    return d >= date ? d : +date.slice(0, 4) + 1 + "-" + BULLETIN_SPECIAL[name].day;
  },
  /* 설교 분류 이름 → 특별예배 이름 */
  nameOf(service) { return /송구영신/.test(service || "") ? "송구영신예배" : /성탄/.test(service || "") ? "성탄 감사예배" : ""; },
  /* 본문 · 설교 제목은 설교 기록이 기준이라 따로 알아본다 */
  kind(label) {
    const k = String(label || "").replace(/\s/g, "");
    return /^말씀/.test(k) ? "title" : /^성경봉독/.test(k) ? "scripture" : "";
  },
  value(kind, sermon) {
    const v = String((sermon && sermon[kind]) || "").replace(/\s+/g, " ").trim();
    return kind === "title" && v && !/^[『“]/.test(v) ? "『" + v + "』" : v;
  },
  /* 순서 글 ↔ 줄 — 전각 빈칸이 없는 줄은 앞 내용에 이어진다 */
  rows(text) {
    const [head, ...rest] = String(text || "").split("\n"), rows = [];
    for (const l of rest) {
      const i = l.indexOf("　");
      if (!l.trim()) continue;
      if (i < 0 && rows.length) rows[rows.length - 1].detail += "\n" + l;
      else rows.push({ label: i < 0 ? l : l.slice(0, i), detail: i < 0 ? "" : l.slice(i + 1) });
    }
    return { head, rows };
  },
  text(head, rows) {
    const line = (v) => String(v || "").replace(/[\s　]+/g, " ").trim();
    return [head, ...rows.map((r) => line(r.label) + "　" + String(r.detail || "").split("\n").map(line).filter(Boolean).join("\n"))].join("\n");
  },
  same(a, b) { const t = (x) => { const r = BulletinSpecial.rows(x); return BulletinSpecial.text(r.head, r.rows); }; return t(a) === t(b); },
  /* 편집실 화면에서 바로 고친 칸(words)을 글에 넣는다 — 굵기 · 색을 준 칸은 그 모양을 남긴다. 열쇠 = normal|c칸|줄 */
  bake(text, words) {
    if (!words) return { text, words: null };
    const { head, rows } = BulletinSpecial.rows(text), [when, ...who] = head.split("　"), keep = {};
    const cell = (n, i, orig, line) => {
      const k = "normal|c" + i + "|" + n, w = words[k];
      if (!w || w.orig !== orig) return orig;
      let v = w.runs.map((x) => (x.break ? "\n" : x.t)).join("").replace(/　/g, " ");
      v = line ? v.replace(/\s+/g, " ").trim() : v.split("\n").map((x) => x.trim()).filter(Boolean).join("\n");
      if (w.runs.some((x) => x.b || x.i || x.u || x.color || x.size || x.font)) keep[k] = { ...w, orig: v };
      return v;
    };
    const top = cell(1, 0, when, true) + "　" + cell(1, 1, who.join(" "), true);
    const list = rows.map((r, n) => ({ label: cell(n + 2, 0, r.label, true), detail: cell(n + 2, 1, r.detail.replace(/　/g, " ")) }));
    return { text: BulletinSpecial.text(top, list), words: Object.keys(keep).length ? keep : null };
  },
  /* 그해에 쓸 순서 — 다른 해에 쓴 글이면 본문과 설교 제목만 그해 설교 기록(sermon)으로 바꾸고, 기록이 없으면 비운다.
     같은 해면 설교 기록의 본문 · 제목이 지난번 맞춘 때(from)와 달라졌을 때만 바꾼다. at = 그해 순서를 고친 시각(올해 글이 아니면 0) */
  order(one, on, sermon) {
    const now = one.on === on, b = BulletinSpecial.bake(one.text, one.words), { head, rows } = BulletinSpecial.rows(b.text);
    for (const r of rows) {
      const k = BulletinSpecial.kind(r.label), v = k && BulletinSpecial.value(k, sermon);
      if (!k || (now && (!v || (one.from && one.from[k] === sermon[k])))) continue;
      r.detail = v;
    }
    return { text: BulletinSpecial.text(head, rows), words: b.words, at: now ? one.at || 1 : 0 };
  },
};
