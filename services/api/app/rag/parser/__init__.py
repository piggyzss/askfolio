"""Parser: 原始文件 → 规范文本 (canonical text). 整条流水线里**唯一知道文件格式的地方**.

    md / txt / pdf / docx ──parse──▶ 规范文本 (Markdown 或纯文本) ──▶ 切分, 嵌入, 检索, 引用, 查看
                                                                     这些步骤都不知道原文件是什么格式

差异抹平在这一层: 每种格式一个解析函数, 都输出一份规范文本; 后面切块的字符区间、查看原文、引用都以它为准.
加一种格式 = 在 FORMATS 里加一行 + 写一个解析函数, 其余代码不用改.

规范文本在索引时解析**一次**, 存进 document_texts (documents/index/repositories/texts.py):
切块的 char_start / char_end 指的就是这份文本里的位置, 查看页显示的也是它.
不在查看时重新解析: PDF 解析慢, 而且解析库升级后抽出来的文字可能有细微差别,
重新解析出来的文本和索引时的对不上, 引用的高亮就会悄悄错位.

纯函数: 不碰数据库, 不调模型. 解析 PDF / DOCX 是吃 CPU 的同步代码, 调用方用 parse_isolated:
PDF / DOCX 放进一个独立的子进程 (带超时, 超时就杀掉), md / txt 只是解码, 直接在当前进程做.
"""

import asyncio
import contextlib
import json
import sys
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app.core.errors import UnreadableContentError
from app.rag.parser.docx import parse_docx
from app.rag.parser.pdf import parse_pdf
from app.rag.parser.types import Extracted, Parsed, TextFormat

__all__ = [
    "FORMATS",
    "Extracted",
    "FileFormat",
    "Parsed",
    "TextFormat",
    "by_extension",
    "parse",
    "parse_isolated",
]

def parse_utf8(data: bytes) -> Extracted:
    try:
        return Extracted(data.decode("utf-8"))
    except UnicodeDecodeError as e:
        raise UnreadableContentError("File is not UTF-8 encoded text") from e


@dataclass(frozen=True)
class FileFormat:
    """一种支持的文件格式."""

    extension: str  # 小写, 带点
    content_type: str  # 存在文档上; 按扩展名决定, 不信任客户端传的 Content-Type
    text_format: TextFormat  # 解析出来的规范文本是什么格式
    parse: Callable[[bytes], Extracted]
    # 文件开头必须是这几个字节 (二进制格式才有): 改了扩展名的假文件在上传时就拒掉, 不等到解析才失败
    magic: bytes | None = None

    def looks_valid(self, data: bytes) -> bool:
        return self.magic is None or data.startswith(self.magic)


FORMATS: tuple[FileFormat, ...] = (
    FileFormat(".md", "text/markdown", "markdown", parse_utf8),
    FileFormat(".txt", "text/plain", "plain", parse_utf8),
    # PDF 没有可靠的标题信息, 只能抽出纯文本
    FileFormat(".pdf", "application/pdf", "plain", parse_pdf, magic=b"%PDF-"),
    # Word 的标题样式转成 Markdown 标题: 切分能按标题切, 查看页能渲染. docx 是一个 zip 包
    FileFormat(
        ".docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "markdown",
        parse_docx,
        magic=b"PK\x03\x04",
    ),
)

_BY_EXTENSION = {f.extension: f for f in FORMATS}
_BY_CONTENT_TYPE = {f.content_type: f for f in FORMATS}


def by_extension(extension: str) -> FileFormat | None:
    return _BY_EXTENSION.get(extension.lower())


def parse(data: bytes, content_type: str) -> Parsed:
    """原始文件 → 规范文本. 读不出来 (编码不对, 文件损坏, 扫描版 PDF) 抛 UnreadableContentError."""
    fmt = _BY_CONTENT_TYPE.get(content_type)
    if fmt is None:
        raise UnreadableContentError(f"Unsupported content type {content_type}")
    # 不在这里统一换行符之类: md / txt 的解析结果必须和 Day 8 之前完全一样 -
    # 那时索引的文档没有存规范文本, 查看页是现场解析的, 结果一变, 旧文档的引用高亮就错位了
    extracted = fmt.parse(data)
    return Parsed(extracted.text, fmt.text_format, extracted.pages)


# 只有二进制格式 (有文件头 magic 的: PDF, DOCX) 要进子进程: 解析库可能被畸形文件卡死或吃光内存.
# md / txt 只是解码 UTF-8, 不会卡
_RISKY = {f.content_type for f in FORMATS if f.magic is not None}
# 子进程最多用多少内存 (MB): 一份 4MB 的 PDF 正常解析用不到 200MB
CHILD_MEMORY_MB = 1024
# 子进程从哪个目录启动: services/api (app 包所在的目录), python -m app.rag.parser.child 才找得到
_API_ROOT = Path(__file__).resolve().parents[3]


async def parse_isolated(data: bytes, content_type: str, *, timeout: float) -> Parsed:
    """解析一个文件, 最多等 timeout 秒. PDF / DOCX 在独立的子进程里解析.

    为什么要子进程 (以前是线程): 一个畸形文件可能让解析库陷入死循环, 或者吃光内存.
      线程    超时只能「不再等它」, Python 没法从外面停掉一个线程: 卡住的线程会一直占着 CPU,
              还占着线程池的一个位置, 直到服务重启. 吃光内存时整个服务一起被系统杀掉
      子进程  超时就 kill, 操作系统把它的 CPU 和内存全部收回; 内存还设了上限 (Linux), 超了只死子进程
    代价: 每次多启动一个 Python 进程 (约零点几秒), 对后台的文档处理可以接受.

    超时、子进程崩溃都按「读不出来」处理 (UnreadableContentError): 同一个文件重试多少次都一样, 不值得重试.
    """
    if content_type not in _RISKY:
        return parse(data, content_type)
    proc = await asyncio.create_subprocess_exec(
        sys.executable,
        "-m",
        "app.rag.parser.child",
        content_type,
        str(CHILD_MEMORY_MB),
        cwd=_API_ROOT,
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    try:
        out, err = await asyncio.wait_for(proc.communicate(data), timeout)
    except TimeoutError:
        raise UnreadableContentError(
            f"File took longer than {timeout:.0f} seconds to read; it may be malformed"
        ) from None
    finally:
        if proc.returncode is None:  # 超时, 或者等的时候请求被取消: 杀掉, 不留僵尸进程
            with contextlib.suppress(ProcessLookupError):
                proc.kill()
            await proc.wait()
    if proc.returncode != 0:
        # 崩了 (比如超过内存上限被拒绝分配): 原因写进错误里, 进日志
        tail = err.decode(errors="replace").strip().splitlines()[-1:] or ["no output"]
        raise UnreadableContentError(f"Could not read the file (parser crashed: {tail[0][:200]})")
    result = json.loads(out)
    if not result["ok"]:
        raise UnreadableContentError(result["message"])
    return Parsed(result["text"], result["text_format"], result["pages"])
