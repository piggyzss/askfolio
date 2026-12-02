"""文档的请求 / 响应模型, 外加检索结果的来源 (AnswerSource) 和建议问题: 它们都从文档的索引数据来, 问答模块引用这里的定义."""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

# 文档的状态是给**用户**看的: 上传了没, 能不能问了, 失败了为什么.
# 任务 (Job) 的状态是给**系统**看的: 排队, 被谁领走, 试了几次.
# 两套状态故意分开 - 用户不需要知道 "第 2 次重试正在退避", 只需要知道 "处理中".
DocumentStatus = Literal["pending", "processing", "ready", "failed"]


class IndexStats(BaseModel):
    """索引完成后的统计, 文档 ready 时一起写入; 还没处理完时整个是 null.

    chars     字符数 (不是字节数)
    parents   切出了几个父块
    chunks    切出了几个子块 - 检索的单位, 所以界面上说的 "块" 指它
    """

    chars: int
    parents: int
    chunks: int


class WebSource(BaseModel):
    """从网页导入的文档记着它从哪来 (docs/ideas/rag/web-docs-source.md): 显示「来自 xxx · 抓取于某天」, 能点回原网页.

    存的是抓取那一刻的快照, 不自动重新抓 (网页之后改了, 出处位置也对得上这一份).
    """

    url: str  # 用户给的网址 (点回原网页用这个)
    fetched_at: datetime
    # 能读到的许可证: SPDX 名字 (MIT、Apache-2.0、CC-BY-4.0…) 或许可证页面的网址; 读不到是 None. 只记录, 不影响导入
    license: str | None = None


class QuotaStatus(BaseModel):
    """一种每天的额度现在的情况: 入口旁边显示「今天还剩几页 / 几个」."""

    limit: int
    used: int
    resets_at: datetime


class ImportQuotas(BaseModel):
    """拍照和网页导入今天的额度 (上传文件不按天限, 只有大小和字数上限)."""

    photo_pages: QuotaStatus
    web_imports: QuotaStatus


class Document(BaseModel):
    """文档的元数据.

    注意这里**没有**文件内容. 原始字节存在 document_blobs 集合里 (引用, 不是嵌入),
    理由见 documents/repositories/documents.py 顶部的注释.
    """

    id: str
    kb_id: str
    owner_id: str
    filename: str
    content_type: str
    size_bytes: int
    status: DocumentStatus
    error: str | None = None  # 英文, 写给开发者 / 日志
    # 失败原因要让用户看懂时才有 (比如字数超了 = DOCUMENT_TOO_LONG): 前端按错误码显示本地化的一句话, 没有就显示通用的「处理失败」
    error_code: int | None = None
    error_details: dict[str, object] | None = None
    stats: IndexStats | None = None
    # 从网页导入的才有 (上传文件、拍照的是 None)
    source: WebSource | None = None
    created_at: datetime
    updated_at: datetime


class ChunkSpan(BaseModel):
    """块在原文里的位置, 不带文字: 前端已经有原文 (/content), 按区间去截就行, 不必再传一遍.

    注意区间是按 Python 的字符 (Unicode 码点) 算的. JS 字符串按 UTF-16 编码单元计数,
    😀 这类基本平面之外的字符占两个单元 - 前端截取前要先换算 (viewers/offsets.ts), 不能直接 text.slice.
    """

    seq: int
    char_start: int
    char_end: int
    tokens: int


class ParentChunkSpan(ChunkSpan):
    children: list[ChunkSpan]


class DocumentContent(BaseModel):
    """文档的文本内容 (文档抽屉用).

    只返回解码后的文本, 不提供原始文件下载. 很大的文件只返回前 max_chars 个字符,
    truncated 告诉前端 "后面还有" - 页面渲染几 MB 的文本会卡, 而查看通常只需要看个大概.
    """

    id: str
    filename: str
    content_type: str
    # 规范文本的格式: 前端按它决定怎么渲染 (md, docx 是 markdown; txt, pdf 是 plain),
    # 不需要知道原文件是什么格式
    text_format: Literal["markdown", "plain"]
    text: str
    total_chars: int
    truncated: bool
    # 只有 PDF: 第 i 页从规范文本的第几个字开始. 前端用引用的字符区间查出 "在原文件的第几页"
    pages: list[int] | None = None


class AnswerSource(BaseModel):
    """回答引用的一段原文: 回答里的 [n] 对应这里的 n.

    char_start / char_end 是这段在原文里的字符区间 (引用锚点): 前端打开文档时用它高亮.
    deleted: 这份文档后来被删了 (历史里的回答): 前端显示成灰色, 点不开.
    """

    n: int
    doc_id: str
    filename: str
    char_start: int
    char_end: int
    deleted: bool = False


class AskSuggestion(BaseModel):
    """一道建议问题 (Ask 里没提问时显示): 从这份文档里出, 检索验证过, 点了能拿到带引用的回答."""

    question: str
    document_id: str


# ----------------------------------------------------------------------------- 章节 (模块内外传递用, 不是接口)
# 用 dataclass 不用 Pydantic: 只在 Python 代码之间传, 不进 OpenAPI, 也不用校验输入.


@dataclass(frozen=True)
class Section:
    """一节在规范文本里的位置 (document_sections 的一条). 只有位置, 不带文字."""

    doc_id: str
    seq: int
    section_id: str  # "文档 id:序号", 由 sections.make_section_id 拼
    title: str
    char_start: int
    char_end: int


@dataclass(frozen=True)
class SectionText:
    """一节和它的文字 (documents.api.section_texts / read_section_texts 给出).

    char_start / char_end  实际读的那一段 [char_start, char_end) (给了 max_chars 就可能被截短)
    text                   这一段去掉首尾空白
    text_start             text 的第 0 个字在整份文档里是第几个字 (= char_start + 开头空白的长度);
                           模型给出的出处在 text 里的位置加上它, 就是在原文里的位置, 点了能标亮
    """

    doc_id: str
    section_id: str
    title: str
    char_start: int
    char_end: int
    text: str
    text_start: int
