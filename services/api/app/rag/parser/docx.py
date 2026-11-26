"""Word (.docx) → Markdown (python-docx).

转成 Markdown 而不是纯文本: Word 的标题样式变成 Markdown 标题,
切分就能按标题切 (splitter 最优先的边界), 上下文标签能拿到标题路径, 查看页也能按 Markdown 渲染.

按正文里出现的顺序处理段落和表格 (python-docx 的 doc.paragraphs / doc.tables 是分开的两个列表,
分开取会丢掉 "表格在哪两段之间"):
  标题 (Heading 1-6, Title)  → # 标题
  列表 (List 样式, 或带编号)  → - 内容
  表格                        → Markdown 表格 (第一行当表头)
  其他段落                    → 原样; 空段落跳过
加粗, 斜体, 图片, 页眉页脚不处理: 检索和回答只需要文字.

只支持 .docx (Word 2007 以后的格式, 本质是一个装着 XML 的 zip 包).
老的 .doc 是二进制格式, 基本只能靠 LibreOffice 转换, 代价太大, 不支持.
"""

import io
import re
import zipfile

from docx import Document
from docx.opc.exceptions import PackageNotFoundError
from docx.table import Table
from docx.text.paragraph import Paragraph

from app.core.errors import UnreadableContentError
from app.rag.parser.types import Extracted

_HEADING = re.compile(r"^Heading (\d)$")


def _paragraph(p: Paragraph) -> str:
    text = p.text.strip()
    if not text:
        return ""
    style = p.style.name if p.style is not None else ""
    if style == "Title":
        return f"# {text}"
    if m := _HEADING.match(style or ""):
        return f"{'#' * min(int(m.group(1)), 6)} {text}"
    # 列表: 样式名带 List, 或者段落带自动编号 (w:numPr)
    numbered = p._p.pPr is not None and p._p.pPr.numPr is not None
    if (style and style.startswith("List")) or numbered:
        return f"- {text}"
    return text


def _cell(text: str) -> str:
    # 单元格里的换行和竖线会打乱 Markdown 表格
    return " ".join(text.split()).replace("|", "\\|")


def _table(t: Table) -> str:
    rows = [[_cell(c.text) for c in row.cells] for row in t.rows]
    rows = [r for r in rows if any(r)]
    if not rows:
        return ""
    width = max(len(r) for r in rows)
    rows = [r + [""] * (width - len(r)) for r in rows]
    lines = ["| " + " | ".join(r) + " |" for r in rows]
    lines.insert(1, "| " + " | ".join(["---"] * width) + " |")
    return "\n".join(lines)


def parse_docx(data: bytes) -> Extracted:
    try:
        doc = Document(io.BytesIO(data))
    except (PackageNotFoundError, zipfile.BadZipFile, KeyError, ValueError) as e:
        raise UnreadableContentError("File could not be read as a Word document") from e
    blocks: list[str] = []
    for item in doc.iter_inner_content():
        block = _table(item) if isinstance(item, Table) else _paragraph(item)
        if block:
            blocks.append(block)
    text = "\n\n".join(blocks)
    if not text:
        raise UnreadableContentError("Word document has no text")
    return Extracted(text)
