// 생명의삶 자동분류(parseSaengmyeong) 시험 — 가짜 글(2026-12-25).
//   node tools/sqltest/qt_classify_2027.test.mjs <저장소 경로>
//   보는 것: js/affairs.js — 2027년 1월호부터 바뀐 양식(「본문이 이끄는 설교」 · 본문 유형/중심 메시지/설교 형식 · 연결 콘텐츠)에서
//            제목 · 원고 · 예화 클립 · 주일설교가 바르게 갈리는지, 옛 양식(「설교 길잡이」)도 그대로인지
import fs from 'fs';
const ROOT = process.argv[2] || '.';
const s = fs.readFileSync(ROOT + '/js/affairs.js', 'utf8').replace(/\r\n/g, '\n');
const a = s.indexOf('  function parseSaengmyeong(text) {'), b = s.indexOf('  // 예화 클립을 보관함(sermon_illustrations)에 저장', a);
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = (n) => ('0' + n).slice(-2);
const parse = new Function('esc', 'pad2', s.slice(a, b) + 'return parseSaengmyeong;')(esc, pad2);
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };

// ── 새 양식(2027.1~) 평일 ──
const NEW = [
  '생명의삶 PLUS', '2027.01.05 화요일', '가짜복음 1:57~66', '', '가짜복음 1:57-66', '',
  '본문', '원어 연구', '본문 주해', '설교', '적용', '본문',
  '오늘의 찬송 ', '(새 1 가짜 찬송) ', '가짜 찬송 가사',
  '성경본문', '개역개정', '57 가짜 첫째 절', '58 가짜 둘째 절', '', '',
  '우리말', '57 우리말 첫째 절', '58 우리말 둘째 절', '', '',
  'NASB', '57 Fake verse one', '58 Fake verse two',
  '오늘의 말씀 요약', '가짜 요약입니다.',
  '원어 연구', '단어/어구 연구 ', '가짜 낱말 풀이',
  '본문 주해', '배경 및 전후 맥락 ', '가짜 배경', '각주', '1) 가짜 각주',
  '설교', '본문이 이끄는 설교 ', '가짜 제목: 약속은 이루어진다', '',
  '본문 유형', '서사', '', '중심 메시지(CMT)', '가짜 중심 메시지 한 줄입니다.', '', '설교 형식', '논증형', '',
  '첫째 문단입니다. 가짜 설교의 시작입니다.', '',
  '둘째 문단입니다. <꺾쇠> 와 & 기호도 있습니다.', '',
  '셋째 문단입니다. 사랑하는 성도 여러분, 마칩니다.',
  '본문과 설교 잇기', '1 본문의 구성과 전개', '가짜 구성', '', '5 적용을 여는 질문', '· 가짜 질문',
  '설교 영상', '가짜 목사 - 가짜 설교', 'https://example.com/v',
  '적용', '예화 클립 ', '가짜 예화 첫 줄입니다.', '가짜 예화 둘째 줄입니다.', '', '홍길동, 「가짜 책」(가짜출판사)',
  '연결 콘텐츠', '가짜 책', '홍길동 | 100p', '콘텐츠에서 보기',
].join('\n');
let p = parse(NEW);
console.log('[새 양식 · 평일]');
ok(p.date === '2027-01-05', '날짜', p.date);
ok(p.scripture === '가짜복음 1:57-66', '본문', p.scripture);
ok(p.title === '가짜 제목: 약속은 이루어진다', '제목 = 「본문이 이끄는 설교」 바로 아래 줄', p.title);
ok(p.gaeyeok === '57 가짜 첫째 절\n58 가짜 둘째 절', '개역개정 2절', p.gaeyeok);
ok(p.woorimal === '57 우리말 첫째 절\n58 우리말 둘째 절', '우리말 2절', p.woorimal);
ok(p.sermonHtml === '<p>첫째 문단입니다. 가짜 설교의 시작입니다.</p><p>둘째 문단입니다. &lt;꺾쇠&gt; 와 &amp; 기호도 있습니다.</p><p>셋째 문단입니다. 사랑하는 성도 여러분, 마칩니다.</p>', '원고 = 설교 문단 셋(안내 줄 · 「본문과 설교 잇기」 뒤는 빠짐)', p.sermonHtml);
ok(!/본문 유형|서사|중심 메시지|논증형|가짜 구성|example\.com/.test(p.sermonHtml), '원고에 본문 유형 · CMT · 설교 형식 · 잇기 · 영상이 없음');
ok(p.illustration === '가짜 예화 첫 줄입니다.\n가짜 예화 둘째 줄입니다.\n\n홍길동, 「가짜 책」(가짜출판사)', '예화 클립은 「연결 콘텐츠」 앞에서 끝남(마지막 줄 = 출처)', p.illustration);
ok(p.sunday === null, '평일에는 주일설교 없음');

