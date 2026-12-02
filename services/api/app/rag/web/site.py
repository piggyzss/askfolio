"""整站导入的第一步: 给一个文档站的地址, 找出要导入哪些页 (docs/ideas/rag/web-docs-source.md「公共知识库」).

只找地址, 不取正文: 每一页之后照样走 page.fetch_page (网站规则、防 SSRF、抽正文, 和单页导入同一套).
按这个顺序找, 找到就停 (越往前越干净、越明确是网站自己愿意给的):

  1. llms.txt       网站专门放出来给 AI 读的目录 (Markdown 里的一串链接)
  2. GitHub 目录    github.com/<owner>/<repo>/tree/<分支>/<目录>: 仓库里的 .md / .mdx 文件, 直接拿原始文件
  3. sitemap.xml    网站的页面清单 (robots.txt 里写的, 或者 /sitemap.xml), 只留给定路径下面的
  4. 顺着链接找     从给的那一页出发, 只跟同一个网站、同一个路径下面的链接, 广度优先

         root url ──▶ llms.txt? ──no──▶ github tree? ──no──▶ sitemap? ──no──▶ crawl links
                         │yes              │yes                 │yes              │
                         ▼                 ▼                    ▼                 ▼
                    links under prefix · same site · deduped · capped at max_pages

不自动找的两种 (公共库的抓取设置里指定): from_index_pages 只取几个列表页上的链接; from_list 就用给的清单.

上面四种的解析都是纯函数 (parse_llms_txt / parse_sitemap / github_files / page_links), 测试不用联网.
找到的页数超过 max_pages 时截断, 并在结果里说清楚 (truncated): 每次整站导入有页数上限, 不给对方网站添负担.
"""

import asyncio
import json
import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Literal
from urllib.parse import urldefrag, urljoin, urlsplit, urlunsplit
from xml.etree import ElementTree

from app.rag.web.fetch import FetchBlocked, Response, safe_get

Method = Literal["llms_txt", "github", "sitemap", "crawl", "index_pages", "list"]

LIST_MAX_BYTES = 5_000_000  # llms.txt / sitemap / GitHub 文件树: 比一页网页大, 但也要有上限
SMALL_TIMEOUT = 15.0
# 顺着链接找时最多打开几页 (只为了找链接; 真正导入的页数另有上限)
CRAWL_MAX_VISITS = 60
# 临时的网络问题等几秒再试一次 (测试里设成 0)
RETRY_DELAY = 3.0

# 不是文档页的文件 (图片、压缩包、样式…): 顺着链接找和 sitemap 里都跳过
_SKIP_SUFFIXES = (
    ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".ico", ".pdf", ".zip", ".gz", ".tar",
    ".css", ".js", ".json", ".xml", ".rss", ".mp4", ".mp3", ".woff", ".woff2",
)  # fmt: skip
_MARKDOWN_LINK = re.compile(r"\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+\"[^\"]*\")?\s*\)")
_HREF = re.compile(r"""<a\s[^>]*?href\s*=\s*["']([^"'#][^"']*)["']""", re.IGNORECASE)
_GITHUB_TREE = re.compile(r"^/([^/]+)/([^/]+)/tree/([^/]+)(?:/(.*))?$")
_DOC_SUFFIXES = (".md", ".mdx", ".markdown")


@dataclass(frozen=True)
class SitePages:
    method: Method  # 用哪种办法找到的
    urls: list[str]  # 要导入的页 (按网站给的顺序, 去重)
    truncated: bool  # 找到的比 max_pages 多, 截掉了


# ---------- 纯函数: 地址 ----------


def normalize(url: str) -> str:
    """去掉 #片段和末尾多余的斜杠 (根路径保留), 用来去重."""
    url, _ = urldefrag(url.strip())
    p = urlsplit(url)
    path = p.path.rstrip("/") or "/"
    return urlunsplit((p.scheme.lower(), p.netloc.lower(), path, p.query, ""))


def prefix_of(root: str) -> tuple[str, str]:
    """(网站, 路径前缀): https://nextjs.org/docs/app → ("https://nextjs.org", "/docs/app")."""
    p = urlsplit(normalize(root))
    return f"{p.scheme}://{p.netloc}", ("" if p.path == "/" else p.path)


def under(url: str, root: str) -> bool:
    """url 是不是在 root 这个网站、这个路径下面 (/docs 下面有 /docs/x, 没有 /docsearch)."""
    site, prefix = prefix_of(root)
    u = urlsplit(normalize(url))
    if f"{u.scheme}://{u.netloc}" != site:
        return False
    return not prefix or u.path == prefix or u.path.startswith(prefix + "/")


