"""PDF → 纯文本 (pypdf: 纯 Python, BSD 许可, 不需要系统依赖).

PDF 存的是 "在页面的哪个位置画哪些字", 没有段落, 标题这些结构, 所以只能逐页抽出文字, 输出纯文本.
页与页之间空一行: 切分时空行是段落边界, 尽量不在一页的中间切.
顺手记下每页从第几个字开始 (pages): 引用带着字符区间, 用它就能查出在原 PDF 的第几页.

不支持的情况 (都报 UnreadableContentError, 索引任务转成永久失败, 不浪费重试):
  - 扫描版 PDF: 每一页都是图片, 抽不出文字 (要 OCR, 暂不支持)
  - 加了打开密码的 PDF
  - 文件损坏
"""

import io
import logging

from pypdf import PdfReader
from pypdf.errors import PyPdfError

from app.core.errors import UnreadableContentError
from app.rag.parser.types import Extracted

# pypdf 遇到不规范 (但还能读) 的 PDF 会打很多 warning, 不是错误, 不要刷屏
logging.getLogger("pypdf").setLevel(logging.ERROR)


def parse_pdf(data: bytes) -> Extracted:
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(""):
            # 只设了权限密码 (禁止打印之类) 的 PDF 用空密码就能打开; 打不开说明设了打开密码
            raise UnreadableContentError("PDF is password-protected")
        pages = [(page.extract_text() or "").strip() for page in reader.pages]
    except UnreadableContentError:
        raise
    except (PyPdfError, ValueError, KeyError, TypeError) as e:
        # pypdf 解析坏文件时抛的不只是它自己的异常类型
        raise UnreadableContentError("File could not be read as a PDF") from e
    text, starts = join_pages(pages)
    if not text:
        raise UnreadableContentError("PDF has no extractable text (it may be a scanned document)")
    return Extracted(text, starts)


def join_pages(pages: list[str]) -> tuple[str, list[int]]:
    """各页的文字用空行连起来, 返回 (全文, 每页的起点).

    没有文字的页 (整页是图) 的起点记成下一个有文字的页的起点: 按起点查页码时
    (找最后一个起点 <= 位置的页), 同一个位置会落到后面那个有文字的页上, 不会落到空白页.
    """
    text = ""
    starts: list[int | None] = []
    for page in pages:
        if not page:
            starts.append(None)  # 先空着, 下面补成下一个有文字的页的起点
            continue
        if text:
            text += "\n\n"
        starts.append(len(text))
        text += page
    filled: list[int] = []
    following = len(text)
    for start in reversed(starts):
        following = start if start is not None else following
        filled.append(following)
    return text, filled[::-1]
