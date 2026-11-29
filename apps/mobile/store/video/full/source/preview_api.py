# 只给录屏用的预览后端 (8010): 本机代理 (Clash fake-ip) 把域名解析成 198.18.x.x, 网页导入的安全检查会当成内网挡掉.
# 这里放行这一个网段再启动 (连接照样走代理到真实网站). 不改仓库代码; 线上没有这个问题.
import ipaddress, os, sys
sys.path.insert(0, os.getcwd())  # 在哪个工作区的 services/api 里启动, 就用哪份后端代码
from app.rag.web import fetch
_orig = fetch.is_public
FAKE = ipaddress.ip_network("198.18.0.0/15")
fetch.is_public = lambda ip: ipaddress.ip_address(ip) in FAKE or _orig(ip)
import uvicorn
uvicorn.run("app.main:app", port=8010)
