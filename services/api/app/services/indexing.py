"""索引任务的处理函数（handler）。

链路 A 的「解析 → 切分 → 嵌入」最终都会长在这里。Day 2 只做第一步的最简版：
读出原始字节、按 UTF-8 解码、记下字符数，然后把文档标成 ready。
Day 5 在这里接解析器和父块/子块切分，Day 6 接嵌入。

handler 必须**幂等**：同样的输入跑两遍，结果和跑一遍一样。
因为任务队列只能保证「至少执行一次」（at-least-once）—— worker 在写完结果、
还没来得及标记任务成功时崩了，这个任务就会被别的 worker 再跑一遍。
「至少一次投递 + 幂等处理」= 效果上的恰好一次。这是所有任务系统的标准答案。
"""

from app.db import Database
from app.errors import PermanentJobError
from app.repositories import documents as doc_repo
from app.repositories.jobs import Job


async def index_document(db: Database, job: Job) -> None:
    data = await doc_repo.load_blob(db, job.doc_id)
    if data is None:
        raise PermanentJobError("Original file is missing")
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError as e:
        raise PermanentJobError("File is not UTF-8 encoded text") from e

    # 这里覆盖写 char_count，而不是 $inc —— 跑两遍结果一样，这就是幂等。
    await doc_repo.set_status(db, job.doc_id, "ready", char_count=len(text))
