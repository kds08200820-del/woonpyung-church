// 주보 편집실 「저장하고 반영하기」(2026-12-26) 시험 — 있던 값 지키며 게시, 홈페이지가 그 주보와 송구영신예배를 쓰는지. 가짜 자료만.
//   node tools/sqltest/run-all.mjs bulletin_publish
import fs from 'fs';
const root = process.argv[2], rd = (f) => fs.readFileSync(root + '/js/' + f, 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x)); } };
const s = rd('affairs.js'), src = s.slice(s.indexOf('  async function publishStudioBulletin('), s.indexOf('  function bulletinSpecialAt('));
let db = [], lost = false;
const api = async (m, p, body) => {
  if (m === 'POST') { db.push({ id: 'n', ...JSON.parse(JSON.stringify(body)) }); return null; }
  if (m === 'PATCH') { if (!lost) Object.assign(db.find((r) => p.endsWith('eq.' + r.id)), JSON.parse(JSON.stringify(body))); return null; }
  return db.filter((r) => p.includes('bdate=eq.' + r.bdate) && (!p.startsWith('bulletins_public') || r.published));
};
const publish = new Function('api', 'bulletinNo', 'bulletinWeekLabel', 'FOUNDED_DATE', src + 'return publishStudioBulletin')(api, () => '62-52', () => '12월 넷째 주', '1964-03-01');
const special = { name: '송구영신예배', date: '2026-12-31', title: '시험 송구 제목', scripture: '시편 1:1-6', preacher: '시험 목사', order: [{ name: '찬송', detail: '1장 “시험”' }, { name: '축도', detail: '' }] };
const rec = () => ({ title: '시험 설교', scripture: '미가 6:6-8', preacher: '시험 목사', data: { order: [{ name: '기도', detail: '가 권사' }], news: [{ title: '시험: 소식', detail: '' }], committee: { '다음 주 기도': '나 권사' }, special } });
const err = (p) => p.then(() => '', (e) => e.message);

const weekSrc = s.slice(s.indexOf('  function weekNoOfYear('), s.indexOf('  // 교회 설립일(설정에서 변경)')), noAt = s.indexOf('  function bulletinNo(');
const number = new Function('FOUNDED_YEAR', weekSrc + s.slice(noAt, s.indexOf('\n', noAt)) + '\nreturn bulletinNo')(1964);
ok('호수: 지난 주보와 같고 새해에는 1부터', ['2026-08-02', '2026-10-18', '2026-11-29', '2027-01-03', '2027-01-10'].map(number).join() === '62-31,62-42,62-48,63-1,63-2');
ok('편집실에 호수 규칙을 넘김', /contentWindow\.bulletinNo=bulletinNo/.test(s) && /bulletinNo\?\.\(/.test(fs.readFileSync(root + '/studio.html', 'utf8')));

ok('주일이 아니면 거절', /주일 날짜/.test(await err(publish('2026-12-31', rec()))));
ok('설교 제목이 없으면 거절', /설교 제목/.test(await err(publish('2026-12-27', { ...rec(), title: '' }))));
ok('거절하면 쓰지 않음', db.length === 0, db);
await publish('2026-12-27', rec());
ok('새 주보는 더해서 게시', db.length === 1 && db[0].published && db[0].data.week === '12월 넷째 주' && db[0].data.studio, db);
db = [{ id: 'x', bdate: '2026-12-27', published: false, title: '옛 제목', data: { offering_amounts: { 합계: '1' }, summary: { apply: '요약' }, week: '성탄 주일' } }];
const msg = await publish('2026-12-27', rec());
ok('있던 주보는 고쳐서 게시(겹치지 않음)', db.length === 1 && db[0].published && db[0].title === '시험 설교', db);
ok('금액 · 요약 · 주 이름은 그대로', db[0].data.offering_amounts.합계 === '1' && db[0].data.summary.apply === '요약' && db[0].data.week === '성탄 주일', db);
ok('송구영신 포함 알림', /송구영신예배 포함/.test(msg), msg);
lost = true; await new Promise((r) => setTimeout(r, 5));
ok('올라갔는지 확인되지 않으면 실패로 알림', /확인하지 못했습니다/.test(await err(publish('2026-12-27', rec()))));

// 홈페이지 쪽
const live = async (rows, statics) => {
  const w = { SUPABASE_URL: 'http://x', SUPABASE_ANON_KEY: 'k', n: 0, dispatchEvent() { this.n++; } };
  const B = statics, S = [{ name: '송구영신예배', date: '2026-12-31', title: '옛 송구', scripture: '옛', start: '19:30', order: ['옛 순서'] }];
  new Function('window', 'BULLETINS', 'SPECIAL_SERVICES', 'fetch', 'CustomEvent', rd('bulletins-live.js'))(w, B, S, async () => ({ ok: true, json: async () => rows }), class {});
  await w.BULLETINS_LIVE; return { B, S, n: w.n };
};
const old = () => [{ date: '2026-12-20', title: '지난주' }, { date: '2026-12-13', title: '지지난주' }];
let r = await live(db, old());
ok('새 주보가 맨 앞', r.B[0].title === '시험 설교' && r.B.length === 3 && r.n === 1, r);
ok('소식은 나뉜 칸 그대로', r.B[0].news[0].title === '시험: 소식', r.B[0].news);
ok('송구영신 제목 · 본문 · 순서가 바뀌고 시각은 그대로', r.S[0].title === '시험 송구 제목' && r.S[0].scripture === '시편 1:1-6' && r.S[0].start === '19:30' && r.S[0].order.join('|') === '찬송 · 1장 «시험»|축도', r.S);
r = await live(db, [{ date: '2026-12-27', title: '손으로 넣은 것', quote: '인용' }, ...old()]);
ok('편집실 주보가 같은 날짜 손 입력을 대신하고 없는 칸은 남김', r.B.length === 3 && r.B[0].title === '시험 설교' && r.B[0].quote === '인용' && r.n === 1, r.B[0]);
const plain = [{ ...db[0], data: { ...db[0].data, studio: undefined, special: undefined } }];
r = await live(plain, [{ date: '2026-12-27', title: '손으로 넣은 것' }, ...old()]);
ok('편집실 것이 아니면 예전대로 손 입력을 둠', r.B[0].title === '손으로 넣은 것' && r.S[0].title === '옛 송구' && r.n === 0, r);
r = await live([{ ...db[0], data: { ...db[0].data, special: { ...special, date: '2027-12-31' } } }], old());
ok('다음 해 송구영신은 새 칸', r.S.length === 2 && r.S[1].start === '19:30' && r.S[0].title === '옛 송구', r.S);

// 주보 보기
const w = {}; new Function('window', 'document', rd('bulletin-render.js'))(w, {});
const html = w.BulletinRender.html({ bdate: '2026-12-27', ...rec() }, { amounts: false });
ok('주보 보기에 송구영신 순서와 다음 주 기도', html.includes('시험 송구 제목') && html.includes('나 권사'));
console.log(`통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
