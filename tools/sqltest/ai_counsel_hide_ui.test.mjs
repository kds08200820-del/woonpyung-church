// 말씀지기 지난 질문 지우기(2026-12-17) 화면 시험 — 가짜 자료 · 가짜 서버(jsdom).
//   빈 폴더에서 npm i jsdom 후 이 파일을 그 폴더로 복사해
//   node ai_counsel_hide_ui.test.mjs <저장소 경로>
//   보는 것: js/counsel.js — 질문 묶음마다 「지우기」 · 기록 위 「모두 지우기」 · 지운 글은 대화 맥락에서도 빠짐 · SQL 없을 때 조용히 버팀
import { JSDOM } from 'jsdom'; import fs from 'fs';
const ROOT = process.argv[2] || '.';
const SRC = fs.readFileSync(ROOT + '/js/counsel.js', 'utf8');
const tick = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const wait = async (n) => { for (let i = 0; i < n; i++) await tick(); };
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
const day = (d, h) => new Date(2026, 11, d, h, 0, 0).toISOString();

// ── 가짜 서버(ai_jobs · ai_enqueue · ai_counsel_hide · ai_counsel_hide_all) ──
function server(rows, opt = {}) {
  const S = { rows: rows.map((r) => ({ hidden: false, result: null, error: null, ...r })), calls: [], noColumn: !!opt.noColumn, failHide: false, nextId: 100 };
  const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(JSON.stringify(body)), text: async () => JSON.stringify(body) });
  S.fetch = async (url, init = {}) => {
    const u = String(url), method = (init.method || 'GET').toUpperCase(), body = init.body ? JSON.parse(init.body) : null;
    S.calls.push({ u, method, body });
    if (/\/rpc\/ai_enqueue/.test(u)) {
      const id = S.nextId++;
      S.rows.push({ id, status: 'pending', result: null, error: null, created_at: new Date().toISOString(), messages: body.p_payload.messages, hidden: false });
      return res(200, { ok: true, id });
    }
    if (/\/rpc\/ai_counsel_hide_all/.test(u)) {
      if (S.noColumn) return res(404, {});
      if (S.failHide) return res(500, {});
      let n = 0; S.rows.forEach((r) => { if (!r.hidden) { r.hidden = true; if (r.status === 'pending') r.status = 'error'; n++; } });
      return res(200, { ok: true, n });
    }
    if (/\/rpc\/ai_counsel_hide/.test(u)) {
      if (S.noColumn) return res(404, {});
      if (S.failHide) return res(500, {});
      const r = S.rows.find((x) => x.id === body.p_id && !x.hidden);
      if (r) { r.hidden = true; if (r.status === 'pending') r.status = 'error'; }
      return res(200, { ok: true, n: r ? 1 : 0 });
    }
    let m = u.match(/\/ai_jobs\?id=eq\.(\d+)/);
    if (m) { const r = S.rows.find((x) => x.id === Number(m[1])); return res(200, r ? [{ status: r.status, result: r.result, error: r.error }] : []); }
    if (/\/ai_jobs\?kind=eq\.counsel/.test(u)) {
      let list = S.rows.slice();
      if (/hidden_at=is\.null/.test(u)) { if (S.noColumn) return res(400, { code: '42703' }); list = list.filter((r) => !r.hidden); }
      list.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
      return res(200, list.slice(0, 20).map((r) => ({ id: r.id, status: r.status, result: r.result, error: r.error, created_at: r.created_at, messages: r.messages })));
    }
    return res(404, {});
  };
  S.rpc = (name) => S.calls.filter((c) => c.u.endsWith('/rpc/' + name));
  return S;
}
const Q = (text) => [{ role: 'user', content: text }];
const ROWS = () => [
  { id: 1, status: 'done', result: '가짜 답 하나', created_at: day(10, 9), messages: Q('가짜 질문 하나') },
  { id: 2, status: 'done', result: '가짜 답 둘', created_at: day(10, 10), messages: Q('가짜 질문 둘') },
  { id: 3, status: 'error', error: '그때는 답을 못 만들었어요', created_at: day(12, 9), messages: Q('가짜 질문 셋') },
  { id: 4, status: 'pending', created_at: day(14, 9), messages: Q('가짜 질문 넷') },
];

