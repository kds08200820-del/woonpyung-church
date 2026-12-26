// 주보 편집실에 넘기는 자료(2026-12-26) 시험 — 성경봉독 · 말씀강해 · 축도 칸 채우기, 그 주 광고 · 새벽 안내 · 교육 안내.
// js/affairs.js 의 함수를 그대로 떼어 돌린다. 가짜 자료만.
//   node tools/sqltest/run-all.mjs bulletin_studio_feed
import fs from 'fs';
const root = process.argv[2], rd = (f) => fs.readFileSync(root + '/js/' + f, 'utf8').replace(/\r\n/g, '\n');
const s = rd('affairs.js'), cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x)); } };
const W = '　';
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const { BULLETIN_NOTES, BulletinDawn, BulletinSpecial } = new Function(rd('bulletin-notes.js') + 'return { BULLETIN_NOTES, BulletinDawn, BulletinSpecial }')();
const BULLETINS = [{ date: '2026-12-20', news: [{ title: '지난 안내', detail: '' }], fixed: { info: '지난 교육 안내 양육반' } }];
const block = (label, detail, aud) => ({ label, detail: detail || '', aud: aud || 'all' });
let sermons = [], setting = null, settingFails = false, spec = null, specWrites = 0;   // setting = 가짜 church_settings.bulletin_dawn
const api = async (m, p, body) => {
  if (m === 'POST' && body && body.key === 'bulletin_special') { spec = JSON.parse(JSON.stringify(body.data)); specWrites++; return null; }
  if (p.includes('eq.bulletin_special')) { if (settingFails) throw new Error('끊김'); return spec ? [{ data: spec }] : []; }
  if (m === 'POST' && p.startsWith('church_settings')) { if (body.key !== 'bulletin_dawn') throw new Error('다른 설정을 건드림'); setting = JSON.parse(JSON.stringify(body.data)); return null; }
  if (p.includes('eq.bulletin_dawn')) { if (settingFails) throw new Error('끊김'); return setting ? [{ data: setting }] : []; }
  return reply(p);
};
const reply = (p) => (p.startsWith('sermons?') ? sermons : p.startsWith('rpc/fellowship_board') ? { days: [] } : p.startsWith('rpc/') ? null : []);
const tax = { news: () => '기부금영수증 신청　시험' };
const make = (notes, dawn) => new Function('BULLETINS', 'BULLETIN_NOTES', 'BulletinDawn', 'BulletinSpecial', 'WPCTaxSeason', 'addDays', 'api', 'joySlotKey', 'annualDirectory', 'parkingOn',
  cut('  function homepageFixed(', '  // 기존 주보 및 게시 내역') + 'return Object.assign(readBulletinSermons, { save: saveBulletinDawn, saveSpecial: saveBulletinSpecial })')(BULLETINS, notes, dawn, dawn && BulletinSpecial, tax, addDays, api, () => '', async () => ({ source: '시험' }), () => '');
const read = make(BULLETIN_NOTES, BulletinDawn), plain = make(undefined, undefined);

const sunday = (order, x) => [{ sermon_date: '2026-12-27', service: '주일 낮 예배', title: '시험 설교(同床異夢)', scripture: '미가 6:6-8', preacher: '시험 목사', worship_order: JSON.stringify(order), ...x }];
sermons = sunday([block('목회 기도', '사회자', 'pastor'), block('성경봉독'), block('성가대 찬양', '«시험»'), block('설교 전 기도', '', 'pastor'), block('말씀강해'), block('헌금 기도', '', 'pastor'), block('축도', '맡은 목사', 'pastor'), block('반주', 'x', 'accomp')]);
let r = await read('2026-12-27'), o = r.rows[0].order;
ok('성경봉독 = 본문', o.includes('성경봉독' + W + '미가 6:6-8'), o);
ok('말씀강해 = 제목', o.includes('말씀강해' + W + '시험 설교(同床異夢)'), o);
ok('축도 = 맡은 분', o.includes('축도' + W + '맡은 목사'), o);
ok('목회 기도 · 설교 전 기도 · 헌금 기도는 빈칸 그대로', ['목회 기도', '설교 전 기도', '헌금 기도'].every((k) => o.includes(k)), o);
ok('반주자 블록은 싣지 않음', o.length === 7, o);
sermons = sunday([block('성경봉독', '직접 적은 본문'), block('말씀(설교)'), block('축도', '', 'pastor')]);
o = (await read('2026-12-27')).rows[0].order;
ok('직접 적은 칸은 그대로', o[0] === '성경봉독' + W + '직접 적은 본문', o);
ok('말씀(설교)도 제목', o[1] === '말씀(설교)' + W + '시험 설교(同床異夢)', o);
ok('축도 맡은 분이 없으면 설교자', o[2] === '축도' + W + '시험 목사', o);
sermons = sunday([block('성경봉독'), block('말씀강해'), block('축도', '', 'pastor')], { title: null, scripture: '', preacher: null });
o = (await read('2026-12-27')).rows[0].order;
ok('자료가 없으면 이름만', o.join() === '성경봉독,말씀강해,축도', o);

