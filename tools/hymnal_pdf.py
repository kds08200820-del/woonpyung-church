"""새찬송가 악보 전체(1~645장)를 PDF 한 권으로 묶는다.

    python tools/hymnal_pdf.py [출력.pdf]

- 악보 그림: modu/data/hymn/001.webp ~ 645.webp (가로 1000px, 흑백)
- 제목·주제: modu/hymn-data.js (window.HYMNS)
- A4 세로. 첫 쪽 = 제목 + 주제별 차례, 맨 끝 = 가나다순 색인.
  PDF 책갈피 = 대분류 > 소분류 > 장. 차례·색인의 줄을 누르면 그 악보로 간다.
- 두 쪽짜리 긴 악보(세로가 가로의 1.8배 넘음)는 악보 줄 사이 빈 곳에서 나눠 두 쪽에 담는다.
- 짧은 악보(송영·아멘 등)는 다음 장과 한 쪽에 이어서 담는다(종이 아끼기).
- 그림은 4단계 회색으로 줄여 담는다. 글자 모양은 그대로이고 파일이 절반 가까이 준다.
"""
import io
import json
import os
import sys
from datetime import date

import fitz  # PyMuPDF
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HYMN_DIR = os.path.join(ROOT, "modu", "data", "hymn")
DATA_JS = os.path.join(ROOT, "modu", "hymn-data.js")
OUT_DEFAULT = os.path.join(ROOT, "tools", "_hymnal_out", "새찬송가_악보_전체.pdf")

FONT_DIR = os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts")
FONT_THIN = os.path.join(FONT_DIR, "malgunsl.ttf")
FONT_REG = os.path.join(FONT_DIR, "malgun.ttf")
FONT_BOLD = os.path.join(FONT_DIR, "malgunbd.ttf")

MM = 72 / 25.4
PAGE_W, PAGE_H = fitz.paper_size("a4")
MARGIN = 10 * MM
BOX = fitz.Rect(MARGIN, MARGIN, PAGE_W - MARGIN, PAGE_H - MARGIN)
BOX_R = BOX.height / BOX.width          # 한 쪽에 가로를 꽉 채워 들어가는 세로/가로 비
SINGLE_MAX = 1.80                       # 이보다 길면 두 쪽으로 나눈다
PACK_MAX = 1.0                          # 이보다 짧으면 다음 장과 한 쪽에
PACK_GAP = 8 * MM
PACK_MIN_SCALE = 0.9                    # 한 쪽에 모을 때 이보다 작게 줄이지는 않는다

INK = (0.1, 0.1, 0.1)
GRAY = (0.45, 0.45, 0.45)
LINE = (0.8, 0.8, 0.8)


def load_hymns():
    s = open(DATA_JS, encoding="utf-8").read()
    arr, _ = json.JSONDecoder().raw_decode(s[s.index("["):])
    return {h["no"]: h for h in arr}


def load_sheet(no):
    """그림을 흑백 4단계로 줄여 (PIL 그림, numpy 배열) 로 돌려준다."""
    im = Image.open(os.path.join(HYMN_DIR, f"{no:03d}.webp")).convert("L")
    im = im.point(lambda v: int(round(round(v / 85) * 85)))
    return im, np.asarray(im)


def png_bytes(im):
    b = io.BytesIO()
    im.save(b, "PNG", optimize=True)
    return b.getvalue()


def white_gaps(a, min_len=6):
    """가로줄 전체가 흰 구간(악보 줄과 줄 사이)을 (시작, 끝) 으로 찾는다."""
    dark = (a < 160).sum(axis=1) <= 1
    gaps, start = [], None
    for y, w in enumerate(dark):
        if w and start is None:
            start = y
        elif not w and start is not None:
            if y - start >= min_len:
                gaps.append((start, y))
            start = None
    return gaps


def split_point(im, a):
    """두 쪽짜리 악보를 나눌 빈 줄 (gap 시작, gap 끝) 을 고른다.
    두 쪽 모두 A4 에 가로를 꽉 채워 들어가는 자리 가운데 가장 넓은 빈 곳(책의 쪽 넘김 자리),
    그런 자리가 없으면 두 쪽의 길이 차이가 가장 작은 자리."""
    w, h = im.size
    cands = []
    for g0, g1 in white_gaps(a):
        if g0 < h * 0.15 or g1 > h * 0.85:
            continue
        top_r, bot_r = g0 / w, (h - g1) / w
        cands.append((g0, g1, max(top_r, bot_r)))
    if not cands:
        return h // 2, h // 2
    fit = [c for c in cands if c[2] <= BOX_R]
    if fit:
        best = max(fit, key=lambda c: (c[1] - c[0], -abs((c[0] + c[1]) / 2 - h / 2)))
    else:
        best = min(cands, key=lambda c: c[2])
    return best[0], best[1]