async function open(S, opt = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div class="askai-box">' +
    '<form id="askForm"><input type="text" id="askInput" /><button type="submit" id="askSend">물어보기</button></form>' +
    '<div class="askai-thread" id="askThread" hidden></div><div id="askSuggest"></div></div></body></html>',
    { url: 'http://localhost/home.html', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.__asked = []; w.__yes = true;
  w.confirm = (m) => { w.__asked.push(m); return w.__yes; };
  w.console.log = () => { }; w.console.error = () => { };
  w.Element.prototype.scrollIntoView = () => { };
  const st = w.setTimeout.bind(w), si = w.setInterval.bind(w);   // 기다림(1.5초 간격 확인)을 짧게
  w.setTimeout = (f, ms, ...a) => st(f, Math.min(ms || 0, 10), ...a);
  w.setInterval = (f, ms, ...a) => si(f, Math.min(ms || 0, 10), ...a);
  w.SUPABASE_URL = 'https://fake.supabase.co'; w.SUPABASE_ANON_KEY = 'anon';
  if (!opt.loggedOut) w.localStorage.setItem('sb-fake-auth-token', JSON.stringify({ access_token: 'fake-token' }));
  w.fetch = S.fetch;
  w.eval(SRC); await wait(6);
  return w;
}
const $ = (w, s) => w.document.querySelector(s);
const $$ = (w, s) => Array.from(w.document.querySelectorAll(s));
const turns = (w) => $$(w, '#askThread .askai-turn');
const turn = (w, id) => $(w, '#askThread .askai-turn[data-id="' + id + '"]');
const delBtn = (t) => t.querySelector('.askai-turn-foot .askai-del');
const shown = (t) => !t.querySelector('.askai-turn-foot').hidden;
const days = (w) => $$(w, '#askThread .askai-day').map((d) => d.textContent);
const ask = async (w, text) => { $(w, '#askInput').value = text; $(w, '#askForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(3); };
const lastEnq = (S) => S.rpc('ai_enqueue').slice(-1)[0].body.p_payload.messages.map((m) => m.content);

{ // (가) 지난 기록: 묶음마다 「지우기」, 위에 「모두 지우기」
  const S = server(ROWS()); const w = await open(S);
  ok(turns(w).length === 4 && turns(w).every((t) => t.dataset.id && delBtn(t) && shown(t)), '지난 질문 4개가 묶음으로 보이고 묶음마다 「지우기」가 있음');
  ok(S.calls[0].u.includes('hidden_at=is.null'), '지운 질문은 빼고 불러옴(hidden_at=is.null)');
  ok(!$(w, '.askai-histbar').hidden && /모두 지우기/.test($(w, '#askClearAll').textContent), '기록 위에 「모두 지우기」');
  ok(days(w).join() === '12월 10일,12월 12일,12월 14일', '날짜 줄 셋');
  ok(turn(w, 1).querySelectorAll('.askai-msg').length === 2 && /가짜 답 하나/.test(turn(w, 1).textContent), '질문과 답이 한 묶음 안에 있음');

  // (나) 묻는 창에서 「취소」 → 아무 일도 없음
  w.__yes = false; delBtn(turn(w, 1)).click(); await wait(3);
  ok(w.__asked.length === 1 && /지울까요/.test(w.__asked[0]) && turns(w).length === 4 && S.rpc('ai_counsel_hide').length === 0, '「취소」를 누르면 지우지 않음');

  // (다) 하나 지우기
  w.__yes = true; delBtn(turn(w, 1)).click(); await wait(4);
  const c = S.rpc('ai_counsel_hide')[0];
  ok(c && c.body.p_id === 1 && !turn(w, 1) && turns(w).length === 3, '「지우기」 → ai_counsel_hide(p_id 1), 그 묶음만 사라짐');
  ok(days(w).join() === '12월 10일,12월 12일,12월 14일', '같은 날 질문이 남아 있으면 날짜 줄은 그대로');
  delBtn(turn(w, 2)).click(); await wait(4);
  ok(days(w).join() === '12월 12일,12월 14일', '그날 질문이 다 지워지면 날짜 줄도 사라짐');

  // (라) 지운 글은 다음 질문의 대화 맥락에서 빠진다
  await ask(w, '새 가짜 질문');
  ok(!lastEnq(S).some((t) => /가짜 (질문|답) (하나|둘)/.test(t)) && lastEnq(S).slice(-1)[0] === '새 가짜 질문', '지운 질문 · 답은 AI 에게 보내는 맥락에서 빠짐: ' + JSON.stringify(lastEnq(S)));

  // (마) 방금 한 질문: 번호가 붙고, 답이 같은 묶음에 들어가고, 지울 수 있다
  const nt = turn(w, 100);
  ok(nt && shown(nt) && nt.querySelector('.askai-waiting'), '새 질문도 묶음이 되고(번호 100) 답을 기다리는 동안에도 「지우기」가 보임');
  S.rows.find((r) => r.id === 100).status = 'done'; S.rows.find((r) => r.id === 100).result = '새 가짜 답'; await wait(8);
  ok(/새 가짜 답/.test(nt.textContent) && !nt.querySelector('.askai-waiting') && nt.lastElementChild.classList.contains('askai-turn-foot'), '답이 같은 묶음 안, 「지우기」 줄 위에 들어감');

  // (바) 답을 기다리는 질문(4번)을 지우면 → 나중에 답이 와도 화면에 붙지 않음
  delBtn(turn(w, 4)).click(); await wait(4);
  ok(!turn(w, 4) && S.rows.find((r) => r.id === 4).status === 'error', '기다리던 질문을 지우면 묶음이 사라지고 서버에서 취소됨');
  S.rows.find((r) => r.id === 4).status = 'done'; S.rows.find((r) => r.id === 4).result = '늦게 온 답'; await wait(10);
  ok(!/늦게 온 답/.test($(w, '#askThread').textContent) && $$(w, '#askThread > .askai-msg').length === 0, '지운 질문의 답은 뒤늦게 와도 화면에 붙지 않음');

  // (사) 서버가 실패하면 묶음은 남고 안내가 뜬다
  S.failHide = true; delBtn(turn(w, 3)).click(); await wait(4);
  const note = turn(w, 3) && turn(w, 3).querySelector('.askai-del-note');
  ok(turn(w, 3) && note && !note.hidden && /지우지 못했습니다/.test(note.textContent) && !delBtn(turn(w, 3)).disabled, '지우기에 실패하면 그대로 두고 「지우지 못했습니다」 안내');
  S.failHide = false;

  // (아) 모두 지우기
  w.__yes = false; $(w, '#askClearAll').click(); await wait(3);
  ok(S.rpc('ai_counsel_hide_all').length === 0 && turns(w).length === 2, '「모두 지우기」도 「취소」면 그대로');
  w.__yes = true; $(w, '#askClearAll').click(); await wait(4);
  ok(S.rpc('ai_counsel_hide_all').length === 1 && turns(w).length === 0 && $(w, '#askThread').hidden && $(w, '.askai-histbar').hidden && $(w, '#askThread').children.length === 0, '「모두 지우기」 → 기록이 비고 기록 칸 · 줄이 숨음');
  await ask(w, '모두 지운 뒤 질문');
  ok(lastEnq(S).join() === '모두 지운 뒤 질문', '모두 지운 뒤에는 새 질문만 AI 에게 감');

  // (차) 다시 열어도 지운 것은 안 보인다
  const w2 = await open(S);
  ok(turns(w2).map((t) => t.dataset.id).join() === '101', '화면을 다시 열면 지운 질문은 안 나오고 새 질문만 보임: ' + turns(w2).map((t) => t.dataset.id).join());
}

{ // (자) 지우기 SQL 실행 전(hidden_at 칸 없음): 예전처럼 모두 보이고 「지우기」만 감춤
  const S = server(ROWS(), { noColumn: true }); const w = await open(S);
  ok(S.calls[0].u.includes('hidden_at=is.null') && !S.calls[1].u.includes('hidden_at'), '칸이 없으면(400) 조건 없이 다시 불러옴');
  ok(turns(w).length === 4 && turns(w).every((t) => !shown(t)) && $(w, '.askai-histbar').hidden, 'SQL 전: 기록 4개는 그대로 보이고 「지우기」 · 「모두 지우기」는 숨음');
  await ask(w, 'SQL 전 질문');
  ok(S.rpc('ai_enqueue').length === 1 && turn(w, 100) && !shown(turn(w, 100)), 'SQL 전에도 질문은 정상으로 들어감(지우기만 없음)');
}

{ // (카) 로그인 전: 안내 줄은 화면에서만 지운다(서버 호출 없음)
  const S = server([]); const w = await open(S, { loggedOut: true });
  ok(S.calls.length === 0 && turns(w).length === 0 && $(w, '#askThread').hidden, '로그인 전: 기록을 부르지 않음');
  await ask(w, '로그인 없이 질문');
  const t = turns(w)[0];
  ok(t && !t.dataset.id && /로그인한 교인만/.test(t.textContent) && shown(t), '로그인 안내가 묶음으로 보임');
  delBtn(t).click(); await wait(3);
  ok(turns(w).length === 0 && S.calls.length === 0 && $(w, '#askThread').hidden, '로그인 안내 줄 「지우기」 → 화면에서만 사라짐');
}

{ // (타) 질문을 보내는 사이에 「모두 지우기」 → 방금 들어간 질문도 함께 지운다
  const S = server(ROWS().slice(0, 1)); const w = await open(S);
  const real = S.fetch; let release;
  w.fetch = (u, i) => (/ai_enqueue/.test(String(u)) ? new Promise((r) => { release = () => r(real(u, i)); }) : real(u, i));
  await ask(w, '보내는 중인 질문');
  const sending = turns(w).find((t) => !t.dataset.id);
  ok(sending && !shown(sending), '서버에 들어가기 전에는 그 묶음의 「지우기」가 숨음');
  $(w, '#askClearAll').click(); await wait(4);
  release(); await wait(6);
  ok(turns(w).length === 0 && S.rows.every((r) => r.hidden), '보내는 사이에 모두 지우면 방금 들어간 질문도 지워짐');
  ok(!$(w, '#askSend').disabled, '그 뒤 다시 질문할 수 있음(단추가 풀림)');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
