# 用 acct.json 里的账号调预览后端: python3 call.py <GET|PUT|POST|DELETE> <路径> ['<json>']
import json, sys, urllib.request
B = "http://localhost:8010"
a = json.load(open("acct.json"))
def req(m, p, body=None, tok=None):
    h = {"Content-Type": "application/json"}
    if tok: h["Authorization"] = "Bearer " + tok
    r = urllib.request.Request(B + p, data=json.dumps(body).encode() if body is not None else None, headers=h, method=m)
    with urllib.request.urlopen(r) as x:
        t = x.read(); return json.loads(t) if t else None
pair = req("POST", "/session/refresh", {"refresh_token": a["refresh"]})["data"]
a["refresh"] = pair["refresh_token"]; json.dump(a, open("acct.json", "w"))
m, p = sys.argv[1], sys.argv[2]
body = json.loads(sys.argv[3]) if len(sys.argv) > 3 else None
print(json.dumps(req(m, p, body, pair["access_token"]), ensure_ascii=False)[:2000])