def build_items(hymns):
    """장마다 쪽에 놓을 조각(그림)을 만든다. 긴 악보는 두 조각."""
    items = []
    for no in sorted(hymns):
        im, a = load_sheet(no)
        w, h = im.size
        if h / w > SINGLE_MAX:
            g0, g1 = split_point(im, a)
            pad = min(10, (g1 - g0) // 2)
            parts = [im.crop((0, 0, w, g0 + pad)), im.crop((0, g1 - pad, w, h))]
            for i, p in enumerate(parts):
                items.append({"no": no, "part": i, "img": p, "split": True})
        else:
            items.append({"no": no, "part": 0, "img": im, "split": False})
    for it in items:
        w, h = it["img"].size
        it["r"] = h / w
    return items


def group_pages(items):
    """짧은 악보는 이어지는 짧은 악보와 한 쪽에 모은다."""
    pages, i = [], 0
    while i < len(items):
        it = items[i]
        group = [it]
        if not it["split"] and it["r"] <= PACK_MAX:
            j = i + 1
            while j < len(items):
                nx = items[j]
                if nx["split"] or nx["r"] > PACK_MAX:
                    break
                cand = group + [nx]
                need = sum(c["r"] for c in cand) * BOX.width
                room = BOX.height - PACK_GAP * (len(cand) - 1)
                if room / need < PACK_MIN_SCALE:
                    break
                group = cand
                j += 1
        pages.append(group)
        i += len(group)
    return pages


def put_text(page, x, y, text, size, font="r", color=INK, align="left", fonts=None):
    if align != "left":
        tw = fonts[font].text_length(text, fontsize=size)
        x = x - tw if align == "right" else x - tw / 2
    page.insert_text((x, y), text, fontname=font, fontsize=size, color=color)


def use_fonts(page):
    page.insert_font(fontname="t", fontfile=FONT_THIN)
    page.insert_font(fontname="r", fontfile=FONT_REG)
    page.insert_font(fontname="b", fontfile=FONT_BOLD)


def link(page, rect, pno):
    page.insert_link({"kind": fitz.LINK_GOTO, "from": rect, "page": pno, "to": fitz.Point(0, 0)})


def draw_sheet_pages(doc, pages, hymns, fonts):
    """악보 쪽을 그리고 장 번호 → 쪽 번호(0부터) 를 돌려준다."""
    first_page = {}
    for group in pages:
        page = doc.new_page(width=PAGE_W, height=PAGE_H)
        pno = page.number
        n = len(group)
        need = sum(g["r"] for g in group) * BOX.width
        room = BOX.height - PACK_GAP * (n - 1)
        scale = min(1.0, room / need)
        y = BOX.y0
        for k, g in enumerate(group):
            w_px, h_px = g["img"].size
            if n == 1:
                s = min(BOX.width / w_px, BOX.height / h_px)
            else:
                s = BOX.width * scale / w_px
            dw, dh = w_px * s, h_px * s
            x0 = BOX.x0 + (BOX.width - dw) / 2
            page.insert_image(fitz.Rect(x0, y, x0 + dw, y + dh), stream=png_bytes(g["img"]))
            if g["part"] == 0:
                first_page.setdefault(g["no"], pno)
            else:
                use_fonts(page)
                h = hymns[g["no"]]
                put_text(page, BOX.x1, MARGIN - 9, f"{g['no']}장 {h['title']} (이어서)", 7.5,
                         font="r", color=GRAY, align="right", fonts=fonts)
            y += dh
            if k < n - 1:
                mid = y + PACK_GAP / 2
                page.draw_line((BOX.x0, mid), (BOX.x1, mid), color=LINE, width=0.4)
                y += PACK_GAP
    return first_page


def topic_runs(hymns):
    """주제(소분류)별 연속 구간과 대분류를 만든다."""
    runs = []
    for no in sorted(hymns):
        tags = hymns[no].get("tags") or ["기타"]
        sub = tags[0]
        major = tags[1] if len(tags) > 1 else tags[0]
        if runs and runs[-1]["sub"] == sub and runs[-1]["major"] == major:
            runs[-1]["b"] = no
        else:
            runs.append({"sub": sub, "major": major, "a": no, "b": no})
    majors = []
    for r in runs:
        if majors and majors[-1]["major"] == r["major"]:
            majors[-1]["b"] = r["b"]
            majors[-1]["subs"].append(r)
        else:
            majors.append({"major": r["major"], "a": r["a"], "b": r["b"], "subs": [r]})
    return majors


def rng(a, b):
    return f"{a}" if a == b else f"{a}–{b}"


def draw_cover(page, majors, first_page, fonts):
    use_fonts(page)
    x0, x1 = BOX.x0 + 4 * MM, BOX.x1 - 4 * MM
    put_text(page, x0, 34 * MM, "새찬송가 악보", 28, font="t")
    put_text(page, x0, 42 * MM, "1장–645장 · 주제별 차례", 11, font="r", color=GRAY)
    page.draw_line((x0, 47 * MM), (x1, 47 * MM), color=INK, width=0.6)

    col_gap = 12 * MM
    col_w = (x1 - x0 - col_gap) / 2
    top, lh = 56 * MM, 13.2
    bottom = PAGE_H - 24 * MM
    # 대분류 머리 + 소분류 줄을 두 단에 고르게 나눈다
    rows = []
    for m in majors:
        rows.append(("major", m))
        if not (len(m["subs"]) == 1 and m["subs"][0]["sub"] == m["major"]):
            for s in m["subs"]:
                rows.append(("sub", s))
        rows.append(("space", None))
    def height(part):
        return sum(lh if k != "space" else lh * 0.5 for k, _ in part)
    # 대분류 경계 가운데 두 단 중 긴 단이 가장 짧아지는 곳에서 나눈다
    cut = min((i for i, (k, _) in enumerate(rows) if k == "major" and i > 0),
              key=lambda i: max(height(rows[:i]), height(rows[i:])))
    for c, part in enumerate((rows[:cut], rows[cut:])):
        cx = x0 + c * (col_w + col_gap)
        y = top
        for k, v in part:
            if k == "space":
                y += lh * 0.5
                continue
            if k == "major":
                put_text(page, cx, y, v["major"], 10, font="b")
                put_text(page, cx + col_w, y, rng(v["a"], v["b"]), 9, font="r", color=GRAY,
                         align="right", fonts=fonts)
            else:
                put_text(page, cx + 4 * MM, y, v["sub"], 9.5, font="r")
                put_text(page, cx + col_w, y, rng(v["a"], v["b"]), 9.5, font="r",
                         align="right", fonts=fonts)
            link(page, fitz.Rect(cx, y - lh + 3, cx + col_w, y + 3), first_page[v["a"]])
            y += lh
        assert y < bottom, "주제별 차례가 첫 쪽을 넘친다"
    page.draw_line((x0, PAGE_H - 20 * MM), (x1, PAGE_H - 20 * MM), color=LINE, width=0.4)
    put_text(page, x0, PAGE_H - 15 * MM,
             "차례의 줄을 누르면 그 악보로 갑니다. 가나다순 색인은 맨 끝에 있습니다.", 8,
             font="r", color=GRAY)
    put_text(page, x1, PAGE_H - 15 * MM, f"운평장로교회 · {date.today():%Y. %m. %d.}", 8,
             font="r", color=GRAY, align="right", fonts=fonts)


CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"
CHO_BASE = {"ㄲ": "ㄱ", "ㄸ": "ㄷ", "ㅃ": "ㅂ", "ㅆ": "ㅅ", "ㅉ": "ㅈ"}


def initial(title):
    c = title.strip()[:1]
    if "가" <= c <= "힣":
        ch = CHO[(ord(c) - 0xAC00) // 588]
        return CHO_BASE.get(ch, ch)
    return "기타"


def draw_index(doc, hymns, first_page, fonts):
    """가나다순 색인. 세 단, 첫 소리(ㄱ ㄴ ㄷ …)마다 머리글."""
    # 찬송가 책 색인처럼 띄어쓰기는 무시하고 가나다순으로
    entries = sorted(((h["title"].strip(), no) for no, h in hymns.items()),
                     key=lambda e: (e[0].replace(" ", ""), e[1]))
    rows, cur = [], None
    for t, no in entries:
        ini = initial(t)
        if ini != cur:
            rows.append(("head", ini))
            cur = ini
        rows.append(("item", (t, no)))

    x0, x1 = BOX.x0 + 2 * MM, BOX.x1 - 2 * MM
    col_gap = 7 * MM
    col_w = (x1 - x0 - 2 * col_gap) / 3
    lh, size = 12.2, 8.6
    num_w = fonts["r"].text_length("000", fontsize=size) + 4
    start_page = None
    page = None
    col = 3
    y = 0
    bottom = BOX.y1 - 4 * MM

    def new_col(first_on_page_top):
        nonlocal page, col, y, start_page
        col += 1
        if col >= 3:
            page = doc.new_page(width=PAGE_W, height=PAGE_H)
            use_fonts(page)
            col = 0
            if start_page is None:
                start_page = page.number
                put_text(page, x0, BOX.y0 + 12 * MM, "가나다순 색인", 18, font="t")
                page.draw_line((x0, BOX.y0 + 16 * MM), (x1, BOX.y0 + 16 * MM), color=INK, width=0.6)
                first_on_page_top[0] = BOX.y0 + 25 * MM
            else:
                first_on_page_top[0] = BOX.y0 + 6 * MM
        y = first_on_page_top[0]

    top_ref = [0]
    for i, (k, v) in enumerate(rows):
        need = lh * (2.4 if k == "head" else 1)   # 머리글이 단 맨 아래에 홀로 남지 않게
        if page is None or y + need > bottom:
            new_col(top_ref)
        cx = x0 + col * (col_w + col_gap)
        if k == "head":
            if y > top_ref[0]:
                y += lh * 0.4
            put_text(page, cx, y, v, 10, font="b")
            y += lh
            continue
        t, no = v
        s = size
        while fonts["r"].text_length(t, fontsize=s) > col_w - num_w and s > 6.6:
            s -= 0.2
        put_text(page, cx, y, t, s, font="r")
        put_text(page, cx + col_w, y, str(no), size, font="r", color=GRAY, align="right", fonts=fonts)
        link(page, fitz.Rect(cx, y - lh + 3, cx + col_w, y + 3), first_page[no])
        y += lh
    return start_page


def build(out_path):
    hymns = load_hymns()
    fonts = {"t": fitz.Font(fontfile=FONT_THIN), "r": fitz.Font(fontfile=FONT_REG),
             "b": fitz.Font(fontfile=FONT_BOLD)}
    print(f"찬송 {len(hymns)}장 읽는 중 …", flush=True)
    items = build_items(hymns)
    pages = group_pages(items)

    doc = fitz.open()
    doc.new_page(width=PAGE_W, height=PAGE_H)  # 표지 자리(악보 쪽 번호를 안 뒤에 채운다)
    first_page = draw_sheet_pages(doc, pages, hymns, fonts)
    majors = topic_runs(hymns)
    draw_cover(doc[0], majors, first_page, fonts)
    index_page = draw_index(doc, hymns, first_page, fonts)

    toc = [[1, "주제별 차례", 1]]
    for m in majors:
        toc.append([1, f"{m['major']} {rng(m['a'], m['b'])}장", first_page[m["a"]] + 1])
        nested = not (len(m["subs"]) == 1 and m["subs"][0]["sub"] == m["major"])
        for s in m["subs"]:
            lv = 2
            if nested:
                toc.append([2, f"{s['sub']} {rng(s['a'], s['b'])}장", first_page[s["a"]] + 1])
                lv = 3
            for no in range(s["a"], s["b"] + 1):
                toc.append([lv, f"{no}장 {hymns[no]['title']}", first_page[no] + 1])
    toc.append([1, "가나다순 색인", index_page + 1])
    doc.set_toc(toc, collapse=1)
    doc.set_metadata({"title": "새찬송가 악보 (1–645장)", "author": "운평장로교회",
                      "subject": "새찬송가 악보 전체", "creator": "tools/hymnal_pdf.py"})
    try:
        doc.subset_fonts()
    except Exception as e:  # 글꼴 줄이기에 실패해도 PDF 는 만든다
        print("글꼴 줄이기 건너뜀:", e)

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    doc.save(out_path, garbage=4, deflate=True)
    split = sorted({it["no"] for it in items if it["split"]})
    packed = [[g["no"] for g in grp] for grp in pages if len(grp) > 1]
    print(f"쪽수 {doc.page_count} (표지 1 · 악보 {len(pages)} · 색인 {doc.page_count - 1 - len(pages)})")
    print(f"두 쪽으로 나눈 장 {len(split)}: {split}")
    print(f"한 쪽에 모은 장 {len(packed)}묶음: {packed}")
    print(f"크기 {os.path.getsize(out_path) / 1e6:.1f} MB → {out_path}")


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else OUT_DEFAULT)
