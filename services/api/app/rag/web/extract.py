"""网页 → 正文 Markdown.

- GitHub 上的文件页 (github.com/<owner>/<repo>/blob/<branch>/docs/x.md) 换成原始文件 (raw.githubusercontent.com):
  很多项目的文档本来就是仓库里的 Markdown, 直接拿原文件最干净
- Markdown / 纯文本 (包括 llms.txt、llms-full.txt: 网站专门放出来给 AI 读的版本) 原样用
- HTML 用 trafilatura 抽正文: 去掉导航栏、页脚、侧栏、广告、脚本, 保留标题层级、列表、表格、代码块; 不要图片
  (只存文字: 图片既可能有版权问题, 也用不上 —— 检索和出题只看文字)
"""

import html
import re
from dataclasses import dataclass
from urllib.parse import urlsplit

import trafilatura

_GITHUB_BLOB = re.compile(r"^/([^/]+)/([^/]+)/blob/(.+)$")


@dataclass(frozen=True)
class Source:
    fetch_url: str  # 真正去请求的网址
    github_repo: tuple[str, str] | None  # (owner, repo): 能去查仓库的许可证


def source_of(url: str) -> Source:
    """GitHub 的文件页换成原始文件; 其他网址不变."""
    parts = urlsplit(url)
    if parts.hostname in {"github.com", "www.github.com"}:
        m = _GITHUB_BLOB.match(parts.path)
        if m:
            owner, repo, rest = m.groups()
            return Source(f"https://raw.githubusercontent.com/{owner}/{repo}/{rest}", (owner, repo))
        segments = [s for s in parts.path.split("/") if s]
        return Source(url, (segments[0], segments[1]) if len(segments) >= 2 else None)
    if parts.hostname == "raw.githubusercontent.com":
        segments = [s for s in parts.path.split("/") if s]
        return Source(url, (segments[0], segments[1]) if len(segments) >= 2 else None)
    return Source(url, None)


def is_text_type(content_type: str) -> bool:
    """Markdown / 纯文本: 原样用."""
    base = content_type.split(";")[0].strip().lower()
    return base in {"text/plain", "text/markdown", "text/x-markdown"}


def is_html_type(content_type: str) -> bool:
    base = content_type.split(";")[0].strip().lower()
    return base in {"text/html", "application/xhtml+xml"}


@dataclass(frozen=True)
class Extracted:
    title: str
    markdown: str


def from_html(html: str, url: str) -> Extracted:
    """抽正文转成 Markdown. 抽不出正文 (空页面、全是脚本渲染的页面) 时 markdown 是空的, 由调用方报错."""
    text = trafilatura.extract(
        html,
        url=url,
        output_format="markdown",
        include_tables=True,
        include_formatting=True,
        include_links=False,  # 链接文字留着, 网址不要: 正文更干净, 检索不会被一串网址干扰
        include_images=False,
        include_comments=False,
        favor_recall=True,  # 宁可多留一点 (技术文档的代码块、注意事项框容易被当成杂项删掉)
    )
    meta = trafilatura.extract_metadata(html, default_url=url)
    title = (
        (meta.title if meta and meta.title else "")
        or _first_heading(text or "")
        or (urlsplit(url).path.rstrip("/").rsplit("/", 1)[-1] or urlsplit(url).hostname or "page")
    )
    return Extracted(title=title.strip(), markdown=(text or "").strip())


def from_text(text: str, url: str) -> Extracted:
    """Markdown / 纯文本原样用; 标题取第一个 # 标题, 没有就用文件名."""
    name = urlsplit(url).path.rstrip("/").rsplit("/", 1)[-1] or urlsplit(url).hostname or "page"
    return Extracted(title=(_first_heading(text) or name).strip(), markdown=text.strip())


def _first_heading(text: str) -> str | None:
    m = re.search(r"^#{1,3}\s+(.+)$", text, re.MULTILINE)
    return (_plain(m.group(1)) or None) if m else None


def _plain(markdown: str) -> str:
    """标题里的 Markdown 变成纯文字 (做文件名用): 去掉图片 (徽章)、链接只留文字、去掉 HTML 标签和 &middot; 这类转义.

    例: "[React](https://react.dev/) &middot; [![license](badge.svg)](...)" → "React"
    """
    text = re.sub(r"\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)", "", markdown)  # 带链接的图片 (徽章)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", text)  # 图片
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)  # 链接 → 文字
    text = re.sub(r"<[^>]+>", "", html.unescape(text))
    text = re.sub(r"[`*_]+", "", text)
    return re.sub(r"\s+", " ", text).strip(" ·-|:")
