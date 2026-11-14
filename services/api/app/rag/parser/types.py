"""解析层的类型. 单独一个文件: 登记表 (__init__.py) 和各格式的解析函数都要用, 放在一起会互相导入."""

from dataclasses import dataclass
from typing import Literal

# 规范文本是什么格式: 前端按它决定怎么渲染 (Markdown 渲染, 还是原样显示), 不需要知道原文件的格式
TextFormat = Literal["markdown", "plain"]


@dataclass(frozen=True)
class Extracted:
    """一个解析函数的产出: 文字, 以及 (有页的格式) 每页的起点."""

    text: str
    pages: list[int] | None = None


@dataclass(frozen=True)
class Parsed:
    text: str
    text_format: TextFormat
    # 有页的格式 (PDF): 第 i 页从规范文本的第几个字开始 (从 0 数).
    # 引用带着字符区间, 前端用它查出 "在原文件的第几页" (见前端的 PDF 查看器)
    pages: list[int] | None = None
