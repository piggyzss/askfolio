"""切分产物的类型. splitter 产出它们, repository 存它们, composer 读它们."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Chunk:
    """原文里的一段. 始终成立: text == 原文[char_start:char_end].

    seq     在整篇文档里的序号 (父块, 子块各自从 0 编号), 也是排序和定位的依据
    tokens  估算的 token 数 (见 splitter.estimate_tokens), Composer 按它控制上下文长度
    """

    seq: int
    char_start: int
    char_end: int
    text: str
    tokens: int


@dataclass(frozen=True)
class ParentChunk(Chunk):
    """父块: 送给模型读的那一段. children 恰好铺满它 (中间只隔着空白)."""

    children: tuple[Chunk, ...]