ok('이번 주 광고 6건', r.news.lines.length === 6 && r.news.source === '이번 주 광고', r.news);
ok('송구영신 · 이취임식 날짜', /^송구영신예배 안내　31일\(목\) 오후 7시 30분$/.test(r.news.lines[0]) && /28일\(월\) 오전 11시 서신교회/.test(r.news.lines[3]), r.news.lines);
ok('날짜와 요일이 맞음', new Date('2026-12-31T00:00:00Z').getUTCDay() === 4 && new Date('2026-12-28T00:00:00Z').getUTCDay() === 1);
ok('연말정산 광고가 있으면 기부금영수증 자동 광고는 겹치지 않음', !r.news.lines.some((t) => /기부금/.test(t)), r.news.lines);
ok('광고 표시', r.notes && r.notes.count === 6 && r.notes.id === BULLETIN_NOTES[0].id, r.notes);
ok('새벽 안내 두 줄', r.dawn.mode === 'winter' && r.dawn.lines.length === 2 && /자율/.test(r.dawn.lines[0]) && /QT/.test(r.dawn.lines[1]) && r.dawn.lines.every((t) => !t.includes(W)), r.dawn);
ok('교육 안내에 양육반 없음', !/양육반/.test(r.info) && /수요기도회/.test(r.info) && r.infoDate === '2026-12-27', r.info);
const L = r.info.split('\n').slice(-3).map((x) => x.split(W));
ok('요일 줄 · 모임 줄 · 시간 줄은 여섯 칸', L.every((x) => x.length === 6), L);

r = await read('2027-01-03');
ok('다음 주: 그 주에만 맞는 광고는 이월 안 함', !r.news.lines.some((t) => /송구영신|이취임식|금주부터|연말정산은/.test(t)), r.news.lines);
ok('다음 주: 늘 하는 안내는 이월', r.news.lines.some((t) => /봉투/.test(t)), r.news.lines);
ok('다음 주: 새벽 자율 안내는 이어짐 · 새 광고 표시는 없음', r.dawn.lines.length === 2 && r.dawn.news === '' && r.notes === null, r);
ok('다음 주: 교육 안내는 양육반 뺀 것', !/양육반/.test(r.info) && r.infoDate === '2026-12-27', r.info);
r = await read('2026-12-20');
ok('지난 주에는 영향 없음', r.dawn.mode === '' && !r.dawn.lines.length && r.notes === null && r.infoDate === '' && /양육반/.test(r.info) && r.news.lines.includes('지난 안내'), r);
r = await plain('2026-12-27');
ok('자료 파일이 없어도 돌아감', r.dawn === null && r.notes === null && r.infoDate === '', r);

