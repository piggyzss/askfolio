"""导入一个网页: 先问网站让不让, 再安全地取, 最后抽正文. 任何一步不行就抛 WebImportError(原因), 不存任何东西.

  1. 网址合规 (fetch.check_url)、GitHub 文件页换成原始文件
  2. 不在「明文禁止 AI 使用」的名单里 (rules.AI_PROHIBITED_SITES, 人工维护: 有的网站只在文字里写, 程序读不到)
  3. robots.txt 允许我们 (取不到 robots.txt —— 服务器出错、连不上 —— 按「不允许」处理: 不确定就不抓)
  4. /.well-known/tdmrep.json 没有保留文本和数据挖掘的权利
  5. 取页面: 401 / 402 / 403 = 要登录或付费, 停; 不是 200 就停
  6. 响应头 X-Robots-Tag、tdm-reservation; 网页 <head> 里的 robots / tdm-reservation meta
  7. 只收 HTML、Markdown、纯文本; 抽出来是空的 (全靠脚本渲染的页面) 就报「没有可读的正文」
  8. 记下能读到的许可证 (网页的 <link rel="license">; GitHub 仓库的 LICENSE): 只记录, 不影响导入
跳转到了别的网站, 会对新网站再查一遍 2、3、4.
"""

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from urllib.parse import urlsplit, urlunsplit

from app.rag.web import extract, rules
from app.rag.web.fetch import FetchBlocked, check_url, safe_get

ROBOTS_MAX_BYTES = 512_000
SMALL_TIMEOUT = 10.0


class WebImportError(Exception):
    """不能导入. reason 是固定的短词 (界面按它给说明), detail 给日志看."""

    def __init__(self, reason: str, detail: str = "") -> None:
        super().__init__(f"{reason}: {detail}" if detail else reason)
        self.reason = reason
        self.detail = detail


@dataclass(frozen=True)
class FetchedPage:
    url: str  # 用户给的网址 (显示给用户、点回原网页用的)
    final_url: str  # 实际取到内容的网址 (跳转之后)
    title: str
    markdown: str
    license: str | None  # SPDX 名字 (MIT、Apache-2.0、CC-BY-4.0…) 或许可证页面的网址; 读不到是 None
    fetched_at: datetime


def _origin(url: str) -> str:
    p = urlsplit(url)
    return urlunsplit((p.scheme, p.netloc, "", "", ""))


async def _site_allows(url: str, *, user_agent: str) -> None:
    """robots.txt 和 tdmrep.json: 网站整体的规则."""
    origin = _origin(url)
    try:
        robots = await safe_get(
            f"{origin}/robots.txt",
            user_agent=user_agent,
            max_bytes=ROBOTS_MAX_BYTES,
            timeout=SMALL_TIMEOUT,
            accept="text/plain",
        )
    except FetchBlocked as e:
        if e.reason in {"address", "scheme", "port", "credentials", "host"}:
            raise WebImportError("blocked_address", str(e)) from e
        raise WebImportError("robots_unavailable", str(e)) from e
    if robots.status >= 500:
        raise WebImportError("robots_unavailable", f"robots.txt returned {robots.status}")
    text = robots.body.decode("utf-8", errors="replace") if robots.status == 200 else None
    if not rules.robots_allows(text, url):
        raise WebImportError("robots", "robots.txt disallows this page")

    try:
        tdm = await safe_get(
            f"{origin}/.well-known/tdmrep.json",
            user_agent=user_agent,
            max_bytes=ROBOTS_MAX_BYTES,
            timeout=SMALL_TIMEOUT,
            accept="application/json",
        )
        tdm_text = tdm.body.decode("utf-8", errors="replace") if tdm.status == 200 else None
    except FetchBlocked:
        tdm_text = None  # 没有这个文件是常态; 取不到也当没声明 (页面本身的头和 meta 还会再查)
    if rules.tdm_reserved_by_file(tdm_text, url):
        raise WebImportError(
            "tdm_reserved", "the site reserves text and data mining rights (tdmrep.json)"
        )