def _is_page(url: str) -> bool:
    p = urlsplit(url)
    return p.scheme in {"http", "https"} and not p.path.lower().endswith(_SKIP_SUFFIXES)


def _keep(urls: list[str], root: str, max_pages: int) -> tuple[list[str], bool]:
    """只留 root 下面的文档页, 去重保序, 截到 max_pages."""
    seen: dict[str, None] = {}
    for u in urls:
        n = normalize(u)
        if _is_page(n) and under(n, root):
            seen.setdefault(n, None)
    found = list(seen)
    return found[:max_pages], len(found) > max_pages


# ---------- 纯函数: 四种来源的解析 ----------


def parse_llms_txt(text: str, base: str) -> list[str]:
    """llms.txt 是 Markdown: 标题、一段说明、几组「- [名字](地址): 说明」. 取出所有链接 (相对地址按 base 补全)."""
    return [urljoin(base, m.group(1)) for m in _MARKDOWN_LINK.finditer(text)]


def parse_sitemap(xml: str) -> tuple[list[str], list[str]]:
    """sitemap.xml → (页面地址, 子 sitemap 地址). 网站页多时会拆成一个索引 + 好几个子 sitemap."""
    try:
        root = ElementTree.fromstring(xml)
    except ElementTree.ParseError:
        return [], []
    pages: list[str] = []
    children: list[str] = []
    for el in root.iter():
        if not el.tag.endswith("loc") or not el.text:
            continue
        parent_is_index = root.tag.endswith("sitemapindex")
        (children if parent_is_index else pages).append(el.text.strip())
    return pages, children


def sitemaps_in_robots(robots_txt: str) -> list[str]:
    """robots.txt 里「Sitemap: 地址」那几行."""
    out = []
    for line in robots_txt.splitlines():
        key, _, value = line.partition(":")
        if key.strip().lower() == "sitemap" and value.strip():
            out.append(value.strip())
    return out


@dataclass(frozen=True)
class GithubTree:
    owner: str
    repo: str
    branch: str
    path: str  # 仓库里的目录, 空 = 整个仓库


def github_tree_of(url: str) -> GithubTree | None:
    """github.com/<owner>/<repo>/tree/<分支>/<目录> → GithubTree; 不是这种地址返回 None."""
    p = urlsplit(url.strip())
    if p.hostname not in {"github.com", "www.github.com"}:
        return None
    m = _GITHUB_TREE.match(p.path.rstrip("/"))
    if not m:
        return None
    owner, repo, branch, path = m.groups()
    return GithubTree(owner, repo, branch, (path or "").strip("/"))


def github_files(tree_json: str, tree: GithubTree) -> list[str]:
    """GitHub 的文件树 (git/trees/<分支>?recursive=1) → 目录下所有 Markdown 文件的原始地址, 按路径排序."""
    try:
        items = json.loads(tree_json).get("tree", [])
    except (ValueError, AttributeError):
        return []
    prefix = f"{tree.path}/" if tree.path else ""
    paths = sorted(
        str(i["path"])
        for i in items
        if isinstance(i, dict)
        and i.get("type") == "blob"
        and str(i.get("path", "")).startswith(prefix)
        and str(i.get("path", "")).lower().endswith(_DOC_SUFFIXES)
    )
    return [
        f"https://raw.githubusercontent.com/{tree.owner}/{tree.repo}/{tree.branch}/{p}"
        for p in paths
    ]


def page_links(html: str, base: str) -> list[str]:
    """一页 HTML 里的链接 (相对地址补全, 去掉 #片段)."""
    return [urldefrag(urljoin(base, m.group(1)))[0] for m in _HREF.finditer(html)]


# ---------- 联网: 按顺序试 ----------

Get = Callable[[str], Awaitable[Response]]


def _getter(user_agent: str) -> Get:
    async def get(url: str) -> Response:
        return await safe_get(
            url, user_agent=user_agent, max_bytes=LIST_MAX_BYTES, timeout=SMALL_TIMEOUT
        )

    return get


async def _page(get: Get, url: str) -> tuple[str, str] | None:
    """取一个文件: (文字, 跳转之后实际的地址); 不是 200 或取不到返回 None (下一种办法接着试).
    相对链接要按**实际的地址**补全: /docs/tutorial 跳到 /docs/tutorial/ 以后, "a.html" 是 /docs/tutorial/a.html."""
    # 网络抖一下 (超时、连不上、对方 5xx) 就再试一次: 不然整个库会因为一次抖动只找到一页
    for attempt in range(2):
        try:
            r = await get(url)
        except FetchBlocked as e:
            if attempt == 0 and e.reason in {"timeout", "network"}:
                await asyncio.sleep(RETRY_DELAY)
                continue
            return None
        if r.status >= 500 and attempt == 0:
            await asyncio.sleep(RETRY_DELAY)
            continue
        return (r.body.decode("utf-8", errors="replace"), r.url) if r.status == 200 else None
    return None


