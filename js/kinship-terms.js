/* kinship-terms.js — 가계도 호칭 표 (2026-12-26)
 *  · 한 줄이 한 관계다. 셈은 js/kinship.js 가 하고, 이 파일은 낱말만 갖는다.
 *  · 근거(칸 끝의 기호)
 *      A숫자  국립국어원 『표준 언어 예절』(2011) 표 I-숫자 에서 직접 확인한 말
 *      B숫자  국립국어원 『우리, 뭐라고 부를까요?』(2020) 숫자 장에서 직접 확인한 말
 *      P      두 자료에 이 관계의 표는 없고, 자료가 밝힌 원칙(예: 처가 쪽은 아내가 부르는 대로)을 따라 미룬 말
 *      C      두 자료에서 확인하지 못하여, 널리 쓰는 말로 넣은 것
 *  · 열쇠: "보는 분 성별|길|조건"
 *      성별  M 남 · F 여 · * 가리지 않음
 *      길    father mother son daughter spouse / olderBro youngerBro olderSis youngerSis (앞 사람 기준 손위 · 손아래)
 *            bro sis 는 손위 · 손아래를 가리지 않는 말. 사촌부터 먼 같은 항렬은 olderCousinBro 처럼 한데 묶는다.
 *      조건  single 미혼 · married 혼인한 적 있음 · older same younger ? 사촌 사이 나이 · ageYounger 나보다 어림 · age? 나이 모름
 *  · 역호칭(상대가 나를 부르는 말)은 셈한 값이 아니라 손으로 적은 것이다. 시험이 「상대를 기준으로 다시 셈한 말」과 견준다.
 *      {M,F} 내 성별 · {single,married} 내 혼인 · {ageYounger,'age?',else} 내가 상대보다 어린지
 *  · 표식: s 부르는 말이 사람마다 달라(이름 · 여보 · ○ 서방) 카드에는 가리키는 말을 적음 / w 손위 · 손아래를 몰라 쓰는 넓은 말
 *  · 낱말 안의 {이름} {성} {자녀} {촌} 은 셈할 때 채운다.
 */
