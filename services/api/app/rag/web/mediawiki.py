"""MediaWiki 网站 (维基百科和用同一套软件的维基) 的正文清理: 抽正文之前先去掉页面上的「零件」.

trafilatura 认不出这些零件, 会把它们当正文留下, 进到段落和题目里 (2026-12-01 建「维基百科: 机器学习」时发现):

  零件                               网页里的标记                         处理
  ─────────────────────────────────  ───────────────────────────────────  ──────────────────────
  「Part of a series on…」导航表格    .sidebar / .navbox / .vertical-navbox  删
  每节标题后面的「[edit]」            .mw-editsection                        删
  正文里的引用编号「[1]」             sup.reference                          删
  「[citation needed]」这类维护标记   .noprint                               删
  「Main article: …」这类提示         .hatnote                               删
  文章质量提示框、目录                 .ambox / .metadata / .toc              删
  数学公式                            .mwe-math-element                      换成 $TeX$ (不然公式整个丢掉)
  文末的参考文献、外部链接、另见       ## References / External links …       删整节 (drop_back_matter)

认的是 MediaWiki 的网页结构 (class 名), 不是某个网址: 别的维基站也一样能用.
"""

import json
import re

import lxml.html

# 页面里有这个 class 就是 MediaWiki 渲染出来的正文
MARKER = "mw-parser-output"

_NOISE_CLASSES = (
    "mw-editsection",
    "sidebar",
    "navbox",
    "navbox-styles",
    "vertical-navbox",
    "hatnote",
    "ambox",
    "metadata",
    "toc",
    "mw-references-wrap",
    "reflist",
    "mw-cite-backlink",
    "shortdescription",
    "noprint",  # 维基自己标的「打印时不要」: 导航、「[clarification needed]」这类维护标记
)
_NOISE_XPATH = " | ".join(
    [f"//*[contains(concat(' ', normalize-space(@class), ' '), ' {c} ')]" for c in _NOISE_CLASSES]
    + [
        "//sup[contains(concat(' ', normalize-space(@class), ' '), ' reference ')]",
        "//style",
    ]
)
_MATH_XPATH = "//*[contains(concat(' ', normalize-space(@class), ' '), ' mwe-math-element ')]"
_DISPLAYSTYLE = re.compile(r"^\{\\displaystyle\s*(.*)\}$", re.DOTALL)

# 文末这些节不是正文: 参考文献、外部链接、延伸阅读、另见…
BACK_MATTER = frozenset(
    {
        "references",
        "notes",
        "citations",
        "sources",
        "bibliography",
        "further reading",
        "external links",
        "see also",
        "notes and references",
    }
)
_HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*$")


def is_mediawiki(html: str) -> bool:
    return MARKER in html


def _tex(el: lxml.html.HtmlElement) -> str:
    """公式的 TeX 原文. 两种渲染: 新的 (Parsoid) 写在 data-mw 里; 旧的写在 <math alttext> 或图片的 alt 里."""
    raw = ""
    if el.get("data-mw"):
        try:
            raw = json.loads(el.get("data-mw", ""))["body"]["extsrc"]
        except (ValueError, KeyError, TypeError):
            raw = ""
    if not raw:
        alts = el.xpath(".//*[local-name()='math']/@alttext | .//img/@alt")
        raw = str(alts[0]) if alts else ""
    raw = raw.strip()
    m = _DISPLAYSTYLE.match(raw)
    return (m.group(1) if m else raw).strip()


def clean_html(html: str) -> str:
    """去掉零件、公式换成 $TeX$. 解析不了就原样返回 (交给 trafilatura 照常抽)."""
    try:
        root = lxml.html.document_fromstring(html)
    except (ValueError, lxml.etree.ParserError):
        return html
    for el in root.xpath(_MATH_XPATH):
        tex = _tex(el)
        repl = lxml.html.Element("span")
        repl.text = f"${tex}$" if tex else ""
        repl.tail = el.tail
        parent = el.getparent()
        if parent is not None:
            parent.replace(el, repl)
    for el in root.xpath(_NOISE_XPATH):
        if el.getparent() is not None:  # 外层已经删掉的, 里面的不用再删
            el.drop_tree()
    return str(lxml.html.tostring(root, encoding="unicode"))


def drop_back_matter(markdown: str) -> str:
    """删掉文末的参考文献、外部链接这类节 (标题到下一个同级或更高级标题之间), 再删掉删完以后没有内容的标题."""
    out: list[str] = []
    skip_level = 0  # 正在跳过的节的标题级别; 0 = 没在跳
    for line in markdown.splitlines():
        m = _HEADING.match(line)
        if m:
            level = len(m.group(1))
            if skip_level and level > skip_level:
                continue
            skip_level = level if m.group(2).strip().lower() in BACK_MATTER else 0
        if not skip_level:
            out.append(line)
    return "\n".join(_drop_empty_headings(out)).strip()


def _drop_empty_headings(lines: list[str]) -> list[str]:
    """一个标题下面没有任何内容 (紧接着是同级或更高级的标题, 或者到了文末): 删掉这个标题.
    从后往前看, 这样「空的小节删掉以后, 大节也空了」也能一起删掉."""
    kept: list[str] = []
    after: int | None = None  # 后面第一个留下来的非空行: 标题是它的级别, 正文是 0, 到文末是 None
    for line in reversed(lines):
        m = _HEADING.match(line)
        if m:
            level = len(m.group(1))
            if after is None or 0 < after <= level:
                continue
            after = level
        elif line.strip():
            after = 0
        kept.append(line)
    return kept[::-1]