// 새벽기도회 자율 기간 — 해마다 켜고 끈다
const mode = async (d) => (await read(d)).dawn.mode;
await read.save('2027-03-07', '');
ok('평소대로로 바꾸면 그 주부터 안내가 빠짐', (await mode('2027-02-28')) === 'winter' && (await mode('2027-03-07')) === '' && (await mode('2027-06-06')) === '', setting);
let now = await read.save('2027-07-25', 'summer', { lines: ['새벽기도회는 8월 한 달' + W + '자율로 합니다.', '  ', 'QT는 계속합니다.'], news: '금주부터 새벽기도회는 한 달간 자율로 합니다.' });
ok('여름 휴가기: 고친 글이 정돈되어 저장됨', now.mode === 'summer' && now.lines.join('|') === '새벽기도회는 8월 한 달 자율로 합니다.|QT는 계속합니다.', now);
r = await read('2027-07-25');
ok('첫 주에만 소식 한 줄', r.news.lines.filter((t) => /새벽기도회/.test(t)).length === 1 && !(await read('2027-08-01')).news.lines.some((t) => /새벽기도회/.test(t)), r.news);
await read.save('2027-08-01', 'summer');
ok('이어지는 주에 다시 적용해도 시작 주는 그대로', (await read('2027-08-01')).dawn.from === '2027-07-25' && setting.changes.length === 3, setting);
await read.save('2027-08-29', ''); await read.save('2027-12-26', 'winter');
r = await read('2027-12-26');
ok('다음 해 혹한기: 저장된 혹한기 글 그대로', r.dawn.mode === 'winter' && /혹한기/.test(r.dawn.lines[0]) && r.news.lines.some((t) => /혹한기/.test(t)), r.dawn);
now = await read.save('2028-07-30', 'summer');
ok('다음 해 여름: 지난여름에 고친 글이 남아 있음', /8월 한 달/.test(now.lines[0]), now);
ok('지난 주보의 상태는 바뀌지 않음', (await mode('2026-12-27')) === 'winter' && (await mode('2027-04-04')) === '' && (await mode('2027-08-15')) === 'summer', setting);
setting = null; await read.save('2026-12-27', '');
ok('이번 주를 평소대로로 바꾸면 기본값도 꺼짐', (await mode('2026-12-27')) === '' && (await mode('2027-01-03')) === '', setting);
// 믿음과 책 자리의 성탄 · 송구영신예배 순서 — 저장해 두고 해마다
const YE = '송구영신예배', XM = '성탄 감사예배', line = (o, k) => o.text.split('\n').find((l) => l.replace(/\s/g, '').startsWith(k));
r = await read('2026-12-27'); let y = r.special.orders[YE];
ok('올해 송구영신예배 순서: 머리줄과 14가지', r.special.week === YE && y.text.startsWith('31일 오후 7시 30분' + W + '인도: 김동석 목사\n묵도' + W) && y.text.split('\n').slice(1).filter((l) => l.includes(W)).length === 14, y);
ok('올해는 주신 본문 · 제목 그대로', line(y, '성경봉독') === '성경 봉독' + W + '시편 42:1-11' && line(y, '말씀선포') === '말씀 선포' + W + '『주님밖에 없습니다』', y.text);
ok('특별예배가 드는 주만', (await read('2026-12-20')).special.week === XM && (await read('2027-01-03')).special.week === '' && (await read('2026-12-13')).special.week === '');
ok('성탄절이 주일인 주는 송구영신', BulletinSpecial.week('2033-12-25') === YE && BulletinSpecial.week('2026-12-31') === '');
r = await read('2027-12-26'); y = r.special.orders[YE];
ok('다음 해: 설교 기록이 없으면 본문 · 제목은 빈칸, 나머지 순서는 그대로', line(y, '성경봉독') === '성경 봉독' + W && line(y, '말씀선포') === '말씀 선포' + W && line(y, '묵도').includes('감사함으로') && r.special.week === YE, y.text);
const keepS = sermons; sermons = [{ sermon_date: '2027-12-31', service: '송구영신예배', title: '새 제목', scripture: '시편 90:1-12', worship_order: null }];
y = (await read('2027-12-26')).special.orders[YE]; ok('다음 해: 그해 설교의 본문 · 제목', line(y, '성경봉독').endsWith('시편 90:1-12') && line(y, '말씀선포').endsWith('『새 제목』'), y.text); sermons = keepS;
ok('바뀐 것이 없으면 저장하지 않음', await read.saveSpecial(YE, '2026-12-27', r.special && (await read('2026-12-27')).special.orders[YE].text, null) === false && specWrites === 0);
ok('고친 순서 저장', await read.saveSpecial(YE, '2026-12-27', (await read('2026-12-27')).special.orders[YE].text.replace('552장', '550장'), null) === true && spec[YE].on === '2026-12-31');
await read.saveSpecial(XM, '2026-12-20', '25일 오전 11시' + W + '인도: 시험\n경배' + W + '시험', null);
r = await read('2027-12-26'); ok('다음 해에도 고친 순서 · 두 예배가 서로 안 지움', /550장/.test(r.special.orders[YE].text) && /인도: 시험/.test(r.special.orders[XM].text), spec);
await read.saveSpecial(YE, '2027-12-26', '31일 오후 11시' + W + '인도: 시험\n묵도' + W, null); const w0 = specWrites;
ok('지난해 주보를 다시 저장해도 새 순서를 덮지 않음', await read.saveSpecial(YE, '2026-12-27', '옛 글', null) === false && specWrites === w0 && /오후 11시/.test(spec[YE].text));
settingFails = true; r = await read('2026-12-27');
ok('설정을 못 읽으면 순서를 넣지 않음', r.special === null, r.special);
ok('설정을 못 읽으면 안내를 넣지 않고 알림', r.dawn === null && /새벽기도회 자율 설정 조회 실패/.test(r.status) && r.rows.length === 1, r.status);
let blocked = false; try { await read.save('2026-12-27', 'winter'); } catch { blocked = true; }
ok('설정을 못 읽었으면 저장도 하지 않음', blocked);
console.log('통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
