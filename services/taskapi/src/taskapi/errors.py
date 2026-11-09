"""领域异常.

设计要点 (Day1 知识点):
1. 领域层只抛 "业务语义" 异常, 不抛 HTTP 异常. Day3 接入 FastAPI 时,
   再由一层 exception handler 把它们翻译成 404 / 409 / 400.
   这样领域逻辑可以脱离 Web 框架单独测试.
2. 统一基类便于在边界处一次性捕获.
"""

from __future__ import annotations


class TaskApiError(Exception):
    """所有领域异常的基类."""


class TaskNotFound(TaskApiError):
    """任务不存在, 或不属于当前用户.

    注意: "不属于当前用户" 也返回 NotFound 而不是 Forbidden,
    避免通过错误码泄露 "这个 id 确实存在" 的信息. 这是一个有意的安全取舍.
    """

    def __init__(self, task_id: str) -> None:
        super().__init__(f"task not found: {task_id}")
        self.task_id = task_id


class DuplicateTitle(TaskApiError):
    """同一用户下标题重复."""

    def __init__(self, title: str) -> None:
        super().__init__(f"duplicate title: {title!r}")
        self.title = title
