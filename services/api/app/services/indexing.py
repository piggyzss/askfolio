"""索引任务的处理函数 (handler): 链路 A 的 "解析 → 切分 → 存储".

    原始字节 ──parse──▶ 纯文本 ──split──▶ 父块[] / 子块[] ──存储──▶ parent_chunks / child_chunks
                                                                    + 文档 ready (附统计)

每一步具体怎么做在 app/rag/ (纯函数) 和 repositories/chunks.py (存储) 里, 这里只负责按顺序串起来.
Day 6 在 "切分" 和 "存储" 之间插入嵌入 (给每个子块算向量).

handler 必须**幂等**: 同样的输入跑两遍, 结果和跑一遍一样.
因为任务队列只能保证 "至少执行一次" (at-least-once) - worker 在写完结果,
还没来得及标记任务成功时崩了, 这个任务就会被别的 worker 再跑一遍.
"至少一次投递 + 幂等处理" = 效果上的恰好一次. 这是所有任务系统的标准答案.
这里的幂等由两处保证: 块按自然键覆盖写 (见 chunks.replace_for_document), 统计是覆盖写而不是累加.
"""

from app.db import Database
from app.errors import PermanentJobError, UnreadableContentError
from app.models import IndexStats
from app.rag.parser import parse
from app.rag.splitter import split
from app.repositories import chunks as chunk_repo
from app.repositories import documents as doc_repo
from app.repositories.jobs import Job


async def index_document(db: Database, job: Job) -> None:
    # 文档在排队期间可能被删掉了: 没必要再切, 也不能给已删除的文档写块
    document = await doc_repo.get(db, job.doc_id)
    if document is None:
        raise PermanentJobError("Document was deleted")
    data = await doc_repo.load_blob(db, job.doc_id)
    if data is None:
        raise PermanentJobError("Original file is missing")

    # 解析失败 (编码不对) 重试也不会好: 转成永久错误, 不浪费重试次数
    try:
        text = parse(data)
    except UnreadableContentError as e:
        raise PermanentJobError(e.message) from e

    parents = split(text)
    if not parents:
        raise PermanentJobError("File contains no text")

    await chunk_repo.replace_for_document(db, document, parents)
    stats = IndexStats(
        chars=len(text),
        parents=len(parents),
        chunks=sum(len(p.children) for p in parents),
    )
    await doc_repo.set_status(db, job.doc_id, "ready", stats=stats)
