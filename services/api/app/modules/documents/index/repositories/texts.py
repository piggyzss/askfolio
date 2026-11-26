"""规范文本的数据访问层: document_texts 集合, 每份文档一条.

    _id (= 文档 id), text (解析出来的规范文本), text_format (markdown / plain),
    pages (只有 PDF: 每页从第几个字开始)

规范文本是索引时从原始文件解析出来的 (rag/parser).
切块的字符区间, 查看页显示的内容, 引用的高亮, 都基于这一份:
"所见即所索引" 靠的是**读同一份数据**, 不是每次都调同一个解析函数.

为什么单独一个集合, 不放在 documents 或原始文件那条记录上
(和块是同一个理由, 见 chunks.py 建模决策三):
  - 它是**派生数据**: 随时能从原始文件重新解析出来. 所以覆盖写, 删除时硬删, 和块一起管.
  - 原始文件是用户的数据, 软删除, 保留一段时间还能找回. 混在一条记录里, 两种生命周期就打架了.
  - documents 集合被列表和状态轮询频繁读取, 不能挂上几百 KB 的文字.

Day 8 之前索引的 md / txt 文档没有这条记录: 查看页取不到时现场解析 (UTF-8 解码, 结果不会变).
"""

from app.core.db import Database
from app.rag.parser import Parsed, TextFormat

COLLECTION = "document_texts"


async def save(db: Database, doc_id: str, parsed: Parsed) -> None:
    """按文档 id 覆盖写: 索引任务跑两遍结果一样 (幂等)."""
    await db[COLLECTION].replace_one(
        {"_id": doc_id},
        {
            "_id": doc_id,
            "text": parsed.text,
            "text_format": parsed.text_format,
            "pages": parsed.pages,
        },
        upsert=True,
    )


async def get(db: Database, doc_id: str) -> Parsed | None:
    row = await db[COLLECTION].find_one({"_id": doc_id})
    if row is None:
        return None
    text_format: TextFormat = row["text_format"]
    return Parsed(row["text"], text_format, row.get("pages"))


async def delete_by_docs(db: Database, doc_ids: list[str]) -> None:
    if doc_ids:
        await db[COLLECTION].delete_many({"_id": {"$in": doc_ids}})