async def _text(get: Get, url: str) -> str | None:
    got = await _page(get, url)
    return got[0] if got else None


async def _from_llms_txt(get: Get, root: str, max_pages: int) -> SitePages | None:
    site, prefix = prefix_of(root)
    # 先找路径下面的 (nextjs.org/docs/llms.txt), 再找网站根上的
    for candidate in dict.fromkeys([f"{site}{prefix}/llms.txt", f"{site}/llms.txt"]):
        text = await _text(get, candidate)
        if text:
            urls, cut = _keep(parse_llms_txt(text, candidate), root, max_pages)
            if urls:
                return SitePages("llms_txt", urls, cut)
    return None


async def _from_github(get: Get, root: str, max_pages: int) -> SitePages | None:
    tree = github_tree_of(root)
    if tree is None:
        return None
    api = (
        f"https://api.github.com/repos/{tree.owner}/{tree.repo}/git/trees/{tree.branch}?recursive=1"
    )
    text = await _text(get, api)
    files = github_files(text, tree) if text else []
    if not files:
        return None
    return SitePages("github", files[:max_pages], len(files) > max_pages)


async def _from_sitemap(get: Get, root: str, max_pages: int) -> SitePages | None:
    site, _ = prefix_of(root)
    robots = await _text(get, f"{site}/robots.txt") or ""
    queue = sitemaps_in_robots(robots) or [f"{site}/sitemap.xml"]
    pages: list[str] = []
    seen: set[str] = set()
    # 索引最多展开两层、最多读 20 个 sitemap: 大网站的 sitemap 可能有几百个
    while queue and len(seen) < 20:
        url = queue.pop(0)
        if url in seen:
            continue
        seen.add(url)
        text = await _text(get, url)
        if not text:
            continue
        found, children = parse_sitemap(text)
        pages += found
        queue += children
    urls, cut = _keep(pages, root, max_pages)
    return SitePages("sitemap", urls, cut) if urls else None


async def _from_crawl(get: Get, root: str, max_pages: int) -> SitePages:
    start = normalize(root)
    found: dict[str, None] = {start: None}
    queue = [start]
    visits = 0
    while queue and visits < CRAWL_MAX_VISITS and len(found) <= max_pages:
        url = queue.pop(0)
        visits += 1
        got = await _page(get, url)
        if not got:
            continue
        html, base = got
        for link in page_links(html, base):
            n = normalize(link)
            if n not in found and _is_page(n) and under(n, root):
                found[n] = None
                queue.append(n)
    urls = list(found)
    return SitePages("crawl", urls[:max_pages], len(urls) > max_pages)


def from_list(urls: list[str], max_pages: int) -> SitePages:
    """精选清单: 就是这几页 (去重保序), 不联网找."""
    found = list(dict.fromkeys(normalize(u) for u in urls if u.strip()))
    return SitePages("list", found[:max_pages], len(found) > max_pages)


async def from_index_pages(
    pages: list[str], prefix: str, *, user_agent: str, max_pages: int, get: Get | None = None
) -> SitePages:
    """只取给定这几页上的链接 (一层, 不往下找), 留在 prefix 下面的; 路径最后一段带冒号的不要
    (维基百科的「Category:」「Help:」「File:」这类不是文章). 给 VOA 系列的列表页用."""
    get = get or _getter(user_agent)
    found: dict[str, None] = {}
    for start in pages:
        got = await _page(get, start)
        html, base = got or ("", start)
        for link in page_links(html, base):
            n = normalize(link)
            last = urlsplit(n).path.rsplit("/", 1)[-1]
            if ":" in last or n in pages:
                continue
            if _is_page(n) and under(n, prefix):
                found.setdefault(n, None)
    urls = list(found)
    return SitePages("index_pages", urls[:max_pages], len(urls) > max_pages)


async def discover(
    root: str, *, user_agent: str, max_pages: int, get: Get | None = None
) -> SitePages:
    """按 llms.txt → GitHub 目录 → sitemap → 顺着链接 的顺序找页. get 可以注入 (测试用假的网络)."""
    get = get or _getter(user_agent)
    for way in (_from_llms_txt, _from_github, _from_sitemap):
        found = await way(get, root, max_pages)
        if found:
            return found
    return await _from_crawl(get, root, max_pages)
