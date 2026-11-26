"""软删除的公共约定. knowledge_bases, documents, document_blobs, jobs, ask_history 共用.

删除不是真的删掉, 而是打两个标记:
  deleted: True        查询时用它排除已删除的数据
  deleted_at: <时间>    TTL 索引用它: 满保留期后由 MongoDB 自动把这条记录真正删掉

为什么要 `deleted` 布尔字段, 只靠 `deleted_at` 不行吗?
  "同一知识库里不能有重复文件" 靠的是唯一索引. 软删除后记录还在, 再传同一个文件会被当成重复.
  解决办法是把唯一索引改成**只约束没被删除的记录** (部分索引 partialFilterExpression),
  而 MongoDB 的部分索引不支持 "字段不存在" 这种条件 ($exists: false), 只支持等值等少数写法.
  所以每条记录都带一个 deleted: false, 部分索引写成 {deleted: false}.

为什么清理用 TTL 索引, 而不是自己写定时任务?
  TTL 索引只处理**有** deleted_at 字段的记录, 正常数据完全不受影响;
  MongoDB 后台每分钟扫一次, 不用我们维护任何调度器.
  代价: 删除时间不精确 (最多晚一两分钟), 对这里无所谓.

最大的风险: 任何一个读查询忘了带 ALIVE, 被删的数据就会 "复活".
所以 ALIVE 只在 repository 里使用, 并由 tests/test_soft_delete.py 逐个接口检查.
"""

from datetime import UTC, datetime

from app.core.config import get_settings
from app.core.db import Database, MongoDoc

# 所有读查询都要并上这个条件
ALIVE: MongoDoc = {"deleted": False}


def deleted_fields() -> MongoDoc:
    """软删除时 $set 的字段."""
    return {"deleted": True, "deleted_at": datetime.now(UTC)}


async def ensure_ttl_index(db: Database, collection: str) -> None:
    """deleted_at 上的 TTL 索引: 删除满保留期后自动清理."""
    days = get_settings().soft_delete_retention_days
    await db[collection].create_index(
        "deleted_at", expireAfterSeconds=days * 24 * 3600, name="deleted_at_ttl"
    )
