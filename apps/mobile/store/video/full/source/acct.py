# 建一个新的测试账号 (假短信, 验证码 000000): python3 acct.py <手机号> <昵称>
import json, sys, urllib.request
phone, nick = sys.argv[1], sys.argv[2]
def call(path, body, token=None, method="POST"):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    r = urllib.request.Request("http://localhost:8010" + path, data=json.dumps(body).encode(), headers=h, method=method)
    return json.load(urllib.request.urlopen(r)) if method == "POST" else urllib.request.urlopen(r)
p = call("/session/phone", {"phone": phone, "code": "000000"})["data"]
call("/me/profile/nickname", {"nickname": nick}, p["access_token"], "PUT")
json.dump({"refresh": p["refresh_token"], "user": p["user"]["id"], "access": p["access_token"]}, open("acct.json", "w"))
print(p["user"]["id"])
