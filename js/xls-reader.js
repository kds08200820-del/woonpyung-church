/* xls-reader.js — 예전 엑셀(.xls, BIFF8) 을 표(행 × 열 글자)로 읽는다. 외부 라이브러리 없이. (2026-12-06)
   농협 인터넷뱅킹 「입출금거래내역」 저장 파일이 이 형식이다.
   OLE 복합 문서 → Workbook 흐름 → BIFF 레코드(SST · LABELSST · LABEL · NUMBER · RK · MULRK · FORMULA/STRING)만 읽는다.
   셀이 가장 많은 시트 하나를 돌려준다.  사용: XlsReader.read(arrayBuffer) → [[...], ...]
*/
(function (root) {
  'use strict';
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 16777216; }
  function i32(b, o) { return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24); }
  function f64(b, o) { return new DataView(b.buffer, b.byteOffset + o, 8).getFloat64(0, true); }

  // ── OLE 복합 문서에서 흐름 하나 꺼내기 ──
  function oleStream(buf, names) {
    var b = new Uint8Array(buf);
    if (u32(b, 0) !== 0xE011CFD0) throw new Error('엑셀(.xls) 파일이 아닙니다.');
    var secShift = u16(b, 30), miniShift = u16(b, 32), ss = 1 << secShift, ms = 1 << miniShift;
    var nFat = u32(b, 44), dirStart = u32(b, 48), miniCut = u32(b, 56), miniFatStart = u32(b, 60), difStart = u32(b, 68), nDif = u32(b, 72);
    function sec(n) { return 512 + n * ss; }
    var fatSecs = [], i;
    for (i = 0; i < 109 && fatSecs.length < nFat; i++) fatSecs.push(u32(b, 76 + i * 4));
    var d = difStart;
    for (var k = 0; k < nDif && d < 0xFFFFFFFA; k++) {
      for (i = 0; i < ss / 4 - 1 && fatSecs.length < nFat; i++) fatSecs.push(u32(b, sec(d) + i * 4));
      d = u32(b, sec(d) + ss - 4);
    }
    var fat = [];
    fatSecs.forEach(function (s) { for (var j = 0; j < ss / 4; j++) fat.push(u32(b, sec(s) + j * 4)); });
    function chain(start, table) { var out = [], n = start, guard = 0; while (n < 0xFFFFFFFA && guard++ < 1e6) { out.push(n); n = table[n]; } return out; }
    function readChain(start, size) {
      var parts = chain(start, fat), out = new Uint8Array(parts.length * ss);
      parts.forEach(function (s, j) { out.set(b.subarray(sec(s), sec(s) + ss), j * ss); });
      return size != null ? out.subarray(0, size) : out;
    }
    var dir = readChain(dirStart), entries = [];
    for (var o = 0; o + 128 <= dir.length; o += 128) {
      var nl = u16(dir, o + 64); if (!nl) { entries.push(null); continue; }
      var nm = ''; for (var c = 0; c < nl / 2 - 1; c++) nm += String.fromCharCode(u16(dir, o + c * 2));
      entries.push({ name: nm, type: dir[o + 66], start: u32(dir, o + 116), size: u32(dir, o + 120) });
    }
    var rootE = entries[0], ent = null;
    entries.some(function (e) { if (e && e.type === 2 && names.indexOf(e.name) >= 0) { ent = e; return true; } return false; });
    if (!ent) throw new Error('엑셀(.xls) 안에서 표를 찾지 못했습니다.');
    if (ent.size >= miniCut) return readChain(ent.start, ent.size);
    // 작은 흐름: mini stream
    var miniStream = readChain(rootE.start, rootE.size), mfat = [];
    if (miniFatStart < 0xFFFFFFFA) { var mf = readChain(miniFatStart); for (i = 0; i + 4 <= mf.length; i += 4) mfat.push(u32(mf, i)); }
    var parts = chain(ent.start, mfat), out = new Uint8Array(parts.length * ms);
    parts.forEach(function (s, j) { out.set(miniStream.subarray(s * ms, s * ms + ms), j * ms); });
    return out.subarray(0, ent.size);
  }

  // ── BIFF8 레코드 → 셀 ──
  function rk(v) {
    var num = (v & 2) ? (v >> 2) : f64(new Uint8Array(new Uint32Array([0, (v & 0xFFFFFFFC) >>> 0]).buffer), 0);
    return (v & 1) ? num / 100 : num;
  }
  function read(buf) {
    var w = oleStream(buf, ['Workbook', 'Book']);
    // 레코드 목록(CONTINUE 는 앞 레코드에 붙여 조각 경계를 기억)
    var recs = [], p = 0;
    while (p + 4 <= w.length) {
      var t = u16(w, p), len = u16(w, p + 2), data = w.subarray(p + 4, p + 4 + len);
      if (t === 0x003C && recs.length) recs[recs.length - 1].parts.push(data);
      else recs.push({ t: t, parts: [data] });
      p += 4 + len;
    }
    var sst = [], sheets = [], cur = null, pendingStr = null;
    recs.forEach(function (r) {
      var d = r.parts[0];
      if (r.t === 0x00FC) sst = readSST(r.parts);
      else if (r.t === 0x0809) { if (u16(d, 2) === 0x0010) { cur = { cells: {}, n: 0, maxR: -1 }; sheets.push(cur); } else cur = null; }
      else if (r.t === 0x000A) cur = null;
      else if (!cur) return;
      else if (r.t === 0x00FD) put(cur, u16(d, 0), u16(d, 2), sst[u32(d, 6)]);
      else if (r.t === 0x0203) put(cur, u16(d, 0), u16(d, 2), num(f64(d, 6)));
      else if (r.t === 0x027E) put(cur, u16(d, 0), u16(d, 2), num(rk(i32(d, 6))));
      else if (r.t === 0x00BD) { var row = u16(d, 0), c0 = u16(d, 2), cnt = (d.length - 6) / 6; for (var k = 0; k < cnt; k++) put(cur, row, c0 + k, num(rk(i32(d, 4 + k * 6 + 2)))); }
      else if (r.t === 0x0204) put(cur, u16(d, 0), u16(d, 2), xstr(d, 6, u16(d, 6), true).s);
      else if (r.t === 0x0006) {
        if (d[12] === 0xFF && d[13] === 0xFF) { if (d[6] === 0) pendingStr = { s: cur, r: u16(d, 0), c: u16(d, 2) }; }
        else put(cur, u16(d, 0), u16(d, 2), num(f64(d, 6)));
      }
      else if (r.t === 0x0207 && pendingStr) { put(pendingStr.s, pendingStr.r, pendingStr.c, xstr(d, 0, u16(d, 0), true).s); pendingStr = null; }
    });
    var best = null; sheets.forEach(function (s) { if (!best || s.n > best.n) best = s; });
    if (!best) return [];
    var out = [];
    for (var rr = 0; rr <= best.maxR; rr++) {
      var rowObj = best.cells[rr] || {}, arr = [], mc = -1;
      Object.keys(rowObj).forEach(function (c) { if (+c > mc) mc = +c; });
      for (var cc = 0; cc <= mc; cc++) arr.push(rowObj[cc] == null ? '' : String(rowObj[cc]).trim());
      out.push(arr);
    }
    return out;
  }
  function num(v) { return Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(v); }
  function put(s, r, c, v) { (s.cells[r] = s.cells[r] || {})[c] = v; s.n++; if (r > s.maxR) s.maxR = r; }
  // 짧은 글(LABEL · STRING): [cch(이미 앞에서)][flag][글자]
  function xstr(d, o, cch, hasLen) {
    var q = o + (hasLen ? 2 : 0), fl = d[q++], s = '';
    if (fl & 0x08) q += 2; if (fl & 0x04) q += 4;
    for (var i = 0; i < cch; i++) { if (fl & 1) { s += String.fromCharCode(u16(d, q)); q += 2; } else s += String.fromCharCode(d[q++]); }
    return { s: s, end: q };
  }
  // SST: 글자가 CONTINUE 경계를 넘으면, 새 조각 첫 바이트가 다시 글자 너비 표시
  function readSST(parts) {
    var out = [], pi = 0, d = parts[0], q = 8, total = u32(d, 4);
    function need(n) { if (q + n > d.length && pi + 1 < parts.length) { pi++; d = parts[pi]; q = 0; } }
    for (var i = 0; i < total; i++) {
      need(3); if (q + 3 > d.length) break;
      var cch = u16(d, q); q += 2; var fl = d[q++], runs = 0, ext = 0;
      if (fl & 0x08) { need(2); runs = u16(d, q); q += 2; }
      if (fl & 0x04) { need(4); ext = u32(d, q); q += 4; }
      var s = '', wide = fl & 1, left = cch;
      while (left > 0) {
        if (q >= d.length) { if (pi + 1 >= parts.length) break; pi++; d = parts[pi]; q = 0; wide = d[q++] & 1; }
        if (wide) { s += String.fromCharCode(u16(d, q)); q += 2; } else s += String.fromCharCode(d[q++]);
        left--;
      }
      var skip = runs * 4 + ext;
      while (skip > 0) { var room = d.length - q; if (skip <= room) { q += skip; skip = 0; } else { skip -= room; if (pi + 1 >= parts.length) break; pi++; d = parts[pi]; q = 0; } }
      out.push(s);
    }
    return out;
  }
  var api = { read: read };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.XlsReader = api;
})(typeof window !== 'undefined' ? window : this);
