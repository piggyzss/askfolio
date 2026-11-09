"""数据模型.

今天你要实现的部分都标了 TODO. 实现前先想清楚:
- 哪些字段是 "客户端可以传的", 哪些是 "服务端生成的"? 把它们放在同一个类里会有什么问题?
- 部分更新 (PATCH) 时, 怎么区分 "这个字段没传" 和 "这个字段被显式设成 None"?
"""

from __future__ import annotations

# datetime 现在是 "未使用" 的 - 留给 Task 的 created_at / updated_at 用.
from datetime import datetime  # noqa: F401
from enum import StrEnum

from pydantic import BaseModel


class TaskStatus(StrEnum):
    """StrEnum: 成员既是字符串又是枚举成员.

    既能直接参与 JSON 序列化和字符串比较, 又保留枚举的类型约束.
    Python 3.11 之前要写 class X(str, Enum), 3.11 起用 StrEnum 更直接.
    """

    TODO = "todo"
    DOING = "doing"
    DONE = "done"


class TaskCreate(BaseModel):
    """创建任务的入参 (客户端可控字段).

    TODO(Day1):
      title:    str, 必填, 去除首尾空白后长度 1..120, 全空白要报 ValidationError
      status:   TaskStatus, 默认 TaskStatus.TODO
      priority: int, 默认 3, 范围 1..5
      tags:     list[str], 默认空列表; 去重且保持首次出现的顺序; 每项去空白后转小写

    提示: 长度/范围用 Field(...) 的约束; 去空白用 str 的约束或 field_validator;
    tags 的去重属于 "规范化", 用 field_validator(mode="after") 更合适.
    默认值是可变对象时要小心 - 想一想 Pydantic 为什么不会踩 Python 的可变默认参数坑.
    """


class TaskUpdate(BaseModel):
    """部分更新的入参.

    TODO(Day1):
      所有字段都是可选的 (title / status / priority / tags),
      但 "没传" 和 "传了 None" 必须可区分 - 调用方会用
      payload.model_dump(exclude_unset=True) 来拿到 "真正要改的字段".
      约束与 TaskCreate 保持一致.
    """


class Task(BaseModel):
    """完整的任务实体 (服务端视角).

    TODO(Day1):
      id / owner_id: str
      title / status / priority / tags: 同上
      created_at / updated_at: datetime, 必须是带时区的 UTC 时间
                               (想一想: 为什么不能用 datetime.utcnow()?)
    """


class Page[T](BaseModel):
    """分页结果的通用容器 (Python 3.12 的新泛型语法)."""

    items: list[T]
    total: int
    limit: int
    offset: int
