/* finance-weekly.js — 재정관리 「주간 재정보고」 탭
 * 주(주일~토요일)를 고르면 장부(offerings·expenses)로 주간 재정보고서를 채운다.
 *  1쪽 수입(계정별 현금·온라인·합계) + 금주 재정 요약(전주 이월금 + 수입 − 지출 = 차인 잔액)
 *  2쪽 지출(분류별 소계 + 계정별 금액, 3단)
 *  3쪽~ 헌금 내역서(항목별 이름·금액, 4단, 필요한 쪽 수만)
 * 이월금은 매주 자동: 그 주가 속한 회계연도의 시작 이월금 + 회계연도 시작 ~ 그 주 직전 수입·지출.
 * 「인쇄」는 보고서 쪽만 가로 A4 로 바로 인쇄한다(print CSS, 화면 메뉴는 빠짐).
 * 모양은 2027예결산/2027_주간_재정보고서_양식.docx(make_weekly.py)와 같게: 흑백 + 빨강 포인트, 로고 하나.
 * finance.js 가 window.FinWeekly.render(panel, ctx) 를 부른다.
 */
console.log('[finance-weekly.js] v20261227pp1 (주간 재정보고 · 저장하기 · 따로 출력 · 지출에 적용하기 · 받는 분별 지급 합계 · 선지급 완료)');

