"""网站让不让我们存一份 (纯函数, 不联网): 任何一条说「不」就不导入, 并告诉用户是哪一条.

为什么这么保守 (作者的要求: 安全、合法地存, 能想到的风险都规避):
  - robots.txt         网站对自动程序的通用规则. 用户替自己抓一页不算爬虫, 但我们照样守, 表示尊重
  - noai               越来越多网站用它表示「不许 AI 使用」(meta robots / X-Robots-Tag)
  - noarchive          「不许保存副本」: 我们存的正是一份副本, 所以也守
  - TDM 保留           欧盟版权法给网站的「文本和数据挖掘」退出权 (TDMRep 规范): 响应头 / meta / .well-known/tdmrep.json
  - 明令禁止 AI 使用   有的网站只在文字里写「不许放进大模型 / AI 产品」, 程序读不到: AI_PROHIBITED_SITES 人工维护,
                       每一项写明证据. 用户自己导入也不行 (我们会算向量、交给模型回答 = 放进了 AI 产品)
  - 许可证             只记下来 (署名、以后判断能不能进公共知识库), 不因为没有许可证就拒绝: 存进自己的知识库自己读
"""

import fnmatch
import json
import re
from dataclasses import dataclass
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

# 我们在 robots.txt 里认的名字 (User-Agent 的第一段)
ROBOT_NAME = "AskfolioBot"

# 这些指令出现在 meta robots / X-Robots-Tag 里就不导入
BLOCKING_DIRECTIVES = {"noai", "noarchive", "none"}


# 在网站上明文禁止把内容用于大模型 / 生成式 AI 的网站 (机器读不到, 人工维护). 键是域名, 子域名一样算; 值是证据.
# 加一项之前先读过对方的条款, 把原话所在的网址写在这里 (2026-12-01 作者定: 这类网址用户也不能导入, 规避风险)
AI_PROHIBITED_SITES: dict[str, str] = {
    # 「This book may not be used in the training of large language models or otherwise be ingested into
    #  large language models or generative AI offerings without OpenStax's prior written permission.」
    "openstax.org": "https://openstax.org/books/psychology-2e/pages/preface",
}


def ai_prohibited(url: str) -> str | None:
    """这个网址所在的网站是不是明文禁止 AI 使用; 是就返回证据地址."""
    host = (urlsplit(url).hostname or "").lower().rstrip(".")
    for site, evidence in AI_PROHIBITED_SITES.items():
        if host == site or host.endswith("." + site):
            return evidence
    return None


def robots_allows(robots_txt: str | None, url: str) -> bool:
    """robots.txt 允不允许我们 (AskfolioBot, 没有专门写就看 *) 访问这个网址. 没有 robots.txt (None) = 允许."""
    if robots_txt is None:
        return True
    parser = RobotFileParser()
    parser.parse(robots_txt.splitlines())
    return parser.can_fetch(ROBOT_NAME, url)


def blocking_directive(values: list[str]) -> str | None:
    """meta robots / X-Robots-Tag 的值里有没有不许我们存的指令. 有就返回是哪个.

    值的格式: "noindex, noai" 或者 "googlebot: noarchive" (只对某个爬虫) —— 指定了别的爬虫的不算, 指定我们或没指定的算.
    """
    for value in values:
        directives = value
        prefix = re.match(r"\s*([A-Za-z0-9_-]+)\s*:(.*)", value)
        # 「googlebot: noarchive」只管 Google; 但 max-snippet:20 这类本身带冒号的是指令, 不是爬虫名
        if prefix and prefix.group(1).lower() not in _COLON_DIRECTIVES:
            if prefix.group(1).lower() not in {ROBOT_NAME.lower(), "*"}:
                continue
            directives = prefix.group(2)
        for d in re.split(r"[,\s]+", directives.lower()):
            if d in BLOCKING_DIRECTIVES:
                return d
    return None


# 本身就带冒号的指令 (冒号前面不是爬虫名)
_COLON_DIRECTIVES = {"unavailable_after", "max-snippet", "max-image-preview", "max-video-preview"}


@dataclass(frozen=True)
class HtmlSignals:
    """从网页 <head> 里读到的: robots 指令、TDM 保留、许可证链接."""

    robots: list[str]
    tdm_reserved: bool
    license_url: str | None


_META = re.compile(r"<meta\b[^>]*>", re.IGNORECASE)
_LINK = re.compile(r"<link\b[^>]*>", re.IGNORECASE)
_ATTR = re.compile(r"""([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))""")


def _attrs(tag: str) -> dict[str, str]:
    return {
        m.group(1).lower(): (m.group(3) or m.group(4) or m.group(5) or "")
        for m in _ATTR.finditer(tag)
    }


def html_signals(html: str) -> HtmlSignals:
    """只看 <head> 部分 (正文里出现的 meta 字样不算)."""
    end = html.lower().find("</head>")
    head = html if end < 0 else html[:end]
    robots: list[str] = []
    tdm = False
    for tag in _META.findall(head):
        a = _attrs(tag)
        name = a.get("name", "").lower()
        content = a.get("content", "")
        if name in {"robots", ROBOT_NAME.lower()}:
            robots.append(content)
        if name == "tdm-reservation" and content.strip() == "1":
            tdm = True
    license_url = None
    for tag in _LINK.findall(head):
        a = _attrs(tag)
        if "license" in a.get("rel", "").lower().split() and a.get("href"):
            license_url = a["href"]
            break
    return HtmlSignals(robots=robots, tdm_reserved=tdm, license_url=license_url)


def tdm_reserved_by_header(headers: dict[str, str]) -> bool:
    """响应头 tdm-reservation: 1 = 网站保留了文本和数据挖掘的权利."""
    return headers.get("tdm-reservation", "").strip() == "1"


def tdm_reserved_by_file(tdmrep_json: str | None, url: str) -> bool:
    """/.well-known/tdmrep.json: 一组 {"location": 路径模式, "tdm-reservation": 0 或 1}, 第一条匹配的说了算. 读不懂 = 没有声明."""
    if not tdmrep_json:
        return False
    try:
        rules = json.loads(tdmrep_json)
    except ValueError:
        return False
    if not isinstance(rules, list):
        return False
    path = urlsplit(url).path or "/"
    for rule in rules:
        if not isinstance(rule, dict):
            continue
        location = str(rule.get("location", ""))
        if location and fnmatch.fnmatchcase(
            path, location if location.startswith("/") else "/" + location
        ):
            return str(rule.get("tdm-reservation", "0")) == "1"
    return False
