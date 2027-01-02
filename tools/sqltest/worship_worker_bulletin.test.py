# 주일 자료 워커의 주보 저장 — 편집실에서 반영한 주보를 덮지 않고, 순서는 설교 매니저를 따른다 (2027-01-02). 가짜 자료만 쓴다
import json, os, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import worship_worker as w

calls, bad, EXIST = [], 0, []


def ok(name, cond):
    global bad
    print(("ok  " if cond else "FAIL ") + name)
    bad += not cond


def rest(method, path, body=None, prefer=None):
    calls.append((method, path, body))
    if method != "GET":
        return None
    if path.startswith("bulletins?select=id,data"):
        return EXIST
    if path.startswith("bulletins?select=ss"):
        return [{"ss": {"from": "studio"}}]
    return []


w.rest = rest
W = [{"label": "찬송", "detail": "90장", "aud": "all"}, {"label": "기도송", "detail": "x", "aud": "accomp"},
     {"label": "목회 기도", "detail": "비밀", "body": "기도문", "aud": "pastor"}, {"label": "성경봉독"},
     {"label": "말씀강해", "detail": ""}, {"label": "축도", "detail": "", "aud": "pastor"}]
S = {"id": 1, "sermon_date": "2027-01-10", "title": "제목", "scripture": "시편 1편", "preacher": "시험 목사", "worship_order": json.dumps(W)}
with tempfile.TemporaryDirectory() as d:
    with open(os.path.join(d, "주보.json"), "w", encoding="utf-8") as f:
        json.dump({"order": [{"label": "지어낸 순서", "detail": ""}]}, f)
    EXIST = [{"id": "b", "data": {"studio": True, "order": [1]}}]
    r = w.save_bulletin(S, d, {})
    ok("편집실에서 반영한 주보는 쓰지 않는다", r and not [c for c in calls if c[0] != "GET"])
    EXIST = []
    w.save_bulletin(S, d, {})
    data = [c for c in calls if c[0] == "POST"][0][2]["data"]
    ok("순서는 설교 매니저대로", [(o["name"], o["detail"]) for o in data["order"]] == [
        ("찬송", "90장"), ("목회 기도", ""), ("성경봉독", "시편 1편"), ("말씀강해", "제목"), ("축도", "시험 목사")])
    ok("기도문은 나가지 않는다", "비밀" not in json.dumps(data, ensure_ascii=False) and "기도문" not in json.dumps(data, ensure_ascii=False))
    ok("자율 기간과 편집실 시간표를 따른다", "자율" in data["dawn"] and data["service_schedule"] == {"from": "studio"})
    calls.clear()
    w.save_bulletin({**S, "worship_order": None}, d, {})
    ok("설교 매니저가 비어 있으면 예전처럼", [c for c in calls if c[0] == "POST"][0][2]["data"]["order"][0]["name"] == "지어낸 순서")
ok("평소대로 돌리면 자율을 쓰지 않는다", w.dawn_rest_text({"changes": [{"from": "2026-12-27", "mode": "winter"}, {"from": "2027-03-07", "mode": ""}]}, "2027-03-14") == "")
sys.exit(1 if bad else 0)
