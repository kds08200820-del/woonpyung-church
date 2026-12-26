/* ============================================================
   그 주 주보에 넣을 자료 — 담임목사가 말씀으로 주신 광고 · 예배 및 교육 안내 (2026-12-26)
   주보 편집실(studio.html)의 「주보 자동생성」과 「… 갱신」이 읽는다(js/affairs.js readBulletinSermons).
   · 홈페이지에 주보를 게시하는 것이 아니다 — 게시용 주보는 js/bulletins.js
   · BULLETIN_NOTES: date(그 주일), id(고쳐서 다시 넣게 하려면 바꾼다), news(한 주의 소식),
     fixed.info(예배 및 교육 안내 — 그 뒤 주보는 지난 보관본에서 저절로 이어받는다)
   · BULLETIN_DAWN: 새벽기도회 자율 기간(해마다 혹한기 · 여름 휴가기)의 기본값. 편집실 「새벽기도회」 칸에서 적용하면
     church_settings.bulletin_dawn 에 저장되고, 그 뒤로는 저장된 것이 먼저다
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
