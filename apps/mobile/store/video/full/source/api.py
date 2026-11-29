# 用 acct.json 里的刷新令牌调后端: python3 api.py pref <quick|explain|cards|auto>  |  python3 api.py kb
import json, sys, urllib.request
B = "http://localhost:8010"
a = json.load(open("acct.json"))
def req(method, path, body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    r = urllib.request.Request(B + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
    with urllib.request.urlopen(r) as resp:
        t = resp.read(); return json.loads(t) if t else None
pair = req("POST", "/session/refresh", {"refresh_token": a["refresh"]})["data"]
a["refresh"] = pair["refresh_token"]; json.dump(a, open("acct.json", "w"))
tok = pair["access_token"]
kb = req("GET", "/knowledge-bases", token=tok)["data"]["items"][0]["id"]
if sys.argv[1] == "pref":
    req("PUT", f"/knowledge-bases/{kb}/learn/preference", {"preference": sys.argv[2]}, tok); print("pref", sys.argv[2])
elif sys.argv[1] == "kb":
    print(kb)
    for d in req("GET", f"/knowledge-bases/{kb}/documents", token=tok)["data"]["items"]: print(d["id"], d["filename"])