(function (root) {
  'use strict';
  var rows = [];
  function note(src) {
    var k = src.charAt(0), n = src.slice(1);
    return k === 'A' ? '확인함: 표준 언어 예절(2011) 표 I-' + n :
      k === 'B' ? '확인함: 우리, 뭐라고 부를까요?(2020) ' + n + '장' :
        k === 'P' ? '미룸: 국립국어원 자료의 원칙을 따라 미룬 말. 이 관계의 표는 자료에 없음' :
          '확인 못 함: 널리 쓰는 말로 넣음';
  }
  /* 열쇠, 부르는 말, 가리키는 말, 격식, 현대식 대안, 역호칭, 촌수, 구분, 근거, 표식 */
  function T(key, call, ref, formal, alt, rev, chon, cls, src, flag, more) {
    flag = flag || '';
    rows.push({
      key: key, callLabel: call, refLabel: ref, formal: formal || ref, altLabel: alt || null, reverseLabel: rev, chon: chon, relationClass: cls,
      note: note(src) + (more ? '. ' + more : ''), verified: src.charAt(0) === 'A' || src.charAt(0) === 'B', basis: src.charAt(0),
      showRef: flag.indexOf('s') >= 0, wide: flag.indexOf('w') >= 0
    });
  }
  var B = 'blood', I = 'inlaw', N = 'nonkin', NM = '{이름}', SB = '{성} 서방';

  /* ── 1. 직계 ── */
  T('*|father', '아버지', '아버지', '아버님', '아빠', { M: '아들', F: '딸' }, 1, B, 'A1');
  T('*|mother', '어머니', '어머니', '어머님', '엄마', { M: '아들', F: '딸' }, 1, B, 'A2');
  T('*|son', NM, '아들', '아들', null, { M: '아버지', F: '어머니' }, 1, B, 'A3', 's');
  T('*|daughter', NM, '딸', '딸', null, { M: '아버지', F: '어머니' }, 1, B, 'A3', 's');
  T('*|father.father', '할아버지', '할아버지', '조부님', null, { M: '손자', F: '손녀' }, 2, B, 'A41');
  T('*|father.mother', '할머니', '할머니', '조모님', null, { M: '손자', F: '손녀' }, 2, B, 'A41');
  T('*|mother.father', '외할아버지', '외할아버지', '외조부님', '할아버지', { M: '외손자', F: '외손녀' }, 2, B, 'A41');
  T('*|mother.mother', '외할머니', '외할머니', '외조모님', '할머니', { M: '외손자', F: '외손녀' }, 2, B, 'A41');
  T('*|son.son', NM, '손자', '손자', null, { M: '할아버지', F: '할머니' }, 2, B, 'A50', 's');
  T('*|son.daughter', NM, '손녀', '손녀', null, { M: '할아버지', F: '할머니' }, 2, B, 'A50', 's');
  T('*|daughter.son', NM, '외손자', '외손자', '손자', { M: '외할아버지', F: '외할머니' }, 2, B, 'A51', 's');
  T('*|daughter.daughter', NM, '외손녀', '외손녀', '손녀', { M: '외할아버지', F: '외할머니' }, 2, B, 'A51', 's');
  T('*|father.father.father', '증조할아버지', '증조할아버지', '증조부님', null, { M: '증손자', F: '증손녀' }, 3, B, 'A42');
  T('*|father.father.mother', '증조할머니', '증조할머니', '증조모님', null, { M: '증손자', F: '증손녀' }, 3, B, 'A43');
  T('*|father.mother.father', '진외할아버지', '진외할아버지', '진외조부님', '할아버지', { M: '외증손자', F: '외증손녀' }, 3, B, 'A44', '', '9장 본문의 「진외할아버지」');
  T('*|father.mother.mother', '진외할머니', '진외할머니', '진외조모님', '할머니', { M: '외증손자', F: '외증손녀' }, 3, B, 'A45', '', '9장 본문의 「진외할머니」');
  T('*|mother.father.father', '외증조할아버지', '외증조할아버지', '외증조부님', '증조할아버지', { M: '외증손자', F: '외증손녀' }, 3, B, 'A41', '', '9장 본문의 「외증조할아버지」');
  T('*|mother.father.mother', '외증조할머니', '외증조할머니', '외증조모님', '증조할머니', { M: '외증손자', F: '외증손녀' }, 3, B, 'A41', '', '9장 본문의 「외증조할머니」');
  T('*|mother.mother.father', '외외증조할아버지', '외외증조할아버지', '외외증조부님', '증조할아버지', { M: '외증손자', F: '외증손녀' }, 3, B, 'A41', '', '9장 본문의 「외외증조할아버지」');
  T('*|mother.mother.mother', '외외증조할머니', '외외증조할머니', '외외증조모님', '증조할머니', { M: '외증손자', F: '외증손녀' }, 3, B, 'A41', '', '9장 본문의 「외외증조할머니」');
  T('*|son.son.son', NM, '증손자', '증손자', null, { M: '증조할아버지', F: '증조할머니' }, 3, B, 'C', 's');
  T('*|son.son.daughter', NM, '증손녀', '증손녀', null, { M: '증조할아버지', F: '증조할머니' }, 3, B, 'C', 's');
  T('*|daughter.son.son', NM, '외증손자', '외증손자', '증손자', { M: '진외할아버지', F: '진외할머니' }, 3, B, 'C', 's');
  T('*|daughter.son.daughter', NM, '외증손녀', '외증손녀', '증손녀', { M: '진외할아버지', F: '진외할머니' }, 3, B, 'C', 's');
  T('*|son.daughter.son', NM, '외증손자', '외증손자', '증손자', { M: '외증조할아버지', F: '외증조할머니' }, 3, B, 'C', 's');
  T('*|son.daughter.daughter', NM, '외증손녀', '외증손녀', '증손녀', { M: '외증조할아버지', F: '외증조할머니' }, 3, B, 'C', 's');
  T('*|daughter.daughter.son', NM, '외증손자', '외증손자', '증손자', { M: '외외증조할아버지', F: '외외증조할머니' }, 3, B, 'C', 's');
  T('*|daughter.daughter.daughter', NM, '외증손녀', '외증손녀', '증손녀', { M: '외외증조할아버지', F: '외외증조할머니' }, 3, B, 'C', 's');
  T('*|father.father.father.father', '고조할아버지', '고조할아버지', '고조부님', null, { M: '고손자', F: '고손녀' }, 4, B, 'C');
  T('*|father.father.father.mother', '고조할머니', '고조할머니', '고조모님', null, { M: '고손자', F: '고손녀' }, 4, B, 'C');
  T('*|son.son.son.son', NM, '고손자', '현손', null, { M: '고조할아버지', F: '고조할머니' }, 4, B, 'C', 's');
  T('*|son.son.son.daughter', NM, '고손녀', '현손녀', null, { M: '고조할아버지', F: '고조할머니' }, 4, B, 'C', 's');
  /* 성별을 모를 때의 넓은 말 */
  T('*|parent', '부모', '부모', '부모님', null, { M: '아들', F: '딸' }, 1, B, 'C', 's');
  T('*|child', NM, '자녀', '자녀', null, { M: '아버지', F: '어머니' }, 1, B, 'C', 's');
  T('*|parent.parent', '조부모', '조부모', '조부모님', null, null, 2, B, 'C', 's');
  T('*|child.child', NM, '손주', '손주', null, null, 2, B, 'A50', 's');

  /* ── 2. 형제자매 ── */
  T('M|olderBro', '형', '형', '형님', null, '동생', 2, B, 'A12');
  T('M|olderSis', '누나', '누나', '누님', null, '동생', 2, B, 'A16');
  T('M|youngerBro', '동생', '남동생', '아우', '{이름}', '형', 2, B, 'A14');
  T('M|youngerSis', '동생', '여동생', '누이동생', '{이름}', '오빠', 2, B, 'A18');
  T('F|olderBro', '오빠', '오빠', '오라버님', null, '동생', 2, B, 'A20');
  T('F|olderSis', '언니', '언니', '언니', null, '동생', 2, B, 'A24');
  T('F|youngerBro', '동생', '남동생', '남동생', '{이름}', '누나', 2, B, 'A22');
  T('F|youngerSis', '동생', '여동생', '여동생', '{이름}', '언니', 2, B, 'A26');
  T('M|bro', '형제', '형제', '형제', null, '형제', 2, B, 'C', 'w');
  T('M|sis', '누이', '누이', '누이', null, '남자 형제', 2, B, 'A16', 'w', '「누이」는 누나와 여동생을 아우름');
  T('F|bro', '남자 형제', '남자 형제', '남자 형제', null, '누이', 2, B, 'C', 'w');
  T('F|sis', '자매', '자매', '자매', null, '자매', 2, B, 'C', 'w');
  T('*|youngerSib', '동생', '동생', '동생', '{이름}', null, 2, B, 'A14');
  T('*|sibling', '형제자매', '형제자매', '형제자매', null, null, 2, B, 'C', 'w');

  /* ── 3. 형제자매의 배우자 ── */
  T('M|olderBro.spouse', '형수님', '형수님', '형수님', '형수님', { single: '도련님', married: '서방님' }, 2, I, 'A13');
  T('M|youngerBro.spouse', '제수씨', '제수', '제수씨', '{이름} 씨', '아주버님', 2, I, 'A15');
  T('M|olderSis.spouse', '매형', '매형', '매형', '매부', '처남', 2, I, 'A17', '', '「자형 · 매부」도 표준');
  T('M|youngerSis.spouse', '매제', '매제', '매제', '{이름} 씨', { ageYounger: '처남', else: '형님' }, 2, I, 'A19', '', '「○ 서방 · 매부」도 표준');
  T('F|olderBro.spouse', '새언니', '새언니', '올케언니', '언니', '아가씨', 2, I, 'A21');
  T('F|youngerBro.spouse', '올케', '올케', '올케', '{이름} 씨', '형님', 2, I, 'A23');
  T('F|olderSis.spouse', '형부', '형부', '형부', null, '처제', 2, I, 'A25');
  T('F|youngerSis.spouse', '제부', '제부', '제부', '{이름} 씨', '처형', 2, I, 'A27', '', '「○ 서방」도 표준');
  T('M|bro.spouse', '형제의 아내', '형제의 아내', null, null, '남편의 형제', 2, I, 'C', 'w');
  T('M|sis.spouse', '매부', '매부', null, null, '처남', 2, I, 'A17', 'w', '「매부」는 누나와 여동생의 남편을 아우름');
  T('F|bro.spouse', '올케', '올케', null, null, '시누이', 2, I, 'A21', 'w', '「올케」는 오빠와 남동생의 아내를 아우름');
  T('F|sis.spouse', '자매의 남편', '자매의 남편', null, null, '아내의 자매', 2, I, 'C', 'w');

  /* ── 4. 자녀 · 손주의 배우자 ── */
  T('*|son.spouse', '아가', '며느리', '며느님', '며느리', { M: '아버님', F: '어머님' }, 1, I, 'A6', 's', '부르는 말은 「아가 · 새아가 · ○○ 어멈」');
  T('*|daughter.spouse', SB, '사위', '사위님', '사위', { M: '장인어른', F: '장모님' }, 1, I, 'A9', 's');
  T('*|son.son.spouse', '아가', '손자며느리', '손부', null, { M: '할아버님', F: '할머님' }, 2, I, 'C', 's');
  T('*|daughter.son.spouse', '아가', '외손자며느리', '외손부', '손자며느리', { M: '외할아버님', F: '외할머님' }, 2, I, 'C', 's');
  T('*|son.daughter.spouse', SB, '손녀사위', '손서', null, { M: '할아버님', F: '할머님' }, 2, I, 'C', 's');
  T('*|daughter.daughter.spouse', SB, '외손녀사위', '외손서', '손녀사위', { M: '외할아버님', F: '외할머님' }, 2, I, 'C', 's');

  /* ── 5. 부부와 시가(보는 분이 아내) ── */
  T('F|spouse', '여보', '남편', '남편', null, '아내', 0, 'spouse', 'A10', 's');
  T('M|spouse', '여보', '아내', '아내', null, '남편', 0, 'spouse', 'A11', 's');
  T('*|spouse', '여보', '배우자', '배우자', null, '배우자', 0, 'spouse', 'C', 's');
  T('F|spouse.father', '아버님', '시아버지', '시아버님', '아버지', '며느리', 1, I, 'A4');
  T('F|spouse.mother', '어머님', '시어머니', '시어머님', '어머니', '며느리', 1, I, 'A5');
  T('F|spouse.olderBro', '아주버님', '시아주버니', '아주버님', null, '제수씨', 2, I, 'A28');
  T('F|spouse.olderBro.spouse', '형님', '큰동서', '형님', '동서님', '동서', 2, I, 'A29');
  T('F|spouse.youngerBro|single', '도련님', '시동생', '도련님', ['{자녀} 삼촌', '{이름} 씨'], '형수님', 2, I, 'A30');
  T('F|spouse.youngerBro|married', '서방님', '시동생', '서방님', ['{자녀} 삼촌', '{이름} 씨'], '형수님', 2, I, 'A30');
  T('F|spouse.youngerBro.spouse', '동서', '작은동서', '동서', '동서님', '형님', 2, I, 'A31');
  T('F|spouse.olderSis', '형님', '시누이', '형님', null, '올케', 2, I, 'A32');
  T('F|spouse.olderSis.spouse', '아주버님', '시누이 남편', '아주버님', '매형님', '처남댁', 2, I, 'A34');
  T('F|spouse.youngerSis', '아가씨', '시누이', '아가씨', ['{자녀} 고모', '{이름} 씨'], '새언니', 2, I, 'A33');
  T('F|spouse.youngerSis.spouse', '서방님', '시누이 남편', '서방님', '매제님', '아주머니', 2, I, 'A34');
  T('F|spouse.bro', '남편의 형제', '남편의 형제', null, null, '형제의 아내', 2, I, 'C', 'w');
  T('F|spouse.sis', '시누이', '시누이', null, null, '올케', 2, I, 'A32', 'w', '「시누이」는 남편의 누나와 여동생을 아우름');
  T('F|spouse.bro.spouse', '동서', '동서', null, null, '동서', 2, I, 'A31', 'w');
  T('F|spouse.sis.spouse', '시누이 남편', '시누이 남편', null, null, '처남의 댁', 2, I, 'A34', 'w');
  T('F|spouse.father.father', '할아버님', '시할아버지', '시조부님', '할아버지', '손자며느리', 2, I, 'A42');
  T('F|spouse.father.mother', '할머님', '시할머니', '시조모님', '할머니', '손자며느리', 2, I, 'A43');
  T('F|spouse.mother.father', '외할아버님', '시외할아버지', '시외조부님', '할아버지', '외손자며느리', 2, I, 'A44');
  T('F|spouse.mother.mother', '외할머님', '시외할머니', '시외조모님', '할머니', '외손자며느리', 2, I, 'A45');
  T('F|spouse.father.olderBro', '큰아버님', '시큰아버지', '시백부님', null, '조카며느리', 3, I, 'A52', '', '10장 본문의 「큰아버님」');
  T('F|spouse.father.youngerBro', '작은아버님', '시작은아버지', '시숙부님', null, '조카며느리', 3, I, 'P');
  T('F|spouse.father.sis', '고모님', '시고모', '시고모님', null, '조카며느리', 3, I, 'P');
  T('F|spouse.mother.bro', '외숙부님', '시외삼촌', '시외숙부님', null, '조카며느리', 3, I, 'P');
  T('F|spouse.mother.sis', '이모님', '시이모', '시이모님', null, '조카며느리', 3, I, 'P');
  T('F|spouse.father.olderBro.spouse', '큰어머님', '시큰어머니', '시백모님', null, '조카며느리', 3, I, 'P');
  T('F|spouse.father.youngerBro.spouse', '작은어머님', '시작은어머니', '시숙모님', null, '조카며느리', 3, I, 'P');
  T('F|spouse.father.sis.spouse', '고모부님', '시고모부', '시고모부님', null, '조카며느리', 3, I, 'P');
  T('F|spouse.mother.bro.spouse', '외숙모님', '시외숙모', '시외숙모님', null, '조카며느리', 3, I, 'P');
  T('F|spouse.mother.sis.spouse', '이모부님', '시이모부', '시이모부님', null, '조카며느리', 3, I, 'P');

  /* ── 6. 처가(보는 분이 남편) ── */
  T('M|spouse.father', '장인어른', '장인어른', '장인어른', '아버님', '사위', 1, I, 'A7');
  T('M|spouse.mother', '장모님', '장모님', '장모님', '어머님', '사위', 1, I, 'A8');
  T('M|spouse.olderBro', '형님', '처남', '형님', null, '매제', 2, I, 'A35');
  T('M|spouse.olderBro|ageYounger', '처남', '처남', '처남', '처남님', '매제', 2, I, 'A35', '', '아내의 오빠이나 나보다 어린 때. 「형님」도 표준');
  T('M|spouse.olderBro.spouse', '아주머니', '처남의 댁', '아주머니', '아주머님', '서방님', 2, I, 'A37');
  T('M|spouse.youngerBro', '처남', '처남', '처남', '처남', '매형', 2, I, 'A35');
  T('M|spouse.youngerBro.spouse', '처남댁', '처남의 댁', '처남의 댁', null, '아주버님', 2, I, 'A37');
  T('M|spouse.olderSis', '처형', '처형', '처형', '{자녀} 이모', '제부', 2, I, 'A38');
  T('M|spouse.olderSis.spouse', '형님', '동서', '형님', null, '동서', 2, I, 'A40');
  T('M|spouse.olderSis.spouse|ageYounger', '동서', '동서', '동서', '동서님', '동서', 2, I, 'A40', '', '아내 언니의 남편이나 나보다 어린 때');
  T('M|spouse.olderSis.spouse|age?', '동서', '동서', '동서', '동서님', '동서', 2, I, 'A40', 'w', '나이를 알아야 「형님」과 「동서」가 갈림');
  T('M|spouse.youngerSis', '처제', '처제', '처제', null, '형부', 2, I, 'A38');
  T('M|spouse.youngerSis.spouse', '동서', '동서', '동서', '동서님', { ageYounger: '동서', 'age?': '동서', else: '형님' }, 2, I, 'A40', '', '「○ 서방」도 표준');
  T('M|spouse.bro', '처남', '처남', null, null, '매부', 2, I, 'A35', 'w', '「처남」은 아내의 오빠와 남동생을 아울러 가리킴');
  T('M|spouse.sis', '아내의 자매', '아내의 자매', null, null, '자매의 남편', 2, I, 'C', 'w');
  T('M|spouse.bro.spouse', '처남의 댁', '처남의 댁', null, null, '시누이 남편', 2, I, 'A37', 'w', '「처남의 댁」은 아내의 오빠와 남동생의 아내를 아울러 가리킴');
  T('M|spouse.sis.spouse', '동서', '동서', null, null, '동서', 2, I, 'A40', 'w');
  T('M|spouse.father.father', '할아버님', '처할아버지', '처조부님', '할아버지', '손녀사위', 2, I, 'A46');
  T('M|spouse.father.mother', '할머님', '처할머니', '처조모님', '할머니', '손녀사위', 2, I, 'A47');
  T('M|spouse.mother.father', '외할아버님', '처외할아버지', '처외조부님', '할아버지', '외손녀사위', 2, I, 'A48');
  T('M|spouse.mother.mother', '외할머님', '처외할머니', '처외조모님', '할머니', '외손녀사위', 2, I, 'A49');
  T('M|spouse.father.olderBro', '큰아버지', '처큰아버지', '처백부님', null, '조카사위', 3, I, 'P', '', '원칙: 처가 쪽 숙질은 아내가 부르는 대로');
  T('M|spouse.father.youngerBro|single', '삼촌', '처삼촌', '처숙부님', null, '조카사위', 3, I, 'P', '', '원칙: 처가 쪽 숙질은 아내가 부르는 대로');
  T('M|spouse.father.youngerBro|married', '작은아버지', '처작은아버지', '처숙부님', null, '조카사위', 3, I, 'P', '', '원칙: 처가 쪽 숙질은 아내가 부르는 대로');
  T('M|spouse.father.sis', '고모', '처고모', '처고모님', null, '조카사위', 3, I, 'P', '', '원칙: 처가 쪽 숙질은 아내가 부르는 대로');
  T('M|spouse.mother.bro', '외삼촌', '처외삼촌', '처외숙부님', null, '조카사위', 3, I, 'P', '', '원칙: 처가 쪽 숙질은 아내가 부르는 대로');
  T('M|spouse.mother.sis', '이모', '처이모', '처이모님', null, '조카사위', 3, I, 'P', '', '원칙: 처가 쪽 숙질은 아내가 부르는 대로');
  T('M|spouse.father.olderBro.spouse', '큰어머니', '처큰어머니', '처백모님', null, '조카사위', 3, I, 'P');
  T('M|spouse.father.youngerBro.spouse', '작은어머니', '처작은어머니', '처숙모님', null, '조카사위', 3, I, 'P');
  T('M|spouse.father.sis.spouse', '고모부', '처고모부', '처고모부님', null, '조카사위', 3, I, 'P');
  T('M|spouse.mother.bro.spouse', '외숙모', '처외숙모', '처외숙모님', null, '조카사위', 3, I, 'P');
  T('M|spouse.mother.sis.spouse', '이모부', '처이모부', '처이모부님', null, '조카사위', 3, I, 'P');

  /* ── 7. 부모의 형제자매와 그 배우자 ── */
  T('*|father.olderBro', '큰아버지', '큰아버지', '큰아버님', null, '조카', 3, B, 'A52', '', '「백부」는 맏형만 가리킴. 혼인하지 않았으면 「(큰)삼촌」도 됨(2020)');
  T('*|father.youngerBro|single', '삼촌', '삼촌', '숙부님', null, '조카', 3, B, 'B6', '', '2011년 표 I-54는 혼인과 관계없이 「작은아버지 · 아저씨 · 삼촌」');
  T('*|father.youngerBro|married', '작은아버지', '작은아버지', '숙부님', null, '조카', 3, B, 'A54');
  T('*|father.bro', '삼촌', '삼촌', null, null, '조카', 3, B, 'C', 'w', '아버지의 형제를 두루 이르는 말');
  T('*|father.olderBro.spouse', '큰어머니', '큰어머니', '큰어머님', null, '조카', 3, I, 'A53', '', '「백모」는 맏형의 아내만 가리킴');
  T('*|father.youngerBro.spouse', '작은어머니', '작은어머니', '숙모님', null, '조카', 3, I, 'A55');
  T('*|father.bro.spouse', '아버지 형제의 아내', '아버지 형제의 아내', null, null, '조카', 3, I, 'C', 'w');
  T('*|father.sis', '고모', '고모', '고모님', null, '조카', 3, B, 'A56');
  T('*|father.sis.spouse', '고모부', '고모부', '고모부님', null, '조카', 3, I, 'A57');
  T('*|mother.bro', '외삼촌', '외삼촌', '외숙부님', '삼촌', '조카', 3, B, 'A60');
  T('*|mother.bro.spouse', '외숙모', '외숙모', '외숙모님', '숙모', '조카', 3, I, 'A61');
  T('*|mother.sis', '이모', '이모', '이모님', null, '조카', 3, B, 'A58');
  T('*|mother.sis.spouse', '이모부', '이모부', '이모부님', null, '조카', 3, I, 'A59');

  /* ── 8. 조카와 그 배우자 ── */
  T('M|olderBro.son', '조카', '조카', '조카님', '{이름}', { single: '삼촌', married: '작은아버지' }, 3, B, 'A62');
  T('M|youngerBro.son', '조카', '조카', '조카님', '{이름}', '큰아버지', 3, B, 'A62');
  T('M|olderBro.daughter', '조카', '조카딸', '질녀', '{이름}', { single: '삼촌', married: '작은아버지' }, 3, B, 'A64');
  T('M|youngerBro.daughter', '조카', '조카딸', '질녀', '{이름}', '큰아버지', 3, B, 'A64');
  T('M|bro.son', '조카', '조카', '조카님', '{이름}', '삼촌', 3, B, 'A62');
  T('M|bro.daughter', '조카', '조카딸', '질녀', '{이름}', '삼촌', 3, B, 'A64');
  T('M|sis.son', '조카', '생질', '생질', '{이름}', '외삼촌', 3, B, 'A62');
  T('M|sis.daughter', '조카', '생질녀', '생질녀', '{이름}', '외삼촌', 3, B, 'A64');
  T('F|bro.son', '조카', '조카', '조카님', '{이름}', '고모', 3, B, 'A62');
  T('F|bro.daughter', '조카', '조카딸', '질녀', '{이름}', '고모', 3, B, 'A64');
  T('F|sis.son', '조카', '이질', '이질', '{이름}', '이모', 3, B, 'A62');
  T('F|sis.daughter', '조카', '이질녀', '이질녀', '{이름}', '이모', 3, B, 'A64');
  T('M|olderBro.son.spouse', '질부', '조카며느리', '질부', '{이름} 씨', '작은아버님', 3, I, 'A63', 's');
  T('M|youngerBro.son.spouse', '질부', '조카며느리', '질부', '{이름} 씨', '큰아버님', 3, I, 'A63', 's');
  T('M|sis.son.spouse', '생질부', '조카며느리', '생질부', '{이름} 씨', '외숙부님', 3, I, 'A63', 's');
  T('F|bro.son.spouse', '질부', '조카며느리', '질부', '{이름} 씨', '고모님', 3, I, 'A63', 's');
  T('F|sis.son.spouse', '이질부', '조카며느리', '이질부', '{이름} 씨', '이모님', 3, I, 'A63', 's');
  T('M|olderBro.daughter.spouse', SB, '조카사위', '질서', '{이름} 씨', { single: '삼촌', married: '작은아버지' }, 3, I, 'A65', 's');
  T('M|youngerBro.daughter.spouse', SB, '조카사위', '질서', '{이름} 씨', '큰아버지', 3, I, 'A65', 's');
  T('M|sis.daughter.spouse', SB, '조카사위', '생질서', '{이름} 씨', '외삼촌', 3, I, 'A65', 's');
  T('F|bro.daughter.spouse', SB, '조카사위', '질서', '{이름} 씨', '고모', 3, I, 'A65', 's');
  T('F|sis.daughter.spouse', SB, '조카사위', '이질서', '{이름} 씨', '이모', 3, I, 'A65', 's');
  /* 배우자의 조카 */
  T('F|spouse.olderBro.son', '조카', '조카', '조카님', '{이름}', '작은어머니', 3, I, 'A62');
  T('F|spouse.olderBro.daughter', '조카', '조카딸', '질녀', '{이름}', '작은어머니', 3, I, 'A64');
  T('F|spouse.youngerBro.son', '조카', '조카', '조카님', '{이름}', '큰어머니', 3, I, 'A62');
  T('F|spouse.youngerBro.daughter', '조카', '조카딸', '질녀', '{이름}', '큰어머니', 3, I, 'A64');
  T('F|spouse.sis.son', '조카', '생질', '생질', '{이름}', '외숙모', 3, I, 'A62');
  T('F|spouse.sis.daughter', '조카', '생질녀', '생질녀', '{이름}', '외숙모', 3, I, 'A64');
  T('M|spouse.bro.son', '조카', '처조카', '처조카', '{이름}', '고모부', 3, I, 'A62');
  T('M|spouse.bro.daughter', '조카', '처조카딸', '처조카딸', '{이름}', '고모부', 3, I, 'A64');
  T('M|spouse.sis.son', '조카', '처이질', '처이질', '{이름}', '이모부', 3, I, 'A64');
  T('M|spouse.sis.daughter', '조카', '처이질녀', '처이질녀', '{이름}', '이모부', 3, I, 'A64');
  T('F|spouse.olderBro.son.spouse', '질부', '조카며느리', '질부', null, '작은어머님', 3, I, 'A63', 's');
  T('F|spouse.youngerBro.son.spouse', '질부', '조카며느리', '질부', null, '큰어머님', 3, I, 'A63', 's');
  T('F|spouse.sis.son.spouse', '생질부', '조카며느리', '생질부', null, '외숙모님', 3, I, 'A63', 's');
  T('M|spouse.bro.son.spouse', '조카며느리', '처조카며느리', '처질부', null, '고모부님', 3, I, 'B6');
  T('M|spouse.sis.son.spouse', '조카며느리', '처조카며느리', '처이질부', null, '이모부님', 3, I, 'B6');
  T('F|spouse.olderBro.daughter.spouse', SB, '조카사위', '질서', null, '작은어머니', 3, I, 'A65', 's');
  T('F|spouse.youngerBro.daughter.spouse', SB, '조카사위', '질서', null, '큰어머니', 3, I, 'A65', 's');
  T('F|spouse.sis.daughter.spouse', SB, '조카사위', '생질서', null, '외숙모', 3, I, 'A65', 's');
  T('M|spouse.bro.daughter.spouse', '조카사위', '처조카사위', '처질서', null, '고모부', 3, I, 'B6');
  T('M|spouse.sis.daughter.spouse', '조카사위', '처조카사위', '처이질서', null, '이모부', 3, I, 'B6');

  /* ── 9. 사촌(친 · 고종 · 외 · 이종) — 나이로 손위 · 손아래, 동갑은 이름 ── */
  function cousin(path, kind, back, src) {
    T('M|' + path + '.son|older', '형', kind + ' 형', kind + ' 형님', null, '동생', 4, B, src);
    T('F|' + path + '.son|older', '오빠', kind + ' 오빠', kind + ' 오빠', null, '동생', 4, B, src);
    T('M|' + path + '.daughter|older', '누나', kind + ' 누나', kind + ' 누님', null, '동생', 4, B, src);
    T('F|' + path + '.daughter|older', '언니', kind + ' 언니', kind + ' 언니', null, '동생', 4, B, src);
    T('*|' + path + '.son|younger', '동생', kind + ' 동생', kind + ' 동생', '{이름}', { M: '형', F: '누나' }, 4, B, src);
    T('*|' + path + '.daughter|younger', '동생', kind + ' 동생', kind + ' 동생', '{이름}', { M: '오빠', F: '언니' }, 4, B, src);
    T('*|' + path + '.child|same', NM, kind, kind, null, back, 4, B, src, 's', '동갑은 이름을 부름');
    T('*|' + path + '.child|?', kind, kind, kind, null, back, 4, B, src, 'w');
  }
  cousin('father.bro', '사촌', '사촌', 'A66');
  cousin('father.sis', '고종사촌', '외사촌', 'A66');
  cousin('mother.bro', '외사촌', '고종사촌', 'A67');
  cousin('mother.sis', '이종사촌', '이종사촌', 'A67');

  /* 사촌보다 먼 같은 항렬, 사촌의 배우자, 배우자의 사촌 — 형제자매에 견주어 부른다 */
  T('M|olderCousinBro', '형', '{촌} 형', '{촌} 형님', null, '동생', null, B, 'C');
  T('F|olderCousinBro', '오빠', '{촌} 오빠', '{촌} 오빠', null, '동생', null, B, 'C');
  T('M|olderCousinSis', '누나', '{촌} 누나', '{촌} 누님', null, '동생', null, B, 'C');
  T('F|olderCousinSis', '언니', '{촌} 언니', '{촌} 언니', null, '동생', null, B, 'C');
  T('*|youngerCousinBro', '동생', '{촌} 동생', '{촌} 동생', '{이름}', { M: '형', F: '누나' }, null, B, 'C');
  T('*|youngerCousinSis', '동생', '{촌} 동생', '{촌} 동생', '{이름}', { M: '오빠', F: '언니' }, null, B, 'C');
  T('M|olderCousinBro.spouse', '형수님', '{촌} 형수님', null, null, { single: '도련님', married: '서방님' }, null, I, 'C');
  T('M|youngerCousinBro.spouse', '제수씨', '{촌} 제수', null, '{이름} 씨', '아주버님', null, I, 'C');
  T('M|olderCousinSis.spouse', '매형', '{촌} 매형', null, null, '처남', null, I, 'C');
  T('M|youngerCousinSis.spouse', '매제', '{촌} 매제', null, '{이름} 씨', { ageYounger: '처남', else: '형님' }, null, I, 'C');
  T('F|olderCousinBro.spouse', '새언니', '{촌} 새언니', null, null, '아가씨', null, I, 'C');
  T('F|youngerCousinBro.spouse', '올케', '{촌} 올케', null, '{이름} 씨', '형님', null, I, 'C');
  T('F|olderCousinSis.spouse', '형부', '{촌} 형부', null, null, '처제', null, I, 'C');
  T('F|youngerCousinSis.spouse', '제부', '{촌} 제부', null, '{이름} 씨', '처형', null, I, 'C');
  T('F|spouse.olderCousinBro', '아주버님', '남편의 {촌} 형', null, null, '제수씨', null, I, 'C');
  T('F|spouse.youngerCousinBro|single', '도련님', '남편의 {촌} 동생', null, '{이름} 씨', '형수님', null, I, 'C');
  T('F|spouse.youngerCousinBro|married', '서방님', '남편의 {촌} 동생', null, '{이름} 씨', '형수님', null, I, 'C');
  T('F|spouse.olderCousinSis', '형님', '남편의 {촌} 누나', null, null, '올케', null, I, 'C');
  T('F|spouse.youngerCousinSis', '아가씨', '남편의 {촌} 동생', null, '{이름} 씨', '새언니', null, I, 'C');
  T('M|spouse.olderCousinBro', '형님', '아내의 {촌} 오빠', null, null, '매제', null, I, 'C');
  T('M|spouse.olderCousinBro|ageYounger', '처남', '아내의 {촌} 오빠', null, '처남님', '매제', null, I, 'C');
  T('M|spouse.youngerCousinBro', '처남', '아내의 {촌} 동생', null, null, '매형', null, I, 'C');
  T('M|spouse.olderCousinSis', '처형', '아내의 {촌} 언니', null, null, '제부', null, I, 'C');
  T('M|spouse.youngerCousinSis', '처제', '아내의 {촌} 동생', null, null, '형부', null, I, 'C');
  T('F|spouse.olderCousinBro.spouse', '형님', '{촌} 동서', null, '동서님', '동서', null, I, 'C');
  T('F|spouse.youngerCousinBro.spouse', '동서', '{촌} 동서', null, '동서님', '형님', null, I, 'C');
  T('F|spouse.olderCousinSis.spouse', '아주버님', '{촌} 시누이 남편', null, null, '처남댁', null, I, 'C');
  T('F|spouse.youngerCousinSis.spouse', '서방님', '{촌} 시누이 남편', null, null, '아주머니', null, I, 'C');
  T('M|spouse.olderCousinBro.spouse', '아주머니', '{촌} 처남의 댁', null, null, '서방님', null, I, 'C');
  T('M|spouse.youngerCousinBro.spouse', '처남댁', '{촌} 처남의 댁', null, null, '아주버님', null, I, 'C');
  T('M|spouse.olderCousinSis.spouse', '형님', '{촌} 동서', null, null, '동서', null, I, 'C');
  T('M|spouse.olderCousinSis.spouse|ageYounger', '동서', '{촌} 동서', null, '동서님', '동서', null, I, 'C');
  T('M|spouse.olderCousinSis.spouse|age?', '동서', '{촌} 동서', null, '동서님', '동서', null, I, 'C', 'w');
  T('M|spouse.youngerCousinSis.spouse', '동서', '{촌} 동서', null, '동서님', { ageYounger: '동서', 'age?': '동서', else: '형님' }, null, I, 'C');

  /* ── 10. 조부모의 형제자매 · 부모의 사촌과 그 아래 ── */
  T('*|father.father.olderBro', '큰할아버지', '큰할아버지', '큰종조부님', null, { M: '조카손자', F: '조카손녀' }, 4, B, 'B7');
  T('*|father.father.youngerBro', '작은할아버지', '작은할아버지', '작은종조부님', null, { M: '조카손자', F: '조카손녀' }, 4, B, 'B7');
  T('*|father.father.olderBro.spouse', '큰할머니', '큰할머니', '큰종조모님', null, { M: '조카손자', F: '조카손녀' }, 4, I, 'B7');
  T('*|father.father.youngerBro.spouse', '작은할머니', '작은할머니', '작은종조모님', null, { M: '조카손자', F: '조카손녀' }, 4, I, 'B7');
  T('*|father.father.sis', '고모할머니', '고모할머니', '대고모님', null, { M: '조카손자', F: '조카손녀' }, 4, B, 'B7', '', '「대고모 · 왕고모」도 됨');
  T('*|father.father.sis.spouse', '고모할아버지', '고모할아버지', '대고모부님', null, { M: '조카손자', F: '조카손녀' }, 4, I, 'B7');
  T('*|parent.mother.sis', '이모할머니', '이모할머니', '이모할머님', null, { M: '조카손자', F: '조카손녀' }, 4, B, 'B7');
  T('*|parent.mother.sis.spouse', '이모할아버지', '이모할아버지', '이모할아버님', null, { M: '조카손자', F: '조카손녀' }, 4, I, 'B7');
  T('*|father.mother.bro', '진외할아버지', '진외할아버지', '진외종조부님', '할아버지', { M: '조카손자', F: '조카손녀' }, 4, B, 'A60', '', '10장 본문의 「진외할아버지」');
  T('*|father.mother.bro.spouse', '진외할머니', '진외할머니', '진외종조모님', '할머니', { M: '조카손자', F: '조카손녀' }, 4, I, 'A61', '', '10장 본문의 「진외할머니」');
  T('*|mother.father.olderBro', '큰외할아버지', '큰외할아버지', '외종조부님', '할아버지', { M: '조카손자', F: '조카손녀' }, 4, B, 'A52', '', '10장 본문의 「큰외할아버지」');
  T('*|mother.father.youngerBro', '작은외할아버지', '작은외할아버지', '외종조부님', '할아버지', { M: '조카손자', F: '조카손녀' }, 4, B, 'A54', '', '10장 본문의 「작은외할아버지」');
  T('*|mother.father.sis', '고모할머니', '외고모할머니', '외대고모님', null, { M: '조카손자', F: '조카손녀' }, 4, B, 'B7');
  T('M|olderBro.son.son', NM, '조카손자', '종손', null, '작은할아버지', 4, B, 'C', 's');
  T('M|olderBro.son.daughter', NM, '조카손녀', '종손녀', null, '작은할아버지', 4, B, 'C', 's');
  T('M|youngerBro.son.son', NM, '조카손자', '종손', null, '큰할아버지', 4, B, 'C', 's');
  T('M|youngerBro.son.daughter', NM, '조카손녀', '종손녀', null, '큰할아버지', 4, B, 'C', 's');
  T('F|bro.child.son', NM, '조카손자', '종손', null, '고모할머니', 4, B, 'C', 's');
  T('F|bro.child.daughter', NM, '조카손녀', '종손녀', null, '고모할머니', 4, B, 'C', 's');
  T('F|sis.child.son', NM, '조카손자', '이종손', null, '이모할머니', 4, B, 'C', 's');
  T('F|sis.child.daughter', NM, '조카손녀', '이종손녀', null, '이모할머니', 4, B, 'C', 's');
  T('*|father.father.bro.son', '당숙', '당숙', '당숙 어른', '아저씨', '조카', 5, B, 'B6');
  T('*|father.father.bro.son.spouse', '당숙모', '당숙모', '당숙모님', '아주머니', '조카', 5, I, 'B6');
  T('*|father.father.bro.daughter', '당고모', '당고모', '당고모님', null, '조카', 5, B, 'B6');
  T('*|father.father.bro.daughter.spouse', '당고모부', '당고모부', '당고모부님', null, '조카', 5, I, 'B6');
  T('*|mother.father.bro.son', '외당숙', '외당숙', '외당숙 어른', '아저씨', '조카', 5, B, 'C');
  T('*|mother.father.bro.son.spouse', '외당숙모', '외당숙모', '외당숙모님', '아주머니', '조카', 5, I, 'C');
  T('*|mother.father.bro.daughter', '당이모', '당이모', '당이모님', null, '조카', 5, B, 'C');
  T('*|mother.father.bro.daughter.spouse', '당이모부', '당이모부', '당이모부님', null, '조카', 5, I, 'C');
  T('M|father.bro.son.child', '조카', '오촌 조카', '당질', '{이름}', '당숙', 5, B, 'C');
  T('F|father.bro.son.child', '조카', '오촌 조카', '당질', '{이름}', '당고모', 5, B, 'C');
  T('M|father.bro.daughter.child', '조카', '오촌 조카', '당생질', '{이름}', '외당숙', 5, B, 'C');
  T('F|father.bro.daughter.child', '조카', '오촌 조카', '당이질', '{이름}', '당이모', 5, B, 'C');

  /* ── 11. 재혼으로 이어진 가족 — 법으로는 부모의 배우자(1촌 인척). 부르는 말은 친가족과 같게 하고, 격식 칸에만 구별을 적는다 ── */
  T('*|parent.spouse^M', '아버지', '새아버지', '계부', null, { M: '아들', F: '딸' }, 1, I, 'C');
  T('*|parent.spouse^F', '어머니', '새어머니', '계모', null, { M: '아들', F: '딸' }, 1, I, 'C');
  T('*|spouse.son', NM, '아들', '배우자의 아들', null, { M: '아버지', F: '어머니' }, 1, I, 'C', 's');
  T('*|spouse.daughter', NM, '딸', '배우자의 딸', null, { M: '아버지', F: '어머니' }, 1, I, 'C', 's');
  T('*|spouse.son.spouse', '아가', '며느리', '며느님', '며느리', { M: '아버님', F: '어머님' }, 1, I, 'P', 's');
  T('*|spouse.daughter.spouse', SB, '사위', '사위님', '사위', { M: '장인어른', F: '장모님' }, 1, I, 'P', 's');
  T('F|spouse.parent.spouse^M', '아버님', '시아버지', '시아버님', '아버지', '며느리', 1, I, 'P');
  T('F|spouse.parent.spouse^F', '어머님', '시어머니', '시어머님', '어머니', '며느리', 1, I, 'P');
  T('M|spouse.parent.spouse^M', '장인어른', '장인어른', '장인어른', '아버님', '사위', 1, I, 'P');
  T('M|spouse.parent.spouse^F', '장모님', '장모님', '장모님', '어머님', '사위', 1, I, 'P');
  T('*|parent.parent.spouse^M', '할아버지', '할아버지', '할아버님', null, { M: '손자', F: '손녀' }, 2, I, 'P');
  T('*|parent.parent.spouse^F', '할머니', '할머니', '할머님', null, { M: '손자', F: '손녀' }, 2, I, 'P');
  T('*|spouse.child.son', NM, '손자', '손자', null, { M: '할아버지', F: '할머니' }, 2, I, 'P', 's');
  T('*|spouse.child.daughter', NM, '손녀', '손녀', null, { M: '할아버지', F: '할머니' }, 2, I, 'P', 's');
  T('*|parent.spouse.father', '할아버지', '할아버지', '할아버님', null, { M: '손자', F: '손녀' }, null, N, 'P');
  T('*|parent.spouse.mother', '할머니', '할머니', '할머님', null, { M: '손자', F: '손녀' }, null, N, 'P');
  T('*|child.spouse.son', NM, '손자', '손자', null, { M: '할아버지', F: '할머니' }, null, N, 'P', 's');
  T('*|child.spouse.daughter', NM, '손녀', '손녀', null, { M: '할아버지', F: '할머니' }, null, N, 'P', 's');
  T('M|olderStepBro', '형', '형', '의붓형', null, '동생', null, N, 'P');
  T('F|olderStepBro', '오빠', '오빠', '의붓오빠', null, '동생', null, N, 'P');
  T('M|olderStepSis', '누나', '누나', '의붓누나', null, '동생', null, N, 'P');
  T('F|olderStepSis', '언니', '언니', '의붓언니', null, '동생', null, N, 'P');
  T('*|youngerStepBro', '동생', '남동생', '의붓동생', '{이름}', { M: '형', F: '누나' }, null, N, 'P');
  T('*|youngerStepSis', '동생', '여동생', '의붓동생', '{이름}', { M: '오빠', F: '언니' }, null, N, 'P');
  T('*|stepSib', '형제자매', '형제자매', '의붓형제', null, '형제자매', null, N, 'C', 'w');

  /* ── 12. 사돈 — 민법의 친족이 아니다 ── */
  T('*|child.spouse.father', '사돈어른', '사돈', '사돈어른', '사돈', { M: '사돈어른', F: '사부인' }, null, N, 'A68');
  T('*|child.spouse.mother', '사부인', '사부인', '사부인', '사돈', { M: '사돈어른', F: '사부인' }, null, N, 'A68');
  T('*|child.spouse.parent.parent', '사장어른', '사장어른', '사장어른', null, '사돈', null, N, 'A71');
  T('*|child.child.spouse.parent', '사돈', '사돈', '사돈', null, '사장어른', null, N, 'P', '', '원칙: 「사돈」은 같은 항렬 이하, 「사장」은 위 항렬');
  T('*|child.spouse.parent.bro', '사돈어른', '사돈', '사돈어른', '사돈', { M: '사돈어른', F: '사부인' }, null, N, 'A69');
  T('*|child.spouse.parent.sis', '사부인', '사부인', '사부인', '사돈', { M: '사돈어른', F: '사부인' }, null, N, 'A69');
  T('*|sibling.child.spouse.father', '사돈어른', '사돈', '사돈어른', '사돈', { M: '사돈어른', F: '사부인' }, null, N, 'P');
  T('*|sibling.child.spouse.mother', '사부인', '사부인', '사부인', '사돈', { M: '사돈어른', F: '사부인' }, null, N, 'P');
  T('*|sibling.spouse.parent', '사장어른', '사장어른', '사장어른', '사돈어른', '사돈', null, N, 'A71');
  T('*|child.spouse.sibling', '사돈', '사돈', '사돈', null, '사장어른', null, N, 'A72', '', '혼인하지 않았으면 「사돈도령 · 사돈총각 · 사돈아가씨 · 사돈처녀」도 표준');
  T('*|child.spouse.sibling.child', '사돈', '사돈', '사돈', null, '사장어른', null, N, 'A72');
  T('*|sibling.spouse.sibling', '사돈', '사돈', '사돈', null, '사돈', null, N, 'A70', '', '혼인하지 않았으면 「사돈도령 · 사돈총각 · 사돈아가씨 · 사돈처녀」도 표준');
  T('*|sibling.spouse.sibling.spouse', '사돈', '사돈', '사돈', null, '사돈', null, N, 'A70');
  T('*|spouse.sibling.spouse.sibling', '사돈', '사돈', '사돈', null, '사돈', null, N, 'P');
  T('*|sibling.spouse.sibling.child', '사돈', '사돈', '사돈', null, '사장어른', null, N, 'A72');
  T('*|parent.sibling.spouse.sibling', '사장어른', '사장어른', '사장어른', '사돈어른', '사돈', null, N, 'P', '', '원칙: 「사장」은 위 항렬');

  var byKey = {};
  rows.forEach(function (r) { byKey[r.key] = r; });
  var api = { rows: rows, byKey: byKey, version: '2026-12-26' };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WPKinTerms = api;
})(typeof window !== 'undefined' ? window : globalThis);