async def _github_license(repo: tuple[str, str], *, user_agent: str) -> str | None:
    owner, name = repo
    try:
        r = await safe_get(
            f"https://api.github.com/repos/{owner}/{name}/license",
            user_agent=user_agent,
            max_bytes=200_000,
            timeout=SMALL_TIMEOUT,
            accept="application/vnd.github+json",
        )
        if r.status != 200:
            return None
        spdx = json.loads(r.body).get("license", {}).get("spdx_id")
        return spdx if spdx and spdx != "NOASSERTION" else None
    except (FetchBlocked, ValueError, AttributeError):
        return None


def _charset(content_type: str) -> str:
    for part in content_type.split(";")[1:]:
        key, _, value = part.strip().partition("=")
        if key.lower() == "charset" and value:
            return value.strip("\"' ")
    return "utf-8"


async def fetch_page(url: str, *, user_agent: str, max_bytes: int, timeout: float) -> FetchedPage:
    url = url.strip()
    # 明文禁止 AI 使用的网站 (rules.AI_PROHIBITED_SITES): 一个请求都不发
    if evidence := rules.ai_prohibited(url):
        raise WebImportError("ai_prohibited", evidence)
    source = extract.source_of(url)
    try:
        check_url(source.fetch_url)
    except FetchBlocked as e:
        raise WebImportError("blocked_address", str(e)) from e

    await _site_allows(source.fetch_url, user_agent=user_agent)
    try:
        page = await safe_get(
            source.fetch_url,
            user_agent=user_agent,
            max_bytes=max_bytes,
            timeout=timeout,
            accept="text/html, text/markdown, text/plain;q=0.9",
        )
    except FetchBlocked as e:
        reason = {"too_large": "too_large", "timeout": "timeout"}.get(
            e.reason,
            "blocked_address"
            if e.reason in {"address", "scheme", "port", "credentials", "host"}
            else "unreachable",
        )
        raise WebImportError(reason, str(e)) from e
    if page.status in {401, 402, 403, 407}:
        raise WebImportError("login_required", f"HTTP {page.status}")
    if page.status != 200:
        raise WebImportError(
            "not_found" if page.status in {404, 410} else "unreachable", f"HTTP {page.status}"
        )
    if evidence := rules.ai_prohibited(page.url):  # 跳转到了禁止 AI 使用的网站
        raise WebImportError("ai_prohibited", evidence)
    if _origin(page.url) != _origin(source.fetch_url):
        await _site_allows(
            page.url, user_agent=user_agent
        )  # 跳到了别的网站: 按那个网站的规则再查一遍

    header_robots = page.headers.get("x-robots-tag")
    if header_robots and (d := rules.blocking_directive([header_robots])):
        raise WebImportError("no_ai", f"X-Robots-Tag: {d}")
    if rules.tdm_reserved_by_header(page.headers):
        raise WebImportError("tdm_reserved", "tdm-reservation header")

    content_type = page.headers.get("content-type", "")
    text = page.body.decode(_charset(content_type), errors="replace")
    license_ = None
    if extract.is_html_type(content_type):
        signals = rules.html_signals(text)
        if d := rules.blocking_directive(signals.robots):
            raise WebImportError("no_ai", f"meta robots: {d}")
        if signals.tdm_reserved:
            raise WebImportError("tdm_reserved", "tdm-reservation meta")
        license_ = signals.license_url
        got = extract.from_html(text, page.url)
    elif extract.is_text_type(content_type) or (
        content_type == "" and source.fetch_url.endswith((".md", ".txt"))
    ):
        got = extract.from_text(text, page.url)
    else:
        raise WebImportError("unsupported_type", content_type or "unknown")
    if not got.markdown:
        raise WebImportError("empty", "no readable text (the page may need JavaScript)")

    if source.github_repo:
        license_ = await _github_license(source.github_repo, user_agent=user_agent) or license_
    return FetchedPage(
        url=url,
        final_url=page.url,
        title=got.title,
        markdown=got.markdown,
        license=license_,
        fetched_at=datetime.now(UTC),
    )