// ── 새 양식 주일: 큐티 + 연결 콘텐츠 + 주일설교 ──
const SUN = NEW.replace('2027.01.05 화요일', '2027.01.03 주일') + [
  '', '주일설교', '가짜 주일 제목', '', '가짜복음 1:5~25', '',
  '첫 소제목', '주일 첫 문단입니다.', '주일 둘째 문단입니다.', '',
  '소제목 없이 시작하는 긴 문단입니다. 마흔 자를 넘기려고 글자를 조금 더 붙여 둔 가짜 문단입니다.', '이어지는 문단입니다.', '',
  '다시, 소제목!', '마지막 문단입니다.',
].join('\n');
p = parse(SUN);
console.log('[새 양식 · 주일]');
ok(p.date === '2027-01-03' && p.title === '가짜 제목: 약속은 이루어진다', '큐티 쪽 날짜 · 제목은 그대로', [p.date, p.title]);
ok(p.sunday && p.sunday.title === '가짜 주일 제목' && p.sunday.scripture === '가짜복음 1:5-25', '주일설교 제목 · 본문', p.sunday);
ok(p.sunday && p.sunday.sermonHtml === '<h3>첫 소제목</h3><p>주일 첫 문단입니다.</p><p>주일 둘째 문단입니다.</p>' +
  '<p>소제목 없이 시작하는 긴 문단입니다. 마흔 자를 넘기려고 글자를 조금 더 붙여 둔 가짜 문단입니다.</p><p>이어지는 문단입니다.</p>' +
  '<h3>다시, 소제목!</h3><p>마지막 문단입니다.</p>', '주일설교: 짧은 첫 줄은 소제목, 나머지는 줄마다 한 문단', p.sunday && p.sunday.sermonHtml);
ok(p.illustration === '가짜 예화 첫 줄입니다.\n가짜 예화 둘째 줄입니다.\n\n홍길동, 「가짜 책」(가짜출판사)', '주일에도 예화 클립은 「연결 콘텐츠」 앞까지', p.illustration);
// 주일 글에서 「주일설교」 앞까지만 넣으면(매일 QT 로 저장할 때) 평일처럼 갈린다
p = parse(SUN.slice(0, SUN.indexOf('\n주일설교')));
ok(p.sunday === null && p.title === '가짜 제목: 약속은 이루어진다' && /^<p>첫째 문단/.test(p.sermonHtml), '주일설교를 떼어 낸 글은 매일 QT 로');

// ── 옛 양식(~2026.12) : 「설교 길잡이」 + (N절) 소제목 — 그대로여야 한다 ──
const OLD = [
  '생명의삶 PLUS', '2026.12.07 월요일', '가짜서 4:6~5:1', '',
  '개역개정', '6 옛 첫째 절', '7 옛 둘째 절', '우리말성경', '6 옛 우리말 첫째', '7 옛 우리말 둘째', 'NASB', '6 Old one',
  '오늘의 말씀 요약', '옛 요약',
  '설교 길잡이', '옛 제목', '',
  '첫 대지 (6~7절)', '옛 첫 문단 앞줄', '옛 첫 문단 뒷줄', '',
  '둘째 대지 (8절).', '옛 둘째 문단', '',
  '소제목 아닌 문단',
  '본문과 설교 잇기', '옛 잇기',
  '적용', '예화 클립', '옛 예화', '', '아무개, 「옛 책」(옛출판사)',
].join('\n');
p = parse(OLD);
console.log('[옛 양식]');
ok(p.date === '2026-12-07' && p.scripture === '가짜서 4:6-5:1' && p.title === '옛 제목', '날짜 · 장을 넘는 본문 · 제목', [p.date, p.scripture, p.title]);
ok(p.sermonHtml === '<h3>첫 대지 (6~7절)</h3><p>옛 첫 문단 앞줄 옛 첫 문단 뒷줄</p><h3>둘째 대지 (8절).</h3><p>옛 둘째 문단</p><p>소제목 아닌 문단</p>', '원고: (N절) 소제목은 h3, 문단은 전과 같이', p.sermonHtml);
ok(p.gaeyeok === '6 옛 첫째 절\n7 옛 둘째 절' && p.woorimal === '6 옛 우리말 첫째\n7 옛 우리말 둘째', '성경 본문 두 번역');
ok(p.illustration === '옛 예화\n\n아무개, 「옛 책」(옛출판사)', '예화 클립(연결 콘텐츠 없는 글)', p.illustration);
p = parse(OLD + '\n주일설교\n옛 주일 제목\n가짜서 1:1~3\n옛 주일 한 줄 문단\n\n옛 주일 다음 문단');
ok(p.sunday && p.sunday.title === '옛 주일 제목' && p.sunday.scripture === '가짜서 1:1-3' && p.sunday.sermonHtml === '<p>옛 주일 한 줄 문단</p><p>옛 주일 다음 문단</p>', '옛 주일설교(한 줄 덩어리)는 그대로', p.sunday);
ok(p.illustration === '옛 예화\n\n아무개, 「옛 책」(옛출판사)', '옛 양식 주일: 예화는 「주일설교」 앞까지', p.illustration);

// ── 절 표시로 끝나는 보통 문단은 소제목이 아니다 ──
console.log('[절 표시로 끝나는 문단]');
p = parse(NEW.replace('둘째 문단입니다. <꺾쇠> 와 & 기호도 있습니다.', '천사가 말합니다. “가짜 말씀이니라”(34절).').replace('셋째 문단입니다. 사랑하는 성도 여러분, 마칩니다.', '두 사람은 가짜 부부였습니다(5절).'));
ok(!/<h3>/.test(p.sermonHtml) && (p.sermonHtml.match(/<p>/g) || []).length === 3, '「…”(34절).」 「…였습니다(5절).」 은 문단으로', p.sermonHtml);

// ── 알 수 없는 글 ──
p = parse('아무 글\n날짜도 본문도 없음');
ok(!p.gaeyeok && !p.title && !p.scripture && !p.sermonHtml && p.sunday === null, '알 수 없는 글은 빈 결과');

console.log(`\n${fail ? 'FAIL' : 'PASS'}  통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
