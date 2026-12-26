// 홈 「주일학교 성장기」 — 비회원·준회원에게는 섹션이 없고, 교인에게는 그대로(jsdom · 가짜 서버)
import { JSDOM } from 'jsdom'; import fs from 'fs';
const SRC = fs.readFileSync((process.argv[2] || '.') + '/js/ss-growth.js', 'utf8');
let fail = 0; const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ROW = [{ id: 1, name: '가짜아이', stype: 'QT', date: '2026-12-20', photo: 'https://x.test/f/ss-cert/1.jpg', likes: 0 }];
function open({ token, feed }) {
  const dom = new JSDOM('<section id="ssGrowth"><div id="ssGrowthBody">불러오는 중</div></section>', { url: 'https://home.test/', runScripts: 'outside-only' });
  const w = dom.window, S = { calls: [], feed, w, auth: null };
  S.login = (t) => w.localStorage.setItem('sb-proj-auth-token', JSON.stringify({ access_token: t, user: { id: 'u' } }));
  if (token) S.login(token);
  w.SUPABASE_URL = 'https://proj.supabase.co'; w.SUPABASE_ANON_KEY = 'ANON';
  const res = (status, b) => ({ ok: status < 300, status, json: async () => b, text: async () => JSON.stringify(b) });
  w.fetch = async (u, i = {}) => { const n = String(u).replace(/.*\/rpc\//, ''); S.calls.push([n, i.headers?.Authorization]); return n === 'ss_growth_feed' ? res(...S.feed) : res(200, null); };
  S.shown = () => w.document.getElementById('ssGrowth').style.display !== 'none';
  S.text = () => w.document.getElementById('ssGrowthBody').textContent;
  S.ready = () => w.dispatchEvent(new w.CustomEvent('sb-ready', { detail: { sb: { auth: { onAuthStateChange: (f) => { S.auth = f; } } } } }));
  w.eval(SRC); return S;
}
const [guest, semi, full, stale, empty] = [open({}), open({ token: 'T', feed: [403, {}] }), open({ token: 'T', feed: [200, ROW] }), open({ token: 'OLD', feed: [401, {}] }), open({ token: 'T', feed: [200, []] })];
ok(!guest.shown(), '비회원: 처음부터 감춤(깜빡임 없음)');
await wait(80);
ok(!guest.shown() && !guest.calls.some((c) => c[0] === 'ss_growth_feed'), '비회원: 기록을 부르지도 않음', guest.calls);
ok(!semi.shown() && !/가짜아이/.test(semi.text()), '준회원: 감춤');
ok(full.shown() && /가짜아이/.test(full.text()), '교인: 이름과 카드가 보임', full.text());
ok(empty.shown() && /아직 올라온/.test(empty.text()), '교인 · 기록 없음: 예전 안내 그대로');
ok(!stale.shown() && !stale.calls.some((c) => c[0] === 'ss_growth_feed' && c[1] === 'Bearer ANON'), '만료된 로그인: 익명으로 다시 부르지 않음', stale.calls);
stale.ready(); guest.ready(); await wait(480);
stale.feed = [200, ROW]; stale.auth(); await wait(40);
ok(stale.shown() && /가짜아이/.test(stale.text()), '로그인이 갱신되면 다시 나타남');
guest.feed = [200, ROW]; guest.login('T'); guest.auth(); await wait(40);
ok(guest.shown() && /가짜아이/.test(guest.text()), '막 로그인하면 나타남');
console.log(fail ? `실패 ${fail}` : '모두 통과');
process.exit(fail ? 1 : 0);