window.FinWeekly = (function () {
  var state = { sunday: null, showZero: false, fill: false, pet: {}, view: 'report' };   // fill: 장부 숫자도 채워 인쇄(기본은 수기 양식)   // 고른 주(주일 날짜), 0원 계정 보이기, 주마다 고친 결의서 줄
  var LOGO = 'images/finance-logo-bw.png?v=20261124wk1';
  var DOW = ['주일', '월', '화', '수', '목', '금', '토'];

  function pad2(n) { return ('0' + n).slice(-2); }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dt(s) { return new Date(s + 'T00:00:00'); }
  function addDays(s, n) { var d = dt(s); d.setDate(d.getDate() + n); return ymd(d); }
  function sundayOf(s) { var d = dt(s); d.setDate(d.getDate() - d.getDay()); return ymd(d); }
  function md(s) { var d = dt(s); return (d.getMonth() + 1) + '.' + d.getDate(); }
  // 주 이름: 주일 날짜 기준 "11월 4주" (그 달의 몇 번째 주일인지)
  function weekName(sun) { var d = dt(sun); return (d.getMonth() + 1) + '월 ' + (Math.floor((d.getDate() - 1) / 7) + 1) + '주'; }

  function injectCSS() {
    if (document.getElementById('wkCss')) return;
    var css = [
      // ── 조작 줄 ──
      '.wk-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.wk-bar select{padding:7px 10px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;background:#fff;min-width:250px}',
      '.wk-bar .btn{padding:7px 14px}',
      '.wk-bar .wk-nav{padding:7px 11px}',
      '.wk-bar label{display:inline-flex;align-items:center;gap:5px;font-size:.88rem;color:#565552;cursor:pointer}',
      '.wk-bar .wk-print{font-weight:700}',
      '.wk-bar .wk-acts{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto}',
      '.wk-note{font-size:.84rem;color:#898885;margin:10px 0 0;line-height:1.55}',
      // ── 화면 미리보기: 실제 A4 가로 크기를 줄여서 보여 준다 ──
      '.wk-scaler{position:relative;overflow:hidden}',
      '.wk-scaler .wk-doc{transform-origin:0 0;position:absolute;left:0;top:0}',
      '.wk-doc .wk-page{box-shadow:0 2px 14px rgba(0,0,0,.13);margin:0 0 18px}',
      // ── 보고서 쪽 (화면·인쇄 같은 모양) ──
      '.wk-page{width:297mm;height:210mm;padding:11mm 15mm 9mm;box-sizing:border-box;background:#fff;color:#111;position:relative;overflow:hidden;',
      ' font-family:"Noto Sans KR","Malgun Gothic","맑은 고딕",sans-serif;font-size:9pt;line-height:1.25;-webkit-print-color-adjust:exact;print-color-adjust:exact}',
      '.wk-page *{box-sizing:border-box}',
      '.wk-head{display:grid;grid-template-columns:7mm 60mm 1fr 70mm;align-items:center;height:13mm;border-bottom:1.3pt solid #111;margin-bottom:5mm}',
      '.wk-head img{height:7.5mm;display:block}',
      '.wk-head .org{font-size:10pt;color:#333;padding-left:2mm}',
      '.wk-head .ttl{text-align:center;font-size:17pt;font-weight:700;letter-spacing:.02em;white-space:nowrap}',
      '.wk-head .side{text-align:right}',
      '.wk-head .side b{display:block;color:#C62828;font-size:10pt}',
      '.wk-head .side span{display:block;color:#777;font-size:8pt;margin-top:1mm}',
      '.wk-foot{position:absolute;right:15mm;bottom:5mm;font-size:7.5pt;color:#9A9A9A}',
      '.wk-foot b{color:#C62828;font-size:8pt}',
      '.wk-sub{font-size:10.5pt;font-weight:700;margin:0 0 2mm}',
      '.wk-t{width:100%;border-collapse:collapse;table-layout:fixed;border-top:1pt solid #111;border-bottom:1pt solid #111}',
      '.wk-t th{background:#F2F2F2;font-size:8.5pt;font-weight:700;text-align:center;height:5.5mm;padding:0 1.6mm;border-bottom:.5pt solid #BDBDBD}',
      '.wk-t td{height:5.6mm;padding:0 1.6mm;border-bottom:.5pt solid #BDBDBD;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.wk-t th,.wk-t td{border-right:.5pt solid #BDBDBD}.wk-t th:last-child,.wk-t td:last-child{border-right:0}',   // 세로선 굵기 일정(2026-11-25)
      '.wk-t tr:last-child td{border-bottom:0}',
      '.wk-t .n{text-align:right;font-variant-numeric:tabular-nums}',
      '.wk-t .z{color:#B0B0B0}',
      '.wk-t .g{background:#F2F2F2;font-weight:700}',
      '.wk-t .tot td{background:#E4E4E4;font-weight:700;font-size:9.5pt;height:6.6mm;border-top:.5pt solid #BDBDBD}',
      '.wk-t td.sumcol,.wk-t th.sumcol{}',
      // 1쪽: 수입(왼쪽) + 요약(오른쪽)
      '.wk-p1{display:grid;grid-template-columns:166mm 95mm;column-gap:6mm}',
      '.wk-in td.grp{text-align:center;font-weight:700;font-size:8.5pt;background:#F2F2F2;white-space:normal}',
      '.wk-sum td{height:11.5mm}',
      '.wk-sum td.sym{text-align:center;color:#C62828;font-size:12pt;font-weight:700}',
      '.wk-sum td.lab b{display:block;font-size:10pt}',
      '.wk-sum td.lab span{display:block;font-size:7pt;color:#777;margin-top:.6mm}',
      '.wk-sum td.amt{text-align:right;font-size:11pt;font-variant-numeric:tabular-nums}',
      '.wk-sum .red{color:#C62828}',
      '.wk-sum tr.last td{background:#E4E4E4}',
      '.wk-sum tr.last td.amt{font-weight:700;font-size:12pt;color:#C62828}',
      '.wk-sum tr.cash td{height:7mm;font-size:8.5pt;color:#555;background:#fff}',
      '.wk-sum tr.cash b{color:#111;font-variant-numeric:tabular-nums}',
      '.wk-fy{font-size:8pt;color:#777;margin-top:1.6mm;line-height:1.45}',
      '.wk-memo td{height:6.2mm}',
      '.wk-sign td{height:12mm}',
      '.wk-sign tbody td{height:17mm}.wk-sign td.sl{padding:0;text-align:center;vertical-align:middle}.wk-sign img.seal{display:block;margin:0 auto;width:15mm;height:15mm;object-fit:contain}',
      '.wk-gap{height:5mm}',
      // 2쪽: 지출 3단
      '.wk-ex{display:grid;grid-template-columns:repeat(3,1fr);column-gap:5mm;align-items:start}',
      '.wk-ex .wk-t td{height:4.6mm;font-size:8.5pt}',
      '.wk-ex .wk-t td.it{padding-left:4.5mm}',
      '.wk-extot{display:flex;justify-content:flex-end;gap:8mm;align-items:center;margin-top:3mm;background:#E4E4E4;border-top:1pt solid #111;border-bottom:1pt solid #111;height:7.5mm;padding:0 3mm;font-weight:700;font-size:10pt}',
      '.wk-extot b{font-variant-numeric:tabular-nums;font-size:11pt}',
      '.wk-omit{font-size:7.8pt;color:#777;margin-top:2.2mm;line-height:1.45}',
      // 3쪽~: 헌금 내역 4단
      '.wk-of{display:grid;grid-template-columns:repeat(4,1fr);column-gap:5mm;align-items:start}',
      '.wk-of .wk-t td{height:var(--ofh,4.75mm);font-size:var(--off,8.5pt);padding-top:0;padding-bottom:0}',
      '.wk-of .wk-t td.oh{background:#F2F2F2;font-weight:700}',
      '.wk-of .wk-t td.oh span{float:right;font-weight:700;font-variant-numeric:tabular-nums}',
      '.wk-of .wk-t td.nm{padding-left:3mm}',
      '.wk-empty{color:#999;text-align:center;padding:16mm 0;font-size:10pt}',
      // ── 청원서(지출결의서): 세로 A4 ──
      '.wk-sec{font-size:.9rem;font-weight:700;color:#565552;margin:6px 0 8px}',
      '.wk-page.wk-pet{width:210mm;height:297mm;padding:14mm 15mm 12mm 18mm;font-size:10pt}',
      '.wk-pet .ph{display:grid;grid-template-columns:1fr auto;align-items:end;gap:6mm;margin-bottom:5mm}',
      '.wk-pet .ph .org{display:flex;align-items:center;gap:2mm;font-size:9.5pt;color:#333;margin-bottom:3mm}',
      '.wk-pet .ph .org img{height:7mm}',
      '.wk-pet .ph h1{font-size:22pt;letter-spacing:.55em;margin:0;font-weight:700}',
      '.wk-pet .ph .wk{font-size:11pt;font-weight:700;color:#C62828;margin-top:2.5mm}',
      '.wk-pet .ap{border-collapse:collapse;border:1pt solid #111}',
      '.wk-pet .ap td{border:.5pt solid #999;text-align:center;width:22mm;font-size:8.5pt}',   // 결재란: 재정부장 · 당회장만(2026-11-25)
      '.wk-pet .ap td.k{width:7mm;background:#F2F2F2;font-weight:700;line-height:1.5}',
      '.wk-pet .ap tr:first-child td{height:6mm;background:#F2F2F2;font-weight:700}',
      '.wk-pet .ap tr:last-child td{height:17mm;padding:0;vertical-align:middle}',
      '.wk-pet .ap img.seal{display:block;margin:0 auto;width:15mm;height:15mm;object-fit:contain}',   // 당회장 도장: 결의서 · 보고서 모두 15mm(2026-11-25)
      // 수기 양식(Word 와 같게)
      '.wk-form .wk-in td{height:var(--rh,5.6mm)}',
      '.wk-form .wk-sum td.amt.blank{color:#777;font-size:10pt}',
      '.wk-form .wk-sum tr.last td.amt.blank{color:#C62828;font-weight:700}',
      '.wk-form .wk-sum td.amt.filled{font-weight:700;font-size:12pt}',
      '.wk-form .wk-sum td{height:11.5mm}',
      '.wk-form .wk-memo td{height:6.2mm}',
      '.wk-form .wk-exf .wk-t td{height:var(--rh,4.25mm);font-size:8.5pt;padding-top:0;padding-bottom:0}',
      '.wk-form .wk-exf .wk-t td.g{background:#F2F2F2;font-weight:700}',
      '.wk-form .wk-exf .wk-t td.it{padding-left:4.5mm}',
      '.wk-form .wk-exf .wk-t td.exv{text-align:right;padding-right:2mm;font-variant-numeric:tabular-nums}',
      '.wk-form .wk-extotf{justify-content:flex-end;gap:3mm}',
      '.wk-form .wk-extotf small{font-weight:700;font-size:9.5pt}',
      '.wk-form .wk-extotf .box{display:inline-block;width:30mm;height:100%;border-left:.5pt solid #BDBDBD;margin-right:-3mm}',
      '.wk-form .wk-ofhint{font-size:8pt;color:#777;margin:-1.5mm 0 2mm}',
      '.wk-form .wk-off .wk-t td{height:6.6mm;font-size:10pt}',   // 2026-11-24 담임목사: "헌금자 명단 입력하는 칸이 너무 작다" → 손으로 쓰기 좋게 줄 높이 6.6mm
      '.wk-pet .wk-t td{height:6.7mm;font-size:9.5pt}',
      '.wk-pet .wk-t th{height:7mm;font-size:9.5pt}',
      '.wk-pet .tot td{height:8.5mm}',
      '.wk-pet .sumline{display:flex;justify-content:center;align-items:baseline;gap:5mm;margin:6mm 0 0;font-size:13pt;font-weight:700}',
      '.wk-pet .sumline b{color:#C62828;font-size:15pt;font-variant-numeric:tabular-nums;border-bottom:1pt solid #111;padding:0 6mm 1mm;min-width:55mm;text-align:right}',
      '.wk-pet .plea{text-align:center;margin-top:9mm;font-size:12pt;line-height:2.1}',
      '.wk-pet .plea .to{font-size:14pt;font-weight:700;letter-spacing:.15em;margin-top:3mm}',
      // ── 결의서 작성·정기 청구 화면 ──
      '.wk-pe-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:8px}',
      '.wk-st{font-size:.82rem;color:#898885}',
      '.wk-pet-ed input,.wk-pet-ed select{width:100%;padding:5px 7px;border:1px solid #DDDCD9;border-radius:2px;font:inherit;font-size:.86rem;background:#fff}',
      '.wk-pet-ed input.n{text-align:right;font-variant-numeric:tabular-nums}',
      '.wk-pet-ed{min-width:940px}.wk-rc{min-width:1240px}.wk-dh{min-width:820px}',
      '.wk-pet-ed select[data-k=week]{min-width:72px}',
      '.wk-pet-ed input.sm{width:52px}.wk-pet-ed input.md{width:130px;margin-bottom:3px}.wk-pet-ed input[type=month]{width:140px}',
      '.wk-pet-ed td{padding:4px 5px!important;vertical-align:middle}',
      '.wk-pet-ed tr.off td{opacity:.5}',
      '.wk-pet-ed tr.onl td{background:#FBFAF7}',
      '.wk-pet-ed .st{font-size:.76rem;color:#565552;margin-top:2px}.wk-pet-ed .st.end{color:#A33A2A;font-weight:700}',
      '.wk-pet-ed td.wk-mv{white-space:nowrap;padding:2px 3px!important}',
      '.wk-drag{display:inline-block;cursor:grab;touch-action:none;user-select:none;color:#898885;font-weight:700;padding:6px 5px;letter-spacing:-2px}',
      '.wk-drag:active{cursor:grabbing}',
      '.wk-ud{border:0;background:none;color:#A7A6A3;cursor:pointer;font-size:.72rem;padding:2px 3px}.wk-ud:hover{color:#111}',
      '.wk-pet-ed tr.wk-dragging td{background:#FBEDEA!important}',
      '.wk-x{border:0;background:none;color:#A7A6A3;cursor:pointer;font-size:1rem;padding:2px 6px}.wk-x:hover{color:#C62828}',
      '.wk-nx{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;margin-right:2px;color:#9E9D9A;border-radius:2px;vertical-align:middle}.wk-nx svg{display:block;pointer-events:none}.wk-nx:hover{color:#C62828;background:#FBEDEA}',
      '.wk-rc-l{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:4px}',
      '.wk-rc-chip{display:inline-flex;align-items:center;gap:2px;border:1px solid #E5E4E1;border-radius:2px;padding:0 0 0 6px;font-size:.75rem;background:#fff}.wk-rc-chip a{color:#C62828;text-decoration:none}.wk-rc-chip .wk-x{font-size:.8rem;padding:0 4px}',
      '.wk-rc-add{display:inline-flex;align-items:center;border:1px dashed #BDBDBD;border-radius:2px;padding:1px 7px;font-size:.75rem;color:#565552;cursor:pointer;white-space:nowrap}.wk-rc-add:hover{border-color:#111;color:#111}',
      '.wk-rt{position:relative;display:block;height:16px;background:#F2F2F2;border-radius:2px;overflow:hidden;min-width:90px}',
      '.wk-rt i{position:absolute;left:0;top:0;bottom:0;background:#BDBDBD}',
      '.wk-rt.over i{background:#C62828}',
      '.wk-rt b{position:relative;font-size:.74rem;padding-left:5px;line-height:16px}',
      '.wk-rt.none{background:none;font-size:.78rem;color:#A7A6A3}',
      '.wk-pet-ed td small{display:block;font-size:.7rem;color:#898885;margin-top:2px;white-space:nowrap}',
      '.wk-pe-b{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px}',
      '.tag{display:inline-block;font-size:.72rem;padding:1px 6px;border:1px solid #D9D8D5;border-radius:2px;color:#565552;margin-left:4px;text-decoration:none}',
      '.tag.rcp{border-color:#C62828;color:#C62828}',
      '.wk-pends{border-left:3px solid #C62828;background:#FDFCF9;padding:8px 12px;margin:0 0 10px;font-size:.88rem}',
      '.wk-pend{display:flex;justify-content:space-between;gap:10px;align-items:center;border-top:1px solid #F0EFEC;padding:7px 0;flex-wrap:wrap}',
      '.wk-pend .memo{font-size:.8rem;color:#898885}',
      '.wk-pend .btn{padding:5px 12px}',
      '.bad{color:#C62828;font-weight:700}',
      '.wk-pet .rt{font-size:8.5pt}.wk-pet .rt.over{color:#C62828;font-weight:700}',
      '.wk-pet .att{font-size:7.5pt;color:#C62828}',
      '.wk-pet .rtnote{text-align:center;font-size:7.5pt;color:#777;margin-top:2mm}',
      '.wk-pet .pays{margin-top:3mm;border-top:1pt solid #111;border-bottom:.5pt solid #BDBDBD;padding:1.5mm 1mm;font-size:8.5pt}',
      '.wk-pet .pays b{display:block;font-size:9pt;margin-bottom:1mm}',
      '.wk-pet .pays div{display:grid;grid-template-columns:minmax(0,1fr) 26mm 82mm;gap:3mm;line-height:1.55}',
      '.wk-pet .pays div span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wk-pet .pays div i{font-style:normal;color:#777;font-size:7.5pt}',
      '.wk-pet .pays div .am{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}.wk-pet .pays div .ac{font-variant-numeric:tabular-nums;white-space:normal}',
      '.wk-pg{margin:12px 0 0}.wk-pg:empty{display:none}.wk-pg-h{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:0 0 6px}.wk-pg-h span{font-size:.8rem;color:#898885}',
      '.wk-pg table{table-layout:fixed;width:100%;min-width:680px}.wk-pg td{vertical-align:top;white-space:normal!important;word-break:keep-all;overflow-wrap:anywhere}.wk-pg td.num{white-space:nowrap!important}.wk-pg td.it{font-size:.82rem;color:#565552;line-height:1.5}.wk-pg td small{color:#898885;font-size:.76rem;margin-left:4px}.wk-pg .none{color:#A33A2A;font-weight:400}',
      '.wk-rcp .rh{font-size:11pt;font-weight:700;border-bottom:1.3pt solid #111;padding-bottom:2mm;margin-bottom:4mm}',
      '.wk-rcp .rb{height:124mm;display:flex;flex-direction:column;margin-bottom:4mm;border:.5pt solid #BDBDBD;padding:3mm}',
      '.wk-rcp .rb .cap{font-size:9pt;margin-bottom:2mm}.wk-rcp .rb .cap b{color:#C62828}',
      '.wk-rcp .rb img{flex:1;min-height:0;width:100%;object-fit:contain}',
      '.wk-rcp .rb .pdf{font-size:9pt;color:#555;word-break:break-all}',
      // ── 인쇄: 보고서 쪽만, 가로 A4 ──
      // 왼쪽 메뉴 + 본문
      '.wk-layout{display:grid;grid-template-columns:190px minmax(0,1fr);gap:18px;align-items:start}',
      '.wk-side{position:sticky;top:120px;background:#fff;border:1px solid var(--line,#F5F4F1);border-radius:2px;padding:8px}',
      '.wk-side-g{font-size:.74rem;font-weight:700;color:#A7A6A3;letter-spacing:.06em;padding:10px 10px 4px}',
      '.wk-side button{display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;background:none;border:0;border-left:3px solid transparent;padding:9px 10px;font:inherit;font-size:.92rem;cursor:pointer;color:#111}',
      '.wk-side button:hover{background:#FDFCF9}',
      '.wk-side button.on{border-left-color:#C62828;background:#FBFAF7;font-weight:700}',
      '.wk-badge{background:#C62828;color:#fff;border-radius:999px;font-size:.7rem;font-weight:700;padding:1px 7px}',
      '.wk-hide{display:none}',
      // 지출결의서 화면에서도 「일괄 출력」에 나오는 쪽은 모두 보인다 — 결의서 아래에
      //   2026-12-09 담임목사: "여기서 일괄출력을 할 수 있지만 헌금 내역서는 볼 수 없습니다" → 헌금 내역서
      //   2026-12-13 담임목사: "재정보고서가 보이지 않습니다" → 재정보고서(1~2쪽)도
      '.wk-doc.wk-petv{display:flex;flex-direction:column;align-items:flex-start}.wk-onlyof{order:2}',
      '.wk-unm{margin-top:2mm;font-size:8.5pt;color:#C62828;line-height:1.35}',
      '.wk-chg{font-size:.76rem;color:#A33A2A;margin-top:3px;line-height:1.35}.wk-chg:empty{display:none}.wk-chg0{font-size:.76rem;color:#565552;margin-top:3px}',
      '.wk-rm{font-size:.8rem;color:#565552;margin:6px 0 0}.wk-rm:empty{display:none}',
      '.wk-noside{grid-template-columns:minmax(0,1fr)}.wk-noside>.wk-side{display:none}',
      '.wk-carry{border-left:4px solid #C62828}',
      '.wk-carry-l{display:flex;flex-direction:column;gap:4px;max-height:260px;overflow:auto;font-size:.9rem}',
      '.wk-carry-l label{display:flex;gap:6px;align-items:center;cursor:pointer}',
      '@media (max-width:860px){.wk-layout{grid-template-columns:1fr}.wk-side{position:static;display:flex;flex-wrap:wrap;gap:4px}.wk-side-g{width:100%}.wk-side button{width:auto;border-left:0;border-bottom:3px solid transparent}.wk-side button.on{border-bottom-color:#C62828}}',
      // 금주 청구 내역
      '.wk-claim{border:1px solid #EEEDEA;border-left:4px solid #BDBDBD;border-radius:2px;margin:10px 0;background:#fff}',
      '.wk-claim.submitted{border-left-color:#C62828}.wk-claim.approved{border-left-color:#111}.wk-claim.rejected{opacity:.7}',
      '.wk-claim .ch{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 12px;border-bottom:1px solid #F2F1EE;background:#FDFCF9}',
      '.wk-claim .ch .when{margin-left:auto;font-size:.76rem;color:#A7A6A3}',
      '.wk-claim .pill{font-size:.72rem;font-weight:700;padding:2px 8px;border-radius:999px;background:#F2F2F2;color:#555}',
      '.wk-claim .pill.submitted{background:#FBEDEA;color:#C62828}.wk-claim .pill.approved{background:#111;color:#fff}',
      '.wk-claim .cb{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:12px;padding:10px 12px}',
      '.wk-rp{display:inline-flex;align-items:center;gap:3px;font-size:.75rem;color:#565552;margin-left:6px;cursor:pointer;white-space:nowrap}.wk-rp[hidden]{display:none}.wk-rp input{width:auto!important;margin:0}' +
      '.wk-claim .row{display:flex;gap:10px;align-items:baseline;padding:3px 0;font-size:.9rem}',
      '.wk-claim .row>span:first-child{flex:0 0 78px;color:#898885;font-size:.8rem}',
      '.wk-claim .row .amt{color:#C62828}.wk-claim .row small{color:#898885;margin-left:6px}',
      '.wk-claim .row .memo{white-space:pre-wrap}',
      '.wk-claim .acts{display:flex;gap:8px;margin-top:8px}.wk-claim .acts .btn{padding:6px 12px}',
      '.wk-claim .cr{display:flex;gap:6px;flex-wrap:wrap;align-content:flex-start}',
      '.wk-claim .cr .rc{display:block;width:140px;height:170px;border:1px solid #E5E4E1;border-radius:2px;overflow:hidden;background:#FAFAFA}',
      '.wk-claim .cr .rc img{width:100%;height:100%;object-fit:contain}',
      '.wk-claim .cr .rc.pdf{display:flex;align-items:center;justify-content:center;font-size:.8rem;color:#C62828;text-decoration:none;height:60px}',
      '.wk-claim .norc{font-size:.82rem;color:#A7A6A3;padding:8px}',
      '@media (max-width:700px){.wk-claim .cb{grid-template-columns:1fr}}',
      '#wkPrintHost{display:none}',
      '@media print{',
      ' body.wk-printing>*:not(#wkPrintHost){display:none!important}',
      ' body.wk-printing{margin:0!important;padding:0!important;background:#fff!important}',
      ' body.wk-printing #wkPrintHost{display:block!important}',
      ' #wkPrintHost .wk-page{box-shadow:none;margin:0;break-after:page;page-break-after:always}',
      ' #wkPrintHost .wk-page:last-child{break-after:auto;page-break-after:auto}',
      '}'
    ].join('\n');
    var s = document.createElement('style'); s.id = 'wkCss'; s.textContent = css; document.head.appendChild(s);
  }

  // 인쇄: 보고서는 가로 A4, 청원서는 세로 A4(이름 붙인 @page). @page 는 인쇄하는 동안만 붙였다가 뗀다(다른 인쇄에 영향 없게).
  // which: 'report' | 'petition' | 'all'
  function printPages(docEl, which, onDone) {
    var host = document.getElementById('wkPrintHost');
    if (host) host.remove();
    host = document.createElement('div'); host.id = 'wkPrintHost';
    var sel = which === 'report' ? '.wk-page.wk-land' : which === 'petition' ? '.wk-page.wk-pet' : '.wk-page';
    Array.prototype.forEach.call(docEl.querySelectorAll(sel), function (p) { host.appendChild(p.cloneNode(true)); });
    document.body.appendChild(host);
    var ps = document.createElement('style'); ps.id = 'wkPageCss';
    ps.textContent = '@page{size:A4 ' + (which === 'petition' ? 'portrait' : 'landscape') + ';margin:0}' +
      '@page wkland{size:A4 landscape;margin:0}@page wkpet{size:A4 portrait;margin:0}' +
      '@media print{#wkPrintHost .wk-land{page:wkland}#wkPrintHost .wk-pet{page:wkpet}}';
    document.head.appendChild(ps);
    document.body.classList.add('wk-printing');
    var done = false;
    function cleanup() {
      if (done) return; done = true;
      document.body.classList.remove('wk-printing');
      if (host.parentNode) host.remove();
      if (ps.parentNode) ps.remove();
      window.removeEventListener('afterprint', cleanup);
      if (onDone) onDone();
    }
    window.addEventListener('afterprint', cleanup);
    // 로고 그림이 다 읽힌 뒤 인쇄
    var imgs = host.querySelectorAll('img'), left = imgs.length;
    function go() { setTimeout(function () { window.print(); setTimeout(cleanup, 1500); }, 60); }
    if (!left) go();
    else Array.prototype.forEach.call(imgs, function (im) {
      if (im.complete) { if (--left === 0) go(); }
      else im.onload = im.onerror = function () { if (--left === 0) go(); };
    });
  }

  // =====================================================================
  //  화면 짜임 (2026-11-24 담임목사: "왼쪽에 메뉴를 만들어 지출결의서와 재정보고서를 분리,
  //  할부 등록 · 정기지출 등록 등을 지출결의서에, 금주 청구된 내역으로 각 부가 올린 청원서와 영수증을 볼 수 있도록")
  //   왼쪽 메뉴: 재정보고서 / 지출결의서(작성·인쇄 · 금주 청구 내역 · 정기 지출 등록 · 할부 등록)
  // =====================================================================
  var VIEWS = [
    { grp: '재정보고서' },
    { k: 'report', label: '주간 재정보고서' },
    { grp: '지출결의서' },
    { k: 'petition', label: '지출결의서 작성 · 인쇄' },
    { k: 'claims', label: '금주 청구 내역', badge: true },
    { k: 'regular', label: '정기 지출 등록' },
    { k: 'inst', label: '할부 등록' },
    { k: 'rcpts', label: '영수증 모아보기' }
  ];
  function render(panel, X) {
    injectCSS();
    if (X.view) state.view = X.view;   // 재정관리 위 메뉴(오직 짜임)에서 화면을 골라 열었다 → 왼쪽 메뉴 없이
    if (!state.view) state.view = 'report';
    panel.innerHTML = '<div class="wk-layout' + (X.view ? ' wk-noside' : '') + '"><nav class="wk-side">' + VIEWS.map(function (v) {
      if (v.grp) return '<div class="wk-side-g">' + v.grp + '</div>';
      return '<button data-view="' + v.k + '"' + (state.view === v.k ? ' class="on"' : '') + '>' + v.label + (v.badge ? ' <span class="wk-badge" id="wkBadge" hidden></span>' : '') + '</button>';
    }).join('') + '</nav><div class="wk-main" id="wkMain"></div></div>';
    Array.prototype.forEach.call(panel.querySelectorAll('.wk-side [data-view]'), function (b) {
      b.onclick = function () { state.view = b.getAttribute('data-view'); render(panel, X); };
    });
    // 다른 화면으로 가는 단추(예: 결의서 화면의 「금주 청구 내역 보기」)
    if (!panel.__wkGoto) {
      panel.__wkGoto = true;
      panel.addEventListener('click', function (e) {
        var g = e.target.closest && e.target.closest('[data-goto]');
        if (!g) return;
        if (X.goto) { X.goto(g.getAttribute('data-goto')); return; }
        state.view = g.getAttribute('data-goto'); render(panel, X);
      });
    }
    var main = panel.querySelector('#wkMain');
    if (state.view === 'regular') return renderRecurring(main, X, 'regular');
    if (state.view === 'inst') return renderRecurring(main, X, 'inst');
    if (state.view === 'rcpts') return renderReceipts(main, X);
    renderWeek(main, X, panel);
  }

  function renderWeek(main, X, panel) {
    var won = X.won, esc = X.esc, view = state.view;
    var fyR = X.fyRange(X.fy());
    // 고른 주가 이 회계연도에 없으면: 오늘이 회계연도 안이면 이번 주, 아니면 회계연도 마지막 주
    var t = X.today();
    function inFYweek(sun) { return sun && addDays(sun, 6) >= fyR.from && sun <= fyR.to; }
    if (!inFYweek(state.sunday)) state.sunday = (t >= fyR.from && t <= fyR.to) ? sundayOf(t) : sundayOf(fyR.to);
    var weeks = [], s = sundayOf(fyR.from);
    while (s <= fyR.to) { weeks.push(s); s = addDays(s, 7); }
    var thisSun = sundayOf(t);
    var opts = weeks.map(function (w) {
      var a = w, b = addDays(w, 6);   // 한 주 = 주일 ~ 토요일(회계연도 경계에서도 자르지 않음)
      return '<option value="' + w + '"' + (w === state.sunday ? ' selected' : '') + '>' + dt(w).getFullYear() + '년 ' + weekName(w) + ' (' + md(a) + ' ~ ' + md(b) + ')' + (w === thisSun ? ' · 이번 주' : '') + '</option>';
    }).reverse().join('');
    var btns = '';
    if (view === 'report') {
      btns = '<label title="끄면 Word 양식처럼 이월금만 채운 수기 작성용으로 나옵니다"><input type="checkbox" id="wkFill"' + (state.fill ? ' checked' : '') + '> 장부 숫자도 채우기</label>' +
        (state.fill ? '<label><input type="checkbox" id="wkZero"' + (state.showZero ? ' checked' : '') + '> 0원 계정도 보기</label>' : '') +
        '<button class="btn btn-solid wk-print" id="wkPrint" title="주간 재정보고서와 헌금 내역서만 가로 A4로 인쇄">🖨 재정보고서 인쇄</button>' +
        '<button class="btn btn-line" id="wkPrintPet" title="지출결의서와 영수증만 세로 A4로 인쇄">🖨 지출결의서 인쇄</button>';
    } else {
      // 2026-12-25 담임목사: "지출결의서와 재정보고서를 각각 뽑을 수 있도록" → 어느 화면에서나 따로 · 한꺼번에
      btns = '<button class="btn btn-solid wk-print" id="wkPrintPet" title="지출결의서와 영수증만 세로 A4로 인쇄">🖨 지출결의서 인쇄</button>' +
        '<button class="btn btn-line" id="wkPrint" title="주간 재정보고서와 헌금 내역서만 가로 A4로 인쇄">🖨 재정보고서 인쇄</button>';
    }
    btns += '<button class="btn btn-line" id="wkPrintAll" title="재정보고서와 지출결의서·영수증을 한 번에 인쇄">📚 일괄 출력</button>';
    if (view !== 'report') {
      btns += (view === 'petition' ? '<button class="btn btn-line" id="wkApply" title="이 주 지출결의서 내용을 그 주 지출 전표(일반전표입력)로 넣습니다. 넣을 것을 먼저 보여 줍니다.">지출에 적용하기</button>' : '') +
        '<button class="btn btn-line" id="wkPayDone" title="이 주 결의서를 지급 완료로 적고, 고른 줄의 받는 분 · 금액 · 계좌를 재정부장님 대시보드로 보냅니다">💳 지급 완료로 적기</button>' +
        '<button class="btn btn-line" id="wkBook" title="결의서 비고의 이름으로 찾는 받는 사람 계좌(담임목사 · 원로목사 · 청원자)">받는 사람 계좌</button>';
    }
    var title = { report: '주간 재정보고서', petition: '지출결의서 작성 · 인쇄', claims: '금주 청구 내역' }[view];
    main.innerHTML =
      '<div class="fin-card"><div class="wk-bar">' +
      '<b style="color:var(--accent,#111)">' + title + '</b>' +
      '<button class="btn btn-line wk-nav" id="wkPrev" title="앞 주">◀</button>' +
      '<select id="wkSel">' + opts + '</select>' +
      '<button class="btn btn-line wk-nav" id="wkNext" title="다음 주">▶</button>' +
      '<button class="btn btn-line" id="wkThis">이번 주</button><span class="wk-acts">' + btns + '</span>' +
      '</div><p class="wk-note" id="wkNote"></p><p class="wk-note" id="wkLed" style="margin-top:2px"></p></div>' +
      '<div id="wkBody"></div>' +
      '<div class="wk-scaler" id="wkScaler"' + (view === 'claims' ? ' style="position:absolute;left:-99999px;top:0;width:1200px"' : '') + '><p class="qt-loading">불러오는 중…</p></div>';
    var sel = main.querySelector('#wkSel');
    function again() { render(panel, X); }
    function pick(sun) { state.sunday = sun; again(); }
    sel.onchange = function () { pick(sel.value); };
    main.querySelector('#wkPrev').onclick = function () { var i = weeks.indexOf(state.sunday); if (i > 0) pick(weeks[i - 1]); };
    main.querySelector('#wkNext').onclick = function () { var i = weeks.indexOf(state.sunday); if (i >= 0 && i < weeks.length - 1) pick(weeks[i + 1]); };
    main.querySelector('#wkThis').onclick = function () {
      if (t < fyR.from || t > fyR.to) { alert('이번 주는 지금 고른 회계연도(' + fyR.from + ' ~ ' + fyR.to + ')에 들어 있지 않습니다. 위에서 회계연도를 바꿔 주세요.'); return; }
      pick(thisSun);
    };
    var zEl = main.querySelector('#wkZero'); if (zEl) zEl.onchange = function (e) { state.showZero = e.target.checked; again(); };
    var fEl = main.querySelector('#wkFill'); if (fEl) fEl.onchange = function (e) { state.fill = e.target.checked; again(); };

    var scaler = main.querySelector('#wkScaler'), body = main.querySelector('#wkBody');
    X.load().then(function () { return loadOnline(X, state.sunday); }).then(function (online) {
      var badge = panel.querySelector('#wkBadge');
      if (badge && online.pending && online.pending.length) { badge.hidden = false; badge.textContent = online.pending.length; }
      var rep = state.fill ? build(X, fyR) : buildForm(X, fyR, petRows(X, online));
      var docEl = null;
      function fit() {
        if (!scaler.isConnected) { window.removeEventListener('resize', fit); return; }
        if (!docEl || view === 'claims') return;
        var w = scaler.clientWidth || 1, natW = docEl.scrollWidth || 1123;
        var k = Math.min(1, w / natW);
        docEl.style.transform = 'scale(' + k + ')';
        scaler.style.height = Math.ceil(docEl.scrollHeight * k) + 'px';
      }
      // 미리보기: 화면마다 자기 쪽만 보이고, 나머지 쪽은 숨긴 채 두어 「일괄 출력」이 함께 찍는다
      state.online = { sun: state.sunday, data: online };
      function ledEl() { var e = main.querySelector('#wkLed'); return e && e.isConnected ? e : null; }
      function preview() {
        var rows = petRows(X, online);
        signDraftReceipts(rows, function () { preview(); var b = main.querySelector('#wkBody'); if (b && b._wk && b._wk.rerender && view === 'petition') b._wk.rerender(); });
        if (shouldSync(X, state.sunday)) ledgerSync(X, state.sunday, rows, ledEl);
        if (view === 'petition') paintApply(X, state.sunday, online, ledEl());
        if (!state.fill) rep = buildForm(X, fyR, rows);   // 결의서를 고치면 재정보고서 지출 칸도 따라 바뀐다
        scaler.innerHTML = '<div class="wk-doc' + (view === 'petition' ? ' wk-petv' : '') + '">' +
          '<div class="' + (view === 'report' ? '' : (view === 'petition' ? 'wk-onlyof' : 'wk-hide')) + '"><div class="wk-sec">주간 재정보고서' + (view === 'petition' ? ' · 헌금 내역서 (가로 A4 · 「재정보고서 인쇄」 · 「일괄 출력」에 나옵니다' : ' (가로 A4') + (state.fill ? ' · 장부 숫자 채움' : ' · 수기 작성용, 이월금만 채움') + ')</div>' + rep.html + '</div>' +
          '<div class="' + (view === 'petition' ? '' : 'wk-hide') + '"><div class="wk-sec">지출결의서 (세로 A4)</div>' + petitionPages(X, fyR, rows) + receiptPages(X, rows) + '</div>' +
          '</div>';
        docEl = scaler.querySelector('.wk-doc');
        fit();
      }
      if (view === 'report') main.querySelector('#wkNote').innerHTML = rep.note;
      else if (view === 'petition') {
        main.querySelector('#wkNote').innerHTML = '정기 지출 · 할부는 그 달 그 주에 저절로 들어갑니다(왼쪽 「정기 지출 등록」 · 「할부 등록」). 확인한 부서 청원은 영수증과 함께 붙습니다.';
        editor(body, X, fyR, online, preview, again);
      } else {
        main.querySelector('#wkNote').innerHTML = '부서 · 청원자가 올린 청원은 확인 없이 바로 그 주 지출결의서에 들어갑니다. 고칠 청원은 「✎ 수정」, 뺄 청원은 「✕ 삭제」를 누르세요.';
        claimsView(body, X, fyR, online, again);
      }
      preview();
      // 받는 사람 계좌 장부 · 그 주 지출 전표는 화면을 먼저 그린 뒤에 읽는다(늦거나 못 읽어도 결의서는 그대로 쓴다)
      var bv = bookState.ver;
      loadBook().then(function () {
        if (!scaler.isConnected || bookState.ver === bv) return;
        preview(); var b = main.querySelector('#wkBody'); if (b && b._wk && view === 'petition') b._wk.refreshRates();
      });
      if (view === 'petition') loadHave(X, state.sunday).then(function () { if (scaler.isConnected) paintApply(X, state.sunday, online, ledEl()); });
      // 인쇄는 계좌 장부를 읽은 뒤에(받는 분별 지급 내역에 계좌가 빠지지 않게). 장부가 늦으면 2.5초만 기다린다.
      function afterBook(fn) {
        var did = false, v = bookState.ver;
        function go() { if (did) return; did = true; if (bookState.ver !== v && scaler.isConnected) preview(); fn(); }
        loadBook().then(go); setTimeout(go, 2500);
      }
      window.addEventListener('resize', fit);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
      var pr = main.querySelector('#wkPrint'); if (pr) pr.onclick = function () { printPages(docEl, 'report'); };
      // 「지급 완료로 적기」(2026-11-25): 인쇄와 따로, 실제로 보낸 뒤 사람이 눌러 적는다 — 건수 · 합계를 보여 주고 확인을 받는다.
      //   (예전에는 당회장 도장이 찍힌 결의서를 인쇄하면 묻지 않고 적었다. 미리 보려고 인쇄해도 청원자 화면에 「지급 완료」가 떴다)
      //   누가 언제 적었는지는 DB(fin_petitions.paid_by · paid_at)에 남는다.
      // 2026-12-13 담임목사: 「지급 완료로 적기」를 누르면 재정부장님께 송금할 금액 · 계좌가 안내로 간다(js/fin-transfers.js)
      //   창에서 결의서 줄을 고른다(자동이체 · 카드 줄은 끔) → 온라인 청원은 예전처럼 지급 완료로 적고, 고른 줄은 fin_transfers 로.
      function payNow(btn) {
        if (state.sunday > X.today()) { alert('아직 오지 않은 주입니다. 그 주에 지급할 때 적어 주세요.'); return; }
        var todo = (online.approved || []).filter(function (p) { return !p.paid_at; }), ids = todo.map(function (p) { return p.id; });
        var sum = todo.reduce(function (a, p) { return a + (Number(onlRow(X, state.sunday, p).amount) || 0); }, 0);
        var tp = transferPlan(petRows(X, online));   // 선지급한 줄 · 마이너스 줄로 뺀 금액은 다시 보내지 않는다(2026-12-27)
        var held = tp.held.map(function (h) { return { src: linkKey(h.r), payee: h.r.note || '', memo: h.r.text || '', amount: Number(h.r.amount) || 0, why: h.why }; });
        var rows = tp.send.map(function (r) {
          var on = /^o:/.test(r.src || '');
          return { src: linkKey(r), payee: r.note || '', name: on ? (r.payHolder || r.who || '') : (r.note || ''), memo: r.text || '', hang: r.hang || '',
            amount: Number(r.amount) || 0, petition_id: on ? Number(String(r.src).slice(2)) : null,
            bank: on ? (r.payBank || '') : '', account_no: on ? (r.payAcct || '') : '', holder: on ? (r.payHolder || '') : '' };
        });
        if (!ids.length && !rows.length && !held.length) { alert('이 주 결의서에 지급할 줄이 없습니다.'); return; }
        var markPaid = ids.length ? function () {
          return Promise.all(todo.filter(function (p) { return p.status === 'submitted'; }).map(function (p) { return X.call('reviewPetition', { id: p.id, status: 'approved', note: '' }).then(function () { p.status = 'approved'; }); }))
            .then(function () { return X.call('markPetitionsPaid', { ids: ids }); });
        } : null;
        btn.disabled = true;
        withFT(function (FT) {
          btn.disabled = false;
          FT.queueDialog({ week: state.sunday, rows: rows, held: held, onlineCount: ids.length, onlineSum: sum, markPaid: markPaid, done: again });
        }, function () { btn.disabled = false; });
      }
      var pd = main.querySelector('#wkPayDone'); if (pd) pd.onclick = function () { payNow(pd); };
      var bk = main.querySelector('#wkBook'); if (bk) bk.onclick = function () {
        var names = petRows(X, online).map(function (r) { return r.note || ''; }).filter(Boolean);
        // 계좌를 적으면 받는 분별 합계(화면 · 인쇄)의 계좌도 바로 바뀐다
        withFT(function (FT) { FT.bookDialog({ extraNames: names, onSaved: function () { loadBook(true).then(function () { if (!main.isConnected) return; preview(); var b = main.querySelector('#wkBody'); if (b && b._wk) b._wk.refreshRates(); }); } }); });
      };
      // 「지출에 적용하기」(2026-12-25 담임목사: "이곳에서 출력을 했다면 적용하기를 여기서 해야 합니다. 적용하면 해당 주의 지출에 이 내용이 자동으로 기입")
      //   먼저 결의서를 저장하고(줄 열쇠가 남아야 다음에 같은 전표를 찾는다), 넣을 것을 보여 준 뒤 「적용」을 누르면 그 주 지출 전표로 들어간다.
      //   일반전표입력의 「지출 자동 입력」과 같은 길(planWeek → applyPlan)이라 두 번 눌러도 두 번 들어가지 않는다.
      var ap = main.querySelector('#wkApply'); if (ap) ap.onclick = function () {
        if (!X.autoExpense) { alert('이 화면에서는 적용할 수 없습니다. 재정관리 ▸ 전표입력 ▸ 「지출 자동 입력」을 써 주세요.'); return; }
        var b = main.querySelector('#wkBody');
        ap.disabled = true;
        Promise.resolve(b && b._wk ? saveNow(b) : true).then(function (ok) {
          ap.disabled = false;
          if (ok === false) return;   // 저장하지 못했다(알림은 이미 떴다) → 적용하지 않는다
          X.autoExpense(state.sunday, function (n) {
            alert('지출결의서를 ' + weekName(state.sunday) + ' 지출에 적용했습니다.\n새로 넣음 ' + n.add + '건 · 고침 ' + n.upd + '건 · 지움 ' + n.del + '건');
            again();
          }, { title: '지출결의서 적용하기', go: '적용', none: '이 주 지출결의서는 이미 모두 지출에 들어가 있습니다.' });
        });
      };
      var pp = main.querySelector('#wkPrintPet'); if (pp) pp.onclick = function () { afterBook(function () { printPages(docEl, 'petition'); }); };
      main.querySelector('#wkPrintAll').onclick = function () { afterBook(function () { printPages(docEl, 'all'); }); };
    }).catch(function (e) {
      scaler.innerHTML = '<div class="fin-card" style="color:#A33A2A">불러오지 못했습니다: ' + esc(e.message) + '</div>';
    });
  }

  // ── 금주 청구 내역: 이 주 결의서로 올라온 청원 + 다른 주의 확인 대기 ──
  function claimsView(box, X, fyR, online, reload) {
    var won = X.won, esc = X.esc, sun = state.sunday;
    if (online.missing) { box.innerHTML = '<div class="fin-card">온라인 청원 표가 아직 없습니다.</div>'; return; }
    var stName = { submitted: '결의서에 들어감', approved: '결의서에 들어감', rejected: '결의서에서 뺌' };
    var week = (online.week || []).concat(online.open || []).slice().sort(function (a, b) { return (a.status === 'submitted' ? 0 : 1) - (b.status === 'submitted' ? 0 : 1) || a.id - b.id; });
    var rt = rates(X, fyR, petRows(X, online));
    var dl = datalists(X, esc);
    function card(p) {
      var recs = p.receipts || [];
      var e = onlRow(X, p.week_sunday, p);   // 재정부가 고친 내용(그 주 결의서에 저장)
      var o = rt[e.hang];
      var canEdit = p.status !== 'rejected' && !p.paid_at;
      return '<div class="wk-claim ' + esc(p.status) + '">' +
        '<div class="ch"><b>' + esc(p.dept || '재정 청원') + '</b> · ' + esc(p.requester_name || '') + '<span class="pill ' + esc(p.status) + '">' + esc(stName[p.status] || p.status) + '</span>' +
        (p.week_sunday !== sun ? '<span class="tag">' + esc(weekName(p.week_sunday)) + ' 결의서</span>' : '') + '<span class="when">' + esc(String(p.created_at || '').slice(0, 16).replace('T', ' ')) + '</span></div>' +
        '<div class="cb"><div class="cl">' +
        '<div class="cv" data-v="' + p.id + '">' +
        '<div class="row"><span>관 · 항</span><b>' + esc(e.gwan) + ' · ' + esc(e.hang) + '</b>' + (e.edited ? '<span class="tag" title="청원 원래 내용: ' + esc((p.gwan || '') + ' · ' + (p.hang || '') + ' · ' + (p.item || '') + ' · ' + won(p.amount) + '원') + '">수정함</span>' : '') + '</div>' +
        '<div class="row"><span>지출 내역</span><b>' + esc(e.text) + '</b></div>' +
        '<div class="row"><span>금액</span><b class="amt">' + won(e.amount) + '원</b>' + (o && o.budget != null ? '<small>예산 집행률 ' + pct(o.rate) + '</small>' : '') + '</div>' +
        '<div class="row"><span>비고</span><b>' + esc(e.note) + '</b></div></div>' +
        // 수정 칸(처음엔 숨김)
        '<div class="ce" data-e="' + p.id + '" hidden>' +
        '<div class="row"><span>관</span><input data-f="gwan" list="wkGwanList" value="' + esc(e.gwan) + '"></div>' +
        '<div class="row"><span>항</span><input data-f="hang" list="' + hangListId(dl.tree, e.gwan) + '" value="' + esc(e.hang) + '"></div>' +
        '<div class="row"><span>지출 내역</span><input data-f="text" value="' + esc(e.text) + '"></div>' +
        '<div class="row"><span>금액</span><input data-f="amount" inputmode="numeric" value="' + (e.amount ? won(e.amount) : '') + '"></div>' +
        '<div class="row"><span>비고</span><input data-f="note" value="' + esc(e.note) + '"></div>' +
        '<div class="acts"><button class="btn btn-solid" data-esave="' + p.id + '" data-wk="' + esc(p.week_sunday) + '">저장</button><button class="btn btn-line" data-ecancel="' + p.id + '">취소</button>' +
        (e.edited ? '<button class="btn btn-line" data-ereset="' + p.id + '" data-wk="' + esc(p.week_sunday) + '">청원 원래대로</button>' : '') + '</div></div>' +
        (p.pay_account ? '<div class="row"><span>받는 계좌</span><b>' + esc(p.pay_bank) + ' ' + esc(p.pay_account) + ' (예금주 ' + esc(p.pay_holder) + ')</b></div>' : '<div class="row"><span>받는 계좌</span><i>없음</i></div>') +
        (p.memo ? '<div class="row"><span>메모</span><span class="memo">' + esc(p.memo) + '</span></div>' : '') +
        (p.review_note ? '<div class="row"><span>돌려보낸 까닭</span><span class="memo">' + esc(p.review_note) + '</span></div>' : '') +
        '<div class="acts">' +
        (p.status === 'rejected' ? '<button class="btn btn-line" data-ok="' + p.id + '">다시 결의서에 넣기</button>' :
          (p.paid_at ? '<span class="wk-note" style="margin:0">지급 완료</span><button class="btn btn-line" data-unpay="' + p.id + '">지급 완료 취소</button>' : (canEdit ? '<button class="btn btn-line" data-edit="' + p.id + '">✎ 수정</button>' : '') + '<button class="btn btn-line" data-no="' + p.id + '">✕ 삭제</button>')) + '</div>' +
        '</div><div class="cr">' + (recs.length ? recs.map(function (u, i) {
          return /\.pdf(\?|$)/i.test(u) ? '<a class="rc pdf" href="' + esc(u) + '" target="_blank" rel="noopener">PDF 영수증 ' + (i + 1) + '</a>'
            : '<a class="rc" href="' + esc(u) + '" target="_blank" rel="noopener" title="크게 보기"><img src="' + esc(u) + '" alt="영수증 ' + (i + 1) + '" loading="lazy"></a>';
        }).join('') : '<div class="norc">영수증 없음</div>') + '</div></div></div>';
    }
    var tot = week.filter(function (p) { return (p.status === 'approved' || p.status === 'submitted') && p.week_sunday === sun; }).reduce(function (s, p) { return s + (Number(p.amount) || 0); }, 0);
    box.innerHTML =
      '<div class="fin-card"><div class="wk-pe-h"><b>' + dt(sun).getFullYear() + '년 ' + weekName(sun) + ' 금주 청구 내역 ' + week.length + '건</b>' +
      '<span class="wk-st">이 주 결의서에 확인한 청원 ' + won(tot) + '원</span></div>' +
      '<p class="wk-note" style="margin:0 0 8px">이 주 결의서의 청원과, 다른 주 결의서로 간 청원 중 아직 지급 전인 것을 함께 보입니다. 다른 주 것은 「○월 ○주 결의서」 표시가 붙습니다.</p>' +
      (week.length ? week.map(card).join('') : '<p class="wk-note" style="margin:0">올라온 청원이 없습니다.</p>') + '</div>' + dl.html +
      '<style>.wk-claim .ce .row input{flex:1;padding:6px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit;max-width:420px}.wk-claim .acts .btn{margin-right:6px}</style>';
    function cardOf(id) { return box.querySelector('[data-e="' + id + '"]'); }
    box.addEventListener('input', function (e) {
      var t = e.target; if (t.getAttribute('data-f') !== 'gwan') return;
      var h = t.closest('.ce').querySelector('[data-f=hang]'); h.setAttribute('list', hangListId(dl.tree, t.value));
    });
    box.addEventListener('click', function (e) {
      var t = e.target;
      if (t.getAttribute('data-edit')) { var id = t.getAttribute('data-edit'), ce = cardOf(id); ce.hidden = false; box.querySelector('[data-v="' + id + '"]').hidden = true; t.hidden = true; ce.querySelector('[data-f=text]').focus(); return; }
      if (t.getAttribute('data-ecancel')) { reload(); return; }
      if (t.getAttribute('data-esave') || t.getAttribute('data-ereset')) {
        var id2 = t.getAttribute('data-esave') || t.getAttribute('data-ereset'), wk = t.getAttribute('data-wk'), ov = ovrOf(X, wk);
        if (t.getAttribute('data-ereset')) delete ov[id2];
        else {
          var f = {}; Array.prototype.forEach.call(cardOf(id2).querySelectorAll('[data-f]'), function (x) { f[x.getAttribute('data-f')] = x.value.trim(); });
          var amt = Number(String(f.amount).replace(/[^\d]/g, '')) || 0;
          if (!f.hang || !f.text || !amt) { alert('항 · 지출 내역 · 금액을 모두 적어 주세요.'); return; }
          if (!f.gwan) f.gwan = gwanOf(dl.tree, f.hang);
          ov[id2] = { gwan: f.gwan, hang: f.hang, text: f.text, amount: amt, note: f.note };
        }
        saveOver(X, wk).then(reload).catch(function (er) { if (er && er.conflict) { forgetWeek(wk); alert(er.message); reload(); return; } alert('저장하지 못했습니다: ' + er.message); });
        return;
      }
      if (t.getAttribute('data-ok')) review(t.getAttribute('data-ok'), 'approved');
      if (t.getAttribute('data-unpay')) {
        if (!confirm('이 청원의 「지급 완료」 표시를 지울까요? 청원자 화면에서도 「결의서에 들어감」으로 돌아갑니다.')) return;
        X.call('unmarkPetitionsPaid', { ids: [t.getAttribute('data-unpay')] }).then(reload)
          .catch(function (er) { alert(/fin_petition_unpay|schema cache|404/i.test(String(er && er.message)) ? '데이터베이스 준비가 아직 안 됐습니다(fin_petition_unpay).' : '지우지 못했습니다: ' + er.message); });
        return;
      }
      else if (t.getAttribute('data-no')) { var why = prompt('이 청원을 삭제할까요? (결의서에서 빠지고, 청원자에게 「결의서에서 뺌」으로 보입니다. 아래 「다시 결의서에 넣기」로 되돌릴 수 있습니다.)\n까닭을 적어 주세요(비워 둬도 됩니다).', ''); if (why != null) review(t.getAttribute('data-no'), 'rejected', why); }
    });
    function review(id, status, why) {
      X.call('reviewPetition', { id: id, status: status, note: why || '' }).then(reload).catch(function (er) { alert('바꾸지 못했습니다: ' + er.message); });
    }
  }

  // =====================================================================
  //  수기 작성용 주간 재정보고서 (2027예결산/2027_주간_재정보고서_양식.docx 와 같은 모양)
  //  2026-11-24 담임목사: "재정보고서를 출력하는 이유는 이월금이 표기된 금주 재정보고서를 수기로 작성하기 위함"
  //  → 계정은 모두 적고 금액 칸은 비운다. 년·월·주와 전주 이월금만 채운다(이월금은 장부로 자동).
  //  1쪽 수입 항목(현금·온라인·합계) + 금주 재정 요약 + 특이사항 + 확인
  //  2쪽 지출(분류 줄 오른쪽 칸 = 소계, 3단)
  //  3~4쪽 헌금 내역서(이름 / (항목) · 헌금액, 4단 × ROWS_F줄 — 손으로 쓰기 좋게 칸을 키움)
  //  2026-11-25 담임목사: 재정보고서는 A4 양면 2장(4쪽)으로
  // =====================================================================
  var ROWS_F = 23;   // 빈 양식 헌금 내역서 한 단의 줄 수(2쪽 × 4단)
  // rows: 이 주 지출결의서 줄(petRows). 2026-11-29 담임목사: "지출결의서에 있는 내용이 재정보고서에도 표기되도록"
  //   → 2쪽 지출의 항 칸에 결의서 금액(같은 관 · 항끼리 더함)을 채운다. "지출 합계는 넣지 마세요" → 지출 합계 · 소계 칸은 손으로.
  function buildForm(X, fyR, rows) {
    var won = X.won, esc = X.esc, M = X.M;
    var sun = state.sunday, from = sun;   // 한 주 = 주일 ~ 토요일
    var opening = X.balanceBefore(from);
    var year = dt(sun).getFullYear(), wname = weekName(sun);
    var pageNo = 0;
    function head(kind, side) {
      return '<div class="wk-head"><img src="' + LOGO + '" alt="운평장로교회 로고"><div class="org">운평장로교회 재정부</div>' +
        '<div class="ttl">' + year + '년 ' + wname + ' ' + kind + '</div>' +
        '<div class="side"><b>' + side + '</b><span>보고일&nbsp; ' + year + '.&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;.&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;.</span></div></div>';
    }
    function page(kind, side, body) {
      pageNo++;
      return '<div class="wk-page wk-land wk-form' + (kind === '헌금 내역서' ? ' wk-ofpage' : '') + '">' + head(kind, side) + body + '<div class="wk-foot">운평장로교회 재정부 · <b>' + pageNo + '</b></div></div>';
    }
    // 예산·계정 표의 계정(관 → 항), 이월금 계정은 뺀다
    // 2026-11-29: 그 회기 예산이 있는 계정만(예산 0 인데 그 회기 장부에 쓴 계정은 남김) — 2027 예산안에서 지운 계정이 양식에 남지 않게
    var usedFY = {};
    (M.vouchers || []).forEach(function (v) { var dd = X.fmtD(v['일자']); if (dd >= fyR.from && dd <= fyR.to) usedFY[v['계정']] = 1; });
    function accTree(gubun) {
      var all = (M.budget || []).filter(function (b) { return String(b['구분']) === gubun && (String(b['계정코드']).slice(-4) === '0000' || Number(b['예산']) > 0 || usedFY[b['계정이름']]); });
      var gs = all.filter(function (b) { return String(b['계정코드']).slice(-4) === '0000'; }).sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); });
      return gs.map(function (g) {
        var p3 = String(g['계정코드']).slice(0, 3);
        var items = all.filter(function (b) { var c = String(b['계정코드']); return c.slice(0, 3) === p3 && c.slice(-4) !== '0000' && !/이월금/.test(b['계정이름']); })
          .sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); }).map(function (b) { return b['계정이름']; });
        return { name: g['계정이름'], items: items };
      }).filter(function (g) { return g.items.length; });
    }

    // ── 1쪽 ──
    var inTree = accTree('수입'), inRows = '';
    inTree.forEach(function (g) {
      g.items.forEach(function (nm, i) {
        inRows += '<tr>' + (i === 0 ? '<td class="grp" rowspan="' + g.items.length + '">' + esc(g.name) + '</td>' : '') +
          '<td>' + esc(nm) + '</td><td></td><td></td><td class="sumcol"></td></tr>';
      });
    });
    var nIn = inTree.reduce(function (s, g) { return s + g.items.length; }, 0);
    var rowH = nIn > 26 ? 4.6 : 5.6;   // 계정이 많으면 줄 높이를 줄여 한 쪽에
    var inTable = '<div class="wk-sub">수입 항목</div><table class="wk-t wk-in" style="--rh:' + rowH + 'mm"><colgroup><col style="width:23mm"><col style="width:41mm"><col><col><col></colgroup>' +
      '<thead><tr><th>분류</th><th>항목</th><th>현금</th><th>온라인</th><th class="sumcol">합계</th></tr></thead><tbody>' + inRows +
      '<tr class="tot"><td colspan="2" style="text-align:center">수입 합계</td><td></td><td></td><td class="sumcol"></td></tr></tbody></table>';
    var sumTable = '<div class="wk-sub">금주 재정 요약</div><table class="wk-t wk-sum"><colgroup><col style="width:9mm"><col style="width:44mm"><col></colgroup>' +
      '<thead><tr><th></th><th>구분</th><th>금액</th></tr></thead><tbody>' +
      '<tr><td class="sym"></td><td class="lab"><b>전주 이월금</b><span>지난주 차인 잔액</span></td><td class="amt filled">' + won(opening) + ' 원</td></tr>' +
      '<tr><td class="sym">+</td><td class="lab"><b class="red">금주 수입</b><span>왼쪽 수입 합계</span></td><td class="amt blank">원</td></tr>' +
      '<tr><td class="sym">−</td><td class="lab"><b>금주 지출</b><span>2쪽 지출 합계</span></td><td class="amt blank">원</td></tr>' +
      '<tr class="last"><td class="sym">=</td><td class="lab"><b class="red">차인 잔액</b><span>다음 주 이월금</span></td><td class="amt blank red">원</td></tr>' +
      '<tr class="cash"><td colspan="3">금주 수입 중&nbsp;&nbsp; 현금 ____________ 원&nbsp;&nbsp; · &nbsp;&nbsp;온라인 ____________ 원</td></tr>' +
      '</tbody></table>';
    var memo = '<div class="wk-gap"></div><div class="wk-sub">특이사항</div><table class="wk-t wk-memo"><tbody><tr><td></td></tr><tr><td></td></tr><tr><td></td></tr><tr><td></td></tr></tbody></table>';
    var sign = signBox(X);
    var html = page('재정보고서', '수입 · 요약', '<div class="wk-p1"><div>' + inTable + '</div><div>' + sumTable + memo + sign + '</div></div>');

    // ── 2쪽: 지출 3단 ──
    var exTree = accTree('지출');
    var sizes = exTree.map(function (g) { return 1 + g.items.length; }), total = sizes.reduce(function (a, b) { return a + b; }, 0);
    var cols = [[], [], []], cur = 0, acc = 0;
    exTree.forEach(function (g, i) { if (cur < 2 && acc + sizes[i] / 2 > total / 3 * (cur + 1)) cur++; cols[cur].push(g); acc += sizes[i]; });
    var nrows = Math.max.apply(null, cols.map(function (c) { return c.reduce(function (s, g) { return s + 1 + g.items.length; }, 0); }));
    var exH = nrows > 36 ? Math.max(3.4, Math.floor(150 / nrows * 10) / 10) : 4.25;
    // 결의서 금액 → 관 · 항 칸. 관이 맞지 않으면 그 항 이름이 하나뿐인 곳에. 맞는 칸이 없는 줄은 안내에 적는다.
    function nk(x) { return String(x || '').replace(/\s+/g, ''); }
    var exAmt = {}, hangAt = {}, unmatched = [];
    exTree.forEach(function (g) { g.items.forEach(function (nm) { (hangAt[nk(nm)] = hangAt[nk(nm)] || []).push(nk(g.name) + '|' + nk(nm)); }); });
    (rows || []).forEach(function (r) {
      var a = Number(r.amount) || 0; if (!a) return;
      var k = nk(r.gwan) + '|' + nk(r.hang), hs = hangAt[nk(r.hang)] || [];
      if (hs.indexOf(k) < 0) k = hs.length === 1 ? hs[0] : null;
      if (k) exAmt[k] = (exAmt[k] || 0) + a; else unmatched.push((r.gwan ? r.gwan + ' · ' : '') + (r.hang || '(항 없음)') + ' ' + won(a) + '원');
    });
    function exCol(list) {
      var rows = '', n = 0;
      list.forEach(function (g) {
        rows += '<tr><td class="g">' + esc(g.name) + '</td><td class="g"></td></tr>'; n++;
        g.items.forEach(function (nm) { var v = exAmt[nk(g.name) + '|' + nk(nm)]; rows += '<tr><td class="it">' + esc(nm) + '</td><td class="exv">' + (v ? won(v) : '') + '</td></tr>'; n++; });
      });
      for (; n < nrows; n++) rows += '<tr><td></td><td></td></tr>';
      return '<table class="wk-t"><colgroup><col><col style="width:30mm"></colgroup><thead><tr><th>계정</th><th>금액</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }
    var exBody = '<div class="wk-ex wk-exf" style="--rh:' + exH + 'mm">' + cols.map(exCol).join('') + '</div>' +
      '<div class="wk-extot wk-extotf">지출 합계 &nbsp;<small>(분류 줄 오른쪽 칸 = 소계)</small><span class="box"></span></div>' +
      // 계정 칸을 찾지 못한 결의서 줄도 종이에 남긴다(화면 안내에만 있으면 인쇄물에서 말없이 빠진다 — 2026-12-13)
      (unmatched.length ? '<div class="wk-unm">재정보고서 계정에 없어 위 칸에 넣지 못한 결의서 줄(손으로 옮겨 적기): ' + esc(unmatched.join(', ')) + '</div>' : '');
    html += page('재정보고서', '지출', exBody);

    // ── 3~4쪽: 헌금 내역서 ──
    //   2026-12-09 담임목사: "헌금내역이 없습니다. 현재 봉투로 입력 된 헌금 내역이 들어가 있어야 합니다"
    //   → 이 주에 넣은 헌금 전표(봉투 스캔 · 은행 파일 · 직접 입력)를 항목별로, 넣은 순서대로 채운다. 남는 줄은 손으로 쓰게 비워 둔다.
    //     합계는 찍지 않는다(같은 날: "합계 미출력"). 많으면 줄 높이를 줄여 2쪽 안에 맞춘다.
    var ofOrd = {}; (M.accounts || []).forEach(function (a, i) { if (String(a['구분']) === '수입') ofOrd[a['계정명']] = i; });
    var ofTo = addDays(sun, 6), ofBy = {}, ofKeys = [];
    (M.vouchers || []).filter(function (v) { var d = X.fmtD(v['일자']); return String(v['종류']) === '헌금' && d >= sun && d <= ofTo; })
      .sort(function (x, y) { return (parseInt(String(x['전표ID']).slice(1), 10) || 0) - (parseInt(String(y['전표ID']).slice(1), 10) || 0); })
      .forEach(function (v) {
        var a = v['계정'] || '기타', nm = String(v['헌금자'] || '').trim() || '무명', mt = /통장|온라인|계좌|이체/.test(String(v['수단'] || '')) ? '온라인' : '현금', key = (v['매칭키'] ? v['매칭키'] + '|' + nm : 'n:' + nm) + '|' + mt;   // 「현금과 온라인이 구분 되어야」(2026-12-09) — 같은 사람도 현금 · 온라인은 따로 한 줄
        var A = ofBy[a]; if (!A) { A = ofBy[a] = { list: [], idx: {} }; ofKeys.push(a); }
        if (A.idx[key] == null) { A.idx[key] = A.list.length; A.list.push({ name: nm, amt: 0, mt: mt }); }
        A.list[A.idx[key]].amt += Number(v['금액']) || 0;
      });
    ofKeys.sort(function (a, b) { return (ofOrd[a] == null ? 9999 : ofOrd[a]) - (ofOrd[b] == null ? 9999 : ofOrd[b]); });
    var ofLines = [];
    ofKeys.forEach(function (a) { ofLines.push({ h: a }); ofBy[a].list.forEach(function (x) { ofLines.push(x); }); });
    var ofRows = Math.max(ROWS_F, Math.ceil((ofLines.length + 8) / 8)), ofH = Math.min(6.6, 152 / ofRows), ofAt = 0;
    var ofCss = ofRows > ROWS_F ? ' style="height:' + ofH.toFixed(2) + 'mm;font-size:' + (ofH >= 5 ? 9 : ofH >= 4 ? 8 : 7) + 'pt"' : '';
    for (var pg = 1; pg <= 2; pg++) {
      var blocks = '';
      for (var b = 0; b < 4; b++) {
        var trs = '';
        for (var r = 0; r < ofRows; r++) {
          var L = ofLines[ofAt++];
          trs += !L ? '<tr><td' + ofCss + '></td><td' + ofCss + '></td></tr>' :
            (L.h ? '<tr><td' + ofCss + '><b>( ' + esc(L.h) + ' )</b></td><td' + ofCss + '></td></tr>' :
              '<tr><td' + ofCss + '>' + esc(L.name) + '<span style="float:right;font-size:.78em;' + (L.mt === '온라인' ? 'font-weight:700' : 'color:#666') + '">' + L.mt + '</span></td><td class="n"' + ofCss + '>' + won(L.amt) + '</td></tr>');
        }
        blocks += '<table class="wk-t"><colgroup><col><col style="width:28mm"></colgroup><thead><tr><th>이름 / (항목)</th><th>헌금액</th></tr></thead><tbody>' + trs + '</tbody></table>';
      }
      html += page('헌금 내역서', '헌금 내역 ' + pg,
        '<div class="wk-ofhint">' + (ofLines.length ? '이 주에 넣은 헌금 전표를 항목별로 채웠습니다(넣은 순서 · 이름 옆에 현금 / 온라인). 더 적을 것은 빈 줄에 손으로 적습니다.' : '항목이 바뀌는 곳은 이름 칸에 ( 십일조 ) 처럼 항목을 적고, 그 아래 줄부터 이름과 금액을 적습니다.') + '</div><div class="wk-of wk-off">' + blocks + '</div>');
    }
    var note = year + '년 ' + wname + '(' + md(from) + ' ~ ' + md(addDays(sun, 6)) + ') 수기 작성용 양식입니다. 전주 이월금 <b>' + won(opening) + '원</b>은 장부로 자동 계산해 채웠습니다' +
      '(회계연도 시작 이월금 + ' + md(fyR.from) + '부터 이번 주 직전까지의 수입·지출). 2쪽 지출의 항 칸에는 이 주 지출결의서 금액을 채웠습니다(지출 합계 · 소계는 손으로). 나머지 금액 칸은 비워 둡니다.' +
      (unmatched.length ? ' <b style="color:#C62828">재정보고서 계정에 없어 채우지 못한 결의서 줄: ' + esc(unmatched.join(', ')) + '</b>' : '') + ' 「재정보고서 인쇄」 = 가로 A4 4쪽(양면 2장, 헌금 내역서 2쪽).';
    return { html: html, note: note };
  }

  // ── 보고서 만들기 ──
  function build(X, fyR) {
    var won = X.won, esc = X.esc, M = X.M;
    var sun = state.sunday, from = sun, to = addDays(sun, 6);   // 한 주 = 주일 ~ 토요일
    var showZero = state.showZero;
    function isGrp(c) { return String(c || '').slice(-4) === '0000'; }
    function parOf(c) { return String(c || '').slice(0, 3) + '0000'; }
    function w0(n) { return n ? won(n) : ''; }

    // 이번 주 전표
    var wk = (M.vouchers || []).filter(function (v) { var d = X.fmtD(v['일자']); return d >= from && d <= to; });
    var incV = wk.filter(function (v) { return String(v['구분']) === '수입'; });
    var expV = wk.filter(function (v) { return String(v['구분']) !== '수입'; });

    // 계정 나무(예산·계정 표 순서). 장부에만 있는 계정은 '기타(미등록)'로.
    function tree(gubun, sums) {
      var all = (M.budget || []).filter(function (b) { return String(b['구분']) === gubun; });
      var groups = all.filter(function (b) { return isGrp(b['계정코드']); }).sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); });
      var kidsOf = {};
      all.filter(function (b) { return !isGrp(b['계정코드']); }).forEach(function (b) { (kidsOf[parOf(b['계정코드'])] = kidsOf[parOf(b['계정코드'])] || []).push(b); });
      var seen = {}, out = [];
      groups.forEach(function (g) {
        var kids = (kidsOf[g['계정코드']] || []).sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); });
        var items = [];
        kids.forEach(function (k) {
          var nm = k['계정이름'];
          if (/이월금/.test(nm)) return;              // 이월금은 요약 표에서 따로 다룬다
          if (seen[nm]) return;                       // 같은 이름 계정은 한 번만
          seen[nm] = 1;
          items.push({ name: nm, v: sums[nm] || null });
        });
        if (items.length) out.push({ name: g['계정이름'], items: items });
      });
      var extra = Object.keys(sums).filter(function (nm) { return !seen[nm]; });
      if (extra.length) out.push({ name: '기타(미등록)', items: extra.map(function (nm) { return { name: nm || '(계정 없음)', v: sums[nm] }; }) });
      return out;
    }

    // 수입: 계정별 현금·온라인
    var inSum = {}, cashT = 0, onT = 0;
    incV.forEach(function (v) {
      var a = v['계정'] || '', amt = Number(v['금액']) || 0, cash = !v['수단'] || v['수단'] === '현금';
      var o = inSum[a] = inSum[a] || { cash: 0, on: 0, tot: 0 };
      if (cash) { o.cash += amt; cashT += amt; } else { o.on += amt; onT += amt; }
      o.tot += amt;
    });
    var incT = cashT + onT;
    // 지출: 계정별 합계
    var exSum = {}, expT = 0;
    expV.forEach(function (v) { var a = v['계정'] || '', amt = Number(v['금액']) || 0; exSum[a] = (exSum[a] || 0) + amt; expT += amt; });

    // 이월금 (매주 자동): 회계연도 시작 이월금 + 회계연도 시작 ~ 이번 주 직전 수입·지출
    var opening = X.balanceBefore(from), closing = opening + incT - expT;
    var fy = X.fy(), fyCarry = X.carryInfo(fy);
    var cumIn = 0, cumEx = 0, cumTo = to > fyR.to ? fyR.to : to;   // 누계는 회계연도 안에서만
    (M.vouchers || []).forEach(function (v) { var d = X.fmtD(v['일자']); if (d >= fyR.from && d <= cumTo) { var a = Number(v['금액']) || 0; if (String(v['구분']) === '수입') cumIn += a; else cumEx += a; } });

    var year = dt(sun).getFullYear(), wname = weekName(sun);   // 주 이름은 주일 날짜로(2026 청원서와 같게)
    var period = md(from) + '(' + DOW[dt(from).getDay()] + ') ~ ' + md(to) + '(' + DOW[dt(to).getDay()] + ')';
    var pageNo = 0;
    function head(kind, side) {
      return '<div class="wk-head"><img src="' + LOGO + '" alt="운평장로교회 로고"><div class="org">운평장로교회 재정부</div>' +
        '<div class="ttl">' + year + '년 ' + wname + ' ' + kind + '</div>' +
        '<div class="side"><b>' + side + '</b><span>' + year + '.' + period + '</span></div></div>';
    }
    function page(kind, side, body) {
      pageNo++;
      return '<div class="wk-page wk-land' + (kind === '헌금 내역서' ? ' wk-ofpage' : '') + '">' + head(kind, side) + body + '<div class="wk-foot">운평장로교회 재정부 · <b>' + pageNo + '</b></div></div>';
    }

    // ── 1쪽: 수입 + 금주 재정 요약 ──
    var inTree = tree('수입', inSum), hiddenIn = 0;
    var inRows = '';
    inTree.forEach(function (g) {
      var items = g.items.filter(function (it) { if (showZero || (it.v && it.v.tot)) return true; hiddenIn++; return false; });
      if (!items.length) return;
      items.forEach(function (it, i) {
        var v = it.v || { cash: 0, on: 0, tot: 0 };
        inRows += '<tr>' + (i === 0 ? '<td class="grp" rowspan="' + items.length + '">' + esc(g.name) + '</td>' : '') +
          '<td' + (v.tot ? '' : ' class="z"') + '>' + esc(it.name) + '</td>' +
          '<td class="n">' + w0(v.cash) + '</td><td class="n">' + w0(v.on) + '</td><td class="n sumcol">' + (v.tot ? '<b>' + won(v.tot) + '</b>' : '') + '</td></tr>';
      });
    });
    if (!inRows) inRows = '<tr><td colspan="5" class="wk-empty">이번 주 수입 전표가 없습니다.</td></tr>';
    var inTable = '<div class="wk-sub">수입 항목</div><table class="wk-t wk-in"><colgroup><col style="width:24mm"><col><col style="width:31mm"><col style="width:31mm"><col style="width:33mm"></colgroup>' +
      '<thead><tr><th>분류</th><th>항목</th><th>현금</th><th>온라인</th><th class="sumcol">합계</th></tr></thead><tbody>' + inRows +
      '<tr class="tot"><td colspan="2" style="text-align:center">수입 합계</td><td class="n">' + won(cashT) + '</td><td class="n">' + won(onT) + '</td><td class="n sumcol">' + won(incT) + '</td></tr></tbody></table>' +
      (hiddenIn ? '<div class="wk-omit">이번 주 0원인 수입 계정 ' + hiddenIn + '개는 접어 두었습니다.</div>' : '');

    var sumTable = '<div class="wk-sub">금주 재정 요약</div><table class="wk-t wk-sum"><colgroup><col style="width:9mm"><col style="width:42mm"><col></colgroup>' +
      '<thead><tr><th></th><th>구분</th><th>금액</th></tr></thead><tbody>' +
      '<tr><td class="sym"></td><td class="lab"><b>전주 이월금</b><span>지난주 차인 잔액</span></td><td class="amt">' + won(opening) + ' 원</td></tr>' +
      '<tr><td class="sym">+</td><td class="lab"><b class="red">금주 수입</b><span>왼쪽 수입 합계</span></td><td class="amt red">' + won(incT) + ' 원</td></tr>' +
      '<tr><td class="sym">−</td><td class="lab"><b>금주 지출</b><span>' + (pageNo + 2) + '쪽 지출 합계</span></td><td class="amt">' + won(expT) + ' 원</td></tr>' +
      '<tr class="last"><td class="sym">=</td><td class="lab"><b class="red">차인 잔액</b><span>다음 주 이월금</span></td><td class="amt">' + won(closing) + ' 원</td></tr>' +
      '<tr class="cash"><td colspan="3">금주 수입 중&nbsp; 현금 <b>' + won(cashT) + '</b> 원 &nbsp;·&nbsp; 온라인 <b>' + won(onT) + '</b> 원</td></tr>' +
      '</tbody></table>' +
      '<div class="wk-fy">' + fy + '년도 누계(' + md(fyR.from) + ' ~ ' + md(cumTo) + '): 수입 ' + won(cumIn) + '원 · 지출 ' + won(cumEx) + '원<br>회계연도 시작 이월금 ' + won(fyCarry.value) + '원</div>';
    var memo = '<div class="wk-gap"></div><div class="wk-sub">특이사항</div><table class="wk-t wk-memo"><tbody><tr><td></td></tr><tr><td></td></tr><tr><td></td></tr></tbody></table>';
    var sign = signBox(X);
    var html = page('재정보고서', '수입 · 요약', '<div class="wk-p1"><div>' + inTable + '</div><div>' + sumTable + memo + sign + '</div></div>');

    // ── 2쪽: 지출 (분류 소계 + 계정, 3단) ──
    var exTree = tree('지출', exSum), hiddenEx = 0, emptyGroups = [];
    var blocks = [];
    exTree.forEach(function (g) {
      var sub = g.items.reduce(function (s, it) { return s + (it.v || 0); }, 0);
      var items = g.items.filter(function (it) { if (showZero || it.v) return true; hiddenEx++; return false; });
      if (!showZero && !sub) { emptyGroups.push(g.name); return; }
      blocks.push({ name: g.name, sub: sub, items: items });
    });
    // 3단으로 나누기(순서 유지, 단 높이를 고르게)
    var sizes = blocks.map(function (b) { return 1 + b.items.length; }), total = sizes.reduce(function (a, b) { return a + b; }, 0);
    var cols = [[], [], []], cur = 0, acc = 0;
    blocks.forEach(function (b, i) { if (cur < 2 && acc + sizes[i] / 2 > total / 3 * (cur + 1)) cur++; cols[cur].push(b); acc += sizes[i]; });
    function exCol(list) {
      if (!list.length) return '<div></div>';
      var rows = list.map(function (b) {
        return '<tr><td class="g">' + esc(b.name) + '</td><td class="n g">' + w0(b.sub) + '</td></tr>' +
          b.items.map(function (it) { return '<tr><td class="it' + (it.v ? '' : ' z') + '">' + esc(it.name) + '</td><td class="n">' + w0(it.v) + '</td></tr>'; }).join('');
      }).join('');
      return '<table class="wk-t"><colgroup><col><col style="width:27mm"></colgroup><thead><tr><th>계정</th><th>금액</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }
    var exBody = blocks.length
      ? '<div class="wk-ex">' + cols.map(exCol).join('') + '</div>'
      : '<div class="wk-empty">이번 주 지출 전표가 없습니다.</div>';
    exBody += '<div class="wk-extot">지출 합계 <b>' + won(expT) + ' 원</b></div>';
    if (!showZero && (emptyGroups.length || hiddenEx)) exBody += '<div class="wk-omit">이번 주 0원인 계정은 접어 두었습니다' + (emptyGroups.length ? ' (지출 없는 분류: ' + emptyGroups.map(esc).join(', ') + ')' : '') + '. 모두 보려면 화면 위 「0원 계정도 보기」를 누르세요.</div>';
    html += page('재정보고서', '지출', exBody);

    // ── 3쪽~: 헌금 내역서 (항목별 이름·금액) ──
    var order = [];
    inTree.forEach(function (g) { g.items.forEach(function (it) { order.push(it.name); }); });
    var byAcc = {};
    incV.slice().sort(function (x, y) { return (parseInt(String(x['전표ID']).slice(1), 10) || 0) - (parseInt(String(y['전표ID']).slice(1), 10) || 0); }).forEach(function (v) {   // 입력 순
      var a = v['계정'] || '', nm = String(v['헌금자'] || '').trim() || '무명', key = v['매칭키'] || ('n:' + nm), amt = Number(v['금액']) || 0;
      var A = byAcc[a] = byAcc[a] || { list: [], idx: {} };
      if (A.idx[key] == null) { A.idx[key] = A.list.length; A.list.push({ name: nm, amt: 0 }); }
      A.list[A.idx[key]].amt += amt;
    });
    var lines = [];
    order.forEach(function (a) {
      var A = byAcc[a]; if (!A) return;
      // 2026-12-06 담임목사: "헌금자 표기는 입력 순으로 해야 장부와 맞출 수 있다" → 이름순 정렬을 빼고 입력 순(전표 번호 순) 그대로
      var list = A.list;
      lines.push({ h: true, name: a, amt: list.reduce(function (s, x) { return s + x.amt; }, 0), n: list.length });
      list.forEach(function (x) { lines.push({ name: x.name, amt: x.amt }); });
    });
    // 헌금 내역은 2쪽(4단 × 2) 안에 — 많으면 줄 높이·글자를 줄여 맞춘다(A4 양면 2장)
    var ROWS = Math.max(31, Math.ceil(lines.length / 8)), PER = ROWS * 4, pages = [];
    var ofH = Math.min(4.75, 146 / (ROWS + 1)), ofF = ofH >= 4.4 ? 8.5 : ofH >= 3.6 ? 7.5 : 6.5;
    var ofStyle = ' style="--ofh:' + ofH.toFixed(2) + 'mm;--off:' + ofF + 'pt"';
    for (var i = 0; i < lines.length; i += PER) pages.push(lines.slice(i, i + PER));
    if (!pages.length) pages.push([]);
    pages.forEach(function (pl, pi) {
      // 마지막 쪽은 4단 높이를 고르게
      var rowsHere = (pi === pages.length - 1) ? Math.max(1, Math.ceil(pl.length / 4)) : ROWS;
      var c4 = [0, 1, 2, 3].map(function (c) { return pl.slice(c * rowsHere, (c + 1) * rowsHere); });
      // 단 첫 줄이 이름이면 위 항목 이름을 다시 적어 준다(이어짐 표시)
      c4.forEach(function (col, ci) {
        if (!col.length || col[0].h) return;
        var start = pi * PER + ci * rowsHere;
        for (var k = start - 1; k >= 0; k--) if (lines[k].h) { col.unshift({ h: true, cont: true, name: lines[k].name }); break; }
      });
      var body = pl.length ? '<div class="wk-of"' + ofStyle + '>' + c4.map(function (col) {
        if (!col.length) return '<div></div>';
        return '<table class="wk-t"><colgroup><col><col style="width:24mm"></colgroup><thead><tr><th>이름</th><th>헌금액</th></tr></thead><tbody>' +
          col.map(function (x) {
            if (x.h) return '<tr><td class="oh" colspan="2">' + esc(x.name) + (x.cont ? ' (이어서)' : '<span>' + x.n + '명 · ' + won(x.amt) + '</span>') + '</td></tr>';
            return '<tr><td class="nm">' + esc(x.name) + '</td><td class="n">' + won(x.amt) + '</td></tr>';
          }).join('') + '</tbody></table>';
      }).join('') + '</div>' : '<div class="wk-empty">이번 주 헌금 전표가 없습니다.</div>';
      html += page('헌금 내역서', '헌금 내역' + (pages.length > 1 ? ' ' + (pi + 1) : ''), body);
    });

    var note = '기간 ' + year + '.' + period + ' · 전표 수입 ' + incV.length + '건, 지출 ' + expV.length + '건. ' +
      '전주 이월금은 ' + fy + '년도 시작 이월금 <b>' + won(fyCarry.value) + '원</b>' + (fyCarry.auto ? '(앞 회계연도 장부로 자동 계산)' : '') +
      '에 ' + md(fyR.from) + '부터 이번 주 직전까지의 수입·지출을 더하고 빼서 자동으로 계산합니다. ' +
      '보고서는 가로 A4 ' + pageNo + '쪽, 청원서(지출결의서)는 세로 A4입니다. 「일괄 출력」은 보고서·청원서·영수증을 한 번에 인쇄합니다.';
    return { html: html, note: note, exTree: exTree };
  }

  // =====================================================================
  //  정기 청구(정기 지출 + 할부) — app_settings.recurring_claims (JSON)
  //  week: 0 = 매주, 1~5 = 그 달의 몇째 주일. kind: '정기' | '할부' | '선교'(전주 선교헌금 전액)
  //  할부: start = 1회차 연월(YYYY-MM), total = 총 회차(없으면 적립처럼 회차만 센다). 마지막 회차 다음 달부터 저절로 빠진다.
  //  bonusMonths·bonusAmount: 그 달에는 다른 금액(예: 목사 사례비 12·3·6·9월 4,000,000)
  //  지출내역의 {월} 은 그 달 숫자로, {전주} 는 지난주 이름(예: 11월 3주)으로 바뀐다.
  //  금액 기본값은 2026 청원서(52주) 그대로, 관·항은 홈페이지 예산·계정 표(budget)의 계정 이름으로 이었다.
  // =====================================================================
  var DEFAULT_CLAIMS = [
    { kind: '선교', week: 0, gwan: '기관보조', hang: '구제선교위원회', text: '구제선교위원회 {전주} 선교헌금', amount: 0, note: '구제선교위원회' },
    { kind: '정기', week: 1, gwan: '목회비', hang: '목사사례비', text: '목사 사례비', amount: 2000000, note: '담임목사', bonusMonths: '12,3,6,9', bonusAmount: 4000000 },
    { kind: '정기', week: 1, gwan: '목회비', hang: '도서비', text: '도서비', amount: 150000, note: '담임목사' },
    { kind: '정기', week: 1, gwan: '목회비', hang: '은급비', text: '은급비', amount: 120300, note: '담임목사' },
    { kind: '정기', week: 1, gwan: '목회비', hang: '목회운영비', text: '목회활동비', amount: 150000, note: '담임목사' },
    { kind: '정기', week: 1, gwan: '목회비', hang: '대외사역비', text: '대외사역비', amount: 100000, note: '담임목사' },
    { kind: '정기', week: 1, gwan: '공과금', hang: '의료보험', text: '의료보험', amount: 200000, note: '담임목사' },
    { kind: '정기', week: 1, gwan: '공과금', hang: '통신 및 인터넷 요금', text: '통신비', amount: 100000, note: '담임목사' },
    { kind: '정기', week: 1, gwan: '관리비', hang: '차량유지비', text: '차량유지비', amount: 100000, note: '담임목사' },
    { kind: '정기', week: 1, gwan: '교육비', hang: '목회자 자녀 교육비', text: '자녀교육비', amount: 600000, note: '담임목사' },
    { kind: '정기', week: 2, gwan: '목회비', hang: '원로목사', text: '원로목사 사례비', amount: 2500000, note: '원로목사' },
    { kind: '정기', week: 2, gwan: '관리비', hang: '차량유지비', text: '원로목사 차량유지비', amount: 300000, note: '원로목사' },
    { kind: '정기', week: 2, gwan: '공과금', hang: '통신 및 인터넷 요금', text: '통신비', amount: 100000, note: '원로목사' },
    { kind: '정기', week: 3, gwan: '기관보조', hang: '유초등부', text: '유년부 활동비', amount: 200000, note: '주일학교부장' },
    { kind: '정기', week: 3, gwan: '기관보조', hang: '중고등부', text: '중고등부 활동비', amount: 100000, note: '한만형' },
    { kind: '정기', week: 3, gwan: '교제 친교비', hang: '주일 식사비', text: '주일 식사비 지원', amount: 100000, note: '신은주 사모' },
    { kind: '할부', week: 3, gwan: '관리비', hang: '자동차할부', text: '스타리아 할부', amount: 583994, note: '담임목사', start: '2023-12', total: 60 },
    { kind: '할부', week: 3, gwan: '관리비', hang: '자동차할부', text: '아이오닉5 할부', amount: 400000, note: '담임목사', start: '2025-12', total: 60 },
    { kind: '할부', week: 3, gwan: '시설관리비', hang: '설비 교체 적립금', text: '설비 교체 적립금', amount: 100000, note: '담임목사', start: '2025-12', total: null },
    { kind: '정기', week: 3, gwan: '교육비', hang: '주일학교 교재 및 QT교재비', text: '{월}월 주일학교 교재', amount: 55000, note: '계좌이체' },
    { kind: '할부', week: 3, gwan: '관리비', hang: '대출상환금', text: '대출금 상환', amount: 1000000, note: '원로목사', start: '2023-11', total: 30 },
    { kind: '정기', week: 4, gwan: '목회비', hang: '은급비', text: '은급비', amount: 79700, note: '계좌이체' },
    { kind: '정기', week: 4, gwan: '상회비', hang: '노회비', text: '노회 상납금', amount: 300000, note: '담임목사' },
    { kind: '정기', week: 4, gwan: '대외협력비', hang: '삼괴지역기독교연합회', text: '삼기연 회비', amount: 20000, note: '담임목사' },
    { kind: '할부', week: 4, gwan: '시설관리비', hang: '수리 및 공사비', text: '전기차 충전 설비 설치', amount: 188350, note: '담임목사', start: '2025-12', total: 12 },
    { kind: '정기', week: 4, gwan: '사무 관리비', hang: '프로그램 및 IT 서비스 사용 비용', text: '구글 One drive 구독료', amount: 29600, note: '담임목사' }
  ];
  // 2026-11-24 담임목사: "정기등록은 매월 몇째 주 등록되고, 한 회기 동안 운영된다. 할부는 회기와 무관하게 할부 개월 수만큼
  //   계속 청원된다. 정기등록은 다음 회기가 되면, 삭제하지 않는 한, 이월한다는 선택과 함께 이월되도록."
  //   → 정기 지출(정기 · 선교)은 fy(회기)를 가진다. 그 회기의 주에만 들어간다. 다음 회기로는 「정기 지출 이월」로 옮긴다.
  //     할부는 fy 가 없고 1회차 연월 ~ 총 회차까지 이어진다.
  //   fy 가 없는 예전 줄 · 기본값은 2026 청원서에서 가져온 것이므로 2026년도 정기 지출로 본다.
  var LEGACY_FY = 2026;
  function isReg(c) { return c.kind !== '할부'; }
  function withFy(list) { list.forEach(function (c) { if (isReg(c) && !c.fy) c.fy = LEGACY_FY; }); return list; }
  function defaultClaims(fy) {
    return DEFAULT_CLAIMS.map(function (c, i) { var o = JSON.parse(JSON.stringify(c)); o.id = 'd' + (i + 1); o.on = true; if (isReg(o)) o.fy = fy || LEGACY_FY; return o; });
  }
  function getClaims(X) {
    var raw = (X.M.settings || {}).recurring_claims;
    if (raw) { try { var a = JSON.parse(raw); if (Array.isArray(a)) return withFy(a); } catch (e) { /* 아래 기본값 */ } }
    return defaultClaims();
  }
  function claimsSaved(X) { return !!(X.M.settings || {}).recurring_claims; }
  function ymIndex(ym) { var p = String(ym || '').split('-'); return Number(p[0]) * 12 + Number(p[1]) - 1; }
  function instNo(c, ym) { return c.start ? ymIndex(ym) - ymIndex(c.start) + 1 : null; }
  // 그 달 이 청구의 상태: { active, no, label }
  function claimState(c, ym) {
    if (c.kind !== '할부') return { active: c.on !== false, no: null, label: '' };
    var n = instNo(c, ym), tot = Number(c.total) || 0;
    if (n == null || n < 1) return { active: false, no: n, label: '시작 전' };
    if (tot && n > tot) return { active: false, no: n, label: '끝남' };
    return { active: c.on !== false, no: n, label: n + (tot ? '/' + tot : '') + '회차' };
  }
  function weekNo(sun) { return Math.floor((dt(sun).getDate() - 1) / 7) + 1; }
  function ymOf(sun) { return sun.slice(0, 7); }
  function incomeSum(X, accRe, from, to) {
    var t = 0;
    (X.M.vouchers || []).forEach(function (v) { var d = X.fmtD(v['일자']); if (String(v['구분']) === '수입' && d >= from && d <= to && accRe.test(v['계정'] || '')) t += Number(v['금액']) || 0; });
    return t;
  }
  // 그 주의 정기 청구 줄
  function autoRows(X, sun) {
    var ym = ymOf(sun), wn = weekNo(sun), mon = Number(ym.slice(5, 7)), out = [];
    getClaims(X).forEach(function (c) {
      if (c.on === false) return;
      if (isReg(c) && Number(c.fy) !== Number(X.fy())) return;   // 정기 지출은 그 회기에만
      if (Number(c.week) !== 0 && Number(c.week) !== wn) return;
      var st = claimState(c, ym); if (!st.active) return;
      var text = String(c.text || ''), amt = Number(c.amount) || 0;
      if (c.kind === '선교') {
        var ps = addDays(sun, -7);
        text = text.replace('{전주}', weekName(ps));
        amt = incomeSum(X, /선교헌금/, ps, addDays(ps, 6));   // 지난주 선교헌금 전액(0원이어도 줄은 남긴다)
      }
      if (c.bonusMonths && String(c.bonusMonths).split(/[,\s]+/).map(Number).indexOf(mon) >= 0 && Number(c.bonusAmount)) amt = Number(c.bonusAmount);
      text = text.replace('{월}', mon);
      if (c.kind === '할부') text += ' (' + st.no + (Number(c.total) ? '/' + c.total : '') + ')';
      out.push({ gwan: c.gwan || '', hang: c.hang || '', text: text, amount: amt, note: c.note || '', src: 'c:' + (c.id || '') });
    });
    return out;
  }
  // 이 주 결의서 줄: 화면에서 고친 것 → 저장한 것 → 정기 청구 자동. 확인된 온라인 청원은 언제나 뒤에 붙는다.
  function draftRows(X, sun) {
    if (state.pet[sun]) return state.pet[sun];
    var raw = (X.M.settings || {})['petition_' + sun];
    if (raw) { try { var o = JSON.parse(raw); if (o && Array.isArray(o.rows)) return (state.pet[sun] = o.rows); } catch (e) { /* 자동으로 */ } }
    return (state.pet[sun] = autoRows(X, sun));
  }
  function ovrOf(X, sun) {
    state.ovr = state.ovr || {};
    if (state.ovr[sun]) return state.ovr[sun];
    var o = {}; try { var raw = (X.M.settings || {})['petition_' + sun]; if (raw) o = JSON.parse(raw).over || {}; } catch (e) { o = {}; }
    return (state.ovr[sun] = o);
  }
  // 온라인 청원 한 줄 = 청원 내용 + 재정부가 고친 것
  function onlRow(X, sun, p) {
    var v = ovrOf(X, sun)[p.id] || {};
    function g(k, d) { return v[k] != null ? v[k] : d; }
    return { gwan: g('gwan', p.gwan || ''), hang: g('hang', p.hang || ''), text: g('text', p.item || ''), amount: Number(g('amount', p.amount)) || 0,
      note: g('note', (p.dept ? p.dept + ' ' : '') + (p.requester_name || '')),
      edited: Object.keys(v).some(function (k) { return k !== 'noRcpt' && k !== 'prepaid'; }), noRcpt: !!v.noRcpt, prepaid: !!v.prepaid };
  }
  // 다른 주(보통 다음 주) 결의서 저장본에 줄 하나 또는 온라인 청원의 고친 내용을 더한다.
  //   그 주를 아직 저장한 적이 없으면 그 주의 정기 청구 줄로 먼저 채운 뒤 더한다(정기 줄이 사라지지 않게).
  function addToWeek(X, wk, add) {
    var key = 'petition_' + wk, o = {};
    try { o = JSON.parse((X.M.settings || {})[key] || '{}') || {}; } catch (e) { o = {}; }
    var rows = Array.isArray(o.rows) ? o.rows : autoRows(X, wk).map(function (r) { rowKey(r); return r; });
    if (add.row) { rowKey(add.row); rows.push(add.row); }
    var over = o.over || {}; if (add.overId) over[add.overId] = add.over;
    var body = { rows: rows, at: X.today() + ' ' + new Date().toTimeString().slice(0, 5), over: over, order: o.order || [] };
    return X.save(key, JSON.stringify(body)).then(function () { forgetWeek(wk); });
  }
  // 저장이 다른 분과 겹쳤을 때 그 주의 화면 기억을 지워 최신 저장본으로 다시 그리게 한다
  function forgetWeek(sun) { if (state.pet) delete state.pet[sun]; if (state.ovr) delete state.ovr[sun]; if (state.ord) delete state.ord[sun]; }
  // =====================================================================
  //  지출결의서 → 지출입력 (2026-11-29 담임목사: "재정보고서, 지출결의서에 등록된 지출 내역은 자동으로 그 주 지출입력에 기록되어 있어야")
  //   결의서 줄마다 지출 전표 하나(일자 = 그 주일, 계정 = 항, 적요 = 지출내역, 거래처 = 비고, 금액).
  //   전표의 category 에 「wk:주일|줄열쇠」를 적어 결의서 줄과 잇는다 → 결의서를 고치면 그 전표를 고치고, 줄을 빼면 전표도 지운다.
  //   처음 맞출 때 그 주에 손으로 넣어 둔 같은 계정 · 같은 금액 전표가 있으면 새로 넣지 않고 그것을 잇는다(두 번 들어가지 않게).
  //   예전 주(SYNC_FROM 앞)는 건드리지 않는다 — 그때 지출은 이미 손으로 넣었다.
  //   2026-12-06 담임목사(마지막 결정): "지출을 자동으로 입력하기 버튼을 만들어 주세요. 그래서 누르면 입력되도록 하세요."
  //     → 저절로 넣지 않는다. 일반전표입력의 「지출 자동 입력」 단추 → 그 주에 넣을 것을 미리 보여 주고 「입력」을 한 번 더 눌러야 들어간다.
  //     결의서를 저장하지 않았어도 그 주 정기 지출 · 할부 · 선교헌금 줄이 대상이다.
  //     다시 눌러도 두 번 들어가지 않는다(연결 표시로 찾고, DB 도 같은 표시를 두 번 받지 않는다 — 20261206_1500).
  //     손으로 넣은 같은 계정 · 금액 전표는 새로 넣지 않고 잇는다.
  //   손으로 고친 자동 전표는 연결을 「wkx:」로 바꿔 다시 덮어쓰지 않고, 손으로 지운 것은 ledger_skip 에 적어 다시 넣지 않는다.
  // =====================================================================
  var SYNC_FROM = '2026-11-29';
  var ledState = {};
  function linkKey(r) { return (r.src && /^(c|o):/.test(r.src)) ? r.src : rowKey(r); }
  // 결의서 · 주간 재정보고 화면을 볼 때 저절로 넣던 것은 껐다(단추로만)
  function shouldSync() { return false; }
  function ledgerSync() { }
  function showSync() { }
  function skipSet(X) {
    var a = []; try { a = JSON.parse((X.M.settings || {}).ledger_skip || '[]') || []; } catch (e) { a = []; }
    var o = {}; a.forEach(function (k) { o[k] = 1; }); return o;
  }
  // 그 주에 넣을 것 계산(아무것도 바꾸지 않음)
  //   add: 새로 넣음 · adopt: 손으로 넣은 같은 계정 · 금액 전표와 이음 · upd: 결의서와 달라 고침 · del: 결의서에서 빠져 지움
  //   same: 이미 들어감 · skip: 손으로 고쳤거나 지워서 건드리지 않음 · other: 그 밖에 손으로 넣은 지출
  //   planCalc: 결의서 줄(rows)과 그 주 지출 전표(have)를 견주기만 한다(서버를 부르지 않음 — 결의서 화면의 「적용」 상태 줄도 이것으로)
  function planCalc(X, sun, online, have) {
    var rows = petRows(X, online, sun), pre = 'wk:' + sun + '|', skip = skipSet(X);
    var want = rows.filter(function (r) { return (Number(r.amount) || 0) > 0 && r.hang; }).map(function (r) {
      return { link: pre + linkKey(r), date: sun, type: '지출', kind: '일반', account: r.hang, payer: r.note || '', memo: r.text || '', amount: Number(r.amount) || 0, method: '', service: '', memberKey: '' };
    });
    have = (have || []).slice();
    var P = { sun: sun, add: [], adopt: [], upd: [], del: [], same: [], skip: [], other: [] };
    have.forEach(function (v) { var l = String(v['연결'] || ''); if (l.indexOf('wkx:' + sun + '|') === 0) skip['wk:' + l.slice(4)] = 1; });
    var tagged = {}; have.forEach(function (v) { if (String(v['연결']).indexOf(pre) === 0) tagged[v['연결']] = v; });
    var free = have.filter(function (v) { return !v['연결']; });
    function same(v, w) { return String(v['일자']).slice(0, 10) === w.date && v['계정'] === w.account && Number(v['금액']) === w.amount && (v['적요'] || '') === w.memo && (v['헌금자'] || '') === w.payer; }
    want.forEach(function (w) {
      if (skip[w.link]) { P.skip.push({ w: w }); return; }
      var t = tagged[w.link];
      if (t) { delete tagged[w.link]; if (same(t, w)) P.same.push({ w: w, v: t }); else P.upd.push({ w: w, v: t }); return; }
      var i = -1; free.some(function (v, k) { if (v['계정'] === w.account && Number(v['금액']) === w.amount) { i = k; return true; } return false; });
      if (i >= 0) { P.adopt.push({ w: w, v: free.splice(i, 1)[0] }); return; }
      P.add.push({ w: w });
    });
    Object.keys(tagged).forEach(function (k) { P.del.push({ v: tagged[k] }); });
    P.other = free;
    return P;
  }
  function planWeek(X, sun) {
    if (!X.call) return Promise.reject(new Error('전표를 넣을 수 없습니다.'));
    if (sun < SYNC_FROM) return Promise.reject(new Error(SYNC_FROM + ' 앞 주는 손으로 넣은 주라 자동 입력을 하지 않습니다.'));
    return X.load().then(function () { return loadOnline(X, sun); }).then(function (online) {
      return X.call('listWeekExpenses', { from: sun, to: addDays(sun, 6) }).then(function (res) {
        haveState = { sun: sun, rows: res.rows || [] };
        return planCalc(X, sun, online, res.rows || []);
      });
    });
  }
  // 결의서 화면: 이 주 결의서가 지출에 적용됐는지 한 줄로(2026-12-25). 그 주 지출 전표는 화면을 열 때 한 번 읽고, 고치는 동안은 그것과 견준다.
  var haveState = { sun: '', rows: null };
  function loadHave(X, sun) {
    if (!X.call || sun < SYNC_FROM) { haveState = { sun: sun, rows: null }; return Promise.resolve(); }
    return X.call('listWeekExpenses', { from: sun, to: addDays(sun, 6) }).then(function (res) { haveState = { sun: sun, rows: (res && res.rows) || [] }; }, function () { haveState = { sun: sun, rows: null }; });
  }
  function paintApply(X, sun, online, el) {
    if (!el) return;
    if (haveState.sun !== sun || !haveState.rows) { el.innerHTML = ''; return; }
    var P = planCalc(X, sun, online, haveState.rows);
    var todo = P.add.length + P.adopt.length + P.upd.length + P.del.length;
    el.innerHTML = todo
      ? '<b style="color:#C62828">아직 지출에 적용하지 않은 것이 ' + todo + '건 있습니다</b>' +
        ' (새로 넣을 것 ' + (P.add.length + P.adopt.length) + ' · 고칠 것 ' + P.upd.length + ' · 지울 것 ' + P.del.length + ') — 출력한 뒤 「지출에 적용하기」를 누르면 그 주 지출 전표로 들어갑니다.'
      : (P.same.length ? '이 주 지출결의서는 지출에 모두 적용되어 있습니다(전표 ' + P.same.length + '건).' : '');
  }
  // 계산한 대로 넣기
  function applyPlan(X, P) {
    var jobs = [], n = { add: 0, upd: 0, del: 0 };
    P.add.forEach(function (o) { jobs.push(function () { return X.call('addVoucher', { voucher: o.w }).then(function () { n.add++; }, function (er) { if (!/duplicate|23505|409|unique/i.test(String(er && er.message))) throw er; }); }); });
    P.adopt.concat(P.upd).forEach(function (o) { jobs.push(function () { return X.call('updateVoucher', { id: o.v['전표ID'], voucher: o.w }).then(function () { n.upd++; }); }); });
    P.del.forEach(function (o) { jobs.push(function () { return X.call('deleteVoucher', { id: o.v['전표ID'], fromSync: true }).then(function () { n.del++; }); }); });
    return jobs.reduce(function (pr, j) { return pr.then(j); }, Promise.resolve()).then(function () { X.M.loaded = false; return n; });
  }


  // ── 줄 순서 (2026-11-28 담임목사: 끌어서 · ▲▼ 로 줄 순서를 바꾸고, 미리보기 · 인쇄도 같은 순서) ──
  //   줄마다 열쇠: 직접 · 정기 줄은 r.k(저장되는 줄에 함께 남는다), 온라인 청원은 'o:' + 청원 번호.
  //   순서는 결의서 저장본의 order(열쇠 목록). 순서에 없는 줄(새로 들어온 줄)은 맨 아래에 원래 차례대로.
  function rowKey(r) { if (!r.k) r.k = 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); return r.k; }
  function ordOf(X, sun) {
    state.ord = state.ord || {};
    if (state.ord[sun]) return state.ord[sun];
    var o = []; try { var raw = (X.M.settings || {})['petition_' + sun]; if (raw) o = JSON.parse(raw).order || []; } catch (e) { o = []; }
    return (state.ord[sun] = Array.isArray(o) ? o : []);
  }
  function sortByOrder(list, order, keyOf) {
    var at = {}; order.forEach(function (k, i) { at[k] = i; });
    return list.map(function (x, i) { var k = keyOf(x); return { x: x, w: at[k] != null ? at[k] : 1e6 + i }; })
      .sort(function (a, b) { return a.w - b.w; }).map(function (o) { return o.x; });
  }
  function saveOver(X, sun) {
    var o = {}; try { o = JSON.parse((X.M.settings || {})['petition_' + sun] || '{}') || {}; } catch (e) { o = {}; }
    var rows = state.pet[sun] || (Array.isArray(o.rows) ? o.rows : null);
    var body = { at: X.today() + ' ' + new Date().toTimeString().slice(0, 5), over: ovrOf(X, sun), order: ordOf(X, sun) };
    if (rows) body.rows = rows;
    return X.save('petition_' + sun, JSON.stringify(body));
  }
  function petRows(X, online, sunArg) {
    var sun = sunArg || state.sunday;
    var rows = draftRows(X, sun).map(function (r) { rowKey(r); return r; });
    (online.approved || []).forEach(function (p) {
      var e = onlRow(X, sun, p);
      rows.push({ gwan: e.gwan, hang: e.hang, text: e.text, amount: e.amount, k: 'o:' + p.id,
        note: e.note, noRcpt: e.noRcpt, prepaid: e.prepaid, src: 'o:' + p.id, receipts: p.receipts || [], dept: p.dept,
        pay: p.pay_account ? (p.pay_bank + ' ' + p.pay_account + ' (예금주 ' + p.pay_holder + ')') : '',
        who: p.requester_name || '', payBank: p.pay_bank || '', payAcct: p.pay_account || '', payHolder: p.pay_holder || '' });
    });
    return sortByOrder(rows, ordOf(X, sun), function (r) { return r.k; });   // 합계 · 집행률은 순서와 상관없다
  }
  // 재정부장 송금 안내 화면(js/fin-transfers.js)은 쓸 때 한 번 불러온다
  function withFT(fn, onFail, quiet) {
    if (window.FinTransfers) return fn(window.FinTransfers);
    var sc = document.createElement('script');
    sc.src = 'js/fin-transfers.js?v=20261227pp1';
    sc.onload = function () { if (window.FinTransfers) fn(window.FinTransfers); else { if (!quiet) alert('송금 안내 화면을 불러오지 못했습니다.'); if (onFail) onFail(); } };
    sc.onerror = function () { if (!quiet) alert('송금 안내 화면을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'); if (onFail) onFail(); };
    document.body.appendChild(sc);
  }
  // =====================================================================
  //  받는 분별 지급 합계 (2026-12-25 담임목사: "지출결의서에서 각 지출되는 곳의 합계를 계좌와 함께 적어 주세요.
  //   담임목사, 신은주, 김보라 등 각자에게 지급할 내역")
  //   받는 분 = 온라인 청원은 청원 계좌의 예금주(없으면 청원자), 직접 · 정기 줄은 비고. 「지급 완료로 적기」 창과 같은 규칙이다.
  //   계좌 = 청원에 적힌 계좌 → 받는 사람 계좌 장부(fin_payee_book, 비고 이름 · 마지막 낱말로 찾음). 장부는 화면을 열 때 읽는다.
  //   결의서 화면 표 아래와 인쇄한 결의서 마지막 쪽(예전 「지급 계좌」 자리)에 같은 내용이 나온다.
  // =====================================================================
  var bookState = { list: [], find: null, p: null, t: 0, ver: 0 };
  function loadBook(force) {
    if (!force && bookState.p && Date.now() - bookState.t < 120000) return bookState.p;
    bookState.t = Date.now();
    return (bookState.p = new Promise(function (done) {
      withFT(function (FT) {
        bookState.find = FT._findBook || null;
        if (!FT.loadBook) { done(bookState.list); return; }
        FT.loadBook().then(function (b) { bookState.list = b || []; bookState.ver++; done(bookState.list); }, function () { done(bookState.list); });
      }, function () { done(bookState.list); }, true);
    }));
  }
  function nrm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function dig(s) { return String(s || '').replace(/[^0-9]/g, ''); }
  // 선지급 완료 (2026-12-27 담임목사: "선지급 된 내역이 있을 수 있습니다. 선지급 완료를 체크할 수 있도록")
  //   이미 드린 줄. 지출 · 집행률 · 결의서 합계에는 그대로 들어가고, 받는 분께 이체할 금액과 송금 안내에서만 빠진다.
  //   마이너스 줄에는 쓰지 않는다(그 줄이 이미 빼는 줄이다). 마이너스 줄은 그 받는 분의 이체할 금액에서 뺀다.
  function isPre(r) { return !!r.prepaid && (Number(r.amount) || 0) > 0; }
  function preBox(attr, r) {
    return ' <label class="wk-rp" data-prel' + ((Number(r.amount) || 0) < 0 ? ' hidden' : '') + ' title="이미 드린 돈이면 켭니다. 지출과 집행률에는 남고, 이체할 금액에서만 빠집니다"><input type="checkbox" ' + attr + (r.prepaid ? ' checked' : '') + '> 선지급 완료</label>';
  }
  // 받는 분마다: total = 결의서 금액의 합, pre = 선지급한 금액, sum = 이체할 금액(total - pre), twice = 선지급 표시와 같은 금액의 마이너스 줄이 함께 있음
  function payGroups(rows) {
    var by = {}, out = [];
    (rows || []).forEach(function (r) {
      var amt = Number(r.amount) || 0; if (!amt) return;
      var on = /^o:/.test(r.src || '');
      var name = nrm(on ? (r.payHolder || r.who || r.note) : r.note);
      var b = (name && bookState.find) ? bookState.find(bookState.list, name) : null;
      var key = b ? b.name : name;
      var g = by[key]; if (!g) { g = by[key] = { name: key, n: 0, sum: 0, pre: 0, total: 0, items: [], accts: [] }; out.push(g); }
      g.n++; g.total += amt; if (isPre(r)) g.pre += amt; else g.sum += amt; g.items.push(r);
      var a = (on && r.payBank && dig(r.payAcct)) ? { bank: r.payBank, no: r.payAcct, holder: r.payHolder || '' } : (b ? { bank: b.bank, no: b.account_no, holder: b.holder || '' } : null);
      if (a && !g.accts.some(function (x) { return dig(x.no) === dig(a.no); })) g.accts.push(a);
    });
    out.forEach(function (g) {
      g.twice = g.items.some(function (r) { return isPre(r) && g.items.some(function (m) { return Number(m.amount) === -Number(r.amount); }); });
    });
    return out;
  }
  // 재정부장 송금 안내로 보낼 줄: 선지급한 줄은 빼고, 마이너스 줄은 같은 받는 분의 줄에서 던다(같은 금액 줄 먼저 → 같은 항 → 큰 금액).
  //   안내는 0원보다 큰 줄만 받으므로 마이너스 줄을 그대로 보낼 수 없다. 그래서 받는 분별 이체할 금액과 안내 합계가 늘 같다.
  function transferPlan(rows) {
    var held = [], left = new Map();
    payGroups(rows).forEach(function (g) {
      var pos = [];
      g.items.forEach(function (r) {
        if (Number(r.amount) < 0) return;
        if (isPre(r)) { held.push({ r: r, why: '선지급 완료' }); return; }
        pos.push({ r: r, left: Number(r.amount) });
      });
      g.items.forEach(function (m) {
        var cut = -Number(m.amount); if (cut <= 0) return;
        var exact = pos.filter(function (p) { return p.left === cut; });
        var order = exact.length ? [exact.filter(function (p) { return p.r.hang === m.hang; })[0] || exact[0]]
          : pos.slice().sort(function (a, b) { return ((b.r.hang === m.hang) - (a.r.hang === m.hang)) || (b.left - a.left); });
        order.forEach(function (p) { var c = Math.min(cut, p.left); p.left -= c; cut -= c; });
      });
      pos.forEach(function (p) { left.set(p.r, p.left); if (!p.left) held.push({ r: p.r, why: '마이너스 줄로 뺌' }); });
    });
    var send = rows.filter(function (r) { return left.get(r) > 0; }).map(function (r) {
      var v = left.get(r), full = Number(r.amount); if (v === full) return r;
      var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; });
      o.k = rowKey(r); o.amount = v; o.text = (r.text || r.hang || '') + ' (' + full.toLocaleString('ko-KR') + '원에서 ' + (full - v).toLocaleString('ko-KR') + '원 뺌)';
      return o;
    });
    return { send: send, held: held };
  }
  function acctText(a) { return a.bank + ' ' + a.no + (a.holder ? ' (예금주 ' + a.holder + ')' : ''); }
  // 영수증은 청원자와 재정 담당자만 — 저장소 워커의 서명 주소로 바꿔서 보인다(js/upload.js)
  function signRows(rows) { return (window.ChurchUpload && window.ChurchUpload.signReceiptRows) ? window.ChurchUpload.signReceiptRows(rows).catch(function () { return rows; }) : Promise.resolve(rows); }
  // 온라인 청원 읽기(표가 아직 없으면 빈 목록)
  function loadOnline(X, sun) {
    if (!X.call) return Promise.resolve({ approved: [], pending: [] });
    return X.call('listPetitions', { sunday: sun }).then(function (r) { return signRows(r.rows || []); }).then(function (all) {
      return {
        // 2026-11-24 담임목사: 확인할 필요 없이 결의서에 자동으로 → 올라온(submitted) 청원도 결의서에 들어간 것으로 본다
        approved: all.filter(function (p) { return (p.status === 'approved' || p.status === 'submitted') && p.week_sunday === sun; }),
        pending: [],
        week: all.filter(function (p) { return p.week_sunday === sun && p.status !== 'cancelled'; }),
        // 다른 주 결의서로 간 청원 중 아직 끝나지 않은 것(확인 대기 · 확인됨-지급 전) — 4주 · 5주 상관없이 금주 청구 내역에 보인다
        open: all.filter(function (p) { return p.week_sunday !== sun && (p.status === 'submitted' || (p.status === 'approved' && !p.paid_at)); })
      };
    }).catch(function () { return { approved: [], pending: [], missing: true }; });
  }

  // ── 예산 집행률: (회계연도 시작 ~ 이 주 전날 장부 지출 + 이 결의서 금액) ÷ 연 예산 ──
  // 같은 이름의 항이 여러 관에 있을 수 있다(예: 목회비·휴가비의 '원로목사') → 관이 맞는 줄을 먼저 고른다
  function budgetOf(X, hang, gwan) {
    var B = X.M.budget || [], gname = {};
    B.forEach(function (r) { var c = String(r['계정코드'] || ''); if (c.slice(-4) === '0000') gname[c.slice(0, 3)] = r['계정이름']; });
    var hits = B.filter(function (r) { return String(r['구분']) === '지출' && r['계정이름'] === hang && String(r['계정코드'] || '').slice(-4) !== '0000'; });
    var b = (gwan && hits.filter(function (r) { return gname[String(r['계정코드']).slice(0, 3)] === gwan; })[0]) || hits[0];
    return b ? (Number(b['예산']) || 0) : null;
  }
  function spentBefore(X, fyR, hang, before) {
    var t = 0;
    (X.M.vouchers || []).forEach(function (v) { var d = X.fmtD(v['일자']); if (String(v['구분']) !== '수입' && v['계정'] === hang && d >= fyR.from && d < before) t += Number(v['금액']) || 0; });
    return t;
  }
  function rates(X, fyR, rows) {
    var from = state.sunday, by = {};
    rows.forEach(function (r) {
      if (!r.hang) return;
      var o = by[r.hang] = by[r.hang] || { budget: budgetOf(X, r.hang, r.gwan), spent: spentBefore(X, fyR, r.hang, from), pet: 0 };
      o.pet += Number(r.amount) || 0;
    });
    Object.keys(by).forEach(function (k) { var o = by[k]; o.rate = o.budget ? (o.spent + o.pet) / o.budget * 100 : null; });
    return by;
  }
  function pct(v) { return v == null ? '—' : (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + '%'; }

  // ── 예산 계정 목록(관 → 항) ──
  function expenseTree(X) {
    // 결의서에서 고르는 관 · 항: 그 회기 예산이 있는 계정만(직접 적으면 다른 계정도 됨)
    var all = (X.M.budget || []).filter(function (b) { return String(b['구분']) === '지출' && (String(b['계정코드']).slice(-4) === '0000' || Number(b['예산']) > 0); });
    var gs = all.filter(function (b) { return String(b['계정코드']).slice(-4) === '0000'; }).sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); });
    return gs.map(function (g) {
      var p = String(g['계정코드']).slice(0, 3);
      return { name: g['계정이름'], items: all.filter(function (b) { var c = String(b['계정코드']); return c.slice(0, 3) === p && c.slice(-4) !== '0000'; }).sort(function (a, b) { return String(a['계정코드']).localeCompare(String(b['계정코드'])); }).map(function (b) { return b['계정이름']; }) };
    });
  }
  function datalists(X, esc) {
    var tr = expenseTree(X), allH = [];
    var h = '<datalist id="wkGwanList">' + tr.map(function (g) { return '<option value="' + esc(g.name) + '">'; }).join('') + '</datalist>';
    tr.forEach(function (g, i) { h += '<datalist id="wkH' + i + '">' + g.items.map(function (n) { allH.push(n); return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>'; });
    h += '<datalist id="wkHall">' + allH.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>';
    return { html: h, tree: tr };
  }
  function hangListId(tree, gwan) { for (var i = 0; i < tree.length; i++) if (tree[i].name === gwan) return 'wkH' + i; return 'wkHall'; }
  function gwanOf(tree, hang) { for (var i = 0; i < tree.length; i++) if (tree[i].items.indexOf(hang) >= 0) return tree[i].name; return ''; }

  // ── 결의서 작성 화면 ──
  function editor(box, X, fyR, online, preview, reload) {
    var won = X.won, esc = X.esc, sun = state.sunday;
    var rows = draftRows(X, sun), dl = datalists(X, esc);
    var savedRaw = (X.M.settings || {})['petition_' + sun], savedAt = '';
    try { savedAt = savedRaw ? (JSON.parse(savedRaw).at || '') : ''; } catch (e) { savedAt = ''; }
    // 직접 쓴 줄의 영수증 (2026-12-06 담임목사: "직접 지출결의서를 작성하는데 영수증 첨부하는 곳이 없습니다")
    //   청원 영수증과 같은 곳(fin-receipts, 청원자 · 재정 담당자만 보는 서명 주소)에 올리고, 주소는 그 줄에 담아 결의서와 함께 저장한다.
    function rcptCell(r, i) {
      var list = r.receipts || [];
      return '<div class="wk-rc-l">' + list.map(function (u, j) {
        var pdf = /\.pdf(\?|$)/i.test(u);
        return '<span class="wk-rc-chip"><a href="' + esc(rsig(u)) + '" target="_blank" rel="noopener">' + (pdf ? 'PDF' : '영수증') + ' ' + (j + 1) + '</a><button class="wk-x" data-rdel="' + i + ':' + j + '" title="이 영수증 떼기">✕</button></span>';
      }).join('') +
        '<label class="wk-rc-add" title="영수증 사진이나 PDF를 붙입니다">📎 영수증 붙이기<input type="file" accept="image/*,application/pdf" multiple data-rup="' + i + '" hidden></label>' +
        (list.length ? ' <label class="wk-rp" title="끄면 이 줄의 영수증은 인쇄하지 않습니다"><input type="checkbox" data-rnp="' + i + '"' + (r.noRcpt ? '' : ' checked') + '> 영수증 인쇄</label>' : '') + preBox('data-pre="' + i + '"', r) +
        '</div>';
    }
    function rowHTML(r, i) {
      var ro = String(r.src || '').indexOf('o:') === 0;
      if (ro) return '';
      return '<tr data-i="' + i + '" data-key="' + esc(rowKey(r)) + '">' + mvCell() +
        '<td><input data-k="gwan" list="wkGwanList" value="' + esc(r.gwan) + '"></td>' +
        '<td><input data-k="hang" list="' + hangListId(dl.tree, r.gwan) + '" value="' + esc(r.hang) + '"></td>' +
        '<td><input data-k="text" value="' + esc(r.text) + '">' + rcptCell(r, i) + '<div class="wk-chg" data-chg="' + esc(rowKey(r)) + '"></div></td>' +
        '<td><input data-k="amount" class="n" inputmode="numeric" value="' + (r.amount ? won(r.amount) : '') + '"></td>' +
        '<td><input data-k="note" value="' + esc(r.note) + '"></td>' +
        '<td class="rate" data-h="' + esc(r.hang) + '"></td>' +
        '<td style="white-space:nowrap"><button class="wk-x wk-nx" data-nextrow="' + i + '" title="이 줄을 다음 주 결의서로 넘기기" aria-label="다음 주로"><svg viewBox="0 0 10 12" width="12" height="14" aria-hidden="true"><path d="M1 1.2 9 6 1 10.8Z" fill="currentColor"/></svg></button><button class="wk-x" data-del="' + i + '" title="이 줄 지우기">✕</button></td></tr>';
    }
    function mvCell() { return '<td class="wk-mv"><span class="wk-drag" title="끌어서 순서 바꾸기">⋮⋮</span><button class="wk-ud" data-up="1" title="위로">▲</button><button class="wk-ud" data-dn="1" title="아래로">▼</button></td>'; }
    var onlHTML = {};
    (online.approved || []).forEach(function (p) {
      var e = onlRow(X, sun, p);   // 재정부가 고칠 수 있다(청원 원래 내용은 그대로 두고 이 결의서에만)
      onlHTML['o:' + p.id] = '<tr class="onl" data-o="' + p.id + '" data-key="o:' + p.id + '">' + mvCell() +
        '<td><input data-k="gwan" list="wkGwanList" value="' + esc(e.gwan) + '"></td>' +
        '<td><input data-k="hang" list="' + hangListId(dl.tree, e.gwan) + '" value="' + esc(e.hang) + '"></td>' +
        '<td><input data-k="text" value="' + esc(e.text) + '"><div style="margin-top:3px"><span class="tag">온라인 청원 · ' + esc(p.dept || '') + '</span>' + (e.edited ? ' <span class="tag" title="청원 원래 내용: ' + esc((p.hang || '') + ' · ' + (p.item || '') + ' · ' + won(p.amount) + '원') + '">고침</span>' : '') + (p.paid_at ? ' <span class="tag">지급 완료</span>' : '') + rcpLinks(p, esc) +
        ((p.receipts || []).length ? ' <label class="wk-rp" title="끄면 이 청원의 영수증은 인쇄하지 않습니다"><input type="checkbox" data-rp="' + p.id + '"' + (e.noRcpt ? '' : ' checked') + '> 영수증 인쇄</label>' : '') + preBox('data-preo="' + p.id + '"', e) + '</div>' + payLine(p, esc) +
        (e.edited ? '<div class="wk-chg0">청원 원래: ' + esc([p.gwan, p.hang, p.item].filter(function (v) { return v; }).join(' · ')) + ' · ' + won(p.amount) + '원</div>' : '') +
        '<div class="wk-chg" data-chg="o:' + p.id + '"></div></td>' +
        '<td><input data-k="amount" class="n" inputmode="numeric" value="' + (e.amount ? won(e.amount) : '') + '"></td>' +
        '<td><input data-k="note" value="' + esc(e.note) + '"></td><td class="rate" data-h="' + esc(e.hang) + '"></td><td style="white-space:nowrap">' + (p.paid_at ? '' : '<button class="wk-x wk-nx" data-next="' + p.id + '" title="이 청원을 다음 주 결의서로 넘기기(영수증 · 고친 내용 함께)" aria-label="다음 주로"><svg viewBox="0 0 10 12" width="12" height="14" aria-hidden="true"><path d="M1 1.2 9 6 1 10.8Z" fill="currentColor"/></svg></button><button class="wk-x" data-drop="' + p.id + '" title="이 청원을 결의서에서 빼기">✕</button>') + '</td></tr>';
    });
    // 직접 · 정기 줄과 온라인 청원을 정한 순서대로 섞어 그린다
    var bodyRows = sortByOrder(rows.map(function (r, i) { return { k: rowKey(r), h: rowHTML(r, i) }; })
      .concat(Object.keys(onlHTML).map(function (k) { return { k: k, h: onlHTML[k] }; })), ordOf(X, sun), function (o) { return o.k; })
      .map(function (o) { return o.h; }).join('');
    var pend = (online.pending || []).map(function (p) {
      return '<div class="wk-pend"><div><b>' + esc(p.dept || '') + '</b> · ' + esc(p.requester_name || '') + ' · ' + esc(p.hang || '') + ' · ' + esc(p.item || '') + ' · <b>' + won(p.amount) + '원</b>' +
        ' <span class="tag">' + esc(weekName(p.week_sunday)) + ' 결의서로</span>' + rcpLinks(p, esc) + payLine(p, esc) + (p.memo ? '<div class="memo">' + esc(p.memo) + '</div>' : '') + '</div>' +
        '<div><button class="btn btn-solid" data-ok="' + p.id + '">확인</button> <button class="btn btn-line" data-no="' + p.id + '">돌려보냄</button></div></div>';
    }).join('');
    var fyNow = Number(X.fy()), hasReg = getClaims(X).some(function (c) { return isReg(c) && Number(c.fy) === fyNow; });
    box.innerHTML = dl.html +
      (hasReg ? '' : '<div class="wk-pends">' + fyNow + '년도 정기 지출이 아직 없습니다. 지난 회기의 정기 지출을 이월하거나 새로 등록하세요. <button class="btn btn-line" data-goto="regular" style="padding:3px 10px;font-size:.8rem;margin-left:6px">정기 지출 등록 · 이월</button></div>') +
      '<div class="fin-card wk-pe"><div class="wk-pe-h"><b>지출결의서 작성 · ' + dt(sun).getFullYear() + '년 ' + weekName(sun) + '</b>' +
      '<span><button class="btn btn-solid" data-savenow style="padding:3px 14px;font-size:.84rem;margin-right:6px" title="고친 내용을 지금 바로 저장합니다">저장하기</button><button class="btn btn-line" id="wkHistBtn" style="padding:2px 10px;font-size:.78rem;margin-right:8px" title="이 결의서를 누가 언제 어떻게 고쳤는지">고친 기록</button><span class="wk-st">' + (savedAt ? '저장됨 ' + esc(savedAt) : '정기 청구로 채운 상태 — 고치면 저절로 저장됩니다') + '</span></span></div>' +
      (pend ? '<div class="wk-pends"><b>확인 기다리는 청원 ' + online.pending.length + '건</b> — 확인하면 그 주 결의서에 들어갑니다. <button class="btn btn-line" data-goto="claims" style="padding:3px 10px;font-size:.8rem;margin-left:6px">금주 청구 내역에서 보기</button></div>' : '') +
      (online.missing ? '<p class="wk-note">온라인 청원 표가 아직 없습니다(데이터베이스 준비 전). 정기 청구와 직접 적은 줄만 나옵니다.</p>' : '') +
      '<div style="overflow:auto"><table class="fin-table wk-pet-ed"><thead><tr><th style="width:58px" title="끌거나 ▲▼ 로 순서 바꾸기">순서</th><th style="width:120px">관</th><th style="width:170px">항(예산 계정)</th><th>지출내역</th><th style="width:110px" class="num">금액</th><th style="width:120px">비고</th><th style="width:150px">예산 집행률</th><th style="width:34px"></th></tr></thead><tbody>' +
      bodyRows + '</tbody><tfoot><tr><td colspan="4" style="text-align:right"><b>합계</b></td><td class="num"><b id="wkPetSum"></b></td><td colspan="3"></td></tr></tfoot></table></div>' +
      '<div class="wk-rm" id="wkPetRm"></div>' +
      '<div class="wk-pg" id="wkPayG"></div>' +
      '<div class="wk-pe-b"><button class="btn btn-line" id="wkAdd">+ 줄 더하기</button><button class="btn btn-line" id="wkRefill">정기 청구로 다시 채우기</button>' +
      '<button class="btn btn-solid" data-savenow title="고친 내용을 지금 바로 저장합니다">저장하기</button>' +
      (chairSeal(X) ? '' : '<span class="wk-note" style="margin:0;color:#C62828">당회장 도장 그림이 아직 없습니다 — 재정관리 ▸ 설정 ▸ 「당회장 도장」에서 올려 주세요.</span>') +
      '<span class="wk-note" style="margin:0">관·항은 2027 예산 계정에서 고릅니다. 집행률 = (회계연도 장부 지출 + 이 결의서) ÷ 연 예산. 고친 내용은 저절로 저장되고, 「저장하기」를 누르면 바로 저장합니다.</span></div></div>';

    function refreshRates() {
      var all = petRows(X, online), rt = rates(X, fyR, all), sum = 0;
      all.forEach(function (r) { sum += Number(r.amount) || 0; });
      box.querySelector('#wkPetSum').textContent = won(sum);
      Array.prototype.forEach.call(box.querySelectorAll('td.rate'), function (td) {
        var o = rt[td.getAttribute('data-h')];
        if (!td.getAttribute('data-h')) { td.innerHTML = ''; return; }
        if (!o || o.budget == null) { td.innerHTML = '<span class="wk-rt none">예산 없음</span>'; return; }
        var w = Math.min(100, o.rate || 0);
        td.innerHTML = '<span class="wk-rt' + (o.rate > 100 ? ' over' : '') + '"><i style="width:' + w + '%"></i><b>' + pct(o.rate) + '</b></span><small>' + won(o.spent + o.pet) + ' / ' + won(o.budget) + '</small>';
      });
      // 받는 분별 지급 합계(계좌와 함께) — 금액 · 비고를 고치면 바로 따라 바뀐다
      var pg = box.querySelector('#wkPayG'), gs = payGroups(all), send = 0, pre = 0;
      gs.forEach(function (g) { send += g.sum; pre += g.pre; });
      if (pg) pg.innerHTML = !gs.length ? '' :
        '<div class="wk-pg-h"><b>받는 분별 지급 합계</b><span>비고에 적은 이름으로 묶습니다. 계좌는 청원 계좌 · 「받는 사람 계좌」 장부에서 찾습니다. 「선지급 완료」 줄은 이체할 금액에서 뺍니다.</span></div>' +
        '<div style="overflow:auto"><table class="fin-table"><thead><tr><th style="width:150px">받는 분</th><th>내역</th><th style="width:130px" class="num">이체할 금액</th><th style="width:270px">계좌</th></tr></thead><tbody>' +
        gs.map(function (g) {
          return '<tr><td><b>' + (g.name ? esc(g.name) : '<span class="none">받는 분을 적지 않음</span>') + '</b> <small>' + g.n + '건</small></td>' +
            '<td class="it">' + g.items.map(function (r) { return esc(r.text || r.hang || '') + ' ' + won(r.amount) + (isPre(r) ? ' (선지급 완료)' : ''); }).join(' · ') +
              (g.twice ? '<div class="none">같은 금액이 「선지급 완료」 표시와 마이너스 줄로 두 번 빠졌습니다. 둘 가운데 하나만 남겨 주세요.</div>' : '') + '</td>' +
            '<td class="num"><b>' + won(g.sum) + '</b>' + (g.pre ? '<br><small>선지급 ' + won(g.pre) + ' 뺌</small>' : '') + '</td>' +
            '<td>' + (g.accts.length ? g.accts.map(function (a) { return esc(acctText(a)); }).join('<br>') : '<span class="none">계좌 없음</span>') + '</td></tr>';
        }).join('') +
        '</tbody><tfoot><tr><td colspan="2" style="text-align:right"><b>' + (pre ? '이체할 금액 합계 (결의서 ' + won(sum) + ' − 선지급 ' + won(pre) + ')' : '합계') + '</b></td><td class="num"><b>' + won(send) + '</b></td><td></td></tr></tfoot></table></div>';
    }
    // 고치면 잠시 뒤 저절로 저장한다(저장 단추 없음). 같은 box 를 다시 그려도 이벤트는 한 번만 붙인다.
    var ctx = box._wk = { rows: rows, sun: sun, X: X, dl: dl, refreshRates: refreshRates, preview: preview,
      rerender: function () { editor(box, X, fyR, online, preview, reload); }, reload: reload };
    paintHist(box, X, sun, online);
    var hb = box.querySelector('#wkHistBtn'); if (hb) hb.onclick = function () { histDialog(X, sun, online); };
    // 「저장하기」(2026-12-25 담임목사: "저장하기 버튼이 없습니다") — 저절로 저장은 그대로 두고, 누르면 기다리지 않고 바로 저장한다
    Array.prototype.forEach.call(box.querySelectorAll('[data-savenow]'), function (sb) {
      sb.onclick = function () {
        var all = box.querySelectorAll('[data-savenow]');
        Array.prototype.forEach.call(all, function (x) { x.disabled = true; });
        saveNow(box).then(function (ok) {
          Array.prototype.forEach.call(box.querySelectorAll('[data-savenow]'), function (x) { x.disabled = false; });
          if (ok === false) return;
          var now = box.querySelector('[data-savenow]'); if (!now) return;
          Array.prototype.forEach.call(box.querySelectorAll('[data-savenow]'), function (x) { x.textContent = ok === 'same' ? '저장되어 있습니다' : '저장했습니다'; });
          setTimeout(function () { Array.prototype.forEach.call(box.querySelectorAll('[data-savenow]'), function (x) { x.textContent = '저장하기'; }); }, 1600);
        });
      };
    });
    if (!box._wkBound) {
      box._wkBound = true;
      box.addEventListener('input', function (e) {
        var c = box._wk, inp = e.target, tr = inp.closest && inp.closest('tr[data-i],tr[data-o]'); if (!tr) return;
        var k = inp.getAttribute('data-k'), oid = tr.getAttribute('data-o'), r;
        if (!k) return;
        if (oid) { var ov = ovrOf(c.X, c.sun); r = ov[oid] = ov[oid] || {}; if (r.gwan == null) { var cur = {}; Array.prototype.forEach.call(tr.querySelectorAll('[data-k]'), function (x) { cur[x.getAttribute('data-k')] = x.value; }); r.gwan = cur.gwan; r.hang = cur.hang; r.text = cur.text; r.note = cur.note; r.amount = Number(String(cur.amount).replace(/[^\d-]/g, '')) || 0; } }
        else r = c.rows[Number(tr.getAttribute('data-i'))];
        if (!r || !k) return;
        if (k === 'amount') { r.amount = Number(String(inp.value).replace(/[^\d-]/g, '')) || 0; var pl = tr.querySelector('[data-prel]'); if (pl) pl.hidden = r.amount < 0; }
        else r[k] = inp.value;
        if (k === 'gwan') tr.querySelector('[data-k=hang]').setAttribute('list', hangListId(c.dl.tree, r.gwan));
        if (k === 'hang') {
          tr.querySelector('td.rate').setAttribute('data-h', r.hang);
          if (!r.gwan) { var g = gwanOf(c.dl.tree, r.hang); if (g) { r.gwan = g; tr.querySelector('[data-k=gwan]').value = g; } }
        }
        c.refreshRates(); clearTimeout(box._wkPv); box._wkPv = setTimeout(c.preview, 250);
        autoSave(box, 800);
      });
      box.addEventListener('change', function (e) {   // 직접 쓴 줄: 영수증 올리기 · 인쇄 켜고 끄기
        var t0 = e.target, c0 = box._wk; if (!c0) return;
        if (t0.getAttribute && t0.getAttribute('data-rup') != null) {
          var ri = Number(t0.getAttribute('data-rup')), row = c0.rows[ri], files = [].slice.call(t0.files || []);
          if (!row || !files.length) return;
          if (!(window.ChurchUpload && window.ChurchUpload.isReady && window.ChurchUpload.isReady())) { alert('영수증을 올릴 수 없습니다(파일 서버 준비 전). 잠시 뒤 다시 해 주세요.'); return; }
          var lab = t0.closest('label'); if (lab) lab.firstChild.textContent = '올리는 중… ';
          files.reduce(function (pr, f) {
            return pr.then(function () { return window.ChurchUpload.upload(f, { folder: 'fin-receipts', compress: true }).then(function (up) { (row.receipts = row.receipts || []).push(up.url); }); });
          }, Promise.resolve()).then(function () {
            autoSave(box, 0); c0.rerender(); c0.preview();
          }).catch(function (er) { alert('영수증을 올리지 못했습니다: ' + er.message); c0.rerender(); });
          return;
        }
        if (t0.getAttribute && t0.getAttribute('data-rnp') != null) {
          var r2 = c0.rows[Number(t0.getAttribute('data-rnp'))]; if (!r2) return;
          if (t0.checked) delete r2.noRcpt; else r2.noRcpt = true;
          autoSave(box, 0); c0.preview();
          return;
        }
      });
      box.addEventListener('change', function (e) {   // 선지급 완료 켜고 끄기(직접 · 정기 줄 = data-pre, 온라인 청원 = data-preo)
        var t = e.target, i = t.getAttribute && t.getAttribute('data-pre'), oid = t.getAttribute && t.getAttribute('data-preo'), c = box._wk;
        if (!c || (i == null && !oid)) return;
        if (oid) {
          var ov = ovrOf(c.X, c.sun), v = ov[oid] = ov[oid] || {};
          if (t.checked) v.prepaid = true; else delete v.prepaid;
          if (!Object.keys(v).length) delete ov[oid];
        } else { var r = c.rows[Number(i)]; if (!r) return; if (t.checked) r.prepaid = true; else delete r.prepaid; }
        c.refreshRates(); c.preview(); autoSave(box, 0);
      });
      box.addEventListener('change', function (e) {   // 영수증 인쇄 켜고 끄기
        var t = e.target, id = t.getAttribute && t.getAttribute('data-rp'); if (!id) return;
        var c = box._wk, ov = ovrOf(c.X, c.sun); ov[id] = ov[id] || {};
        if (t.checked) delete ov[id].noRcpt; else ov[id].noRcpt = true;
        if (!Object.keys(ov[id]).length) delete ov[id];
        autoSave(box, 0); c.preview();
      });
      box.addEventListener('focusout', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-k') === 'amount') { var v = Number(String(e.target.value).replace(/[^\d-]/g, '')) || 0; e.target.value = v ? box._wk.X.won(v) : ''; } });
      // ▲▼ 단추
      box.addEventListener('click', function (e) {
        var t = e.target, up = t.getAttribute && t.getAttribute('data-up'), dn = t.getAttribute && t.getAttribute('data-dn');
        if (!up && !dn) return;
        var tr = t.closest('tr[data-key]'); if (!tr) return;
        var sib = up ? tr.previousElementSibling : tr.nextElementSibling;
        if (!sib || !sib.hasAttribute('data-key')) return;
        if (up) tr.parentNode.insertBefore(tr, sib); else tr.parentNode.insertBefore(sib, tr);
        orderFromDom(box);
      });
      // 끌기: 마우스 · 손가락 모두(Pointer Events). 손잡이(⋮⋮)를 잡고 위아래로.
      box.addEventListener('pointerdown', function (e) {
        var h = e.target.closest && e.target.closest('.wk-drag'); if (!h) return;
        var tr = h.closest('tr[data-key]'); if (!tr) return;
        e.preventDefault();
        var tbody = tr.parentNode, moved = false;
        tr.classList.add('wk-dragging');
        try { h.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
        function move(ev) {
          var y = ev.clientY, rowsNow = Array.prototype.filter.call(tbody.children, function (x) { return x !== tr && x.hasAttribute('data-key'); });
          var before = null;
          for (var i = 0; i < rowsNow.length; i++) { var rc = rowsNow[i].getBoundingClientRect(); if (y < rc.top + rc.height / 2) { before = rowsNow[i]; break; } }
          if (before) { if (tr.nextElementSibling !== before) { tbody.insertBefore(tr, before); moved = true; } }
          else if (rowsNow.length && tbody.lastElementChild !== tr) { rowsNow[rowsNow.length - 1].after(tr); moved = true; }
        }
        function up() {
          h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
          tr.classList.remove('wk-dragging');
          if (moved) orderFromDom(box);
        }
        h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
      });
      box.addEventListener('click', function (e) {
        var c = box._wk, t = e.target;
        if (t.getAttribute('data-del') != null) { c.rows.splice(Number(t.getAttribute('data-del')), 1); autoSave(box, 0); c.rerender(); c.preview(); }
        else if (t.getAttribute('data-rdel') != null) {
          var pr = t.getAttribute('data-rdel').split(':'), rr = c.rows[Number(pr[0])];
          if (!rr || !confirm('이 영수증을 이 줄에서 뗄까요?')) return;
          rr.receipts.splice(Number(pr[1]), 1); if (!rr.receipts.length) { delete rr.receipts; delete rr.noRcpt; }
          autoSave(box, 0); c.rerender(); c.preview();
        }
        // 다음 주로 넘기기 (2026-12-06 담임목사: "다음 주로 넘길 수 있는 기능이 있어야 합니다. 이번 주는 지출이 끝났습니다.")
        else if (t.getAttribute('data-nextrow') != null) {
          var ri = Number(t.getAttribute('data-nextrow')), row = c.rows[ri], nx = addDays(c.sun, 7);
          if (!row) return;
          if (!confirm('「' + (row.text || row.hang || '이 줄') + '」 ' + c.X.won(row.amount) + '원을 다음 주(' + weekName(nx) + ', ' + nx + ') 결의서로 넘길까요?')) return;
          var copy = JSON.parse(JSON.stringify(row)); delete copy.k;
          flushSave(box);
          addToWeek(c.X, nx, { row: copy }).then(function () {
            c.rows.splice(ri, 1); autoSave(box, 0); c.rerender(); c.preview();
          }).catch(function (er) { alert('넘기지 못했습니다: ' + er.message); });
        }
        else if (t.getAttribute('data-next')) {
          var pid = t.getAttribute('data-next'), nx2 = addDays(c.sun, 7);
          if (!confirm('이 청원을 다음 주(' + weekName(nx2) + ', ' + nx2 + ') 결의서로 넘길까요? 영수증과 여기서 고친 내용도 함께 넘어갑니다.')) return;
          flushSave(box);
          var ov = ovrOf(c.X, c.sun), mine = ov[pid];
          c.X.call('movePetition', { id: pid, week: nx2 }).then(function () {
            if (!mine) return;
            delete ov[pid];
            autoSave(box, 0); return addToWeek(c.X, nx2, { overId: pid, over: mine });   // 이 주 저장은 한 번에 하나씩(자동 저장 줄을 탄다)
          }).then(c.reload).catch(function (er) { alert('넘기지 못했습니다: ' + er.message); });
        }
        else if (t.getAttribute('data-ok')) review(t.getAttribute('data-ok'), 'approved');
        else if (t.getAttribute('data-no')) { var why = prompt('돌려보내는 까닭을 적어 주세요(부장에게 보입니다).', ''); if (why != null) review(t.getAttribute('data-no'), 'rejected', why); }
        else if (t.getAttribute('data-drop')) { var why2 = prompt('이 청원을 결의서에서 뺄까요? 까닭을 적어 주세요(청원자에게 「결의서에서 뺌」으로 보입니다. 비워 둬도 됩니다).', ''); if (why2 != null) review(t.getAttribute('data-drop'), 'rejected', why2); }
        function review(id, status, why) {
          flushSave(box);
          c.X.call('reviewPetition', { id: id, status: status, note: why || '' }).then(c.reload).catch(function (er) { alert('바꾸지 못했습니다: ' + er.message); });
        }
      });
      window.addEventListener('pagehide', function () { flushSave(box); });
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushSave(box); });
    }
    box.querySelector('#wkAdd').onclick = function () { rows.push({ gwan: '', hang: '', text: '', amount: 0, note: '', src: 'm' }); autoSave(box, 0); ctx.rerender(); var ins = box.querySelectorAll('tr[data-i] [data-k=gwan]'); if (ins.length) ins[ins.length - 1].focus(); };
    box.querySelector('#wkRefill').onclick = function () {
      if (!confirm('이 주 결의서를 정기 청구 목록으로 다시 채울까요? 직접 적은 줄은 남깁니다. 있던 줄은 정한 순서를 지키고, 새 줄만 맨 아래에 붙습니다.')) return;
      // 정기 줄은 같은 청구(src)면 제자리에서 내용만 새로, 목록에서 빠진 정기 줄은 뺀다. 새 정기 줄은 맨 아래(순서에 없으므로).
      var fresh = autoRows(X, sun), bySrc = {};
      fresh.forEach(function (r) { bySrc[r.src] = r; });
      var next = [];
      rows.forEach(function (r) {
        if (r.src === 'm' || String(r.src || '').indexOf('c:') !== 0) { next.push(r); return; }
        var f = bySrc[r.src]; if (!f) return;
        f.k = rowKey(r); if (r.prepaid) f.prepaid = true; delete bySrc[r.src]; next.push(f);
      });
      fresh.forEach(function (r) { if (bySrc[r.src]) next.push(r); });
      state.pet[sun] = next;
      ctx.rerender(); autoSave(box, 0); preview();
    };
    refreshRates();
  }
  // 표에 보이는 순서를 이 주의 순서로 저장한다
  function orderFromDom(box) {
    var c = box._wk; if (!c) return;
    var keys = Array.prototype.map.call(box.querySelectorAll('.wk-pet-ed tbody tr[data-key]'), function (tr) { return tr.getAttribute('data-key'); });
    state.ord = state.ord || {}; state.ord[c.sun] = keys;
    // ▲▼ 를 잇달아 눌러도 한 번에 저장되게 잠깐 기다린다(2026-11-28: 바로바로 저장하다 저장끼리 부딪혀 순서가 되돌아가던 것)
    autoSave(box, 600); c.preview();
  }
  // ── 결의서 자동 저장 ──
  // =====================================================================
  //  결의서 고친 기록 (2026-12-13 담임목사: "수정을 하면 수정 한 로그 기록이 옆에 남아야 합니다. 누가 언제 수정 했는지")
  //   결의서는 저장할 때마다 DB 가 예전 값을 남긴다(app_settings_history, 20261125_1100 + 바로 고친 것도 20261213_1530 트리거).
  //   fin_setting_history 로 받아 차례로 견주어, 줄마다 「고침 · 시각 · 누가 · 항 시설관리비 → 비품비」를 그 줄 아래에 보인다.
  //   이력 한 줄 = 그분이 그 시각에 저장하기 「전」 값 → 다음 줄(또는 지금 값)이 저장한 「뒤」 값. 같은 분이 5분 안에 이어 고친 것은 한 번으로 묶인다.
  // =====================================================================
  var histCache = {};
  function petHist(X, sun) {
    var c = histCache[sun];
    if (c && Date.now() - c.t < 120000) return c.p;
    var p = X.call ? X.call('settingHistory', { key: 'petition_' + sun }).then(function (r) { return r || { ok: false }; }, function () { return { ok: false }; }) : Promise.resolve({ ok: false });
    histCache[sun] = { t: Date.now(), p: p };
    return p;
  }
  function forgetHist(sun) { delete histCache[sun]; }
  function hm(d) { var t = new Date(d); if (isNaN(t)) return String(d || '').slice(5, 16); function z(n) { return (n < 10 ? '0' : '') + n; } return z(t.getMonth() + 1) + '.' + z(t.getDate()) + ' ' + z(t.getHours()) + ':' + z(t.getMinutes()); }
  var HF = [['gwan', '관'], ['hang', '항'], ['text', '지출내역'], ['amount', '금액'], ['note', '비고'], ['prepaid', '선지급']];
  function histChanges(X, H, online) {
    var won = X.won, base = {}, out = { byKey: {}, removed: [], all: [] };
    ((online && (online.week || online.approved)) || []).forEach(function (p) { base[p.id] = p; });
    function parse(t) { try { var o = JSON.parse(t || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
    function fv(f, v) { return f === 'prepaid' ? (v ? '완료' : '아님') : f === 'amount' ? won(Number(String(v == null ? '' : v).replace(/[^\d-]/g, '')) || 0) + '원' : (v == null || String(v) === '' ? '(빈칸)' : String(v)); }
    function eff(ver, id) {
      var o = (ver.over || {})[id] || {}, p = base[id] || {};
      var d = { gwan: p.gwan || '', hang: p.hang || '', text: p.item || '', amount: Number(p.amount) || 0, note: (p.dept ? p.dept + ' ' : '') + (p.requester_name || '') };
      HF.forEach(function (f) { if (o[f[0]] != null) d[f[0]] = o[f[0]]; });
      return d;
    }
    function diff(x, y) { return HF.filter(function (f) { return fv(f[0], x[f[0]]) !== fv(f[0], y[f[0]]); }).map(function (f) { return f[1] + ' ' + fv(f[0], x[f[0]]) + ' → ' + fv(f[0], y[f[0]]); }); }
    var hist = H.hist || [], vers = hist.map(function (h) { return parse(h.old); });
    vers.push(parse(H.current && H.current.value));
    for (var i = 0; i < hist.length; i++) {
      var a = vers[i], b = vers[i + 1], who = hist[i].by || '', at = hist[i].at;
      var add = function (k, txt, lab) { var c = { at: at, by: who, txt: txt, lab: lab }; (out.byKey[k] = out.byKey[k] || []).push(c); out.all.push(c); };
      if (Array.isArray(a.rows) && Array.isArray(b.rows)) {
        var am = {}, bm = {};
        a.rows.forEach(function (r) { if (r && r.k) am[r.k] = r; });
        b.rows.forEach(function (r) { if (r && r.k) bm[r.k] = r; });
        Object.keys(bm).forEach(function (k) {
          var x = am[k], y = bm[k], lab = [y.hang, y.text].filter(function (v) { return v; }).join(' · ');
          if (!x) { add(k, '줄 더함 (' + fv('amount', y.amount) + ')', lab); return; }
          var d = diff(x, y); if (d.length) add(k, d.join(', '), lab);
        });
        Object.keys(am).forEach(function (k) {
          if (bm[k]) return;
          var x = am[k], c = { at: at, by: who, txt: '줄 지움 — ' + [x.hang, x.text, fv('amount', x.amount)].filter(function (v) { return v; }).join(' · '), lab: '' };
          out.removed.push(c); out.all.push(c);
        });
      }
      var ids = {}; Object.keys(a.over || {}).concat(Object.keys(b.over || {})).forEach(function (id) { ids[id] = 1; });
      Object.keys(ids).forEach(function (id) {
        var x = eff(a, id), y = eff(b, id), d = diff(x, y);
        if (d.length) add('o:' + id, d.join(', '), '온라인 청원 · ' + [y.hang, y.text].filter(function (v) { return v; }).join(' · '));
      });
    }
    return out;
  }
  function paintHist(box, X, sun, online) {
    petHist(X, sun).then(function (H) {
      if (!box.isConnected || !box._wk || box._wk.sun !== sun || !H || !H.ok) return;
      var esc = X.esc, ch = histChanges(X, H, online);
      Array.prototype.forEach.call(box.querySelectorAll('[data-chg]'), function (el) {
        var list = ch.byKey[el.getAttribute('data-chg')] || [];
        el.innerHTML = list.slice(-3).reverse().map(function (c) { return '<div>고침 ' + esc(hm(c.at)) + ' ' + esc(c.by) + ' · ' + esc(c.txt) + '</div>'; }).join('') +
          (list.length > 3 ? '<div>앞서 고친 ' + (list.length - 3) + '번은 위 「고친 기록」에서</div>' : '');
      });
      var rm = box.querySelector('#wkPetRm');
      if (rm) rm.innerHTML = ch.removed.map(function (c) { return '<div>' + esc(hm(c.at)) + ' ' + esc(c.by) + ' · ' + esc(c.txt) + '</div>'; }).join('');
    });
  }
  function histDialog(X, sun, online) {
    var esc = X.esc;
    petHist(X, sun).then(function (H) {
      var ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px';
      var body;
      if (!H || !H.ok) body = '<p style="margin:0;color:#898885">' + (H && H.missing ? '고친 기록을 읽는 함수가 아직 데이터베이스에 없습니다(SQL 20261213_1530 실행 전).' : '고친 기록을 읽지 못했습니다(재정 권한이 필요합니다).') + '</p>';
      else {
        var all = histChanges(X, H, online).all.slice().reverse();
        body = all.length ? '<table style="width:100%;border-collapse:collapse;font-size:.86rem"><thead><tr><th style="text-align:left;width:92px;border-bottom:1px solid #EEEDEA;padding:6px">언제</th><th style="text-align:left;width:90px;border-bottom:1px solid #EEEDEA;padding:6px">누가</th><th style="text-align:left;border-bottom:1px solid #EEEDEA;padding:6px">어느 줄 · 무엇을</th></tr></thead><tbody>' +
          all.map(function (c) { return '<tr><td style="padding:6px;border-bottom:1px solid #F2F1EE;vertical-align:top">' + esc(hm(c.at)) + '</td><td style="padding:6px;border-bottom:1px solid #F2F1EE;vertical-align:top">' + esc(c.by) + '</td><td style="padding:6px;border-bottom:1px solid #F2F1EE">' + (c.lab ? '<small style="color:#898885">' + esc(c.lab) + '</small><br>' : '') + '<span style="color:#A33A2A">' + esc(c.txt) + '</span></td></tr>'; }).join('') +
          '</tbody></table>' : '<p style="margin:0;color:#898885">아직 고친 기록이 없습니다.</p>';
      }
      ov.innerHTML = '<div class="fin-card" style="max-width:680px;width:100%;background:#fff;max-height:86vh;overflow:auto">' +
        '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b style="font-size:1.05rem">' + esc(dt(sun).getFullYear() + '년 ' + weekName(sun)) + ' 지출결의서 — 고친 기록</b><button class="btn btn-line" data-x style="margin-left:auto;padding:3px 12px">닫기</button></div>' +
        '<p style="margin:0 0 8px;font-size:.84rem;color:#898885">저장할 때마다 데이터베이스가 예전 내용을 남긴 것을 견주었습니다(최근 것이 위). 같은 분이 5분 안에 이어 고친 것은 한 번으로 묶입니다. 맨 처음 만든 분은 남지 않습니다.</p>' + body + '</div>';
      document.body.appendChild(ov);
      ov.addEventListener('click', function (e) { if (e.target === ov || (e.target.hasAttribute && e.target.hasAttribute('data-x'))) ov.remove(); });
    });
  }

  function autoSave(box, ms) {
    var c = box._wk; if (!c) return;
    box._wkDirty = { sun: c.sun, rows: c.rows, X: c.X, over: ovrOf(c.X, c.sun), order: ordOf(c.X, c.sun) };
    var st = box.querySelector('.wk-st'); if (st) st.textContent = '저장 중…';
    clearTimeout(box._wkSv); box._wkSv = setTimeout(function () { flushSave(box); }, ms);
  }
  // 같은 주의 저장은 한 번에 하나씩(2026-11-28). 앞 저장이 끝나기 전에 다음 저장이 나가면, 서버가 「남이 먼저 고쳤다」로 보고
  //   되돌려 버렸다(빠르게 ▲▼ 를 누를 때). 저장 중이면 기다렸다가, 끝나면 그동안 고친 최신 내용을 이어서 저장한다.
  var saving = {};
  // 지금 바로 저장(「저장하기」 단추 · 「지출에 적용하기」 앞). 끝나면 true(고친 것이 없어 쓰지 않았으면 'same'), 저장하지 못했으면 false.
  //   고친 것이 없고 화면이 저장본과 같으면 다시 쓰지 않는다(고친 기록에 빈 줄이 쌓이지 않게).
  function saveNow(box) {
    var c = box._wk; if (!c) return Promise.resolve(true);
    if (!box._wkDirty) {
      if (saving[c.sun]) return saving[c.sun].p;
      if (sameAsSaved(c.X, c.sun, c.rows)) return Promise.resolve('same');
      box._wkDirty = { sun: c.sun, rows: c.rows, X: c.X, over: ovrOf(c.X, c.sun), order: ordOf(c.X, c.sun) };
    }
    var st = box.querySelector('.wk-st'); if (st) st.textContent = '저장 중…';
    return flushSave(box);
  }
  function sameAsSaved(X, sun, rows) {
    try {
      var o = JSON.parse((X.M.settings || {})['petition_' + sun] || 'null');
      if (!o || !Array.isArray(o.rows)) return false;
      return JSON.stringify([o.rows, o.over || {}, o.order || []]) === JSON.stringify([rows, ovrOf(X, sun), ordOf(X, sun)]);
    } catch (e) { return false; }
  }
  // 돌려주는 약속: 이 저장(과 기다리던 다음 저장)이 끝나면 true, 저장하지 못했으면 false. 부르는 쪽은 안 받아도 된다.
  function flushSave(box) {
    clearTimeout(box._wkSv);
    var d = box._wkDirty;
    if (!d) { var cur = box._wk && saving[box._wk.sun]; return cur ? cur.p : Promise.resolve(true); }
    if (saving[d.sun]) { saving[d.sun].again = box; return saving[d.sun].p; }   // 고친 내용(_wkDirty)은 남겨 두고 앞 저장 뒤에
    box._wkDirty = null;
    var lock = saving[d.sun] = {};
    var at = d.X.today() + ' ' + new Date().toTimeString().slice(0, 5);
    function next() {
      delete saving[d.sun];
      var b = lock.again; return (b && b._wkDirty) ? flushSave(b) : true;
    }
    return (lock.p = d.X.save('petition_' + d.sun, JSON.stringify({ rows: d.rows, at: at, over: d.over || {}, order: d.order || [] })).then(function () {
      var st = box.querySelector('.wk-st'); if (st && box._wk && box._wk.sun === d.sun && !box._wkDirty && !lock.again) st.textContent = '저장됨 ' + at;
      var on = state.online && state.online.sun === d.sun ? state.online.data : null;
      if (on && d.sun === state.sunday && shouldSync(d.X, d.sun)) ledgerSync(d.X, d.sun, petRows(d.X, on));
      forgetHist(d.sun); if (box._wk && box._wk.sun === d.sun) paintHist(box, d.X, d.sun, on || {});
      return next();
    }).catch(function (er) {
      var st = box.querySelector('.wk-st');
      if (er && er.conflict) {   // 남이 먼저 고침 → 내 것은 저장하지 않고 최신을 다시 불러온다(2026-11-25)
        if (lock.again) lock.again._wkDirty = null;   // 기다리던 저장도 버린다(최신을 다시 불러오므로)
        delete saving[d.sun];
        if (st) st.textContent = '다른 분이 먼저 고쳐 다시 불러왔습니다';
        forgetWeek(d.sun); alert(er.message);
        if (box._wk && box._wk.reload) box._wk.reload();
        return false;
      }
      if (st) st.textContent = '저장하지 못했습니다 — 「저장하기」를 다시 눌러 주세요';
      alert('지출결의서를 저장하지 못했습니다: ' + er.message);
      return Promise.resolve(next()).then(function () { return false; });
    }));
  }
  // 당회장 도장: 재정관리 ▸ 설정 ▸ 「당회장 도장」(app_settings.rcp_img_chair). 지출결의서 결재란 당회장 칸에 찍는다.
  function chairSeal(X) { return (X.M.settings || {}).rcp_img_chair || ''; }
  // 재정보고서 확인란 — 당회장 칸에 도장(2026-11-25 담임목사 지시)
  // 결재선(설정 ▸ 결재선관리, 2026-12-07). 없으면 예전 그대로(결의서: 재정부장 · 당회장 / 보고서: 작성자 · 재정부장 · 당회장)
  function apLine(X) { return window.FinReports ? window.FinReports.approvalLine(X.M) : { pet: ['재정부장', '당회장'], rep: ['작성자', '재정부장', '당회장'], seal: '당회장' }; }
  function signBox(X) {
    var seal = chairSeal(X);
    var ap = apLine(X);
    return '<div class="wk-gap"></div><div class="wk-sub">확인</div><table class="wk-t wk-sign"><thead><tr>' + ap.rep.map(function (x) { return '<th>' + X.esc(x) + '</th>'; }).join('') + '</tr></thead>' +
      '<tbody><tr>' + ap.rep.map(function (x) { return x === ap.seal ? '<td class="sl">' + (seal ? '<img class="seal" src="' + X.esc(seal) + '" alt="' + X.esc(x) + ' 도장">' : '') + '</td>' : '<td></td>'; }).join('') + '</tr></tbody></table>';
  }
  function payLine(p, esc) {
    return p.pay_account ? '<div class="memo" style="font-size:.78rem;color:#565552">받는 계좌: ' + esc(p.pay_bank) + ' ' + esc(p.pay_account) + ' (예금주 ' + esc(p.pay_holder) + ')</div>' : '';
  }
  function rcpLinks(p, esc) {
    var r = p.receipts || [];
    return r.length ? ' ' + r.map(function (u, i) { return '<a class="tag rcp" href="' + esc(u) + '" target="_blank" rel="noopener">영수증' + (r.length > 1 ? ' ' + (i + 1) : '') + '</a>'; }).join(' ') : '';
  }

  // ── 지출결의서 인쇄 쪽(세로 A4) ──
  function petitionPages(X, fyR, rows) {
    var won = X.won, esc = X.esc, sun = state.sunday, sd = dt(sun);
    var rt = rates(X, fyR, rows), total = rows.reduce(function (s, r) { return s + (Number(r.amount) || 0); }, 0);
    var pays = payGroups(rows);   // 받는 분마다 합계 · 계좌(2026-12-25) — 예전에는 청원 계좌가 있는 줄만 한 줄씩 적었다
    var payLines = pays.reduce(function (a, g) { return a + Math.max(1, g.accts.length); }, 0);
    var preSum = pays.reduce(function (a, g) { return a + g.pre; }, 0), sendSum = pays.reduce(function (a, g) { return a + g.sum; }, 0);
    if (preSum) payLines++;
    var PROWS = Math.max(12, 22 - Math.ceil(payLines * 0.7)), pages = Math.max(1, Math.ceil(rows.length / PROWS)), html = '';
    for (var pp = 0; pp < pages; pp++) {
      var chunk = rows.slice(pp * PROWS, (pp + 1) * PROWS), last = pp === pages - 1, trs = '';
      for (var r = 0; r < PROWS; r++) {
        var v = chunk[r];
        if (v) {
          var o = rt[v.hang];
          trs += '<tr><td>' + esc(v.gwan) + '</td><td>' + esc(v.hang) + '</td><td>' + (isPre(v) ? '<span class="att">[선지급]</span> ' : '') + esc(v.text) + (v.receipts && v.receipts.length ? ' <span class="att">[영수증]</span>' : '') +
            '</td><td class="n">' + (v.amount ? won(v.amount) : '') + '</td><td class="n rt' + (o && o.rate > 100 ? ' over' : '') + '">' + (o && o.budget != null ? pct(o.rate) : '') + '</td><td>' + esc(v.note) + '</td></tr>';
        } else trs += '<tr><td></td><td></td><td></td><td></td><td></td><td></td></tr>';
      }
      var pageSum = chunk.reduce(function (s, v) { return s + (Number(v.amount) || 0); }, 0);
      html += '<div class="wk-page wk-pet">' +
        '<div class="ph"><div><div class="org"><img src="' + LOGO + '" alt="운평장로교회 로고">운평장로교회 재정부</div>' +
        '<h1>지출결의서</h1><div class="wk">' + sd.getFullYear() + '년 ' + weekName(sun) + (pages > 1 ? ' (' + (pp + 1) + '/' + pages + ')' : '') + '</div></div>' +
        (function () { var ap = apLine(X); return '<table class="ap"><tr><td class="k" rowspan="2">결<br>재</td>' + ap.pet.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '</tr><tr>' + ap.pet.map(function (x) { return '<td>' + (x === ap.seal && chairSeal(X) ? '<img class="seal" src="' + esc(chairSeal(X)) + '" alt="' + esc(x) + ' 도장">' : '') + '</td>'; }).join('') + '</tr></table>'; })() + '</div>' +
        '<table class="wk-t"><colgroup><col style="width:21mm"><col style="width:34mm"><col><col style="width:22mm"><col style="width:14mm"><col style="width:31mm"></colgroup>' +
        '<thead><tr><th>관</th><th>항</th><th>지출내역</th><th>금액</th><th>집행률</th><th>비고</th></tr></thead><tbody>' + trs +
        // 2026-11-24 담임목사: 목록의 합계는 적는다(목록 금액을 쉽게 파악). 아래 「합 계 금」만 비워 둔다(수기로 더 적을 수 있게).
        '<tr class="tot"><td colspan="3" style="text-align:center">' + (pages > 1 ? '이 쪽 소계' : '합 계') + '</td><td class="n">' + won(pageSum) + '</td><td></td><td></td></tr></tbody></table>' +
        (last && pays.length ? '<div class="pays"><b>받는 분별 지급 내역</b>' + pays.map(function (g) {
          return '<div><span>' + (g.name ? esc(g.name) : '받는 분 미기재') + ' <i>' + g.n + '건' + (g.pre ? ' · 선지급 ' + won(g.pre) + '원 뺌' : '') + '</i></span><span class="am">' + won(g.sum) + '원</span><span class="ac">' + (g.accts.length ? g.accts.map(function (a) { return esc(acctText(a)); }).join('<br>') : '') + '</span></div>';
        }).join('') + (preSum ? '<div><span>이체할 금액 합계</span><span class="am">' + won(sendSum) + '원</span><span class="ac">결의서 합계 ' + won(total) + '원 − 선지급 ' + won(preSum) + '원</span></div>' : '') + '</div>' : '') +
        (last ? '<div class="sumline">합 계 금 <b>&nbsp;</b> 원</div>' +
          '<div class="rtnote">집행률: 2027 예산 계정의 연 예산 대비 (회계연도 장부 지출 + 이 결의서) 비율</div>' +
          '<div class="plea">위와 같이 재정을 청원하나이다.<br>주후 ' + sd.getFullYear() + '년 ' + (sd.getMonth() + 1) + '월 ' + sd.getDate() + '일<div class="to">운평장로교회 당회장 귀하</div></div>' : '') +
        '<div class="wk-foot">운평장로교회 재정부 · 청원서' + (pages > 1 ? ' <b>' + (pp + 1) + '</b>' : '') + '</div></div>';
    }
    return html;
  }
  // ── 영수증 첨부 쪽(세로 A4, 한 쪽에 2장) ──
  // 직접 쓴 줄의 영수증 주소 → 서명 주소(보일 때만). 온라인 청원 영수증은 읽을 때 이미 바뀌어 온다.
  var rsigMap = {};
  function rsig(u) { return rsigMap[u] || u; }
  function signDraftReceipts(rows, then) {
    var need = [];
    (rows || []).forEach(function (r) { if (String(r.src || '').indexOf('o:') === 0) return; (r.receipts || []).forEach(function (u) { if (!rsigMap[u]) need.push(u); }); });
    if (!need.length || !(window.ChurchUpload && window.ChurchUpload.receiptUrls)) return;
    window.ChurchUpload.receiptUrls(need).then(function (m) {
      var got = false; Object.keys(m || {}).forEach(function (k) { rsigMap[k] = m[k]; got = true; });
      need.forEach(function (u) { if (!rsigMap[u]) rsigMap[u] = u; });
      if (got && then) then();
    }).catch(function () { need.forEach(function (u) { rsigMap[u] = u; }); });
  }
  function receiptPages(X, rows) {
    var won = X.won, esc = X.esc, items = [];
    rows.forEach(function (r) { if (r.noRcpt) return; (r.receipts || []).forEach(function (u) { items.push({ u: rsig(u), r: r }); }); });   // 「영수증 인쇄」를 끈 줄은 뺀다
    var html = '';
    for (var i = 0; i < items.length; i += 2) {
      html += '<div class="wk-page wk-pet wk-rcp"><div class="rh">지출결의서 영수증 첨부 · ' + dt(state.sunday).getFullYear() + '년 ' + weekName(state.sunday) + '</div>' +
        items.slice(i, i + 2).map(function (it) {
          var isPdf = /\.pdf(\?|$)/i.test(it.u);
          return '<div class="rb"><div class="cap">' + esc(it.r.dept || '') + ' · ' + esc(it.r.hang) + ' · ' + esc(it.r.text) + ' · <b>' + won(it.r.amount) + '원</b>' + (it.r.pay ? '<br>받는 계좌: ' + esc(it.r.pay) : '') + '</div>' +
            (isPdf ? '<div class="pdf">PDF 영수증: ' + esc(it.u) + '</div>' : '<img src="' + esc(it.u) + '" alt="영수증">') + '</div>';
        }).join('') + '<div class="wk-foot">운평장로교회 재정부 · 영수증 첨부</div></div>';
    }
    return html;
  }

  // =====================================================================
  //  「정기 청구」 관리 화면 (예산·계정 ▸ 정기 청구)
  // =====================================================================
  // mode: 'regular' = 정기 지출 등록, 'inst' = 할부 등록 (지출결의서 왼쪽 메뉴), 없으면 모두
  // =====================================================================
  //   영수증 모아보기 (2026-11-24 담임목사: 「영수증을 청구 항목과 날짜 별로 볼 수 있도록」)
  //   온라인 청원에 붙은 영수증을 회계연도(또는 고른 기간) 안에서 결의서 주(날짜)별 / 청구 항목(관 · 항)별로 묶어 본다.
  // =====================================================================
  function renderReceipts(main, X) {
    var won = X.won, esc = X.esc, fyR = X.fyRange(X.fy());
    var R = state.rc = state.rc || {};
    if (R.fy !== X.fy()) { R.fy = X.fy(); R.from = fyR.from; R.to = fyR.to; R.hang = ''; }
    if (!R.by) R.by = 'date';
    if (R.only == null) R.only = true;
    main.innerHTML = '<style>' +
      '.rc-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.rc-bar label{font-size:.86rem;color:#565552;display:inline-flex;gap:5px;align-items:center}' +
      '.rc-bar input[type=date],.rc-bar select{padding:6px 8px;border:1px solid #D9D8D5;border-radius:2px;font:inherit}' +
      '.rc-seg{display:inline-flex;border:1px solid #111;border-radius:2px;overflow:hidden}.rc-seg button{border:0;background:#fff;padding:6px 14px;font:inherit;font-weight:700;cursor:pointer}.rc-seg button.on{background:#111;color:#fff}' +
      '.rc-g{margin-bottom:18px}.rc-gh{display:flex;justify-content:space-between;align-items:baseline;gap:10px;border-bottom:2px solid #111;padding:6px 0;margin-bottom:8px}.rc-gh b{font-size:1rem}.rc-gh span{font-size:.86rem;color:#565552}' +
      '.rc-it{display:grid;grid-template-columns:minmax(220px,1fr) 2fr;gap:12px;padding:10px 0;border-bottom:1px solid #EEEDEA}' +
      '.rc-it .t{font-size:.9rem;line-height:1.6}.rc-it .t b{font-size:.95rem}.rc-it .t small{color:#898885}.rc-it .amt{font-weight:700;color:#A33A2A}' +
      '.rc-th{display:flex;gap:8px;flex-wrap:wrap}.rc-th a{display:block;width:110px;height:140px;border:1px solid #E5E4E1;background:#fafafa;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:.8rem;color:#565552;text-decoration:none}' +
      '.rc-th img{max-width:100%;max-height:100%}.rc-none{font-size:.82rem;color:#A7A6A3}.rc-tag{display:inline-block;font-size:.72rem;padding:1px 7px;border-radius:999px;background:#F2F2F2;margin-left:4px}.rc-tag.paid{background:#2E7D32;color:#fff}.rc-tag.out{background:#FBEDEA;color:#A33A2A}' +
      '@media (max-width:700px){.rc-it{grid-template-columns:1fr}}' +
      '</style>' +
      '<div class="fin-card"><div class="rc-bar">' +
      '<b style="margin-right:6px">영수증 모아보기</b>' +
      '<span class="rc-seg"><button data-by="date"' + (R.by === 'date' ? ' class="on"' : '') + '>날짜별</button><button data-by="hang"' + (R.by === 'hang' ? ' class="on"' : '') + '>청구 항목별</button></span>' +
      '<label>기간 <input type="date" id="rcFrom" value="' + esc(R.from) + '"> ~ <input type="date" id="rcTo" value="' + esc(R.to) + '"></label>' +
      '<label>청구 항목 <select id="rcHang"><option value="">전체</option></select></label>' +
      '<label><input type="checkbox" id="rcOnly"' + (R.only ? ' checked' : '') + '> 영수증 있는 것만</label>' +
      '</div><p class="wk-note" style="margin:8px 0 0">부서 · 청원자가 온라인 청원에 붙인 영수증입니다. 날짜는 들어간 지출결의서의 주(주일 ~ 토요일)이고, 올린 날은 줄마다 따로 적었습니다. 그림을 누르면 크게 봅니다.</p></div>' +
      '<div class="fin-card" id="rcBody"><p class="qt-loading">불러오는 중…</p></div>';
    var body = main.querySelector('#rcBody');
    function load() {
      body.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
      if (!X.call) { body.innerHTML = '<p class="wk-note">불러올 수 없습니다.</p>'; return; }
      X.call('listPetitionReceipts', { from: R.from, to: R.to }).then(function (r) { return signRows(r.rows || []); }).then(function (rows) { R.rows = rows; draw(); })
        .catch(function (er) { body.innerHTML = '<p class="wk-note">불러오지 못했습니다: ' + esc(er.message) + '</p>'; });
    }
    function draw() {
      var all = R.rows || [];
      var hs = {}; all.forEach(function (p) { if (p.hang) hs[p.hang] = p.gwan || ''; });
      var sel = main.querySelector('#rcHang');
      sel.innerHTML = '<option value="">전체</option>' + Object.keys(hs).sort().map(function (h) { return '<option value="' + esc(h) + '"' + (R.hang === h ? ' selected' : '') + '>' + esc(hs[h] ? hs[h] + ' · ' : '') + esc(h) + '</option>'; }).join('');
      var rows = all.filter(function (p) { return (!R.hang || p.hang === R.hang) && (!R.only || (p.receipts || []).length); });
      if (!rows.length) { body.innerHTML = '<p class="wk-note" style="margin:0">' + (all.length ? '고른 조건에 맞는 영수증이 없습니다.' : '이 기간에 올라온 청원이 없습니다.') + '</p>'; return; }
      var groups = [], idx = {};
      rows.forEach(function (p) {
        var k = R.by === 'hang' ? (p.hang || '(항목 없음)') : p.week_sunday;
        if (!idx[k]) { idx[k] = { k: k, gwan: p.gwan || '', items: [], sum: 0, n: 0 }; groups.push(idx[k]); }
        var g = idx[k]; g.items.push(p); g.sum += Number(p.amount) || 0; g.n += (p.receipts || []).length;
      });
      if (R.by === 'hang') groups.sort(function (a, b) { return a.k.localeCompare(b.k); });
      var tot = rows.reduce(function (a, p) { return a + (Number(p.amount) || 0); }, 0);
      body.innerHTML = '<div class="wk-pe-h" style="margin-bottom:10px"><b>' + rows.length + '건 · 영수증 ' + rows.reduce(function (a, p) { return a + (p.receipts || []).length; }, 0) + '장</b><span class="wk-st">합계 ' + won(tot) + '원</span></div>' +
        groups.map(function (g) {
          var head = R.by === 'hang' ? esc(g.gwan ? g.gwan + ' · ' : '') + esc(g.k)
            : dt(g.k).getFullYear() + '년 ' + weekName(g.k) + ' 결의서 <small style="font-weight:400;color:#898885">(' + md(g.k) + ' ~ ' + md(addDays(g.k, 6)) + ')</small>';
          return '<div class="rc-g"><div class="rc-gh"><b>' + head + '</b><span>' + g.items.length + '건 · 영수증 ' + g.n + '장 · ' + won(g.sum) + '원</span></div>' +
            g.items.map(function (p) {
              var recs = p.receipts || [];
              var st = p.status === 'rejected' ? '<span class="rc-tag out">결의서에서 뺌</span>' : p.paid_at ? '<span class="rc-tag paid">지급 완료</span>' : '';
              return '<div class="rc-it"><div class="t"><b>' + esc(p.item || '') + '</b>' + st + '<br>' +
                (R.by === 'hang' ? esc(weekName(p.week_sunday)) + ' 결의서 · ' : esc(p.gwan ? p.gwan + ' · ' : '') + esc(p.hang || '') + ' · ') +
                esc(p.dept || '재정 청원') + ' ' + esc(p.requester_name || '') + '<br><span class="amt">' + won(p.amount) + '원</span> <small>올린 날 ' + esc(String(p.created_at || '').slice(0, 10)) + '</small></div>' +
                '<div class="rc-th">' + (recs.length ? recs.map(function (u, i) {
                  return /\.pdf(\?|$)/i.test(u) ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">PDF 영수증 ' + (i + 1) + '</a>'
                    : '<a href="' + esc(u) + '" target="_blank" rel="noopener" title="크게 보기"><img src="' + esc(u) + '" alt="영수증 ' + (i + 1) + '" loading="lazy"></a>';
                }).join('') : '<span class="rc-none">영수증 없음</span>') + '</div></div>';
            }).join('') + '</div>';
        }).join('');
    }
    Array.prototype.forEach.call(main.querySelectorAll('[data-by]'), function (b) {
      b.onclick = function () { R.by = b.getAttribute('data-by'); Array.prototype.forEach.call(main.querySelectorAll('[data-by]'), function (x) { x.classList.toggle('on', x === b); }); draw(); };
    });
    main.querySelector('#rcFrom').onchange = function (e) { if (e.target.value) { R.from = e.target.value; load(); } };
    main.querySelector('#rcTo').onchange = function (e) { if (e.target.value) { R.to = e.target.value; load(); } };
    main.querySelector('#rcHang').onchange = function (e) { R.hang = e.target.value; draw(); };
    main.querySelector('#rcOnly').onchange = function (e) { R.only = e.target.checked; draw(); };
    load();
  }

  function renderRecurring(panel, X, mode) {
    var FY = Number(X.fy());
    function shown(c) { return mode === 'inst' ? c.kind === '할부' : (mode === 'regular' ? (isReg(c) && Number(c.fy) === FY) : true); }
    injectCSS();
    var won = X.won, esc = X.esc;
    panel.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
    X.load().then(function () {
      var list = getClaims(X).map(function (c) { return JSON.parse(JSON.stringify(c)); });
      var dl = datalists(X, esc), fyR = X.fyRange(X.fy());
      var curYm = X.today().slice(0, 7);
      function months() { var a = [], i0 = ymIndex(fyR.from.slice(0, 7)); for (var k = 0; k < 12; k++) { var j = i0 + k; a.push(Math.floor(j / 12) + '-' + pad2(j % 12 + 1)); } return a; }
      // 회계연도 동안 이 청구가 나가는 금액(예상)
      function yearly(c) {
        if (c.on === false || c.kind === '선교') return 0;
        var t = 0;
        months().forEach(function (ym) {
          var st = claimState(c, ym); if (!st.active) return;
          var n = 1;
          if (Number(c.week) === 5) { var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)), d1 = new Date(y, m - 1, 1).getDay(), firstSun = 1 + (7 - d1) % 7; n = firstSun + 28 <= new Date(y, m, 0).getDate() ? 1 : 0; }
          var amt = Number(c.amount) || 0, mon = Number(ym.slice(5, 7));
          if (c.bonusMonths && String(c.bonusMonths).split(/[,\s]+/).map(Number).indexOf(mon) >= 0 && Number(c.bonusAmount)) amt = Number(c.bonusAmount);
          t += amt * n;
        });
        return t;
      }
      function rowHTML(c, i) {
        var st = claimState(c, curYm), wk = '<select data-k="week">' + [0, 1, 2, 3, 4, 5].map(function (w) { return '<option value="' + w + '"' + (Number(c.week) === w ? ' selected' : '') + '>' + (w ? w + '주' : '매주') + '</option>'; }).join('') + '</select>';
        var inst = c.kind === '할부'
          ? '<input data-k="start" type="month" value="' + esc(c.start || '') + '" title="1회차 연월"> <input data-k="total" class="sm" inputmode="numeric" value="' + esc(c.total == null ? '' : c.total) + '" placeholder="총" title="총 회차(비우면 회차만 셈)"><div class="st' + (st.label === '끝남' ? ' end' : '') + '">' + esc(st.label || '') + '</div>'
          : (c.kind === '선교' ? '<div class="st">지난주 선교헌금 전액</div>' : '<input data-k="bonusMonths" class="md" value="' + esc(c.bonusMonths || '') + '" placeholder="다른 금액 달 예: 12,3,6,9"> <input data-k="bonusAmount" class="md" inputmode="numeric" value="' + (c.bonusAmount ? won(c.bonusAmount) : '') + '" placeholder="그 달 금액">');
        return '<tr data-i="' + i + '"' + (c.on === false || st.label === '끝남' ? ' class="off"' : '') + '><td><input type="checkbox" data-k="on"' + (c.on !== false ? ' checked' : '') + '></td><td>' + esc(c.kind) + '</td><td>' + wk + '</td>' +
          '<td><input data-k="gwan" list="wkGwanList" value="' + esc(c.gwan) + '"></td><td><input data-k="hang" list="' + hangListId(dl.tree, c.gwan) + '" value="' + esc(c.hang) + '"></td>' +
          '<td><input data-k="text" value="' + esc(c.text) + '"></td><td><input data-k="amount" class="n" inputmode="numeric" value="' + (c.kind === '선교' ? '' : won(c.amount)) + '"' + (c.kind === '선교' ? ' disabled placeholder="자동"' : '') + '></td>' +
          '<td><input data-k="note" value="' + esc(c.note) + '"></td><td>' + inst + '</td><td><button class="wk-x" data-del="' + i + '">✕</button></td></tr>';
      }
      function compare() {
        var by = {};
        list.forEach(function (c) { if (!c.hang || c.kind === '선교' || !shown(c)) return; var o = by[c.hang] = by[c.hang] || { gwan: c.gwan, plan: 0 }; o.plan += yearly(c); });
        var rows = Object.keys(by).map(function (h) {
          var o = by[h], b = budgetOf(X, h, o.gwan), sp = spentBefore(X, fyR, h, addDays(X.today(), 1)), diff = b == null ? null : b - o.plan;
          var flag = b == null ? '<span class="bad">예산 계정 없음</span>' : (o.plan > b ? '<span class="bad">예산보다 ' + won(o.plan - b) + '원 많음</span>' : (diff > 0 ? '남는 예산 ' + won(diff) + '원(그때그때 지출용)' : '예산과 같음'));
          return '<tr><td>' + esc(o.gwan) + '</td><td>' + esc(h) + '</td><td class="num">' + won(o.plan) + '</td><td class="num">' + (b == null ? '—' : won(b)) + '</td><td>' + flag + '</td><td class="num">' + won(sp) + '</td><td class="num">' + (b ? pct(sp / b * 100) : '—') + '</td></tr>';
        }).join('');
        return '<div class="fin-card"><b>예산과 비교 (' + X.fy() + '년도)</b><p class="wk-note" style="margin:4px 0 8px">정기 청구로 한 해 동안 나갈 금액과 예산을 계정마다 견줍니다. 빨간 글씨는 확인이 필요한 곳입니다. 집행은 장부에 적힌 지출입니다.</p>' +
          '<div style="overflow:auto"><table class="fin-table"><thead><tr><th>관</th><th>항</th><th class="num">정기 청구 연간</th><th class="num">연 예산</th><th>견줌</th><th class="num">장부 집행</th><th class="num">집행률</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
      }
      // 지난 회기 정기 지출 가운데 아직 이 회기로 옮기지 않은 것
      function carryable() {
        return list.filter(function (c) { return isReg(c) && Number(c.fy) === FY - 1 && !list.some(function (d) { return isReg(d) && Number(d.fy) === FY && d.from === c.id; }); });
      }
      function carryBox() {
        if (mode !== 'regular') return '';
        var cs = carryable(); if (!cs.length) return '';
        return '<div class="fin-card wk-carry"><div class="wk-pe-h"><b>정기 지출 이월 — ' + (FY - 1) + '년도 → ' + FY + '년도</b><span class="wk-st">' + cs.length + '건</span></div>' +
          '<p class="wk-note" style="margin:0 0 8px">지난 회기의 정기 지출입니다. 이월할 것만 고른 뒤 「이월하기」를 누르세요. 고르지 않은 것은 옮기지 않습니다(지난 회기 기록은 그대로 남습니다). 옮긴 뒤 금액 · 주는 아래에서 고칠 수 있습니다.</p>' +
          '<div class="wk-carry-l">' + cs.map(function (c) {
            return '<label><input type="checkbox" data-carry="' + esc(c.id) + '"' + (c.on === false ? '' : ' checked') + '> ' + (Number(c.week) ? c.week + '주' : '매주') + ' · ' + esc(c.hang || '') + ' · ' + esc(c.text || '') + (c.kind === '선교' ? ' (선교헌금 자동)' : ' · ' + won(c.amount) + '원') + '</label>';
          }).join('') + '</div>' +
          '<div class="wk-pe-b"><button class="btn btn-solid" id="rcCarry">선택한 정기 지출 이월하기</button></div></div>';
      }
      function draw() {
        var order = list.map(function (c, i) { return { c: c, i: i }; }).filter(function (o) { return shown(o.c); }).sort(function (a, b) { return (Number(a.c.week) - Number(b.c.week)) || (a.i - b.i); });
        panel.innerHTML = dl.html +
          carryBox() +
          '<div class="fin-card wk-pe"><div class="wk-pe-h"><b>' + (mode === 'inst' ? '할부 등록 (회기와 상관없이 총 회차까지)' : (mode === 'regular' ? FY + '년도 정기 지출 등록' : '정기 청구 목록')) + '</b><span class="wk-st">' + (claimsSaved(X) ? '저장된 목록' : '기본값(2026 청원서에서 가져옴) — 저장하면 확정됩니다') + '</span></div>' +
          '<p class="wk-note" style="margin:0 0 8px">' + (mode === 'inst'
            ? '할부는 그 달 「주」에 「이름 (회차/총 회차)」로 지출결의서에 저절로 들어갑니다. 1회차 연월과 총 회차로 회차를 매달 1씩 올리고, 마지막 회차 다음 달부터 빠집니다(「끝남」). 끝이 없는 적립은 총 회차를 비워 두세요.'
            : '주를 고르면 그 달 그 주에 지출결의서에 저절로 들어갑니다(매주 = 주마다). 지출내역에 {월} 을 쓰면 그 달 숫자가, 선교헌금 줄은 지난주 선교헌금 전액이 들어갑니다. 달마다 금액이 다르면 「다른 금액 달」에 적습니다.') + '</p>' +
          '<div style="overflow:auto"><table class="fin-table wk-pet-ed wk-rc"><thead><tr><th>사용</th><th>종류</th><th>주</th><th>관</th><th>항(예산 계정)</th><th>지출내역</th><th class="num">금액</th><th>비고</th><th>할부 회차 / 다른 금액 달</th><th></th></tr></thead><tbody>' +
          order.map(function (o) { return rowHTML(o.c, o.i); }).join('') + '</tbody></table></div>' +
          '<div class="wk-pe-b">' + (mode !== 'inst' ? '<button class="btn btn-line" id="rcAdd">+ 정기 지출 더하기</button>' : '') + (mode !== 'regular' ? '<button class="btn btn-line" id="rcInst">+ 할부 등록</button>' : '') + '<button class="btn btn-solid" id="rcSave">💾 저장</button><button class="btn btn-line" id="rcReset" style="margin-left:auto">기본값으로 되돌리기</button><span id="rcMsg" class="wk-note" style="margin:0"></span></div></div>' +
          compare();
        wire();
      }
      function wire() {
        var cb = panel.querySelector('#rcCarry');
        if (cb) cb.onclick = function () {
          var ids = Array.prototype.filter.call(panel.querySelectorAll('[data-carry]'), function (x) { return x.checked; }).map(function (x) { return x.getAttribute('data-carry'); });
          if (!ids.length) { alert('이월할 정기 지출을 고르세요.'); return; }
          list.filter(function (c) { return ids.indexOf(String(c.id)) >= 0; }).forEach(function (c, k) {
            var o = JSON.parse(JSON.stringify(c)); o.id = 'c' + Date.now().toString(36) + k; o.fy = FY; o.from = c.id; o.on = true; list.push(o);
          });
          list.forEach(function (c) { if (!c.id) c.id = 'c' + Math.random().toString(36).slice(2, 9); });
          X.save('recurring_claims', JSON.stringify(list)).then(function () { state.pet = {}; draw(); panel.querySelector('#rcMsg').textContent = ids.length + '건을 ' + FY + '년도로 이월해 저장했습니다.'; })
            .catch(function (er) { alert('저장하지 못했습니다: ' + er.message); });
        };
        var tb = panel.querySelector('.wk-rc tbody');
        tb.addEventListener('input', function (e) {
          var inp = e.target, tr = inp.closest('tr[data-i]'); if (!tr) return;
          var c = list[Number(tr.getAttribute('data-i'))], k = inp.getAttribute('data-k'); if (!c || !k) return;
          if (k === 'on') c.on = inp.checked;
          else if (k === 'amount' || k === 'bonusAmount') c[k] = Number(String(inp.value).replace(/[^\d]/g, '')) || 0;
          else if (k === 'total') c.total = inp.value.trim() ? (Number(inp.value.replace(/[^\d]/g, '')) || null) : null;
          else if (k === 'week') c.week = Number(inp.value);
          else c[k] = inp.value;
          if (k === 'gwan') tr.querySelector('[data-k=hang]').setAttribute('list', hangListId(dl.tree, c.gwan));
          if (k === 'hang' && !c.gwan) { var g = gwanOf(dl.tree, c.hang); if (g) { c.gwan = g; tr.querySelector('[data-k=gwan]').value = g; } }
          panel.querySelector('#rcMsg').textContent = '고친 내용이 아직 저장 안 됨';
        });
        tb.addEventListener('change', function (e) { var k = e.target.getAttribute('data-k'); if (k === 'on' || k === 'week' || k === 'start' || k === 'total') draw(); });
        tb.addEventListener('click', function (e) { var d = e.target.getAttribute('data-del'); if (d != null && confirm('이 줄을 목록에서 뺄까요? (저장해야 확정됩니다)')) { list.splice(Number(d), 1); draw(); } });
        function nid() { return 'c' + Date.now().toString(36); }
        var rcAdd = panel.querySelector('#rcAdd'); if (rcAdd) rcAdd.onclick = function () { list.push({ id: nid(), kind: '정기', week: 1, gwan: '', hang: '', text: '', amount: 0, note: '', on: true, fy: FY }); draw(); };
        var rcInst = panel.querySelector('#rcInst'); if (rcInst) rcInst.onclick = function () {
          var nm = prompt('할부 이름 (예: 스타리아 할부)'); if (!nm) return;
          var cur = prompt('지금(' + curYm + ') 몇 회차인가요? 예: 36/60  (적립처럼 끝이 없으면 12 처럼 회차만)', '1/12'); if (!cur) return;
          var m = /^\s*(\d+)\s*(?:\/\s*(\d+))?\s*$/.exec(cur); if (!m) { alert('36/60 처럼 적어 주세요.'); return; }
          var n = Number(m[1]), i0 = ymIndex(curYm) - (n - 1);
          list.push({ id: nid(), kind: '할부', week: 3, gwan: '', hang: '', text: nm, amount: 0, note: '', on: true, start: Math.floor(i0 / 12) + '-' + pad2(i0 % 12 + 1), total: m[2] ? Number(m[2]) : null });
          draw();
        };
        panel.querySelector('#rcSave').onclick = function () {
          list.forEach(function (c) { if (!c.id) c.id = nid(); });
          X.save('recurring_claims', JSON.stringify(list)).then(function () { panel.querySelector('#rcMsg').textContent = '저장했습니다.'; state.pet = {}; draw(); })
            .catch(function (er) { alert('저장하지 못했습니다: ' + er.message); });
        };
        panel.querySelector('#rcReset').onclick = function () {
          if (!confirm((mode === 'inst' ? '할부 목록' : FY + '년도 정기 지출') + '을 기본값(2026 청원서 기준)으로 되돌릴까요? 저장해야 확정됩니다.')) return;
          var keep = list.filter(function (c) { return !shown(c); });
          var add = defaultClaims(FY).filter(function (c) { return mode === 'inst' ? !isReg(c) : (mode === 'regular' ? isReg(c) : true); });
          add.forEach(function (c, k) { c.id = 'r' + Date.now().toString(36) + k; });
          list = keep.concat(add); draw();
        };
      }
      draw();
    }).catch(function (e) { panel.innerHTML = '<div class="fin-card" style="color:#A33A2A">불러오지 못했습니다: ' + esc(e.message) + '</div>'; });
  }

  // =====================================================================
  //  「부서·부장 청원」 화면 (예산·계정 ▸ 부서·부장 청원) — fin_dept_heads
  //  부서마다 교적에서 부장을 고르고, 그 부서가 청원할 수 있는 예산 계정(항)을 정한다.
  //  부장은 홈페이지 「재정 청원」(petition.html)에서 청원하고, 재정부는 「주간 재정보고」에서 확인한다.
  // =====================================================================
  var DEPTS = ['주일학교', '유년부', '초등부', '중고등부', '청년부', '성가대', '찬양단', '남선교회', '여전도회', '권사회', '구제선교위원회', '교육위원회', '전도부', '관리부'];
  function renderDepts(panel, X) {
    injectCSS();
    var esc = X.esc;
    panel.innerHTML = '<p class="qt-loading">불러오는 중…</p>';
    function norm(list) { return (list || []).map(function (r) { return { id: r.id, dept: r.dept, head_name: r.head_name, member_key: r.member_key || '', accounts: (r.accounts || []).slice(), active: r.active !== false }; }); }
    Promise.all([X.load(), X.call('listDeptHeads', {})]).then(function (res) {
      var rows = norm(res[1].rows);
      var tree = datalists(X, esc).tree;
      var mem = (X.M.members || []).filter(function (m) { return m.name; });
      function memLabel(m) { var b = String(m.key || '').split('|')[1] || ''; return m.name + (b ? ' (' + b.slice(0, 4) + '.' + b.slice(4, 6) + '.' + b.slice(6, 8) + ')' : '') + (m.role ? ' · ' + m.role : ''); }
      var lists = '<datalist id="wkMem">' + mem.map(function (m) { return '<option value="' + esc(memLabel(m)) + '">'; }).join('') + '</datalist>' +
        '<datalist id="wkDept">' + DEPTS.map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist>';
      var accOpts = '<option value="">+ 계정 더하기</option>' + tree.map(function (g) { return '<optgroup label="' + esc(g.name) + '">' + g.items.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('') + '</optgroup>'; }).join('');
      function findMem(label) {
        for (var i = 0; i < mem.length; i++) if (memLabel(mem[i]) === label) return mem[i];
        var byName = mem.filter(function (m) { return m.name === label; });
        return byName.length === 1 ? byName[0] : null;
      }
      function labelOf(r) { for (var k = 0; k < mem.length; k++) if (mem[k].key === r.member_key) return memLabel(mem[k]); return r.head_name || ''; }
      function linkNote(r) { return r.member_key ? '교적 연결됨' : '<span class="bad">교적 목록에서 골라 주세요</span>'; }
      function rowHTML(r, i) {
        return '<tr data-i="' + i + '"' + (r.active ? '' : ' class="off"') + '><td><input type="checkbox" data-k="active"' + (r.active ? ' checked' : '') + '></td>' +
          '<td><input data-k="dept" list="wkDept" value="' + esc(r.dept) + '"></td>' +
          '<td><input data-k="head" list="wkMem" value="' + esc(labelOf(r)) + '" placeholder="교적에서 이름 찾기"><div class="st">' + linkNote(r) + '</div></td>' +
          '<td>' + r.accounts.map(function (a, j) { return '<span class="tag">' + esc(a) + ' <button class="wk-x" data-rm="' + j + '">✕</button></span>'; }).join(' ') + ' <select data-k="acc" style="width:auto">' + accOpts + '</select></td>' +
          '<td><button class="btn btn-solid" data-save="1" style="padding:5px 12px">저장</button></td></tr>';
      }
      function draw(msg) {
        panel.innerHTML = lists + '<div class="fin-card wk-pe"><div class="wk-pe-h"><b>부서 · 부장 · 청원할 수 있는 예산 계정</b><span class="wk-st">' + esc(msg || '') + '</span></div>' +
          '<p class="wk-note" style="margin:0 0 8px">부장을 교적에서 고르면, 그분이 홈페이지에 로그인했을 때 「재정 청원」 화면에서 고른 계정으로 청원할 수 있습니다(로그인 계정이 교적과 연결되어 있어야 합니다). ' +
          '올라온 청원은 확인 없이 바로 돌아오는 주일의 지출결의서에 들어갑니다(「주간 재정보고」에서 뺄 수 있습니다). 부장이 바뀌면 줄을 끄고(사용 해제) 새 줄을 만드세요.</p>' +
          '<div style="overflow:auto"><table class="fin-table wk-pet-ed wk-dh"><thead><tr><th>사용</th><th style="width:150px">부서</th><th style="width:240px">부장(교적)</th><th>청원할 수 있는 예산 계정(항)</th><th></th></tr></thead><tbody>' +
          rows.map(rowHTML).join('') + '</tbody></table></div>' +
          '<div class="wk-pe-b"><button class="btn btn-line" id="dhAdd">+ 부서 더하기</button></div></div>' +
          '<div class="fin-card"><b>부장 청원 화면</b><p class="wk-note" style="margin:6px 0 0">부장에게 <b>' + esc(location.origin) + '/petition.html</b> 주소를 알려 주세요.</p></div>';
        var tb = panel.querySelector('.wk-dh tbody');
        tb.addEventListener('input', function (e) {
          var inp = e.target, tr = inp.closest('tr[data-i]'); if (!tr) return;
          var r = rows[Number(tr.getAttribute('data-i'))], k = inp.getAttribute('data-k');
          if (k === 'dept') r.dept = inp.value.trim();
          else if (k === 'active') r.active = inp.checked;
          else if (k === 'head') { var m = findMem(inp.value.trim()); r.member_key = m ? m.key : ''; r.head_name = m ? m.name : inp.value.trim(); tr.querySelector('.st').innerHTML = linkNote(r); }
        });
        tb.addEventListener('change', function (e) {
          var inp = e.target, tr = inp.closest('tr[data-i]'); if (!tr) return;
          var r = rows[Number(tr.getAttribute('data-i'))];
          if (inp.getAttribute('data-k') === 'acc' && inp.value) { if (r.accounts.indexOf(inp.value) < 0) r.accounts.push(inp.value); draw('저장을 눌러 확정하세요'); }
        });
        tb.addEventListener('click', function (e) {
          var t = e.target, tr = t.closest('tr[data-i]'); if (!tr) return;
          var r = rows[Number(tr.getAttribute('data-i'))];
          if (t.getAttribute('data-rm') != null) { r.accounts.splice(Number(t.getAttribute('data-rm')), 1); draw('저장을 눌러 확정하세요'); return; }
          if (t.getAttribute('data-save') != null) {
            if (!r.dept) { alert('부서 이름을 적어 주세요.'); return; }
            if (!r.member_key) { alert('부장을 교적 목록에서 골라 주세요.'); return; }
            if (!r.accounts.length) { alert('청원할 수 있는 예산 계정을 하나 이상 고르세요.'); return; }
            X.call('saveDeptHead', { row: r }).then(function () { return X.call('listDeptHeads', {}); })
              .then(function (rr) { rows = norm(rr.rows); draw('저장했습니다'); })
              .catch(function (er) { alert('저장하지 못했습니다: ' + er.message); });
          }
        });
        panel.querySelector('#dhAdd').onclick = function () { rows.push({ dept: '', head_name: '', member_key: '', accounts: [], active: true }); draw(); };
      }
      draw();
    }).catch(function (e) {
      var missing = /fin_dept_heads|does not exist|PGRST/.test(e.message || '');
      panel.innerHTML = '<div class="fin-card">' + (missing ? '부서·부장 표가 아직 준비되지 않았습니다(데이터베이스 준비 전).' : '불러오지 못했습니다: ' + esc(e.message)) + '</div>';
    });
  }

  return { render: render, renderRecurring: renderRecurring, renderDepts: renderDepts, planWeek: planWeek, applyPlan: applyPlan, sundayOf: sundayOf, weekName: weekName, SYNC_FROM: SYNC_FROM, setWeek: function (s) { state.sunday = sundayOf(s); } };
})();
