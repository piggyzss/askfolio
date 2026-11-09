"""内存版存储层.

Day4 会把它换成 MongoDB 实现 - 所以今天就要把 "接口" 和 "实现" 分开想:
这些方法签名应该几乎不随存储引擎改变.

今天不要用 async: 先把同步的领域逻辑写对, Day2 再专门学 async 为什么存在.
"""

from __future__ import annotations

from taskapi.models import Page, Task, TaskCreate, TaskStatus, TaskUpdate


class TaskStore:
    """按 owner_id 隔离的任务存储.

    每个方法的第一个参数都是 owner_id - 用户隔离是存储层的职责,
    不能指望调用方自觉过滤. 这是 Day5 讲鉴权时的伏笔.
    """

    def __init__(self) -> None:
        # TODO(Day1): 选一个内部数据结构.
        # 想一想: dict[str, Task] 还是 dict[str, dict[str, Task]] (按 owner 分桶)?
        # 哪种更接近数据库的真实形态? 哪种更容易支持 "标题在用户内唯一"?
        raise NotImplementedError

    def create(self, owner_id: str, payload: TaskCreate) -> Task:
        """创建任务. 同一 owner 下 title 重复要抛 DuplicateTitle."""
        raise NotImplementedError

    def get(self, owner_id: str, task_id: str) -> Task:
        """读取任务. 不存在或不属于该 owner 时抛 TaskNotFound."""
        raise NotImplementedError

    def list(
        self,
        owner_id: str,
        *,
        status: TaskStatus | None = None,
        limit: int = 20,
        offset: int = 0,
    ) -> Page[Task]:
        """列表查询: 按 created_at 倒序; total 是 "过滤后, 分页前" 的总数.

        注意 * 之后是 keyword-only 参数 - 防止调用方写出 list("u1", None, 20, 0)
        这种读不懂的代码.
        """
        raise NotImplementedError

    def update(self, owner_id: str, task_id: str, payload: TaskUpdate) -> Task:
        """部分更新: 只改显式传入的字段, 并刷新 updated_at."""
        raise NotImplementedError

    def delete(self, owner_id: str, task_id: str) -> None:
        """删除任务. 不存在时抛 TaskNotFound (而不是静默成功)."""
        raise NotImplementedError
