"""网页 → 正文 Markdown.

- GitHub 上的文件页 (github.com/<owner>/<repo>/blob/<branch>/docs/x.md) 换成原始文件 (raw.githubusercontent.com):
  很多项目的文档本来就是仓库里的 Markdown, 直接拿原文件最干净
- Markdown / 纯文本 (包括 llms.txt、llms-full.txt: 网站专门放出来给 AI 读的版本) 原样用
- HTML 用 trafilatura 抽正文: 去掉导航栏、页脚、侧栏、广告、脚本, 保留标题层级、列表、表格、代码块; 不要图片
  (只存文字: 图片既可能有版权问题, 也用不上 —— 检索和出题只看文字)
- MediaWiki 的页面 (维基百科) 先去掉 trafilatura 认不出的零件 (导航表格、[edit]、引用编号、参考文献), 见 mediawiki.py
"""

import html
import re
from dataclasses import dataclass
from urllib.parse import urlsplit

import trafilatura

from app.rag.web import mediawiki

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
    wiki = mediawiki.is_mediawiki(html)
    text = trafilatura.extract(
        mediawiki.clean_html(html) if wiki else html,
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
    markdown = tidy(text or "")
    return Extracted(
        title=title.strip(), markdown=mediawiki.drop_back_matter(markdown) if wiki else markdown
    )


# 只有按钮文字的一行 (文档站页面上的「复制本页」「编辑本页」这类控件, trafilatura 会当成正文留下).
# 整行只由这些词组成才删 (「Copy pageCopy page」是同一个按钮的两种状态拼在一起), 句子里出现不动
_CHROME = re.compile(
    r"^(?:\s*(?:copy page|copy|copied!?|edit this page|edit on github|on this page|"
    r"was this page helpful\??|skip to (?:main )?content)\s*)+$",
    re.IGNORECASE,
)
# 转换时为了「不被当成 Markdown 记号」加的反斜杠: create\_agent、\[1\]. 正文里要的是字本身
_ESCAPED = re.compile(r"\\([_*\[\]<>#`|])")
# 代码块和行内代码: 里面的反斜杠是内容本身 (比如 Python 教程讲转义的 `\`), 不动
_CODE = re.compile(r"(```.*?```|`[^`\n]*`)", re.DOTALL)


def tidy(markdown: str) -> str:
    """trafilatura 输出的 Markdown 再清一遍: 去掉只有按钮文字的行, 去掉代码以外的转义反斜杠."""
    lines = [line for line in markdown.splitlines() if not _CHROME.match(line)]
    parts = _CODE.split("\n".join(lines))
    # split 带分组: 奇数位是代码, 偶数位是正文
    text = "".join(p if i % 2 else _ESCAPED.sub(r"\1", p) for i, p in enumerate(parts))
    return re.sub(r"\n{3,}", "\n\n", text).strip()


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
